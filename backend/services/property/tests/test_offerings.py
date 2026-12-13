"""Experiences/services catalogue (additive seed + read API) and the co-host directory."""

import importlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from seed import offerings as offering_seed
from services.property.app import models as m
from shared.db import Database
from shared.migrations import upgrade_to_head

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"
P = "/api/property"


@pytest.fixture(scope="module")
def db_path(tmp_path_factory):
    from seed.property import seed_database

    path = str(tmp_path_factory.mktemp("offer") / "properties.db")
    upgrade_to_head(ALEMBIC_INI, path)
    db = Database(path)
    seed_database(db)
    with db.read() as s:
        listings_before = s.scalar(select(func.count()).select_from(m.Listing))
    offering_seed.run(db, upload=False)
    offering_seed.run(db, upload=False)  # second run is a no-op
    with db.read() as s:
        assert s.scalar(select(func.count()).select_from(m.Listing)) == listings_before
        total = s.scalar(select(func.count()).select_from(m.Offering))
        assert total == len(offering_seed.EXPERIENCES) + len(offering_seed.SERVICES)
    db.dispose()
    return path


@pytest.fixture
def client(db_path, monkeypatch):
    monkeypatch.setenv("DATABASE_PATH", db_path)
    monkeypatch.setenv("OUTBOX_RELAY_ENABLED", "false")
    settings_mod = importlib.import_module("services.property.app.settings")
    settings_mod.get_settings.cache_clear()
    main = importlib.reload(importlib.import_module("services.property.app.main"))
    with TestClient(main.app) as c:
        yield c
    settings_mod.get_settings.cache_clear()


def test_lists_by_kind_best_rated_first(client):
    for kind, rows in (
        ("experience", offering_seed.EXPERIENCES),
        ("service", offering_seed.SERVICES),
    ):
        body = client.get(f"{P}/offerings", params={"kind": kind}).json()
        assert len(body) == len(rows)
        assert {o["kind"] for o in body} == {kind}
        ratings = [o["rating_avg"] for o in body]
        assert ratings == sorted(ratings, reverse=True)
        assert all(len(o["photos"]) == 3 for o in body)


def test_filters_and_detail(client):
    body = client.get(f"{P}/offerings", params={"city": "Jaipur", "kind": "experience"}).json()
    assert body and {o["city"] for o in body} == {"Jaipur"}
    detail = client.get(f"{P}/offerings/{body[0]['id']}").json()
    assert detail["host"]["is_host"] is True and detail["description"]
    assert client.get(f"{P}/offerings", params={"kind": "boat"}).status_code == 400
    assert client.get(f"{P}/offerings/nope").status_code == 404


def test_cohost_directory(client, db_path):
    hosts = client.get(f"{P}/cohosts").json()
    assert hosts and all(h["listing_count"] >= 1 for h in hosts)
    flags = [h["is_superhost"] for h in hosts]
    assert flags == sorted(flags, reverse=True)  # superhosts first
    db = Database(db_path)
    with db.read() as s:
        published = s.scalar(
            select(func.count()).select_from(m.Listing).where(m.Listing.status == "published")
        )
    db.dispose()
    assert sum(h["listing_count"] for h in hosts) == published
    in_goa = client.get(f"{P}/cohosts", params={"city": "Goa"}).json()
    assert in_goa and all("Goa" in h["cities"] for h in in_goa)
    assert client.get(f"{P}/cohosts", params={"city": "Atlantis"}).json() == []
