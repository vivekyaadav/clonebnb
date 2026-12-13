"""Search service (read side over Elasticsearch)."""

from contextlib import asynccontextmanager
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from shared.app import create_app

from .routes import router
from .settings import API_PREFIX, Settings, get_settings

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # One pooled client for the app's lifetime (keep-alive connections to ES).
    async with httpx.AsyncClient(base_url=get_settings().elasticsearch_url, timeout=10) as es:
        app.state.es = es
        yield


app = create_app(
    service_name=settings.service_name,
    api_prefix=API_PREFIX,
    log_level=settings.log_level,
    lifespan=lifespan,
    metrics_port=settings.metrics_port,
)
app.include_router(router, prefix=API_PREFIX, tags=["search"])


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    """API contract (docs/api.md): bad parameters are 400 with a readable `detail`."""
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(p) for p in first.get("loc", ()) if p != "query")
    msg = first.get("msg", "Invalid request")
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={"detail": f"{field}: {msg}" if field else msg},
    )


@app.get(f"{API_PREFIX}/healthz/elasticsearch", tags=["meta"])
async def elasticsearch_health(s: Annotated[Settings, Depends(get_settings)]) -> dict:
    """Reports ES cluster health; kept separate from /healthz so the service stays
    'up' (and can return a friendly error) while ES is still starting."""
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            r = await client.get(f"{s.elasticsearch_url}/_cluster/health")
            r.raise_for_status()
            body = r.json()
        return {"status": body["status"], "nodes": body["number_of_nodes"]}
    except httpx.HTTPError as exc:
        return {"status": "unreachable", "error": str(exc)}
