import importlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect

from shared.db import create_sqlite_engine
from shared.migrations import upgrade_to_head

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"


def test_migrations_create_schema(tmp_path):
    path = str(tmp_path / "property.db")
    upgrade_to_head(ALEMBIC_INI, path)
    upgrade_to_head(ALEMBIC_INI, path)  # idempotent
    engine = create_sqlite_engine(path)
    assert set(inspect(engine).get_table_names()) == {
        "alembic_version",
        "outbox",
        "processed_events",
        "users",
        "listings",
        "listing_photos",
        "offerings",
        "offering_photos",
        "amenities",
        "listing_amenities",
        "categories",
        "listing_categories",
        "reviews",
        "review_eligibility",
        "wishlists",
        "wishlist_items",
    }
    engine.dispose()


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "property.db"))
    monkeypatch.setenv("OUTBOX_RELAY_ENABLED", "false")
    settings_mod = importlib.import_module("services.property.app.settings")
    settings_mod.get_settings.cache_clear()
    main = importlib.reload(importlib.import_module("services.property.app.main"))
    with TestClient(main.app) as c:
        yield c
    settings_mod.get_settings.cache_clear()


def test_healthz_and_docs(client):
    assert client.get("/api/property/healthz").json() == {"status": "ok", "service": "property"}
    assert client.get("/api/property/openapi.json").status_code == 200
