import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from shared.app import create_app, database_lifespan
from shared.consumer import EventConsumer
from shared.outbox import key_by_aggregate

from . import cohosts, google_auth, host_routes, offerings, reviews, uploads, wishlists
from .booking_events import apply_booking_event
from .models import Outbox, ProcessedEvent
from .routes import router
from .settings import API_PREFIX, BOOKING_TOPIC, TOPIC, get_settings

settings = get_settings()
_base_lifespan = database_lifespan(
    settings, outbox_model=Outbox, topic=TOPIC, key_fn=key_by_aggregate
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """DB + outbox relay (shared), plus the booking-events consumer."""
    async with _base_lifespan(app):
        task = None
        if settings.consumer_enabled:
            consumer = EventConsumer(
                app.state.db,
                ProcessedEvent,
                apply_booking_event,
                topics=(BOOKING_TOPIC,),
                group_id=settings.consumer_group,
                bootstrap_servers=settings.kafka_bootstrap,
            )
            task = asyncio.create_task(consumer.run_forever(), name="booking-consumer")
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
app.include_router(host_routes.router)
app.include_router(uploads.router)
app.include_router(reviews.router)
app.include_router(wishlists.router)
app.include_router(google_auth.router)
app.include_router(offerings.router)
app.include_router(cohosts.router)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    """API contract (docs/api.md): validation errors are 400 with a readable `detail`."""
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(p) for p in first.get("loc", ()) if p != "body")
    msg = first.get("msg", "Invalid request")
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "detail": f"{field}: {msg}" if field else msg,
            "errors": jsonable_encoder(exc.errors()),
        },
    )
