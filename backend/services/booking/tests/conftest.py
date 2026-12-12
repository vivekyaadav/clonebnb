"""Booking-service test fixtures: a migrated file-based SQLite DB, the app with
background tasks off, a controllable 'today', and a helper that feeds listing
events through the real consumer handler."""

import importlib
from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from shared.auth import Role, issue_token
from shared.db import Database
from shared.events import EventEnvelope
from shared.migrations import upgrade_to_head

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"
TODAY = date(2026, 12, 13)
HOST_ID = "host-1"
LISTING_ID = "listing-1"


def listing_envelope(version=1, listing_id=LISTING_ID, **overrides):
    payload = {
        "listing_id": listing_id,
        "host_id": HOST_ID,
        "host_name": "Hannah Host",
        "title": "Test villa",
        "city": "Goa",
        "state": "Goa",
        "country": "India",
        "photos": [{"key": "seed/x.jpg", "width": 960, "height": 640}],
        "price_per_night": 500_000,
        "cleaning_fee": 100_000,
        "currency": "INR",
        "max_guests": 4,
        "min_nights": 2,
        "status": "published",
        "deleted": False,
        **overrides,
    }
    return EventEnvelope(
        event_type="listing.created" if version == 1 else "listing.updated",
        aggregate_id=listing_id,
        version=version,
        payload=payload,
    ).model_dump(mode="json")


@pytest.fixture
def db_path(tmp_path, monkeypatch):
    path = str(tmp_path / "bookings.db")
    upgrade_to_head(ALEMBIC_INI, path)
    for k, v in {
        "DATABASE_PATH": path,
        "OUTBOX_RELAY_ENABLED": "false",
        "CONSUMER_ENABLED": "false",
        "SCHEDULER_ENABLED": "false",
    }.items():
        monkeypatch.setenv(k, v)
    return path


@pytest.fixture
def db(db_path):
    database = Database(db_path)
    yield database
    database.dispose()


@pytest.fixture
def apply_event(db):
    from services.booking.app.listing_events import apply_property_event
    from services.booking.app.models import ProcessedEvent
    from shared.consumer import EventConsumer

    consumer = EventConsumer(
        db,
        ProcessedEvent,
        apply_property_event,
        topics=("t",),
        group_id="g",
        dlq_publisher=object(),
    )
    return consumer.handle_envelope


@pytest.fixture
def app(db_path):
    settings_mod = importlib.import_module("services.booking.app.settings")
    settings_mod.get_settings.cache_clear()
    main = importlib.reload(importlib.import_module("services.booking.app.main"))
    from services.booking.app.clock import get_today

    main.app.dependency_overrides[get_today] = lambda: TODAY
    yield main.app
    main.app.dependency_overrides.clear()
    settings_mod.get_settings.cache_clear()


@pytest.fixture
def client(app, apply_event):
    apply_event(listing_envelope())
    with TestClient(app) as c:
        yield c


def token(user_id, name="Guest", host=False):
    from services.booking.app.settings import get_settings

    roles = [Role.GUEST, Role.HOST] if host else [Role.GUEST]
    return issue_token(get_settings(), user_id=user_id, name=name, roles=roles)


def auth(user_id, name="Guest", host=False):
    return {"Authorization": f"Bearer {token(user_id, name, host)}"}
