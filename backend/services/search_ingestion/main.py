"""search-ingestion worker: Kafka consumer -> Elasticsearch upserts.

P0 skeleton: connects to Kafka and logs envelopes it receives, proving the
outbox -> Kafka -> consumer path. Indexing (idempotent upserts with ES external
versioning, DLQ) is implemented in P3.
"""

import asyncio
import json
import logging

from aiokafka import AIOKafkaConsumer

from shared.config import BaseServiceSettings
from shared.logging import configure_logging

log = logging.getLogger("search_ingestion")

TOPICS = ("property-events", "booking-events")


class Settings(BaseServiceSettings):
    service_name: str = "search-ingestion"
    consumer_group: str = "search-ingestion"


async def run(settings: Settings) -> None:
    backoff = 1.0
    while True:
        consumer = AIOKafkaConsumer(
            *TOPICS,
            bootstrap_servers=settings.kafka_bootstrap,
            group_id=settings.consumer_group,
            enable_auto_commit=False,  # commit only after the event is handled
            auto_offset_reset="earliest",
            value_deserializer=lambda v: json.loads(v),
        )
        try:
            await consumer.start()
            log.info("consuming %s", ", ".join(TOPICS))
            backoff = 1.0
            async for msg in consumer:
                env = msg.value
                log.info(
                    "received %s %s v%s",
                    env.get("event_type"),
                    env.get("aggregate_id"),
                    env.get("version"),
                )
                await consumer.commit()
        except Exception as exc:
            log.warning("consumer error (%s); reconnecting in %.0fs", exc, backoff)
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 30)
        finally:
            await consumer.stop()


def main() -> None:
    settings = Settings()
    configure_logging(settings.service_name, settings.log_level)
    asyncio.run(run(settings))


if __name__ == "__main__":
    main()
