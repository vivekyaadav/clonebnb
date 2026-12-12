"""Search service (read side). Query endpoints arrive in P3."""

from typing import Annotated

import httpx
from fastapi import Depends

from shared.app import create_app

from .settings import API_PREFIX, Settings, get_settings

settings = get_settings()
app = create_app(
    service_name=settings.service_name, api_prefix=API_PREFIX, log_level=settings.log_level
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
