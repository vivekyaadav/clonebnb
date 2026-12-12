# ADR 0003 — Transactional outbox and event envelope

Status: accepted (P0)

## Context
Services share data only via Kafka events. Writing to the DB and then publishing to
Kafka is a dual write: a crash between the two loses the event (or publishes an event
for a change that rolled back).

## Decision
- Producers write the domain change **and** an `outbox` row in the same SQLite
  transaction (`shared.events.add_outbox_event`). The row's `payload` is the complete
  envelope `{event_id, event_type, aggregate_id, occurred_at, version, payload}`.
- A relay (`shared.outbox.OutboxRelay`) runs as a background task inside each producing
  service. It reads unpublished rows in `id` order, publishes each one (idempotent producer, `acks=all`), and
  sets `published_at`. On the first failure it stops the batch, so events with the same
  key are never published out of order; it backs off and retries, and does not crash the service.
- Partial index `ix_outbox_unpublished ... WHERE published_at IS NULL` keeps the poll
  cheap as the table grows.
- Kafka message key = listing id (property events: the aggregate id; booking events:
  `payload.listing_id`), so all events about one listing are ordered in one partition.
- Delivery is **at-least-once** (crash after the Kafka ack and before `published_at` is written → resend).
  Consumers are idempotent: `processed_events(event_id)` written in the same transaction
  as the side effect, or ES external versioning using the envelope `version`.

## Alternatives considered
- Debezium/CDC: heavy for SQLite; not needed for this scale.
- Kafka transactions: don't cover the SQLite write.

## Consequences
- Exactly one relay per service is assumed (one uvicorn worker). Several relays would
  need row claiming; out of scope.
- Polling latency ≤ `OUTBOX_POLL_INTERVAL_SECONDS` (0.5 s), plenty for a UI that is
  eventually consistent anyway.

## Verification
`shared/tests/test_outbox.py`: rollback leaves no row; ordered publish; a mid-batch failure
keeps the unsent rows for retry. `test_outbox_kafka.py`: round trip through a real broker,
in order, one partition per key.
