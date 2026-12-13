# ADR 0008: Search index and ingestion (Elasticsearch)

## Context
Search (text, filters, dates, guests, map bounding box, pagination) runs on Elasticsearch,
a read model built from events. Two streams feed one ES document per listing:
`property-events` carries the listing's fields, and `booking-events` carries its booked
stays. Delivery is at least once and can arrive out of order after retries, so every write
must be idempotent and must ignore stale data.

## Decision
- **Index and alias.** The physical index is `listings_v1`, always read and written through
  the alias `listings`. A mapping change builds `listings_v2` with a new consumer group (the
  group name includes the index name), so it replays the topics from the start. When it
  catches up, the alias is switched in one step.
  - **Rebuild on an empty cluster.** If the worker starts and has to create the index (a
    fresh cluster, for example after switching to the 3-node `full` profile), it seeks its
    group back to the start of every partition and replays the topics. The event topics
    keep events forever (`retention.ms=-1`) so this always rebuilds the whole index.
  - The mapping is `dynamic: strict`.
  - Filterable attributes are `keyword` fields; city and state also have a `.text` subfield
    for free-text search.
  - `location` is a `geo_point`.
  - `photos` and the `bookings` bookkeeping use `enabled: false`: they are stored and
    returned but never indexed.
  - Shards: 1. Replicas come from `ES_REPLICAS` (0 in dev, 2 on the 3-node full profile).
- **Availability.** `unavailable` is a `date_range` array of booked stays, each half-open
  `[check_in, check_out)`. A search for `[a, b)` adds
  `must_not: range unavailable {gte: a, lt: b, relation: intersects}`. A stay that starts on
  another stay's checkout day therefore does not conflict, matching the booking service.
- **Ordering and idempotency: per-field-group versions in scripted upserts.** ES's
  `version_type=external` keeps one version per document. Our document has two independent
  writers with two unrelated version sequences (`listings.version` and each
  `bookings.version`), so one document version cannot order both. Instead every write is a
  painless scripted upsert with its own guard:
  - **Listing events** apply only if `params.version > listing_version`, and leave the
    booking data untouched.
  - **Booking events** apply only if `params.version > bookings[id].version`.
    - `booking.confirmed` stores the range.
    - `booking.cancelled` and `booking.completed` replace it with a tombstone that keeps only
      the version. This way a delayed, older `confirmed` cannot block the dates again.
    - `unavailable` is rebuilt from the stored ranges after every change.

  A duplicate or stale event becomes `ctx.op = 'none'`. This is the same "higher version
  wins" rule as external versioning, applied to each part of the document, and it needs no
  processed-events table.
- **Out-of-order streams.**
  - A booking that arrives before its listing creates a stub with `listing_version = 0` and
    no status; search ignores it until the listing event fills it in.
  - Deleted and unpublished listings keep their document (status `deleted` or `draft`) rather
    than being removed. Recreating a removed document would lose its version guard and allow
    stale events back in. Search only returns `status = published`.
- **Failure handling (worker).**
  - Connection errors, 429s and 5xx responses are retried on the same message with backoff,
    and the offset is not committed. An ES outage therefore never loses or skips events.
  - Events that ES rejects and payloads that can't be parsed get 3 quick retries, then go to
    `<topic>.dlq` and are committed, so one bad message cannot block its partition.
  - The offset is committed only after the ES write.
- **Pagination.** Results are paged with `search_after` on the sort values, always ending
  with the `listing_id` keyword as a unique tie-breaker (sorting on `_id` is discouraged).
  The cursor is the last hit's sort values as base64 JSON; `total` comes from
  `track_total_hits`.
- **Relevance.** Free text matches destinations first (`city^4`, `state^3`, `country^2`),
  then the title (`^2`, with fuzzy matching) and the description.

## Consequences
- Search is eventually consistent (usually within a second). The booking service remains
  the source of truth: a stay that search shows as free can still return 409 at booking time.
- Tombstones make the document grow slightly with every cancelled or completed stay. That is
  acceptable at this scale, and a reindex removes them.
- We call ES's REST API with httpx rather than an ES client library, so there is one fewer
  dependency and the requests are easy to read.
