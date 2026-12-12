# ADR 0007 — Booking: optimistic locking on a per-listing calendar version

## Context
Two guests must never hold the same night of the same listing, and the required test
fires 50 simultaneous requests for the same dates. Storage is SQLite (WAL), one writer at a time.

## Decision
Two independent guards, both inside one `BEGIN IMMEDIATE` transaction (`services/booking/app/service.py`):

1. **Optimistic lock.** `listing_calendar(listing_id, version)` has one row per listing. A request reads
   `v` and the price, validates *without a lock*, then in the write transaction inserts the booking,
   one `booked_nights` row per night, the mock payment and an outbox `booking.confirmed`, and finally runs
   `UPDATE listing_calendar SET version = v+1 WHERE listing_id = ? AND version = v`.
   0 rows → someone booked or cancelled this listing since our read → roll back and retry
   (re-read, re-validate; max 3 attempts) → else **409 "Those dates were just booked"**.
2. **Database constraint.** `booked_nights` has `PRIMARY KEY(listing_id, night)`, so even a bug in step 1
   cannot store an overlap: the IntegrityError becomes a 409.

Stays are half-open `[check_in, check_out)`: a checkout day can be the next guest's check-in.
Idempotency: `bookings.idempotency_key` is UNIQUE; a repeated key returns the original booking (200).
Cancel deletes the booking's nights and bumps the version; a scheduler marks finished stays completed.
Every state change writes its outbox event in the same transaction (at-least-once delivery to Kafka).

## Why optimistic, not a lock held during validation
Reads and validation (snapshot, availability, pricing) run concurrently; only the short write is
serialised. The version check makes "validated against stale data" impossible to commit. With
`BEGIN IMMEDIATE`, SQLite queues writers (busy_timeout) instead of failing with SQLITE_BUSY mid-transaction.

## Consequences
* 50 concurrent requests → exactly 1 × 201, 49 × 409 (`tests/test_concurrency.py`,
  live: `backend/scripts/concurrency_demo.py`).
* Any booking on a listing bumps its version, so a concurrent booking of *different* dates of the same
  listing may retry once; retries re-validate, so it still succeeds. Acceptable at this scale.
* Pricing and listing rules come from `listing_snapshot`, a replica fed by property events
  (stale/out-of-order events are dropped by comparing the listing version).
