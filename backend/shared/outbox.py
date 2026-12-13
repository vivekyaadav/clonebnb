"""Outbox relay: publishes committed outbox rows to Kafka, then marks them published.

Guarantee is at-least-once: if the process dies after Kafka acks but before
`published_at` is written, the row is sent again on restart. Consumers dedupe by
event_id, so duplicates are harmless.

Rows are sent one at a time in id order and the batch stops at the first failure,
so events for the same key are never published out of order.

Exactly one relay runs per service (inside the service process); see ADR 0003.
"""

import asyncio
import logging
from collections.abc import Callable
from typing import Any

import anyio
from sqlalchemy import func, select, update

from shared.db import Database, utcnow
from shared.kafka import Publisher
from shared.metrics import OUTBOX_BACKLOG, OUTBOX_PUBLISHED

log = logging.getLogger(__name__)

KeyFn = Callable[[dict[str, Any]], str]


def key_by_aggregate(envelope: dict[str, Any]) -> str:
    return envelope["aggregate_id"]


def key_by_listing(envelope: dict[str, Any]) -> str:
    """Booking events are keyed by listing so they share an ordering with listing events."""
    return envelope["payload"]["listing_id"]


class OutboxRelay:
    def __init__(
        self,
        db: Database,
        outbox_model: type,
        publisher: Publisher,
        *,
        topic: str,
        key_fn: KeyFn = key_by_aggregate,
        batch_size: int = 100,
        poll_interval: float = 0.5,
        max_backoff: float = 10.0,
    ):
        self.db = db
        self.model = outbox_model
        self.publisher = publisher
        self.topic = topic
        self.key_fn = key_fn
        self.batch_size = batch_size
        self.poll_interval = poll_interval
        self.max_backoff = max_backoff

    def _fetch_batch(self) -> list[tuple[int, dict[str, Any]]]:
        with self.db.read() as s:
            # Cheap thanks to the partial index on unpublished rows.
            OUTBOX_BACKLOG.set(
                s.scalar(select(func.count()).where(self.model.published_at.is_(None))) or 0
            )
            rows = s.execute(
                select(self.model.id, self.model.payload)
                .where(self.model.published_at.is_(None))
                .order_by(self.model.id)
                .limit(self.batch_size)
            ).all()
            return [(r.id, r.payload) for r in rows]

    def _mark_published(self, ids: list[int]) -> None:
        with self.db.write() as s:
            s.execute(
                update(self.model).where(self.model.id.in_(ids)).values(published_at=utcnow())
            )

    async def run_once(self) -> int:
        """Publish one batch. Returns the number of rows published.
        Raises if a publish fails (after recording the rows sent before the failure)."""
        batch = await anyio.to_thread.run_sync(self._fetch_batch)
        sent: list[int] = []
        try:
            for row_id, envelope in batch:
                await self.publisher.publish(self.topic, self.key_fn(envelope), envelope)
                sent.append(row_id)
        finally:
            if sent:
                await anyio.to_thread.run_sync(self._mark_published, sent)
                OUTBOX_PUBLISHED.labels(self.topic).inc(len(sent))
        return len(sent)

    async def run_forever(self) -> None:
        """Start the publisher and drain the outbox until cancelled, backing off on errors
        (e.g. Kafka not reachable yet) rather than crashing the service."""
        backoff = self.poll_interval
        started = False
        try:
            while True:
                try:
                    if not started:
                        await self.publisher.start()
                        started = True
                        log.info("outbox relay connected, topic=%s", self.topic)
                    n = await self.run_once()
                    backoff = self.poll_interval
                    if n < self.batch_size:  # drained; wait for new rows
                        await asyncio.sleep(self.poll_interval)
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    log.warning("outbox relay error (%s); retrying in %.1fs", exc, backoff)
                    if started:
                        await self.publisher.stop()
                        started = False
                    await asyncio.sleep(backoff)
                    backoff = min(backoff * 2, self.max_backoff)
        finally:
            if started:
                await self.publisher.stop()
