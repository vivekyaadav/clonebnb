"""Property API against a migrated DB filled by the real seed generator
(photo upload is skipped: no Garage in unit tests)."""

import importlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from seed.generate import generate
from shared.auth import COOKIE_NAME
from shared.db import Database
from shared.migrations import upgrade_to_head

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"
P = "/api/property"


@pytest.fixture(scope="module")
def db_path(tmp_path_factory):
    from seed.property import seed_database

    path = str(tmp_path_factory.mktemp("prop") / "properties.db")
    upgrade_to_head(ALEMBIC_INI, path)
    db = Database(path)
    seed_database(db)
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


def test_listing_feed_pages_through_everything_once(client):
    seen, cursor = [], None
    while True:
        r = client.get(
            f"{P}/listings", params={"limit": 7, **({"cursor": cursor} if cursor else {})}
        )
        assert r.status_code == 200
        body = r.json()
        seen += [item["id"] for item in body["items"]]
        cursor = body["next_cursor"]
        if cursor is None:
            break
    assert len(seen) == len(set(seen)) == len(generate().listings)
    assert seen == sorted(seen, reverse=True)  # newest (UUIDv7) first


def test_category_and_city_filters(client):
    lake = client.get(f"{P}/listings", params={"category": "lakefront", "limit": 50}).json()[
        "items"
    ]
    expected = {li.id for li in generate().listings if "lakefront" in li.categories}
    assert {i["id"] for i in lake} == expected
    goa = client.get(f"{P}/listings", params={"city": "goa", "limit": 50}).json()["items"]
    assert goa and all(i["city"] == "Goa" for i in goa)


def test_listing_detail(client):
    seed = max(generate().listings, key=lambda li: len(li.reviews))
    d = client.get(f"{P}/listings/{seed.id}").json()
    assert d["title"] == seed.title
    assert [p["object_key"] for p in d["photos"]] == [p.key for p in seed.photos]
    assert {a["code"] for a in d["amenities"]} == set(seed.amenities)
    assert d["review_count"] == len(seed.reviews)
    assert d["rating_avg"] == round(sum(r.rating for r in seed.reviews) / len(seed.reviews), 2)
    assert sum(d["ratings"]["distribution"].values()) == len(seed.reviews)
    assert 1 <= d["ratings"]["cleanliness"] <= 5
    assert d["host"]["id"] == seed.host_id and d["host_listing_count"] >= 1
    assert client.get(f"{P}/listings/does-not-exist").status_code == 404


def test_reviews_paginate_newest_first(client):
    seed = max(generate().listings, key=lambda li: len(li.reviews))
    got, cursor = [], None
    while True:
        params = {"limit": 6, **({"cursor": cursor} if cursor else {})}
        body = client.get(f"{P}/listings/{seed.id}/reviews", params=params).json()
        got += body["items"]
        cursor = body["next_cursor"]
        if cursor is None:
            break
    assert [r["id"] for r in got] == [
        r.id for r in sorted(seed.reviews, key=lambda r: (r.created_at, r.id), reverse=True)
    ]


def test_demo_login_cookie_me_and_logout(client):
    users = client.get(f"{P}/auth/demo-users").json()
    host = next(u for u in users if u["is_host"])
    assert client.get(f"{P}/auth/me").status_code == 401
    assert client.get(f"{P}/auth/session").json() == {"user": None}

    r = client.post(f"{P}/auth/demo-login", json={"user_id": host["id"]})
    assert r.status_code == 200 and r.json()["user"]["id"] == host["id"]
    set_cookie = r.headers["set-cookie"]
    assert COOKIE_NAME in set_cookie and "HttpOnly" in set_cookie and "SameSite=lax" in set_cookie
    assert client.get(f"{P}/auth/me").json()["id"] == host["id"]  # cookie sent automatically
    assert client.get(f"{P}/auth/session").json()["user"]["id"] == host["id"]

    bearer = {"Authorization": f"Bearer {r.json()['access_token']}"}
    client.post(f"{P}/auth/logout")
    assert client.get(f"{P}/auth/me").status_code == 401
    assert client.get(f"{P}/auth/me", headers=bearer).status_code == 200
    assert client.post(f"{P}/auth/demo-login", json={"user_id": "nope"}).status_code == 404


def test_seed_emits_one_full_state_event_per_listing(db_path):
    from services.property.app.models import Outbox

    db = Database(db_path)
    with db.read() as s:
        rows = s.scalars(
            select(Outbox).where(Outbox.event_type == "listing.created").order_by(Outbox.id)
        ).all()
        users = s.scalars(select(Outbox).where(Outbox.event_type == "user.upserted")).all()
    db.dispose()
    assert len(rows) == len(generate().listings)
    assert len(users) == len(generate().users)  # recipient directory for notifications
    env = rows[0].payload
    assert env["event_type"] == "listing.created" and env["version"] == 1
    for key in (
        "listing_id",
        "host_id",
        "price_per_night",
        "max_guests",
        "min_nights",
        "lat",
        "amenities",
        "categories",
        "photos",
        "is_superhost",
        "status",
    ):
        assert key in env["payload"]
