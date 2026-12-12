import json

from sqlalchemy import select, text

from shared.consumer import DEAD_LETTERED, DUPLICATE, PROCESSED, EventConsumer
from shared.events import EventEnvelope

from .conftest import ProcessedEvent


class FakePublisher:
    def __init__(self):
        self.sent = []

    async def start(self): ...
    async def stop(self): ...

    async def publish(self, topic, key, value):
        self.sent.append((topic, key, value))


def _make(db, handler):
    with db.write() as s:
        s.execute(text("CREATE TABLE IF NOT EXISTS seen (event_type TEXT)"))
    dlq = FakePublisher()
    consumer = EventConsumer(
        db, ProcessedEvent, handler, topics=("t",), group_id="g", dlq_publisher=dlq
    )
    return consumer, dlq


def _raw(event_type="x.happened"):
    env = EventEnvelope(event_type=event_type, aggregate_id="a1", version=1, payload={})
    return env.model_dump_json().encode()


def _record(session, envelope):
    session.execute(text("INSERT INTO seen VALUES (:t)"), {"t": envelope["event_type"]})


async def test_processes_once_and_skips_duplicates(db):
    consumer, dlq = _make(db, _record)
    raw = _raw()
    assert await consumer.process("t", raw) == PROCESSED
    assert await consumer.process("t", raw) == DUPLICATE  # redelivery
    with db.read() as s:
        assert s.execute(text("SELECT count(*) FROM seen")).scalar() == 1
        assert len(s.scalars(select(ProcessedEvent)).all()) == 1
    assert dlq.sent == []


async def test_handler_error_rolls_back_and_dead_letters(db):
    def boom(session, envelope):
        _record(session, envelope)
        raise RuntimeError("bad payload")

    consumer, dlq = _make(db, boom)
    assert await consumer.process("t", _raw()) == DEAD_LETTERED
    with db.read() as s:  # neither the side effect nor the processed marker survived
        assert s.execute(text("SELECT count(*) FROM seen")).scalar() == 0
        assert s.scalars(select(ProcessedEvent)).all() == []
    topic, key, value = dlq.sent[0]
    assert topic == "t.dlq" and key == "a1" and "bad payload" in value["error"]


async def test_invalid_json_is_dead_lettered(db):
    consumer, dlq = _make(db, _record)
    assert await consumer.process("t", b"{not json") == DEAD_LETTERED
    assert await consumer.process("t", json.dumps({"no": "id"}).encode()) == DEAD_LETTERED
    assert [t for t, _, _ in dlq.sent] == ["t.dlq", "t.dlq"]
