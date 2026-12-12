"""Thin Kafka publisher used by the outbox relay."""

import json
import logging
from typing import Any, Protocol

from aiokafka import AIOKafkaProducer

log = logging.getLogger(__name__)


class Publisher(Protocol):
    async def start(self) -> None: ...
    async def stop(self) -> None: ...
    async def publish(self, topic: str, key: str, value: dict[str, Any]) -> None: ...


class KafkaPublisher:
    """acks=all + idempotent producer: a retried send cannot create a duplicate or
    reorder messages within a partition. Key = listing_id, so all events for one
    listing land in one partition and stay ordered."""

    def __init__(self, bootstrap_servers: str):
        self._bootstrap = bootstrap_servers
        self._producer: AIOKafkaProducer | None = None

    async def start(self) -> None:
        producer = AIOKafkaProducer(
            bootstrap_servers=self._bootstrap,
            acks="all",
            enable_idempotence=True,
            key_serializer=lambda k: k.encode(),
            value_serializer=lambda v: json.dumps(v, separators=(",", ":")).encode(),
        )
        try:
            await producer.start()
        except Exception:
            await producer.stop()  # release the half-open client before retrying
            raise
        self._producer = producer

    async def stop(self) -> None:
        if self._producer is not None:
            await self._producer.stop()
            self._producer = None

    async def publish(self, topic: str, key: str, value: dict[str, Any]) -> None:
        if self._producer is None:
            raise RuntimeError("publisher not started")
        await self._producer.send_and_wait(topic, key=key, value=value)
