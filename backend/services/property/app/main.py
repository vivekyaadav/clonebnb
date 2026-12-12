from fastapi import Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from shared.app import create_app, database_lifespan
from shared.outbox import key_by_aggregate

from . import host_routes, uploads
from .models import Outbox
from .routes import router
from .settings import API_PREFIX, TOPIC, get_settings

settings = get_settings()

app = create_app(
    service_name=settings.service_name,
    api_prefix=API_PREFIX,
    log_level=settings.log_level,
    lifespan=database_lifespan(settings, outbox_model=Outbox, topic=TOPIC, key_fn=key_by_aggregate),
)
app.include_router(router)
app.include_router(host_routes.router)
app.include_router(uploads.router)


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
