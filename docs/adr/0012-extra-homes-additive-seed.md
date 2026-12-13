# ADR 0012: Adding homes to a live, seeded catalogue

## Context
The demo started with 60 generated homes. We wanted 90, but the public site already
holds real activity: Google sign-ups, bookings, wishlists and reviews. Re-seeding from
scratch (`make reset-data`) would erase all of that, so the new homes had to be added in
place, and still reach the booking service and the search index the normal way.

## Decision
- **The base generator doesn't change.** `generate()` is deterministic: its order of
  random calls decides every ID, and the booking seed relies on matching review and
  booking ids. The per-home code moved into `_listing()` without reordering any random
  call. A test confirmed the output of `generate()` is byte-for-byte the same as before.
- **`generate_extra()`** builds 30 more homes. They continue the same destination/theme
  plan (slots 61–90) with their own random seed (`SEED + 7`). Hosts and review authors are
  the existing users. Every new home gets a cover photo no other home uses: first the
  covers no home uses yet, then 30 new CC0 photos (`seed/photos_extra.json`, curated by
  hand).
- **Two idempotent seed steps, one per database** (both part of `make seed`):
  - `python -m seed extra-homes` (property) inserts the homes and their reviews in one
    transaction, with a `listing.created` outbox row each. More reviews can change a
    host's Superhost badge. The badge is recomputed *before* the created events are
    written, so they carry it. As for a review in the app, the host's other listings get
    a version bump plus `listing.updated`, and the host a `user.upserted`.
  - `python -m seed extra-stays` (booking) waits until the consumer has the new
    listing snapshots, then writes the completed past stays behind the reviews. These
    are history, so they emit no events, like the base seed.
- Backups of both databases were taken before running this on the live site.

## Consequences
- The new homes reach the booking service and Elasticsearch through the normal
  outbox → Kafka path. On the live site the booking snapshots arrived within ~3 s, and
  search returned 90 homes.
- A fresh `make seed` gives the same 90 homes, because the base and extra steps are both
  deterministic.
