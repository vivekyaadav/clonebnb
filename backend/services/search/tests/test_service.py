from fastapi.testclient import TestClient

from services.search.app.main import app
from services.search.app.settings import Settings, get_settings


def test_healthz():
    with TestClient(app) as c:
        assert c.get("/api/search/healthz").json() == {"status": "ok", "service": "search"}


def test_es_health_reports_unreachable():
    app.dependency_overrides[get_settings] = lambda: Settings(
        elasticsearch_url="http://127.0.0.1:1"
    )
    try:
        with TestClient(app) as c:
            assert c.get("/api/search/healthz/elasticsearch").json()["status"] == "unreachable"
    finally:
        app.dependency_overrides.clear()
