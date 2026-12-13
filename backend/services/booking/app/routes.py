"""Booking API (see docs/api.md). Domain rules live in service.py."""

from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from shared.auth import CurrentUser, Role
from shared.db import Database
from shared.deps import get_db, get_read_session

from . import service
from .auth import get_current_user, require_role
from .clock import get_today
from .metrics import BOOKINGS
from .models import Booking, ListingSnapshot
from .schemas import Availability, BookingIn, BookingOut, Quote, StayIn, Trips
from .settings import API_PREFIX

router = APIRouter(prefix=API_PREFIX)
DB = Annotated[Database, Depends(get_db)]
ReadSession = Annotated[Session, Depends(get_read_session)]
Today = Annotated[date, Depends(get_today)]
User = Annotated[CurrentUser, Depends(get_current_user)]
MAX_AVAILABILITY_DAYS = 366


def to_out(s: Session, b: Booking) -> dict:
    snap = s.get(ListingSnapshot, b.listing_id)
    data = {c: getattr(b, c) for c in BookingOut.model_fields if c != "listing"}
    data["listing"] = (
        {
            "title": snap.title,
            "city": snap.city,
            "state": snap.state,
            "country": snap.country,
            "photo_key": snap.photo_key,
        }
        if snap
        else None
    )
    return data


def _stay(body: StayIn) -> service.StayRequest:
    return service.StayRequest(body.listing_id, body.check_in, body.check_out, body.guests)


@router.get("/listings/{listing_id}/availability", response_model=Availability, tags=["booking"])
def availability(
    listing_id: str,
    db: DB,
    today: Today,
    start: date | None = None,
    end: date | None = None,
):
    start = start or today
    end = end or start + timedelta(days=365)
    if end <= start or (end - start).days > MAX_AVAILABILITY_DAYS:
        raise HTTPException(400, f"Range must be 1-{MAX_AVAILABILITY_DAYS} days")
    with db.read() as s:
        snap = service.get_bookable_snapshot(s, listing_id)
        info = {
            k: getattr(snap, k)
            for k in ("min_nights", "max_guests", "price_per_night", "cleaning_fee", "currency")
        }
    return {
        "listing_id": listing_id,
        "unavailable": service.unavailable_nights(db, listing_id, start, end),
        **info,
    }


@router.post("/quotes", response_model=Quote, tags=["booking"])
def create_quote(body: StayIn, db: DB, today: Today):
    price = service.quote(db, _stay(body), today)
    return {**body.model_dump(), **price.as_dict(), "currency": "INR"}


@router.post("/bookings", response_model=BookingOut, status_code=201, tags=["booking"])
def create_booking(body: BookingIn, response: Response, db: DB, today: Today, user: User):
    try:
        booking, created = service.create_booking(
            db,
            _stay(body),
            guest_id=user.id,
            guest_name=user.name,
            idempotency_key=body.idempotency_key,
            card_number=body.card_number,
            today=today,
        )
    except service.BookingError as exc:
        outcome = {409: "conflict", 402: "declined"}.get(exc.status_code, "rejected")
        BOOKINGS.labels(outcome).inc()
        raise
    BOOKINGS.labels("confirmed" if created else "replayed").inc()
    if not created:
        response.status_code = status.HTTP_200_OK  # replayed request: same booking
    with db.read() as s:
        return to_out(s, booking)


@router.get("/bookings/{booking_id}", response_model=BookingOut, tags=["booking"])
def get_booking(booking_id: str, s: ReadSession, user: User):
    b = s.get(Booking, booking_id)
    if b is None or user.id not in (b.guest_id, b.host_id):
        raise HTTPException(404, "Booking not found")
    return to_out(s, b)


@router.post("/bookings/{booking_id}/cancel", response_model=BookingOut, tags=["booking"])
def cancel(booking_id: str, db: DB, today: Today, user: User):
    b = service.cancel_booking(db, booking_id, user.id, today)
    with db.read() as s:
        return to_out(s, b)


@router.get("/trips", response_model=Trips, tags=["booking"])
def trips(s: ReadSession, today: Today, user: User):
    rows = s.scalars(select(Booking).where(Booking.guest_id == user.id)).all()
    upcoming = sorted(
        (b for b in rows if b.status == "confirmed" and b.check_out > today),
        key=lambda b: b.check_in,
    )
    past = sorted(
        (
            b
            for b in rows
            if b.status == "completed" or (b.status == "confirmed" and b.check_out <= today)
        ),
        key=lambda b: b.check_in,
        reverse=True,
    )
    cancelled = sorted(
        (b for b in rows if b.status == "cancelled"), key=lambda b: b.check_in, reverse=True
    )
    return {
        k: [to_out(s, b) for b in v]
        for k, v in (("upcoming", upcoming), ("past", past), ("cancelled", cancelled))
    }


@router.get("/host/bookings", response_model=list[BookingOut], tags=["host"])
def host_bookings(
    s: ReadSession,
    host: Annotated[CurrentUser, Depends(require_role(Role.HOST))],
    listing_id: Annotated[str | None, Query()] = None,
):
    q = select(Booking).where(Booking.host_id == host.id)
    if listing_id:
        q = q.where(Booking.listing_id == listing_id)
    return [to_out(s, b) for b in s.scalars(q.order_by(Booking.check_in.desc()))]
