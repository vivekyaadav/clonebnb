"""Google sign-in: the redirect to Google, and the callback against a mocked token endpoint."""

import importlib
import time
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import httpx
import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from shared.auth import COOKIE_NAME
from shared.db import Database
from shared.migrations import upgrade_to_head

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"
P = "/api/property"
CLIENT_ID = "test-client.apps.googleusercontent.com"
GOOGLE_TEST_KEY = "test-only-google-signing-key-0123456789"  # our code never checks it


@pytest.fixture
def env(tmp_path, monkeypatch):
    from seed.property import seed_database

    path = str(tmp_path / "properties.db")
    upgrade_to_head(ALEMBIC_INI, path)
    db = Database(path)
    seed_database(db)
    db.dispose()
    monkeypatch.setenv("DATABASE_PATH", path)
    monkeypatch.setenv("OUTBOX_RELAY_ENABLED", "false")
    monkeypatch.setenv("CONSUMER_ENABLED", "false")
    monkeypatch.setenv("GOOGLE_CLIENT_ID", CLIENT_ID)
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "test-secret")
    settings_mod = importlib.import_module("services.property.app.settings")
    settings_mod.get_settings.cache_clear()
    main = importlib.reload(importlib.import_module("services.property.app.main"))
    google = importlib.import_module("services.property.app.google_auth")
    state = {"claims": {}, "token_requests": []}

    def token_endpoint(request: httpx.Request) -> httpx.Response:
        state["token_requests"].append(parse_qs(request.content.decode()))
        id_token = jwt.encode(state["claims"], GOOGLE_TEST_KEY, algorithm="HS256")
        return httpx.Response(200, json={"id_token": id_token, "access_token": "x"})

    main.app.dependency_overrides[google.get_google_transport] = lambda: httpx.MockTransport(
        token_endpoint
    )
    with TestClient(main.app, follow_redirects=False) as c:
        yield c, state, path
    main.app.dependency_overrides.clear()
    settings_mod.get_settings.cache_clear()


def _start(client, next_url="/rooms/abc"):
    r = client.get(f"{P}/auth/google/start", params={"next": next_url})
    assert r.status_code == 302
    q = parse_qs(urlparse(r.headers["location"]).query)
    return {k: v[0] for k, v in q.items()}


def _claims(expected_nonce, **over):
    base = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "google-123",
        "email": "New.Person@example.com",
        "email_verified": True,
        "name": "New Person",
        "nonce": expected_nonce,
        "exp": int(time.time()) + 300,
    }
    return {**base, **over}


def test_providers_reports_google_enabled(env):
    client, _, _ = env
    assert client.get(f"{P}/auth/providers").json() == {"google": True, "demo": True}


def test_start_redirects_to_google_with_pkce_state_and_nonce(env):
    client, _, _ = env
    q = _start(client)
    assert q["client_id"] == CLIENT_ID
    assert q["redirect_uri"] == f"http://testserver{P}/auth/google/callback"
    assert q["scope"] == "openid email profile"
    assert q["code_challenge_method"] == "S256" and q["code_challenge"]
    assert q["state"] and q["nonce"]


def test_callback_creates_guest_and_starts_session(env):
    client, state, path = env
    q = _start(client)
    state["claims"] = _claims(q["nonce"])
    r = client.get(f"{P}/auth/google/callback", params={"code": "c0de", "state": q["state"]})
    assert r.status_code == 302 and r.headers["location"] == "/rooms/abc"
    assert COOKIE_NAME in r.cookies
    sent = state["token_requests"][0]
    assert sent["code"] == ["c0de"] and sent["code_verifier"][0]  # PKCE verifier sent

    me = client.get(f"{P}/auth/me").json()
    assert me["name"] == "New Person" and me["is_host"] is False

    from services.property.app import models as m

    db = Database(path)
    with db.read() as s:
        user = s.scalar(select(m.User).where(m.User.google_sub == "google-123"))
        assert user.email == "new.person@example.com"
        events = s.scalars(select(m.Outbox).where(m.Outbox.aggregate_id == user.id)).all()
        assert [e.event_type for e in events] == ["user.upserted"]
    db.dispose()
    # A Google account is never offered (or accepted) by the demo login.
    assert all(u["id"] != me["id"] for u in client.get(f"{P}/auth/demo-users").json())
    assert client.post(f"{P}/auth/demo-login", json={"user_id": me["id"]}).status_code == 404


def test_second_login_reuses_the_account(env):
    client, state, _ = env
    ids = []
    for _ in range(2):
        q = _start(client)
        state["claims"] = _claims(q["nonce"])
        client.get(f"{P}/auth/google/callback", params={"code": "c", "state": q["state"]})
        ids.append(client.get(f"{P}/auth/me").json()["id"])
    assert ids[0] == ids[1]


@pytest.mark.parametrize(
    "override",
    [
        {"aud": "someone-else"},
        {"iss": "https://evil.example"},
        {"email_verified": False},
        {"exp": int(time.time()) - 10},
        {"nonce": "replayed"},
    ],
)
def test_bad_id_token_is_rejected(env, override):
    client, state, _ = env
    q = _start(client)
    state["claims"] = _claims(q["nonce"], **override)
    r = client.get(f"{P}/auth/google/callback", params={"code": "c", "state": q["state"]})
    assert r.headers["location"] == "/?login_error=google"
    assert COOKIE_NAME not in r.cookies


def test_state_mismatch_and_missing_flow_cookie_are_rejected(env):
    client, state, _ = env
    q = _start(client)
    state["claims"] = _claims(q["nonce"])
    r = client.get(f"{P}/auth/google/callback", params={"code": "c", "state": "forged"})
    assert r.headers["location"] == "/?login_error=google"
    client.cookies.clear()
    r = client.get(f"{P}/auth/google/callback", params={"code": "c", "state": q["state"]})
    assert r.headers["location"] == "/?login_error=google"
    assert state["token_requests"] == []  # never talked to Google


def test_next_must_be_a_local_path(env):
    client, state, _ = env
    q = _start(client, next_url="//evil.example/steal")
    state["claims"] = _claims(q["nonce"])
    r = client.get(f"{P}/auth/google/callback", params={"code": "c", "state": q["state"]})
    assert r.headers["location"] == "/"
