import importlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect

from shared.db import create_sqlite_engine
from shared.migrations import upgrade_to_head

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"


def test_migrations_create_schema(tmp_path):
    path = str(tmp_path / "notification.db")
    upgrade_to_head(ALEMBIC_INI, path)
    upgrade_to_head(ALEMBIC_INI, path)  # idempotent
    engine = create_sqlite_engine(path)
    assert set(inspect(engine).get_table_names()) == {
        "alembic_version",
        "processed_events",
        "notifications",
        "recipients",
    }
    engine.dispose()


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "notification.db"))
    monkeypatch.setenv("OUTBOX_RELAY_ENABLED", "false")
    monkeypatch.setenv("CONSUMER_ENABLED", "false")
    settings_mod = importlib.import_module("services.notification.app.settings")
    settings_mod.get_settings.cache_clear()
    main = importlib.reload(importlib.import_module("services.notification.app.main"))
    with TestClient(main.app) as c:
        yield c
    settings_mod.get_settings.cache_clear()


def test_healthz_and_docs(client):
    assert client.get("/api/notifications/healthz").json() == {
        "status": "ok",
        "service": "notification",
    }
    assert client.get("/api/notifications/openapi.json").status_code == 200
