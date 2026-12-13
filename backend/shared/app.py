"""FastAPI app factory: same health endpoint, docs location and logging everywhere.

Each service serves under its own prefix (/api/<service>/...), the same path the
Caddy gateway routes on, so URLs are identical inside and outside the gateway.
"""

from collections.abc import Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager

from fastapi import FastAPI

from shared.logging import configure_logging
from shared.metrics import MetricsMiddleware, start_metrics_server


def create_app(
    *,
    service_name: str,
    api_prefix: str,
    log_level: str = "INFO",
    lifespan: Callable[[FastAPI], AbstractAsyncContextManager[None]] | None = None,
    metrics_port: int = 0,
) -> FastAPI:
    configure_logging(service_name, log_level)

    @asynccontextmanager
    async def with_metrics(app: FastAPI):
        start_metrics_server(metrics_port)
        if lifespan is None:
            yield
        else:
            async with lifespan(app):
                yield

    app = FastAPI(
        title=f"clonebnb {service_name}",
        docs_url=f"{api_prefix}/docs",
        openapi_url=f"{api_prefix}/openapi.json",
        redoc_url=None,
        lifespan=with_metrics,
    )
    app.add_middleware(MetricsMiddleware)

    @app.get(f"{api_prefix}/healthz", tags=["meta"])
    def healthz() -> dict[str, str]:
        return {"status": "ok", "service": service_name}

    return app


def database_lifespan(
    settings,
    *,
    outbox_model: type | None = None,
    topic: str | None = None,
    key_fn=None,
):
    """Lifespan for a DB-owning service: opens the Database (app.state.db) and, if the
    service produces events, runs the outbox relay as a background task."""
    import asyncio
    from contextlib import asynccontextmanager, suppress

    from shared.db import Database
    from shared.kafka import KafkaPublisher
    from shared.outbox import OutboxRelay, key_by_aggregate

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        db = Database(settings.database_path)
        app.state.db = db
        relay_task = None
        if outbox_model is not None and settings.outbox_relay_enabled:
            relay = OutboxRelay(
                db,
                outbox_model,
                KafkaPublisher(settings.kafka_bootstrap),
                topic=topic,
                key_fn=key_fn or key_by_aggregate,
                poll_interval=settings.outbox_poll_interval_seconds,
            )
            relay_task = asyncio.create_task(relay.run_forever(), name="outbox-relay")
        try:
            yield
        finally:
            if relay_task is not None:
                relay_task.cancel()
                with suppress(asyncio.CancelledError):
                    await relay_task
            db.dispose()

    return lifespan
