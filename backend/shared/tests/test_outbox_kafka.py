"""End-to-end: outbox row -> relay -> real Kafka broker -> consumer.
Runs inside the compose network (make test); skipped if Kafka is unreachable."""

import asyncio
import json
import os
import socket

import pytest
from aiokafka import AIOKafkaConsumer
from aiokafka.admin import AIOKafkaAdminClient, NewTopic
from aiokafka.errors import TopicAlreadyExistsError

from shared.events import add_outbox_event
from shared.ids import new_id
from shared.kafka import KafkaPublisher
from shared.outbox import OutboxRelay

from .conftest import Outbox

BOOTSTRAP = os.environ.get("KAFKA_BOOTSTRAP", "kafka:9092")
TOPIC = "clonebnb-test-outbox"


def _kafka_up() -> bool:
    host, port = BOOTSTRAP.split(":")
    try:
        socket.create_connection((host, int(port)), timeout=1).close()
        return True
    except OSError:
        return False


pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(not _kafka_up(), reason=f"Kafka not reachable at {BOOTSTRAP}"),
]


async def test_relay_to_kafka_round_trip(db):
    admin = AIOKafkaAdminClient(bootstrap_servers=BOOTSTRAP)
    await admin.start()
    try:
        await admin.create_topics([NewTopic(TOPIC, num_partitions=3, replication_factor=1)])
    except TopicAlreadyExistsError:
        pass
    finally:
        await admin.close()

    listing_id = new_id()
    with db.write() as s:
        envs = [
            add_outbox_event(
                s,
                Outbox,
                event_type="listing.updated",
                aggregate_id=listing_id,
                version=v,
                payload={"v": v},
            )
            for v in (1, 2, 3)
        ]

    relay = OutboxRelay(db, Outbox, KafkaPublisher(BOOTSTRAP), topic=TOPIC)
    await relay.publisher.start()
    try:
        assert await relay.run_once() == 3
    finally:
        await relay.publisher.stop()

    consumer = AIOKafkaConsumer(
        TOPIC, bootstrap_servers=BOOTSTRAP, group_id=None, auto_offset_reset="earliest"
    )
    await consumer.start()
    got = []
    try:
        async with asyncio.timeout(20):
            async for msg in consumer:
                if msg.key.decode() == listing_id:
                    got.append((msg.partition, json.loads(msg.value)))
                    if len(got) == 3:
                        break
    finally:
        await consumer.stop()

    assert [e["event_id"] for _, e in got] == [e.event_id for e in envs]  # in order
    assert len({p for p, _ in got}) == 1  # same key -> same partition
