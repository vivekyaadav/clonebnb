"""The booking seed against a migrated bookings.db whose snapshots come from the
real property seed's events (applied through the real consumer handler)."""

from pathlib import Path

from sqlalchemy import func, select

from seed.generate import generate, generate_extra
from shared.db import Database
from shared.events import EventEnvelope
from shared.migrations import upgrade_to_head

BOOKING_INI = Path(__file__).resolve().parents[1] / "services/booking/alembic.ini"


def test_booking_seed(tmp_path):
    from seed import booking as booking_seed
    from services.booking.app.models import BookedNight, Booking, Outbox

    path = str(tmp_path / "bookings.db")
    upgrade_to_head(BOOKING_INI, path)
    db = Database(path)
    data = generate()
    _apply_created(db, data.listings)
    booking_seed.run(db)
    booking_seed.run(db)  # idempotent
    reviews = [r for li in data.listings for r in li.reviews]
    with db.read() as s:
        past = s.scalars(select(Booking).where(Booking.status == "completed")).all()
        assert {b.id for b in past} == {r.booking_id for r in reviews}
        upcoming = s.scalar(
            select(func.count()).select_from(Booking).where(Booking.status == "confirmed")
        )
        assert 25 <= upcoming <= 30
        assert s.scalar(select(func.count()).select_from(Outbox)) == upcoming  # future only
        nights = s.scalar(select(func.count()).select_from(BookedNight))
        assert nights == sum(b.nights for b in s.scalars(select(Booking)))

    # P4 extras: recent completed stays without reviews, each with booking.completed.
    from seed import booking_extras
    from services.booking.app.clock import today_ist

    made = booking_extras.run(db)
    assert made >= 18
    assert booking_extras.run(db) == 0  # idempotent
    guests = sorted(data.guests, key=lambda u: u.name)
    with db.read() as s:
        completed_events = s.scalars(
            select(Outbox).where(Outbox.event_type == "booking.completed")
        ).all()
        assert len(completed_events) == made
        extra_ids = {e.aggregate_id for e in completed_events}
        extras = s.scalars(select(Booking).where(Booking.id.in_(extra_ids))).all()
        assert not extra_ids & {r.booking_id for r in reviews}
        assert {g.id for g in guests[:5]} <= {b.guest_id for b in extras}
        for b in extras:
            assert b.status == "completed" and b.check_out < today_ist()
            assert b.guest_id != b.host_id
        payload = completed_events[0].payload["payload"]
        assert {"listing_title", "guest_name", "host_name"} <= payload.keys()
        # still no double-booked night anywhere (PK would have failed), counts agree
        nights = s.scalar(select(func.count()).select_from(BookedNight))
        assert nights == sum(b.nights for b in s.scalars(select(Booking)))
    db.dispose()

    # Extra homes: once their snapshots arrive, their reviews get completed stays too.
    extra = generate_extra()
    _apply_created(db, extra)
    with db.read() as s:
        events_before = s.scalar(select(func.count()).select_from(Outbox))
    booking_seed.run_extra_stays(db)
    booking_seed.run_extra_stays(db)  # idempotent
    with db.read() as s:
        stays = set(
            s.scalars(select(Booking.id).where(Booking.listing_id.in_([li.id for li in extra])))
        )
        assert stays == {r.booking_id for li in extra for r in li.reviews}
        assert s.scalar(select(func.count()).select_from(Outbox)) == events_before  # history only


def _apply_created(db: Database, listings) -> None:
    """listing.created for each listing, through the booking consumer's real handler."""
    from services.booking.app.listing_events import apply_property_event

    with db.write() as s:
        for li in listings:
            env = EventEnvelope(
                event_type="listing.created",
                aggregate_id=li.id,
                version=1,
                payload={
                    "listing_id": li.id,
                    "host_id": li.host_id,
                    "title": li.title,
                    "price_per_night": li.price_per_night,
                    "cleaning_fee": li.cleaning_fee,
                    "max_guests": li.max_guests,
                    "min_nights": li.min_nights,
                    "status": "published",
                    "photos": [],
                },
            )
            apply_property_event(s, env.model_dump(mode="json"))
