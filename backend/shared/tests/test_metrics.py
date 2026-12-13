"""Request metrics are labelled by route template, never by raw path (bounded cardinality)."""

from fastapi.testclient import TestClient
from prometheus_client import REGISTRY

from shared.app import create_app


def _count(route: str, status: str) -> float:
    value = REGISTRY.get_sample_value(
        "clonebnb_http_requests_total", {"method": "GET", "route": route, "status": status}
    )
    return value or 0.0


def test_requests_are_counted_per_route_template():
    app = create_app(service_name="t", api_prefix="/api/t")

    @app.get("/api/t/items/{item_id}")
    def item(item_id: str) -> dict:
        return {"id": item_id}

    before = _count("/api/t/items/{item_id}", "200")
    with TestClient(app) as client:
        for i in range(3):
            assert client.get(f"/api/t/items/{i}").status_code == 200
        client.get("/api/t/healthz")  # not counted
        client.get("/nope/123")
    assert _count("/api/t/items/{item_id}", "200") == before + 3
    assert _count("/api/t/healthz", "200") == 0
    assert _count("unmatched", "404") >= 1
    assert (
        REGISTRY.get_sample_value(
            "clonebnb_http_request_duration_seconds_count",
            {"method": "GET", "route": "/api/t/items/{item_id}"},
        )
        >= 3
    )
