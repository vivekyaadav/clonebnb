"""Booking domain logic (framework-free; used by the API, the scheduler and the seed).

create_booking implements the algorithm from CLAUDE.md / ADR 0007:
  1. read v = listing_calendar.version and pricing from listing_snapshot
  2. validate (no booked nights in [check_in, check_out), guests, min nights, future dates)
  3. BEGIN IMMEDIATE; insert booking + one booked_nights row per night + payment + outbox
  4. UPDATE listing_calendar SET version=v+1 WHERE version=v; 0 rows -> rollback, retry (max 3)
  5. commit. booked_nights PK violation -> 409; duplicate idempotency_key -> existing booking
"""

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, object_session

from shared.db import Database, utcnow
from shared.events import add_outbox_event
from shared.ids import new_id

from .metrics import LOCK_RETRIES
from .models import BookedNight, Booking, ListingCalendar, ListingSnapshot, Outbox, Payment
from .pricing import Price, price_stay

MAX_ATTEMPTS = 3
MAX_NIGHTS = 90
CONFLICT_DETAIL = "Those dates were just booked"

BOOKING_CONFIRMED = "booking.confirmed"
BOOKING_CANCELLED = "booking.cancelled"
BOOKING_COMPLETED = "booking.completed"


class BookingError(Exception):
    """Business-rule failure carrying the HTTP status the API should return."""

    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


class _VersionConflict(Exception):
    """Another transaction changed the listing calendar after we read it."""


@dataclass(frozen=True)
class StayRequest:
    listing_id: str
    check_in: date
    check_out: date
    guests: int


def nights_between(check_in: date, check_out: date) -> list[date]:
    """Nights of a half-open stay [check_in, check_out)."""
    return [check_in + timedelta(days=i) for i in range((check_out - check_in).days)]


def get_bookable_snapshot(s: Session, listing_id: str) -> ListingSnapshot:
    snap = s.get(ListingSnapshot, listing_id)
    if snap is None or snap.deleted or snap.status != "published":
        raise BookingError(404, "Listing not found or not bookable")
    return snap


def validate_stay(
    snap: ListingSnapshot, req: StayRequest, today: date, guest_id: str | None = None
) -> int:
    """Static rules (no DB). Returns the number of nights."""
    if req.check_out <= req.check_in:
        raise BookingError(400, "Checkout must be after check-in")
    if req.check_in <= today:
        raise BookingError(400, "Check-in must be after today")
    nights = (req.check_out - req.check_in).days
    if nights > MAX_NIGHTS:
        raise BookingError(400, f"Stays are limited to {MAX_NIGHTS} nights")
    if nights < snap.min_nights:
        raise BookingError(400, f"Minimum stay is {snap.min_nights} nights")
    if not 1 <= req.guests <= snap.max_guests:
        raise BookingError(400, f"This place allows 1 to {snap.max_guests} guests")
    if guest_id is not None and guest_id == snap.host_id:
        raise BookingError(400, "You can't book your own listing")
    return nights


def dates_taken(s: Session, listing_id: str, check_in: date, check_out: date) -> bool:
    return bool(
        s.scalar(
            select(func.count())
            .select_from(BookedNight)
            .where(
                BookedNight.listing_id == listing_id,
                BookedNight.night >= check_in,
                BookedNight.night < check_out,  # half-open
            )
        )
    )


def quote(db: Database, req: StayRequest, today: date) -> Price:
    with db.read() as s:
        snap = get_bookable_snapshot(s, req.listing_id)
        nights = validate_stay(snap, req, today)
        if dates_taken(s, req.listing_id, req.check_in, req.check_out):
            raise BookingError(409, "Those dates are not available")
        return price_stay(snap.price_per_night, nights, snap.cleaning_fee)


def booking_payload(b: Booking) -> dict[str, Any]:
    """Event payload. Carries display data (listing title, names) so consumers such
    as the notification service need no call back into this or any other service."""
    session = object_session(b)
    snap = session.get(ListingSnapshot, b.listing_id) if session is not None else None
    return {
        "booking_id": b.id,
        "listing_id": b.listing_id,
        "guest_id": b.guest_id,
        "host_id": b.host_id,
        "check_in": b.check_in.isoformat(),
        "check_out": b.check_out.isoformat(),
        "guests": b.guests,
        "status": b.status,
        "total": b.total,
        "currency": b.currency,
        "listing_title": snap.title if snap else "",
        "guest_name": b.guest_name,
        "host_name": snap.host_name if snap else "",
    }


def _emit(s: Session, b: Booking, event_type: str) -> None:
    add_outbox_event(
        s,
        Outbox,
        event_type=event_type,
        aggregate_id=b.id,
        version=b.version,
        payload=booking_payload(b),
    )


def _find_by_key(db: Database, key: str) -> Booking | None:
    with db.read() as s:
        return s.scalar(select(Booking).where(Booking.idempotency_key == key))


def create_booking(
    db: Database,
    req: StayRequest,
    *,
    guest_id: str,
    guest_name: str,
    idempotency_key: str,
    card_number: str,
    today: date,
) -> tuple[Booking, bool]:
    """Returns (booking, created). created=False means the idempotency key was seen before."""
    existing = _find_by_key(db, idempotency_key)
    if existing is not None:
        return _same_guest(existing, guest_id), False
    if card_number.endswith("0002"):  # mock payment provider: test card that declines
        raise BookingError(402, "Payment declined")

    for _attempt in range(MAX_ATTEMPTS):
        # Step 1-2: read the calendar version and price, validate. Plain read, no lock.
        with db.read() as s:
            snap = get_bookable_snapshot(s, req.listing_id)
            nights = validate_stay(snap, req, today, guest_id)
            cal = s.get(ListingCalendar, req.listing_id)
            v = cal.version if cal else 0
            if dates_taken(s, req.listing_id, req.check_in, req.check_out):
                raise BookingError(409, CONFLICT_DETAIL)
            price = price_stay(snap.price_per_night, nights, snap.cleaning_fee)
            host_id, currency = snap.host_id, snap.currency
        try:
            # Step 3-5: one IMMEDIATE transaction; any exception rolls everything back.
            with db.write() as s:
                booking = Booking(
                    id=new_id(),
                    listing_id=req.listing_id,
                    guest_id=guest_id,
                    guest_name=guest_name,
                    host_id=host_id,
                    check_in=req.check_in,
                    check_out=req.check_out,
                    guests=req.guests,
                    status="confirmed",
                    nightly_rate=price.nightly_rate,
                    nights=price.nights,
                    cleaning_fee=price.cleaning_fee,
                    service_fee=price.service_fee,
                    taxes=price.taxes,
                    total=price.total,
                    currency=currency,
                    idempotency_key=idempotency_key,
                    version=1,
                )
                s.add(booking)
                s.flush()  # booking row first: booked_nights/payments reference it
                s.add_all(
                    BookedNight(listing_id=req.listing_id, night=n, booking_id=booking.id)
                    for n in nights_between(req.check_in, req.check_out)
                )
                s.add(
                    Payment(
                        id=new_id(),
                        booking_id=booking.id,
                        status="succeeded",
                        amount=price.total,
                        card_last4=card_number[-4:],
                    )
                )
                _emit(s, booking, BOOKING_CONFIRMED)
                s.flush()  # surfaces a booked_nights PK violation here
                if cal is None:
                    # first booking ever for this listing: create its lock row at v+1
                    s.add(ListingCalendar(listing_id=req.listing_id, version=v + 1))
                    s.flush()
                else:
                    res = s.execute(
                        update(ListingCalendar)
                        .where(
                            ListingCalendar.listing_id == req.listing_id,
                            ListingCalendar.version == v,
                        )
                        .values(version=v + 1)
                    )
                    if res.rowcount == 0:
                        raise _VersionConflict
            return booking, True
        except _VersionConflict:
            LOCK_RETRIES.inc()
            continue  # someone booked/cancelled this listing since step 1: re-read, retry
        except IntegrityError as exc:
            if "idempotency_key" in str(exc.orig):  # same key raced us; return theirs
                existing = _find_by_key(db, idempotency_key)
                if existing is not None:
                    return _same_guest(existing, guest_id), False
            raise BookingError(409, CONFLICT_DETAIL) from None
    raise BookingError(409, CONFLICT_DETAIL)


def _same_guest(b: Booking, guest_id: str) -> Booking:
    if b.guest_id != guest_id:
        raise BookingError(409, "Idempotency key already used")
    return b


def cancel_booking(db: Database, booking_id: str, user_id: str, today: date) -> Booking:
    """Step 6: free the nights, bump the calendar version, status=cancelled, emit event."""
    with db.write() as s:
        b = s.get(Booking, booking_id)
        if b is None or user_id not in (b.guest_id, b.host_id):
            raise BookingError(404, "Booking not found")
        if b.status != "confirmed" or b.check_in <= today:
            raise BookingError(400, "Only upcoming confirmed bookings can be cancelled")
        s.execute(delete(BookedNight).where(BookedNight.booking_id == b.id))
        s.execute(
            update(ListingCalendar)
            .where(ListingCalendar.listing_id == b.listing_id)
            .values(version=ListingCalendar.version + 1)
        )
        b.status = "cancelled"
        b.cancelled_at = utcnow()
        b.version += 1
        _emit(s, b, BOOKING_CANCELLED)
        return b


def complete_finished_stays(db: Database, today: date) -> int:
    """Step 7: confirmed bookings whose checkout date has arrived become completed."""
    with db.write() as s:
        due = s.scalars(
            select(Booking).where(Booking.status == "confirmed", Booking.check_out <= today)
        ).all()
        for b in due:
            b.status = "completed"
            b.version += 1
            _emit(s, b, BOOKING_COMPLETED)
        return len(due)


def unavailable_nights(db: Database, listing_id: str, start: date, end: date) -> list[date]:
    with db.read() as s:
        return list(
            s.scalars(
                select(BookedNight.night)
                .where(
                    BookedNight.listing_id == listing_id,
                    BookedNight.night >= start,
                    BookedNight.night < end,
                )
                .order_by(BookedNight.night)
            )
        )
