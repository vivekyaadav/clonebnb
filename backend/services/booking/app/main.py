import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from shared.app import create_app, database_lifespan
from shared.consumer import EventConsumer
from shared.outbox import key_by_listing

from .clock import today_ist
from .listing_events import apply_property_event
from .models import Outbox, ProcessedEvent
from .routes import router
from .scheduler import run_scheduler
from .service import BookingError
from .settings import API_PREFIX, PROPERTY_TOPIC, TOPIC, get_settings

settings = get_settings()
_base_lifespan = database_lifespan(
    settings, outbox_model=Outbox, topic=TOPIC, key_fn=key_by_listing
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """DB + outbox relay (shared), plus the property-events consumer and the
    completed-stay scheduler as background tasks."""
    async with _base_lifespan(app):
        tasks = []
        if settings.consumer_enabled:
            consumer = EventConsumer(
                app.state.db,
                ProcessedEvent,
                apply_property_event,
                topics=(PROPERTY_TOPIC,),
                group_id=settings.consumer_group,
                bootstrap_servers=settings.kafka_bootstrap,
            )
            tasks.append(asyncio.create_task(consumer.run_forever(), name="property-consumer"))
        if settings.scheduler_enabled:
            tasks.append(
                asyncio.create_task(
                    run_scheduler(app.state.db, settings.scheduler_interval_seconds, today_ist),
                    name="completion-scheduler",
                )
            )
        try:
            yield
        finally:
            for t in tasks:
                t.cancel()
            for t in tasks:
                with suppress(asyncio.CancelledError):
                    await t


app = create_app(
    service_name=settings.service_name,
    api_prefix=API_PREFIX,
    log_level=settings.log_level,
    lifespan=lifespan,
    metrics_port=settings.metrics_port,
)
app.include_router(router)


@app.exception_handler(BookingError)
async def booking_error(_: Request, exc: BookingError) -> JSONResponse:
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)
