"""Idempotent Kafka consumer loop, shared by every consuming service.

For each message:
  1. parse the envelope (bad JSON / no event_id -> dead-letter topic)
  2. in ONE SQLite write transaction: skip if event_id is in processed_events,
     otherwise run the handler and insert the event_id
  3. commit the Kafka offset only after that transaction committed

Delivery is at-least-once (a crash between 2 and 3 redelivers the message);
step 2's processed_events check makes the redelivery a no-op. A handler that
raises is rolled back, the raw message goes to `<topic>.dlq`, and the offset is
committed so one poison message cannot block the partition.
"""

import asyncio
import json
import logging
from collections.abc import Callable
from typing import Any

import anyio
from aiokafka import AIOKafkaConsumer
from sqlalchemy.orm import Session

from shared.db import Database
from shared.kafka import KafkaPublisher, Publisher
from shared.metrics import EVENTS_CONSUMED

log = logging.getLogger(__name__)

Handler = Callable[[Session, dict[str, Any]], None]

PROCESSED = "processed"
DUPLICATE = "duplicate"
DEAD_LETTERED = "dlq"


class EventConsumer:
    def __init__(
        self,
        db: Database,
        processed_model: type,
        handler: Handler,
        *,
        topics: tuple[str, ...],
        group_id: str,
        bootstrap_servers: str = "kafka:9092",
        dlq_publisher: Publisher | None = None,
        max_backoff: float = 30.0,
    ):
        self.db = db
        self.processed_model = processed_model
        self.handler = handler
        self.topics = topics
        self.group_id = group_id
        self.bootstrap = bootstrap_servers
        self.dlq = dlq_publisher or KafkaPublisher(bootstrap_servers)
        self.max_backoff = max_backoff

    def handle_envelope(self, envelope: dict[str, Any]) -> bool:
        """Apply one event exactly once. Returns False if it was already processed."""
        with self.db.write() as s:
            if s.get(self.processed_model, envelope["event_id"]) is not None:
                return False
            self.handler(s, envelope)
            s.add(self.processed_model(event_id=envelope["event_id"]))
        return True

    async def process(self, topic: str, raw: bytes) -> str:
        """Process one raw Kafka value; never raises (errors are dead-lettered)."""
        try:
            envelope = json.loads(raw)
            if not isinstance(envelope, dict) or "event_id" not in envelope:
                raise ValueError("not an event envelope")
        except ValueError as exc:
            await self._dead_letter(topic, raw, f"invalid envelope: {exc}", key="unknown")
            return DEAD_LETTERED
        try:
            done = await anyio.to_thread.run_sync(self.handle_envelope, envelope)
            return PROCESSED if done else DUPLICATE
        except Exception as exc:
            log.exception(
                "handler failed for %s %s", envelope.get("event_type"), envelope["event_id"]
            )
            await self._dead_letter(
                topic, raw, repr(exc), key=str(envelope.get("aggregate_id", "unknown"))
            )
            return DEAD_LETTERED

    async def _dead_letter(self, topic: str, raw: bytes, error: str, *, key: str) -> None:
        await self.dlq.publish(
            f"{topic}.dlq",
            key,
            {"source_topic": topic, "error": error, "raw": raw.decode("utf-8", errors="replace")},
        )

    async def run_forever(self) -> None:
        """Consume until cancelled; reconnect with backoff if Kafka is unavailable."""
        backoff = 1.0
        while True:
            consumer = AIOKafkaConsumer(
                *self.topics,
                bootstrap_servers=self.bootstrap,
                group_id=self.group_id,
                enable_auto_commit=False,  # commit only after the DB transaction
                auto_offset_reset="earliest",
            )
            started = False
            try:
                await consumer.start()
                await self.dlq.start()
                started = True
                log.info("consuming %s as %s", ",".join(self.topics), self.group_id)
                backoff = 1.0
                async for msg in consumer:
                    outcome = await self.process(msg.topic, msg.value)
                    await consumer.commit()
                    EVENTS_CONSUMED.labels(msg.topic, outcome).inc()
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                log.warning("consumer error (%s); reconnecting in %.0fs", exc, backoff)
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, self.max_backoff)
            finally:
                await consumer.stop()
                if started:
                    await self.dlq.stop()
