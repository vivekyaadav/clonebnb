"""search-ingestion worker: Kafka (property-events, booking-events) -> Elasticsearch.

Per message:
  1. parse the envelope; garbage goes straight to `<topic>.dlq`
  2. apply it to ES (scripted upsert with version guards, see indexer.py)
       - ES down / overloaded -> back off and retry the SAME message (no commit)
       - ES rejects the event  -> 3 quick retries, then `<topic>.dlq`
  3. commit the Kafka offset

At-least-once delivery + version-guarded scripts = idempotent, ordered indexing.
The consumer group is tied to the index version: a new index (listings_v2) gets a
new group and therefore replays the topics from the beginning. If the worker finds
the index missing (for example a fresh, empty ES cluster after switching to the
`full` profile) it creates it and rewinds its group to the start, so the
index is rebuilt from the event log. Topics keep events forever for this reason.
"""

import asyncio
import json
import logging
from typing import Any

import httpx
from aiokafka import AIOKafkaConsumer, ConsumerRebalanceListener

from shared.config import BaseServiceSettings
from shared.es import ALIAS, INDEX, ensure_index
from shared.kafka import KafkaPublisher, Publisher
from shared.logging import configure_logging
from shared.metrics import EVENTS_CONSUMED, start_metrics_server

from .indexer import Indexer, TransientError

log = logging.getLogger("search_ingestion")

TOPICS = ("property-events", "booking-events")
QUICK_RETRIES = 3


class Settings(BaseServiceSettings):
    service_name: str = "search-ingestion"
    elasticsearch_url: str = "http://elasticsearch:9200"
    es_index: str = INDEX
    es_alias: str = ALIAS
    es_replicas: int = 0
    consumer_group: str = f"search-ingestion-{INDEX}"


class Ingestor:
    def __init__(self, indexer: Indexer, dlq: Publisher, *, max_backoff: float = 30.0):
        self.indexer = indexer
        self.dlq = dlq
        self.max_backoff = max_backoff

    async def process(self, topic: str, raw: bytes) -> str:
        """Handle one raw Kafka value. Returns the outcome; only returns once the
        message may be committed (transient ES errors are retried forever)."""
        try:
            envelope = json.loads(raw)
            if not isinstance(envelope, dict) or "event_id" not in envelope:
                raise ValueError("not an event envelope")
        except ValueError as exc:
            await self._dead_letter(topic, raw, f"invalid envelope: {exc}", "unknown")
            return "dlq"

        backoff, failures = 1.0, 0
        while True:
            try:
                return await self.indexer.apply(envelope)
            except TransientError as exc:
                log.warning("ES unavailable (%s); retrying in %.0fs", exc, backoff)
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, self.max_backoff)
            except Exception as exc:
                failures += 1
                if failures < QUICK_RETRIES:
                    await asyncio.sleep(0.2 * failures)
                    continue
                log.exception(
                    "dead-lettering %s %s", envelope.get("event_type"), envelope["event_id"]
                )
                await self._dead_letter(topic, raw, repr(exc), str(envelope.get("aggregate_id")))
                return "dlq"

    async def _dead_letter(self, topic: str, raw: bytes, error: str, key: str) -> None:
        value: dict[str, Any] = {
            "source_topic": topic,
            "error": error,
            "raw": raw.decode("utf-8", errors="replace"),
        }
        await self.dlq.publish(f"{topic}.dlq", key, value)


class RewindOnAssign(ConsumerRebalanceListener):
    """Seeks every partition assigned to this worker back to the beginning. Active
    only in a process that just created the index, to rebuild it from the event log.
    A repeated rewind (reconnect, rebalance) only re-applies events, which the
    version guards turn into no-ops."""

    def __init__(self, consumer: AIOKafkaConsumer, active: bool):
        self.consumer = consumer
        self.active = active

    async def on_partitions_revoked(self, revoked) -> None:
        pass

    async def on_partitions_assigned(self, assigned) -> None:
        if self.active and assigned:
            log.info("index was empty: replaying %d partitions from the start", len(assigned))
            await self.consumer.seek_to_beginning(*assigned)


async def bootstrap_index(client: httpx.AsyncClient, settings: Settings) -> bool:
    """Create index + alias, waiting for ES to come up. True if the index was new."""
    backoff = 1.0
    while True:
        try:
            return await ensure_index(
                client,
                index=settings.es_index,
                alias=settings.es_alias,
                replicas=settings.es_replicas,
            )
        except httpx.HTTPError as exc:
            log.warning("waiting for Elasticsearch (%s)", exc)
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 30)


async def run(settings: Settings) -> None:
    async with httpx.AsyncClient(base_url=settings.elasticsearch_url, timeout=10) as es:
        rewind = await bootstrap_index(es, settings)
        dlq = KafkaPublisher(settings.kafka_bootstrap)
        ingestor = Ingestor(Indexer(es, index=settings.es_alias), dlq)
        backoff = 1.0
        while True:
            consumer = AIOKafkaConsumer(
                bootstrap_servers=settings.kafka_bootstrap,
                group_id=settings.consumer_group,
                enable_auto_commit=False,  # commit only after the ES write
                auto_offset_reset="earliest",
            )
            listener = RewindOnAssign(consumer, rewind)
            consumer.subscribe(TOPICS, listener=listener)
            started = False
            try:
                await consumer.start()
                await dlq.start()
                started = True
                log.info("consuming %s as %s", ", ".join(TOPICS), settings.consumer_group)
                backoff = 1.0
                async for msg in consumer:
                    outcome = await ingestor.process(msg.topic, msg.value)
                    log.info("%s offset %s: %s", msg.topic, msg.offset, outcome)
                    await consumer.commit()
                    EVENTS_CONSUMED.labels(msg.topic, outcome).inc()
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                log.warning("consumer error (%s); reconnecting in %.0fs", exc, backoff)
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, 30)
            finally:
                await consumer.stop()
                if started:
                    await dlq.stop()


def main() -> None:
    settings = Settings()
    configure_logging(settings.service_name, settings.log_level)
    start_metrics_server(settings.metrics_port)
    asyncio.run(run(settings))


if __name__ == "__main__":
    main()
