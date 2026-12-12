import uuid

import pytest
from sqlalchemy import select, text

from shared.events import EventEnvelope, add_outbox_event
from shared.outbox import OutboxRelay, key_by_listing

from .conftest import Outbox


class FakePublisher:
    def __init__(self, fail_on_call: int | None = None):
        self.sent: list[tuple[str, str, dict]] = []
        self.fail_on_call = fail_on_call
        self.calls = 0

    async def start(self): ...
    async def stop(self): ...

    async def publish(self, topic, key, value):
        self.calls += 1
        if self.fail_on_call == self.calls:
            raise ConnectionError("kafka down")
        self.sent.append((topic, key, value))


def _stage(db, n, listing_id="L1"):
    with db.write() as s:
        for i in range(n):
            add_outbox_event(
                s,
                Outbox,
                event_type="listing.updated",
                aggregate_id=listing_id,
                version=i + 1,
                payload={"listing_id": listing_id, "i": i},
            )


def test_uuid7_event_ids_are_time_ordered():
    ids = [
        EventEnvelope(event_type="x", aggregate_id="a", version=1, payload={}).event_id
        for _ in range(50)
    ]
    assert all(uuid.UUID(i).version == 7 for i in ids)
    assert ids == sorted(ids)


def test_outbox_row_written_only_if_transaction_commits(db):
    with pytest.raises(RuntimeError), db.write() as s:
        add_outbox_event(
            s, Outbox, event_type="listing.created", aggregate_id="L1", version=1, payload={}
        )
        raise RuntimeError("domain write failed")
    _stage(db, 1)
    with db.read() as s:
        rows = s.scalars(select(Outbox)).all()
    assert len(rows) == 1
    env = EventEnvelope.model_validate(rows[0].payload)
    assert env.event_type == "listing.updated" and env.version == 1
    assert set(rows[0].payload) == {
        "event_id",
        "event_type",
        "aggregate_id",
        "occurred_at",
        "version",
        "payload",
    }


async def test_relay_publishes_in_order_and_marks_published(db):
    _stage(db, 5)
    pub = FakePublisher()
    relay = OutboxRelay(db, Outbox, pub, topic="property-events", key_fn=key_by_listing)
    assert await relay.run_once() == 5
    assert [v["version"] for _, _, v in pub.sent] == [1, 2, 3, 4, 5]
    assert {(t, k) for t, k, _ in pub.sent} == {("property-events", "L1")}
    assert await relay.run_once() == 0  # nothing left
    with db.read() as s:
        assert (
            s.execute(text("SELECT count(*) FROM outbox WHERE published_at IS NULL")).scalar() == 0
        )


async def test_relay_failure_keeps_unsent_rows_for_retry(db):
    _stage(db, 4)
    relay = OutboxRelay(db, Outbox, FakePublisher(fail_on_call=3), topic="t")
    with pytest.raises(ConnectionError):
        await relay.run_once()
    with db.read() as s:
        pending = (
            s.execute(text("SELECT payload FROM outbox WHERE published_at IS NULL ORDER BY id"))
            .scalars()
            .all()
        )
    assert len(pending) == 2  # rows 1-2 marked published, 3-4 retried next time

    retry = FakePublisher()
    relay.publisher = retry
    assert await relay.run_once() == 2
    assert [v["version"] for _, _, v in retry.sent] == [3, 4]
