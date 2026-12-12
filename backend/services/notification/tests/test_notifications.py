"""Events -> notifications (+ emails after commit), recipients directory,
list/read API and the SSE stream."""

import asyncio
import importlib
from datetime import date
from pathlib import Path
from unittest import mock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from shared.auth import Role, issue_token
from shared.consumer import EventConsumer
from shared.db import Database
from shared.events import EventEnvelope
from shared.migrations import upgrade_to_head

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"
N = "/api/notifications"
GUEST, HOST = "guest-1", "host-1"


def envelope(event_type, payload, version=1, aggregate_id="agg-1"):
    return EventEnvelope(
        event_type=event_type, aggregate_id=aggregate_id, version=version, payload=payload
    ).model_dump(mode="json")


def booking(event_type, booking_id="bk-1", **over):
    return envelope(
        event_type,
        {
            "booking_id": booking_id,
            "listing_id": "li-1",
            "guest_id": GUEST,
            "host_id": HOST,
            "check_in": "2027-01-18",
            "check_out": "2027-01-20",
            "guests": 2,
            "status": "confirmed",
            "total": 1_000_000,
            "currency": "INR",
            "listing_title": "Sea-view villa",
            "guest_name": "Gita Guest",
            "host_name": "Hari Host",
            **over,
        },
        aggregate_id=booking_id,
    )


def user_event(user_id, name, email, version=1):
    return envelope(
        "user.upserted",
        {"user_id": user_id, "name": name, "email": email, "is_host": False, "is_superhost": False},
        version=version,
        aggregate_id=user_id,
    )


class FakeMailer:
    def __init__(self):
        self.sent = []

    def send(self, to_name, to_email, subject, body):
        self.sent.append((to_email, subject))
        return True


class FakeBroker:
    def __init__(self):
        self.published = []

    def publish_threadsafe(self, user_id, data):
        self.published.append((user_id, data))


@pytest.fixture
def db(tmp_path):
    path = str(tmp_path / "notifications.db")
    upgrade_to_head(ALEMBIC_INI, path)
    d = Database(path)
    yield d
    d.dispose()


@pytest.fixture
def consumer(db):
    from services.notification.app.handlers import EventHandler
    from services.notification.app.models import ProcessedEvent

    mailer, broker = FakeMailer(), FakeBroker()
    c = EventConsumer(
        db,
        ProcessedEvent,
        EventHandler(broker, mailer),
        topics=("x",),
        group_id="t",
        dlq_publisher=mock.AsyncMock(),
    )
    c.mailer, c.broker = mailer, broker
    return c


def _notes(db, user_id):
    from services.notification.app.models import Notification

    with db.read() as s:
        return s.scalars(
            select(Notification).where(Notification.user_id == user_id).order_by(Notification.id)
        ).all()


def test_format_stay():
    from services.notification.app.handlers import format_stay

    assert format_stay(date(2027, 1, 18), date(2027, 1, 20)) == "18–20 Jan 2027"
    assert format_stay(date(2027, 1, 30), date(2027, 2, 2)) == "30 Jan – 2 Feb 2027"
    assert format_stay(date(2026, 12, 30), date(2027, 1, 2)) == "30 Dec 2026 – 2 Jan 2027"


def test_booking_confirmed_notifies_both_and_mails_after_commit(db, consumer):
    consumer.handle_envelope(user_event(GUEST, "Gita Guest", "gita@example.com"))
    consumer.handle_envelope(user_event(HOST, "Hari Host", "hari@example.com"))
    env = booking("booking.confirmed")
    assert consumer.handle_envelope(env) is True
    assert consumer.handle_envelope(env) is False  # duplicate delivery ignored

    (g,) = _notes(db, GUEST)
    (h,) = _notes(db, HOST)
    assert g.title == "Reservation confirmed" and g.link == "/trips/bk-1"
    assert "Sea-view villa" in g.body and "18–20 Jan 2027" in g.body and "2 guests" in g.body
    assert h.title == "New reservation" and "Gita Guest booked" in h.body
    assert h.link == "/host?tab=reservations"
    assert sorted(u for u, _ in consumer.broker.published) == [GUEST, HOST]
    assert sorted(e for e, _ in consumer.mailer.sent) == ["gita@example.com", "hari@example.com"]


def test_unknown_recipient_skips_mail_and_rollback_sends_nothing(db, consumer):
    from services.notification.app import handlers

    consumer.handle_envelope(booking("booking.cancelled", booking_id="bk-2"))
    assert len(_notes(db, GUEST)) == 1 and consumer.mailer.sent == []

    # a failing transaction must not push or mail anything
    consumer.handle_envelope(user_event(GUEST, "Gita Guest", "gita@example.com"))
    before = len(consumer.broker.published)
    with mock.patch.object(handlers, "notification_json", side_effect=RuntimeError("boom")):
        with pytest.raises(RuntimeError):
            consumer.handle_envelope(booking("booking.confirmed", booking_id="bk-3"))
    assert len(consumer.broker.published) == before and consumer.mailer.sent == []


def test_completed_and_review_created(db, consumer):
    consumer.handle_envelope(booking("booking.completed", booking_id="bk-4"))
    (g,) = _notes(db, GUEST)
    assert g.type == "review_reminder" and g.link == "/trips?tab=past"
    assert _notes(db, HOST) == []
    consumer.handle_envelope(
        envelope(
            "review.created",
            {
                "review_id": "r1",
                "listing_id": "li-1",
                "listing_title": "Sea-view villa",
                "host_id": HOST,
                "author_id": GUEST,
                "author_name": "Gita Guest",
                "rating": 5,
            },
        )
    )
    (h,) = _notes(db, HOST)
    assert h.title == "New review" and "5★" in h.body and h.link == "/rooms/li-1"
    # unrelated events are consumed without notifications
    consumer.handle_envelope(envelope("listing.updated", {"listing_id": "li-1"}))
    assert len(_notes(db, HOST)) == 1


def test_recipient_upsert_keeps_newest(db, consumer):
    from services.notification.app.models import Recipient

    consumer.handle_envelope(user_event(GUEST, "Old", "old@example.com", version=5))
    consumer.handle_envelope(user_event(GUEST, "Older", "older@example.com", version=3))
    consumer.handle_envelope(user_event(GUEST, "New", "new@example.com", version=9))
    with db.read() as s:
        r = s.get(Recipient, GUEST)
        assert (r.name, r.email, r.updated_version) == ("New", "new@example.com", 9)
        assert s.scalar(select(func.count()).select_from(Recipient)) == 1


def test_mailer_uses_smtp():
    from services.notification.app.mailer import Mailer

    with mock.patch("smtplib.SMTP") as smtp:
        assert Mailer("mailpit", 1025, "x <x@x>").send("A", "a@b.c", "Hi", "Body") is True
        smtp.assert_called_once_with("mailpit", 1025, timeout=5)
        msg = smtp.return_value.__enter__.return_value.send_message.call_args.args[0]
        assert msg["To"] == "A <a@b.c>" and msg["Subject"] == "Hi"
    assert Mailer("", 1025, "x").send("A", "a@b.c", "Hi", "Body") is False
    with mock.patch("smtplib.SMTP", side_effect=OSError("down")):
        assert Mailer("mailpit", 1025, "x").send("A", "a@b.c", "Hi", "Body") is False


async def test_broker_threadsafe_and_sse_generator():
    from services.notification.app.pubsub import Broker
    from services.notification.app.routes import sse_events

    broker = Broker()
    broker.bind(asyncio.get_running_loop())
    gen = sse_events(broker, GUEST, None, ping_seconds=0.05)
    assert await gen.__anext__() == "retry: 5000\n\n"
    assert await gen.__anext__() == ": ping\n\n"  # idle keep-alive
    # publish from another thread, as the consumer does
    await asyncio.to_thread(broker.publish_threadsafe, GUEST, {"id": "n1", "title": "Hi"})
    await asyncio.to_thread(broker.publish_threadsafe, "someone-else", {"id": "n2"})
    msg = await gen.__anext__()
    assert msg == 'event: notification\ndata: {"id": "n1", "title": "Hi"}\n\n'
    await gen.aclose()
    assert broker._subs == {}  # unsubscribed on close


@pytest.fixture
def client(db, monkeypatch):
    monkeypatch.setenv("DATABASE_PATH", str(db.engine.url.database))
    monkeypatch.setenv("OUTBOX_RELAY_ENABLED", "false")
    monkeypatch.setenv("CONSUMER_ENABLED", "false")
    settings_mod = importlib.import_module("services.notification.app.settings")
    settings_mod.get_settings.cache_clear()
    main = importlib.reload(importlib.import_module("services.notification.app.main"))
    with TestClient(main.app) as c:
        yield c
    settings_mod.get_settings.cache_clear()


def _auth(user_id):
    from services.notification.app.settings import get_settings

    token = issue_token(get_settings(), user_id=user_id, name="X", roles=[Role.GUEST])
    return {"Authorization": f"Bearer {token}"}


def test_list_and_read_endpoints(client, db, consumer):
    for i in range(5):
        consumer.handle_envelope(booking("booking.confirmed", booking_id=f"bk-l{i}"))
    h = _auth(GUEST)
    assert client.get(N).status_code == 401
    page = client.get(f"{N}?limit=3", headers=h).json()
    assert len(page["items"]) == 3 and page["unread_count"] == 5 and page["next_cursor"]
    rest = client.get(f"{N}?limit=3&cursor={page['next_cursor']}", headers=h).json()
    assert len(rest["items"]) == 2 and rest["next_cursor"] is None
    newest = page["items"][0]
    assert newest["link"] == "/trips/bk-l4"  # newest first

    # someone else's notification is a 404
    assert client.post(f"{N}/{newest['id']}/read", headers=_auth(HOST)).status_code == 404
    assert client.post(f"{N}/{newest['id']}/read", headers=h).status_code == 204
    assert client.get(N, headers=h).json()["unread_count"] == 4
    assert client.post(f"{N}/read-all", headers=h).status_code == 204
    assert client.get(N, headers=h).json()["unread_count"] == 0
    assert client.get(N, headers=_auth(HOST)).json()["unread_count"] == 5


def test_stream_requires_auth(client):
    assert client.get(f"{N}/stream").status_code == 401
