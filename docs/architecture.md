# Architecture

Rendered diagrams: [system and hosting](diagrams/architecture.png) and
[event flow](diagrams/events.png) and [caching / image CDN](diagrams/caching.png)
(sources in [diagrams/](diagrams/)).

clonebnb is five small FastAPI services, each owning its own SQLite database, behind one
Caddy gateway. Services never read each other's databases: they share data through events
on Kafka, written with a transactional outbox.

```mermaid
flowchart LR
  B[Browser<br/>Next.js app] -->|HTTPS| CF[Cloudflare<br/>CDN + Tunnel]
  CF --> GW[Caddy gateway]
  CF -->|img host| IP[imgproxy]
  GW -->|/| FE[Next.js server]
  GW -->|/api/property| P[property-service]
  GW -->|/api/booking| BK[booking-service]
  GW -->|/api/search| S[search-service]
  GW -->|/api/notifications<br/>incl. SSE| N[notification-service]
  GW -->|presigned PUT /bucket/uploads/*| G[(Garage S3)]
  IP --> G
  P --- PDB[(properties.db)]
  BK --- BDB[(bookings.db)]
  N --- NDB[(notifications.db)]
  P -->|outbox relay| K{{Kafka}}
  BK -->|outbox relay| K
  K -->|property-events| BK
  K -->|booking-events| P
  K --> N
  K --> SI[search-ingestion]
  SI --> ES[(Elasticsearch)]
  S --> ES
  N -->|SMTP| M[Mailpit]
```

## Services

| Service | Owns | Does | Consumes |
|---|---|---|---|
| property | `properties.db` | users and demo login (JWT), listings + photos + amenities + categories, host CRUD, presigned uploads, reviews, rating and superhost aggregation, wishlists | `booking-events` (`booking.completed` → the guest may review that stay) |
| booking | `bookings.db` | availability, quotes, bookings with optimistic locking, mock payment, trips, host bookings, the completion scheduler | `property-events` (`listing.*` → local `listing_snapshot` of price, rules, title) |
| search | nothing (reads ES) | text, filters, dates, guests, map bounding box, sorting, `search_after` pagination, price histogram | – |
| search-ingestion | the `listings_v1` index | builds the search read model from both topics with version-guarded upserts and a DLQ | both topics |
| notification | `notifications.db` | in-app notifications, SSE stream, mock email through Mailpit | both topics (`user.upserted` → recipients directory; `booking.*`, `review.created` → notifications) |

## Events

Envelope: `{event_id, event_type, aggregate_id, occurred_at, version, payload}`. The Kafka
key is the listing id (user id for `user.upserted`), so all events about one listing stay in
order in one partition. Topics keep events forever, because the search index is rebuilt by
replaying them (ADR 0008).

| Topic | Event | Producer | Payload carries |
|---|---|---|---|
| `property-events` | `listing.created` / `listing.updated` / `listing.deleted` | property | the full listing card (price, rules, location, amenities, photos, host, rating) |
| | `user.upserted` | property | user id, name, email (for notification recipients) |
| | `review.created` | property | review, listing title, host id |
| `booking-events` | `booking.confirmed` / `booking.cancelled` / `booking.completed` | booking | the booking (dates, guests, price, status, version) + listing title, guest and host names |
| `*.dlq` | anything that failed 3 times | consumers | original message + error |

**Outbox.** A producing service writes its domain change and an `outbox` row in one SQLite
transaction. A relay task in the same process publishes unpublished rows in order and sets
`published_at` (ADR 0003). Delivery is therefore at least once, so every consumer is
idempotent: SQL consumers record `processed_events` in the same transaction as their effect,
and search-ingestion uses version guards (ADR 0008). Offsets are committed only after the
effect is stored.

## Key flows

**Booking** (ADR 0007): the reserve card asks booking-service for availability and a quote.
`POST /bookings` validates against `booked_nights`, then in one `BEGIN IMMEDIATE` transaction
inserts the booking, one `booked_nights` row per night, the payment and the outbox event,
and bumps `listing_calendar.version` with a compare-and-set. A lost race is retried, then
returns 409. The `booked_nights` primary key is the last line of defence against overlaps.

**Search consistency**: `booking.confirmed` reaches search-ingestion, which adds the stay to
the listing's `unavailable` date ranges; searches for overlapping dates then exclude it.
Search is eventually consistent (normally under a second); booking-service stays the source
of truth, so a stale search result can still get a 409.

**Reviews**: the scheduler marks a stay `completed` after checkout and emits
`booking.completed`. property-service records `review_eligibility`, the guest sees "Write a
review" on Trips, and submitting it updates the listing's rating, recomputes the host's
superhost status (≥ 10 reviews and an average ≥ 4.8) and emits `listing.updated`, which
refreshes search.

**Notifications**: booking and review events become notification rows. Each new row is
pushed to the user's open SSE connections (in-process pub/sub) and mailed to Mailpit. The
bell and toasts in the header listen to the stream.

**Images**: the browser asks property-service for a presigned PUT URL and uploads straight to
the private Garage bucket through the gateway. Pages request `img-host/<preset>/<key>`;
Cloudflare caches imgproxy's resized WebP for a year (ADR 0006).

## Deployment

Docker Compose on one VM. The `dev` profile runs single-node Elasticsearch; the `full`
profile runs a 3-node cluster (512 MB heap each) with 1 primary + 2 replicas. Both answer on
the DNS alias `elasticsearch`, so no service config changes between them. The `tunnel`
profile adds `cloudflared`, which connects the public hostnames to the gateway and imgproxy
without opening any inbound port.
