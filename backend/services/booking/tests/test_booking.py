from datetime import timedelta

from sqlalchemy import func, select

from services.booking.app.models import (
    BookedNight,
    Booking,
    ListingCalendar,
    ListingSnapshot,
    Outbox,
    Payment,
)
from services.booking.app.pricing import pct_rounded_to_rupee, price_stay
from services.booking.app.service import complete_finished_stays

from .conftest import HOST_ID, LISTING_ID, TODAY, auth, listing_envelope

B = "/api/booking"
D = TODAY + timedelta(days=10)


def stay(days_from=10, nights=3, guests=2, **extra):
    ci = TODAY + timedelta(days=days_from)
    return {
        "listing_id": LISTING_ID,
        "check_in": ci.isoformat(),
        "check_out": (ci + timedelta(days=nights)).isoformat(),
        "guests": guests,
        **extra,
    }


def book(client, user="g1", key="key-000001", card="4242424242424242", **kw):
    return client.post(
        f"{B}/bookings",
        json=stay(**kw, idempotency_key=key, card_number=card),
        headers=auth(user, name=f"Guest {user}"),
    )


# ---------------------------------------------------------------- consumer / snapshot
def test_snapshot_upsert_ignores_stale_and_duplicate_events(db, apply_event):
    first = listing_envelope(version=1)
    assert apply_event(first) is True
    assert apply_event(first) is False  # redelivered: already processed
    assert apply_event(listing_envelope(version=3, price_per_night=700_000)) is True
    assert apply_event(listing_envelope(version=2, price_per_night=1)) is True  # processed...
    with db.read() as s:
        snap = s.get(ListingSnapshot, LISTING_ID)
        assert (snap.price_per_night, snap.source_version) == (700_000, 3)  # ...but ignored
        assert snap.photo_key == "seed/x.jpg" and snap.title == "Test villa"
        assert s.get(ListingCalendar, LISTING_ID).version == 0


def test_unknown_event_type_is_ignored(db, apply_event):
    env = listing_envelope()
    env["event_type"] = "listing.p0_smoke"
    assert apply_event(env) is True
    with db.read() as s:
        assert s.get(ListingSnapshot, LISTING_ID) is None


# ---------------------------------------------------------------- pricing / quotes
def test_pricing_rounds_to_whole_rupees():
    assert pct_rounded_to_rupee(1_000_050, 14) == 140_000  # 1400.007 -> 1400
    assert pct_rounded_to_rupee(3_750, 14) == 500  # 5.25 -> 5
    p = price_stay(500_000, 3, 100_000)
    assert (p.subtotal, p.service_fee, p.taxes) == (1_500_000, 224_000, 192_000)
    assert p.total == 1_500_000 + 100_000 + 224_000 + 192_000


def test_quote(client):
    q = client.post(f"{B}/quotes", json=stay()).json()
    assert q["nights"] == 3 and q["total"] == 2_016_000 and q["currency"] == "INR"


def test_validation_errors(client):
    cases = [
        (stay(days_from=0), "after today"),
        (stay(nights=1), "Minimum stay"),
        (stay(guests=5), "guests"),
        (stay(nights=91), "90 nights"),
        ({**stay(), "check_out": stay()["check_in"]}, "after check-in"),
    ]
    for body, msg in cases:
        r = client.post(f"{B}/quotes", json=body)
        assert r.status_code == 400 and msg in r.json()["detail"], body
    assert client.post(f"{B}/quotes", json={**stay(), "listing_id": "nope"}).status_code == 404
    r = book(client, user=HOST_ID)
    assert r.status_code == 400 and "own listing" in r.json()["detail"]
    assert client.post(f"{B}/bookings", json=stay(), headers=auth("g1")).status_code == 422


# ---------------------------------------------------------------- booking
def test_booking_freezes_price_and_writes_everything_in_one_go(client, db, apply_event):
    r = book(client)
    assert r.status_code == 201, r.text
    b = r.json()
    assert b["status"] == "confirmed" and b["total"] == 2_016_000 and b["guest_name"] == "Guest g1"
    assert b["listing"]["title"] == "Test villa"
    apply_event(listing_envelope(version=2, price_per_night=999_900))  # host raises the price
    with db.read() as s:
        assert s.get(Booking, b["id"]).nightly_rate == 500_000  # frozen
        assert s.scalar(select(func.count()).select_from(BookedNight)) == 3
        assert s.scalar(select(Payment.status).where(Payment.booking_id == b["id"])) == "succeeded"
        assert s.get(ListingCalendar, LISTING_ID).version == 1
        env = s.scalars(select(Outbox.payload)).one()
        assert (
            env["event_type"] == "booking.confirmed" and env["payload"]["listing_id"] == LISTING_ID
        )
    avail = client.get(f"{B}/listings/{LISTING_ID}/availability").json()
    assert avail["unavailable"] == [(D + timedelta(days=i)).isoformat() for i in range(3)]
    # half-open: a stay starting on the previous checkout day is fine
    assert book(client, user="g2", key="key-000002", days_from=13).status_code == 201
    r = book(client, user="g3", key="key-000003", days_from=12)
    assert r.status_code == 409 and r.json()["detail"] == "Those dates were just booked"


def test_idempotency_key_returns_same_booking(client, db):
    first = book(client)
    again = book(client)
    assert (first.status_code, again.status_code) == (201, 200)
    assert first.json()["id"] == again.json()["id"]
    assert book(client, user="someone-else").status_code == 409  # key belongs to g1
    with db.read() as s:
        assert s.scalar(select(func.count()).select_from(Booking)) == 1


def test_declined_card_writes_nothing(client, db):
    r = book(client, card="4000000000000002")
    assert r.status_code == 402 and r.json()["detail"] == "Payment declined"
    with db.read() as s:
        assert s.scalar(select(func.count()).select_from(Booking)) == 0
        assert s.scalar(select(func.count()).select_from(Outbox)) == 0


def test_cancel_frees_nights_and_allows_rebooking(client, db):
    b = book(client).json()
    assert (
        client.post(f"{B}/bookings/{b['id']}/cancel", headers=auth("intruder")).status_code == 404
    )
    r = client.post(f"{B}/bookings/{b['id']}/cancel", headers=auth("g1"))
    assert r.status_code == 200 and r.json()["status"] == "cancelled" and r.json()["cancelled_at"]
    assert client.post(f"{B}/bookings/{b['id']}/cancel", headers=auth("g1")).status_code == 400
    assert client.get(f"{B}/listings/{LISTING_ID}/availability").json()["unavailable"] == []
    assert book(client, user="g2", key="key-000002").status_code == 201
    with db.read() as s:
        assert s.get(ListingCalendar, LISTING_ID).version == 3  # book, cancel, book
        types = s.scalars(select(Outbox.event_type).order_by(Outbox.id)).all()
        assert types == ["booking.confirmed", "booking.cancelled", "booking.confirmed"]


def test_host_can_cancel_and_sees_only_own_bookings(client):
    b = book(client).json()
    host = auth(HOST_ID, name="Hannah", host=True)
    assert client.get(f"{B}/host/bookings", headers=auth("g1")).status_code == 403
    assert [x["id"] for x in client.get(f"{B}/host/bookings", headers=host).json()] == [b["id"]]
    other_host = auth("host-2", name="Other", host=True)
    assert client.get(f"{B}/host/bookings", headers=other_host).json() == []
    assert client.get(f"{B}/bookings/{b['id']}", headers=host).status_code == 200
    assert client.get(f"{B}/bookings/{b['id']}", headers=other_host).status_code == 404
    assert client.post(f"{B}/bookings/{b['id']}/cancel", headers=host).status_code == 200


def test_trips_and_completion_scheduler(client, db):
    b = book(client).json()
    trips = client.get(f"{B}/trips", headers=auth("g1")).json()
    assert [t["id"] for t in trips["upcoming"]] == [b["id"]] and trips["past"] == []
    assert client.get(f"{B}/trips").status_code == 401

    assert complete_finished_stays(db, TODAY + timedelta(days=12)) == 0  # still staying
    assert complete_finished_stays(db, TODAY + timedelta(days=13)) == 1  # checkout day
    assert complete_finished_stays(db, TODAY + timedelta(days=14)) == 0  # only once
    with db.read() as s:
        done = s.get(Booking, b["id"])
        assert (done.status, done.version) == ("completed", 2)
        assert s.scalars(select(Outbox.event_type).order_by(Outbox.id.desc())).first() == (
            "booking.completed"
        )
    trips = client.get(f"{B}/trips", headers=auth("g1")).json()
    assert trips["upcoming"] == [] and [t["id"] for t in trips["past"]] == [b["id"]]
