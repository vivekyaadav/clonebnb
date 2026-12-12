# ADR 0002 — SQLite configuration and transaction control

Status: accepted (P0)

## Context
SQLite is mandated. Booking correctness depends on concurrent writers behaving
predictably. SQLite allows one writer at a time per database file.

## Decision
Every connection (`shared/db.py`) sets:

| PRAGMA | Value | Why |
|---|---|---|
| `journal_mode` | `WAL` | readers don't block the writer and vice versa |
| `busy_timeout` | 5000 ms | a writer waits for the lock instead of failing immediately with `SQLITE_BUSY` |
| `foreign_keys` | `ON` | SQLite disables FK enforcement by default |
| `synchronous` | `NORMAL` | durable across app crashes in WAL mode; fewer fsyncs |

**Explicit transaction control.** Python's `sqlite3` driver emits its own implicit
`BEGIN` (deferred). We disable that (`isolation_level = None`) and emit `BEGIN` from
SQLAlchemy's `begin` event so we choose the mode:

- `Database.read()` → `BEGIN DEFERRED` (queries).
- `Database.write()` → `BEGIN IMMEDIATE`: the write lock is taken at the start. With
  deferred transactions, two writers can both read and then both try to upgrade to a
  write lock; one gets `SQLITE_BUSY` *immediately* (busy_timeout cannot help because
  waiting would deadlock). IMMEDIATE turns that into an orderly queue bounded by
  `busy_timeout`.

IDs are UUIDv7 strings (Python 3.14+ `uuid.uuid7()`), time-ordered so inserts append
to indexes. Timestamps are stored as naive UTC and returned tz-aware (`UTCDateTime`).
Alembic runs in batch mode (`render_as_batch=True`) because SQLite's `ALTER TABLE` is limited.

## Verification
`shared/tests/test_db.py` asserts the pragmas, and that while one `write()` is open a
second `BEGIN IMMEDIATE` waits `busy_timeout` and then fails, while reads still succeed.
