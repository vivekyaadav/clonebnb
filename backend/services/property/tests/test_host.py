"""Host listing management + presigned uploads + Secure cookie."""

import importlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from seed.generate import generate
from shared.db import Database
from shared.migrations import upgrade_to_head

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"
P = "/api/property"
MISSING = "missing.jpg"  # any key ending with this "does not exist" in the fake bucket


@pytest.fixture(scope="module")
def db_path(tmp_path_factory):
    from seed.property import seed_database

    path = str(tmp_path_factory.mktemp("host") / "properties.db")
    upgrade_to_head(ALEMBIC_INI, path)
    db = Database(path)
    seed_database(db)
    db.dispose()
    return path


@pytest.fixture
def app(db_path, monkeypatch):
    monkeypatch.setenv("DATABASE_PATH", db_path)
    monkeypatch.setenv("OUTBOX_RELAY_ENABLED", "false")
    monkeypatch.setenv("S3_ACCESS_KEY_ID", "GKtest")
    monkeypatch.setenv("S3_SECRET_ACCESS_KEY", "secret")
    settings_mod = importlib.import_module("services.property.app.settings")
    settings_mod.get_settings.cache_clear()
    main = importlib.reload(importlib.import_module("services.property.app.main"))
    from services.property.app.storage import get_object_checker

    main.app.dependency_overrides[get_object_checker] = lambda: (
        lambda key: not key.endswith(MISSING)
    )
    yield main.app
    main.app.dependency_overrides.clear()
    settings_mod.get_settings.cache_clear()


@pytest.fixture
def client(app):
    with TestClient(app) as c:
        yield c


def _login(client, user_id) -> dict:
    r = client.post(f"{P}/auth/demo-login", json={"user_id": user_id})
    client.cookies.clear()  # use explicit bearer headers per call instead
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def hosts(client):
    data = generate()
    return _login(client, data.hosts[0].id), _login(client, data.hosts[1].id), data.hosts[0].id


@pytest.fixture
def guest(client):
    return _login(client, generate().guests[0].id)


def body(**over):
    b = {
        "title": "Test villa by the sea",
        "description": "A lovely test villa with plenty of space for the whole family.",
        "property_type": "Villa",
        "room_type": "entire_place",
        "max_guests": 4,
        "bedrooms": 2,
        "beds": 2,
        "bathrooms": 1.5,
        "price_per_night": 500_000,
        "cleaning_fee": 50_000,
        "min_nights": 2,
        "address": "1 Test Road",
        "city": "Goa",
        "state": "Goa",
        "country": "India",
        "lat": 15.5,
        "lng": 73.8,
        "amenities": ["wifi", "pool"],
        "categories": ["beachfront"],
        "photos": [
            {"object_key": generate().listings[0].photos[0].key, "width": 960, "height": 640}
        ],
        "status": "published",
    }
    b.update(over)
    return b


def _events(db_path, listing_id):
    from services.property.app.models import Outbox

    db = Database(db_path)
    with db.read() as s:
        rows = s.scalars(
            select(Outbox).where(Outbox.aggregate_id == listing_id).order_by(Outbox.id)
        ).all()
        out = [r.payload for r in rows]
    db.dispose()
    return out


def test_create_published_and_draft(client, hosts, db_path):
    h1, _, h1_id = hosts
    r = client.post(f"{P}/host/listings", json=body(), headers=h1)
    assert r.status_code == 201, r.text
    li = r.json()
    assert li["version"] == 1 and li["status"] == "published" and li["host"]["id"] == h1_id
    assert {a["code"] for a in li["amenities"]} == {"wifi", "pool"}
    assert client.get(f"{P}/listings/{li['id']}").status_code == 200  # publicly visible

    events = _events(db_path, li["id"])
    assert [e["event_type"] for e in events] == ["listing.created"]
    state = events[0]["payload"]
    assert state["title"] == "Test villa by the sea" and state["price_per_night"] == 500_000
    assert state["amenities"] == ["pool", "wifi"] and state["photos"][0]["width"] == 960

    d = client.post(f"{P}/host/listings", json=body(status="draft", photos=[]), headers=h1)
    assert d.status_code == 201 and d.json()["status"] == "draft"
    assert client.get(f"{P}/listings/{d.json()['id']}").status_code == 404  # drafts are private
    mine = client.get(f"{P}/host/listings", headers=h1).json()
    assert {li["id"], d.json()["id"]} <= {x["id"] for x in mine}
    assert mine[0]["id"] == d.json()["id"]  # newest first


@pytest.mark.parametrize(
    "over, needle",
    [
        ({"title": "abc"}, "title"),
        ({"price_per_night": 100}, "price_per_night"),
        ({"bathrooms": 1.3}, "bathrooms"),
        ({"room_type": "castle"}, "room_type"),
        ({"amenities": ["teleporter"]}, "Unknown amenity"),
        ({"categories": ["moon"]}, "Unknown category"),
        ({"photos": []}, "at least one photo"),
        ({"photos": [{"object_key": f"uploads/x/{MISSING}", "width": 1, "height": 1}]}, "not one"),
    ],
)
def test_validation_400(client, hosts, over, needle):
    r = client.post(f"{P}/host/listings", json=body(**over), headers=hosts[0])
    assert r.status_code == 400 and needle in r.json()["detail"], r.text


def test_photo_keys_must_be_own_and_exist(client, hosts):
    h1, _, h1_id = hosts
    other = generate().hosts[1].id
    foreign = {"object_key": f"uploads/{other}/a.jpg", "width": 1, "height": 1}
    r = client.post(f"{P}/host/listings", json=body(photos=[foreign]), headers=h1)
    assert r.status_code == 400 and "not one of your uploads" in r.json()["detail"]
    missing = {"object_key": f"uploads/{h1_id}/{MISSING}", "width": 1, "height": 1}
    r = client.post(f"{P}/host/listings", json=body(photos=[missing]), headers=h1)
    assert r.status_code == 400 and "not found" in r.json()["detail"]
    own = {"object_key": f"uploads/{h1_id}/ok.jpg", "width": 800, "height": 600}
    assert client.post(f"{P}/host/listings", json=body(photos=[own]), headers=h1).status_code == 201


def test_guest_forbidden_and_anonymous_unauthorized(client, guest):
    assert client.post(f"{P}/host/listings", json=body(), headers=guest).status_code == 403
    assert client.get(f"{P}/host/listings").status_code == 401
    r = client.post(f"{P}/uploads/presign", json={"content_type": "image/jpeg"}, headers=guest)
    assert r.status_code == 403


def test_non_owner_gets_404(client, hosts):
    h1, h2, _ = hosts
    li = client.post(f"{P}/host/listings", json=body(), headers=h1).json()
    assert client.get(f"{P}/host/listings/{li['id']}", headers=h2).status_code == 404
    upd = body(version=1)
    assert client.put(f"{P}/host/listings/{li['id']}", json=upd, headers=h2).status_code == 404
    assert client.delete(f"{P}/host/listings/{li['id']}", headers=h2).status_code == 404


def test_update_bumps_version_and_stale_version_409(client, hosts, db_path):
    h1, _, _ = hosts
    li = client.post(f"{P}/host/listings", json=body(), headers=h1).json()
    new_photos = [
        {"object_key": generate().listings[1].photos[i].key, "width": 960, "height": 640}
        for i in range(3)
    ]
    upd = body(title="Renamed test villa", price_per_night=650_000, photos=new_photos, version=1)
    r = client.put(f"{P}/host/listings/{li['id']}", json=upd, headers=h1)
    assert r.status_code == 200, r.text
    assert r.json()["version"] == 2 and r.json()["title"] == "Renamed test villa"
    assert [p["object_key"] for p in r.json()["photos"]] == [p["object_key"] for p in new_photos]

    stale = client.put(f"{P}/host/listings/{li['id']}", json=upd, headers=h1)  # still version 1
    assert stale.status_code == 409 and "changed elsewhere" in stale.json()["detail"]

    events = _events(db_path, li["id"])
    assert [(e["event_type"], e["version"]) for e in events] == [
        ("listing.created", 1),
        ("listing.updated", 2),
    ]
    assert events[1]["payload"]["price_per_night"] == 650_000


def test_delete_soft_deletes(client, hosts, db_path):
    h1, _, _ = hosts
    li = client.post(f"{P}/host/listings", json=body(), headers=h1).json()
    assert client.delete(f"{P}/host/listings/{li['id']}", headers=h1).status_code == 204
    assert client.get(f"{P}/listings/{li['id']}").status_code == 404
    assert client.get(f"{P}/host/listings/{li['id']}", headers=h1).status_code == 404
    feed = client.get(f"{P}/listings", params={"limit": 50}).json()["items"]
    assert li["id"] not in {x["id"] for x in feed}
    last = _events(db_path, li["id"])[-1]
    assert last["event_type"] == "listing.deleted" and last["version"] == 2
    assert last["payload"]["deleted"] is True and last["payload"]["status"] == "archived"


def test_presign_signs_for_request_origin(app, hosts):
    h1, _, h1_id = hosts
    with TestClient(app, base_url="https://clonebnb.example") as c:
        r = c.post(f"{P}/uploads/presign", json={"content_type": "image/png"}, headers=h1)
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["object_key"].startswith(f"uploads/{h1_id}/") and out["object_key"].endswith(".png")
    url = out["upload_url"]
    assert url.startswith(f"https://clonebnb.example/clonebnb-photos/{out['object_key']}?")
    assert "X-Amz-Signature=" in url and out["headers"] == {"Content-Type": "image/png"}
    with TestClient(app) as c:
        bad = c.post(f"{P}/uploads/presign", json={"content_type": "image/gif"}, headers=h1)
    assert bad.status_code == 400


def test_cookie_secure_only_over_https(app):
    uid = generate().guests[0].id
    with TestClient(app, base_url="https://testserver") as c:
        cookie = c.post(f"{P}/auth/demo-login", json={"user_id": uid}).headers["set-cookie"]
        assert "Secure" in cookie and "HttpOnly" in cookie and "SameSite=lax" in cookie
    with TestClient(app) as c:
        cookie = c.post(f"{P}/auth/demo-login", json={"user_id": uid}).headers["set-cookie"]
        assert "Secure" not in cookie


def test_host_detail_includes_address_public_detail_does_not(client, hosts):
    h1, _, _ = hosts
    created = client.post(f"{P}/host/listings", json=body(), headers=h1).json()
    assert created["address"]
    got = client.get(f"{P}/host/listings/{created['id']}", headers=h1).json()
    assert got["address"] == created["address"]
    assert "address" not in client.get(f"{P}/listings/{created['id']}").json()
