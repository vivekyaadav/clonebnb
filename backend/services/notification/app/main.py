import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI

from shared.app import create_app, database_lifespan
from shared.consumer import EventConsumer

from .handlers import EventHandler
from .mailer import Mailer
from .models import ProcessedEvent
from .pubsub import Broker
from .routes import router
from .settings import API_PREFIX, TOPICS, get_settings

settings = get_settings()
_base_lifespan = database_lifespan(settings)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """DB (shared) + the SSE broker + the events consumer that creates notifications."""
    async with _base_lifespan(app):
        broker = Broker()
        broker.bind(asyncio.get_running_loop())
        app.state.broker = broker
        task = None
        if settings.consumer_enabled:
            handler = EventHandler(
                broker, Mailer(settings.smtp_host, settings.smtp_port, settings.mail_from)
            )
            consumer = EventConsumer(
                app.state.db,
                ProcessedEvent,
                handler,
                topics=TOPICS,
                group_id=settings.consumer_group,
                bootstrap_servers=settings.kafka_bootstrap,
            )
            task = asyncio.create_task(consumer.run_forever(), name="events-consumer")
        try:
            yield
        finally:
            if task is not None:
                task.cancel()
                with suppress(asyncio.CancelledError):
                    await task


app = create_app(
    service_name=settings.service_name,
    api_prefix=API_PREFIX,
    log_level=settings.log_level,
    lifespan=lifespan,
    metrics_port=settings.metrics_port,
)
app.include_router(router)
