"""Reviews (eligibility from booking.completed, rating + superhost aggregation,
events) and wishlists (CRUD + owner-only access)."""

import importlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from shared.db import Database
from shared.events import EventEnvelope
from shared.migrations import upgrade_to_head

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"
P = "/api/property"
SCORES = dict(rating=5, cleanliness=5, accuracy=5, check_in=5, communication=5, location=5, value=5)


@pytest.fixture(scope="module")
def db_path(tmp_path_factory):
    from seed.property import seed_database

    path = str(tmp_path_factory.mktemp("reviews") / "properties.db")
    upgrade_to_head(ALEMBIC_INI, path)
    db = Database(path)
    seed_database(db)
    db.dispose()
    return path


@pytest.fixture
def client(db_path, monkeypatch):
    monkeypatch.setenv("DATABASE_PATH", db_path)
    monkeypatch.setenv("OUTBOX_RELAY_ENABLED", "false")
    monkeypatch.setenv("CONSUMER_ENABLED", "false")
    settings_mod = importlib.import_module("services.property.app.settings")
    settings_mod.get_settings.cache_clear()
    main = importlib.reload(importlib.import_module("services.property.app.main"))
    with TestClient(main.app) as c:
        yield c
    settings_mod.get_settings.cache_clear()


def _auth(client, user_id) -> dict:
    r = client.post(f"{P}/auth/demo-login", json={"user_id": user_id})
    client.cookies.clear()
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _completed(db_path, booking_id, listing_id, guest_id, check_out="2026-12-05"):
    """Feed a booking.completed envelope through the real consumer handler."""
    from services.property.app.booking_events import apply_booking_event

    env = EventEnvelope(
        event_type="booking.completed",
        aggregate_id=booking_id,
        version=2,
        payload={
            "booking_id": booking_id,
            "listing_id": listing_id,
            "guest_id": guest_id,
            "host_id": "x",
            "check_in": "2026-12-02",
            "check_out": check_out,
            "guests": 2,
            "status": "completed",
        },
    ).model_dump(mode="json")
    db = Database(db_path)
    with db.write() as s:
        apply_booking_event(s, env)
        apply_booking_event(s, env)  # idempotent within the handler too
    db.dispose()


def _outbox(db_path, after_id=0):
    from services.property.app.models import Outbox

    db = Database(db_path)
    with db.read() as s:
        rows = s.scalars(select(Outbox).where(Outbox.id > after_id).order_by(Outbox.id)).all()
    db.dispose()
    return rows


def _last_outbox_id(db_path):
    rows = _outbox(db_path)
    return rows[-1].id if rows else 0


@pytest.fixture
def people(client):
    users = client.get(f"{P}/auth/demo-users").json()
    guests = [u for u in users if not u["is_host"]]
    return guests


def _a_listing(client, superhost: bool | None = None):
    items = client.get(f"{P}/listings?limit=50").json()["items"]
    for li in items:
        if superhost is None or li["is_superhost"] == superhost:
            return client.get(f"{P}/listings/{li['id']}").json()
    raise AssertionError("no listing")


def test_review_flow_eligibility_aggregates_and_events(client, db_path, people):
    guest = people[0]
    h = _auth(client, guest["id"])
    listing = _a_listing(client)
    assert client.get(f"{P}/reviews/pending", headers=h).json() == []

    _completed(db_path, "bk-review-1", listing["id"], guest["id"])
    pending = client.get(f"{P}/reviews/pending", headers=h).json()
    assert [p["booking_id"] for p in pending] == ["bk-review-1"]
    assert pending[0]["listing_title"] == listing["title"] and pending[0]["photo_key"]

    # someone else can't review this stay
    other = _auth(client, people[1]["id"])
    body = {"booking_id": "bk-review-1", **SCORES, "body": "Lovely place, would stay again."}
    assert client.post(f"{P}/reviews", json=body, headers=other).status_code == 403
    assert (
        client.post(f"{P}/reviews", json={**body, "booking_id": "nope"}, headers=h).status_code
        == 403
    )
    assert client.post(f"{P}/reviews", json={**body, "rating": 6}, headers=h).status_code == 400
    assert client.post(f"{P}/reviews", json={**body, "body": "short"}, headers=h).status_code == 400

    mark = _last_outbox_id(db_path)
    r = client.post(f"{P}/reviews", json=body, headers=h)
    assert r.status_code == 201, r.text
    assert r.json()["author"]["id"] == guest["id"] and r.json()["rating"] == 5
    assert client.post(f"{P}/reviews", json=body, headers=h).status_code == 409
    assert client.get(f"{P}/reviews/pending", headers=h).json() == []

    after = client.get(f"{P}/listings/{listing['id']}").json()
    assert after["review_count"] == listing["review_count"] + 1
    events = _outbox(db_path, mark)
    types = [e.event_type for e in events]
    assert types.count("review.created") == 1 and "listing.updated" in types
    upd = next(
        e for e in events if e.event_type == "listing.updated" and e.aggregate_id == listing["id"]
    )
    assert upd.payload["payload"]["review_count"] == after["review_count"]
    rc = next(e for e in events if e.event_type == "review.created").payload["payload"]
    assert rc["host_id"] == listing["host"]["id"] and rc["author_name"] == guest["name"]


def test_superhost_badge_flips_and_updates_all_host_listings(client, db_path, people):
    from services.property.app import models as m

    # a non-superhost listing; push its host over the bar with many 5-star reviews
    listing = _a_listing(client, superhost=False)
    host_id = listing["host"]["id"]
    db = Database(db_path)
    with db.read() as s:
        host_listings = s.scalars(
            select(m.Listing.id).where(m.Listing.host_id == host_id, m.Listing.deleted_at.is_(None))
        ).all()
    db.dispose()
    flipped = False
    for i in range(80):
        guest = people[i % len(people)]
        bid = f"bk-super-{i}"
        _completed(db_path, bid, listing["id"], guest["id"])
        mark = _last_outbox_id(db_path)
        h = _auth(client, guest["id"])
        body = {"booking_id": bid, **SCORES, "body": "Perfect stay, spotless and friendly."}
        assert client.post(f"{P}/reviews", json=body, headers=h).status_code == 201
        events = _outbox(db_path, mark)
        if any(e.event_type == "user.upserted" for e in events):
            flipped = True
            updated = {e.aggregate_id for e in events if e.event_type == "listing.updated"}
            assert updated == set(host_listings)
            user_ev = next(e for e in events if e.event_type == "user.upserted")
            assert user_ev.payload["payload"]["is_superhost"] is True
            break
    assert flipped
    assert client.get(f"{P}/listings/{listing['id']}").json()["host"]["is_superhost"] is True


def test_seed_emits_user_events_and_backfill_is_idempotent(db_path):
    from seed.property import backfill_user_events

    users_events = [e for e in _outbox(db_path) if e.event_type == "user.upserted"]
    seeded = [e for e in users_events if e.payload["version"] == 1]
    assert len(seeded) >= 40
    db = Database(db_path)
    assert backfill_user_events(db) == 0
    db.dispose()
    p = seeded[0].payload["payload"]
    assert {"user_id", "name", "email", "is_host", "is_superhost"} <= p.keys()


def test_wishlists_crud_and_owner_only(client, people):
    a = _auth(client, people[2]["id"])
    b = _auth(client, people[3]["id"])
    l1, l2 = [li["id"] for li in client.get(f"{P}/listings?limit=2").json()["items"]]

    r = client.post(f"{P}/wishlists", json={"name": "Goa trip", "listing_id": l1}, headers=a)
    assert r.status_code == 201, r.text
    wl = r.json()
    assert wl["count"] == 1 and wl["listing_ids"] == [l1] and wl["cover_photo_key"]
    wid = wl["id"]

    assert client.put(f"{P}/wishlists/{wid}/items/{l2}", headers=a).status_code == 204
    assert client.put(f"{P}/wishlists/{wid}/items/{l2}", headers=a).status_code == 204  # idempotent
    assert client.put(f"{P}/wishlists/{wid}/items/missing", headers=a).status_code == 404
    lists = client.get(f"{P}/wishlists", headers=a).json()
    assert lists[0]["count"] == 2 and lists[0]["listing_ids"][0] == l2  # newest first
    detail = client.get(f"{P}/wishlists/{wid}", headers=a).json()
    assert [li["id"] for li in detail["listings"]] == [l2, l1]

    # another user sees nothing and can't touch it
    assert client.get(f"{P}/wishlists", headers=b).json() == []
    assert client.get(f"{P}/wishlists/{wid}", headers=b).status_code == 404
    assert client.put(f"{P}/wishlists/{wid}/items/{l1}", headers=b).status_code == 404
    assert client.patch(f"{P}/wishlists/{wid}", json={"name": "x"}, headers=b).status_code == 404
    assert client.delete(f"{P}/wishlists/{wid}", headers=b).status_code == 404
    assert client.get(f"{P}/wishlists", headers={}).status_code == 401

    assert client.patch(f"{P}/wishlists/{wid}", json={"name": ""}, headers=a).status_code == 400
    assert (
        client.patch(f"{P}/wishlists/{wid}", json={"name": "x" * 51}, headers=a).status_code == 400
    )
    assert (
        client.patch(f"{P}/wishlists/{wid}", json={"name": "Beach"}, headers=a).json()["name"]
        == "Beach"
    )
    assert client.delete(f"{P}/wishlists/{wid}/items/{l1}", headers=a).status_code == 204
    assert client.get(f"{P}/wishlists/{wid}", headers=a).json()["listings"][0]["id"] == l2
    assert client.delete(f"{P}/wishlists/{wid}", headers=a).status_code == 204
    assert client.get(f"{P}/wishlists", headers=a).json() == []
