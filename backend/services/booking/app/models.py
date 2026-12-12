"""bookings.db schema (owned exclusively by the booking service).

* listing_snapshot  - local replica of the listing fields bookings need, fed by
                      property events (event-carried state transfer).
* listing_calendar  - one row per listing; `version` is the optimistic lock that
                      every booking/cancel of that listing bumps.
* booked_nights     - one row per occupied night; PRIMARY KEY(listing_id, night)
                      makes a double booking impossible at the database level.
Stays are half-open [check_in, check_out): the check_out night is not booked.
Money is INTEGER paise; the price is frozen into the booking row.
"""

from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from shared.db import UTCDateTime, make_base, utcnow
from shared.models import OutboxMixin, ProcessedEventMixin

Base = make_base()


class Outbox(OutboxMixin, Base):
    pass


class ProcessedEvent(ProcessedEventMixin, Base):
    pass


class ListingSnapshot(Base):
    __tablename__ = "listing_snapshot"

    listing_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    host_id: Mapped[str] = mapped_column(String(36))
    host_name: Mapped[str] = mapped_column(String(100), default="")
    title: Mapped[str] = mapped_column(String(200), default="")
    city: Mapped[str] = mapped_column(String(100), default="")
    state: Mapped[str] = mapped_column(String(100), default="")
    country: Mapped[str] = mapped_column(String(100), default="")
    photo_key: Mapped[str | None] = mapped_column(String(300))
    price_per_night: Mapped[int] = mapped_column(Integer)  # paise
    cleaning_fee: Mapped[int] = mapped_column(Integer, default=0)  # paise
    currency: Mapped[str] = mapped_column(String(3), default="INR")
    max_guests: Mapped[int] = mapped_column(Integer)
    min_nights: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(20))
    deleted: Mapped[bool] = mapped_column(default=False)
    source_version: Mapped[int] = mapped_column(
        Integer
    )  # listing version of the last applied event


class ListingCalendar(Base):
    __tablename__ = "listing_calendar"

    listing_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")


class Booking(Base):
    __tablename__ = "bookings"
    __table_args__ = (
        CheckConstraint("status IN ('pending','confirmed','cancelled','completed')", name="status"),
        CheckConstraint("check_out > check_in", name="dates_ordered"),
        CheckConstraint("guests >= 1", name="guests_positive"),
        UniqueConstraint("idempotency_key"),
        Index("ix_bookings_guest_id_check_in", "guest_id", "check_in"),
        Index("ix_bookings_host_id_check_in", "host_id", "check_in"),
        Index("ix_bookings_listing_id_status", "listing_id", "status"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    listing_id: Mapped[str] = mapped_column(String(36))
    guest_id: Mapped[str] = mapped_column(String(36))
    guest_name: Mapped[str] = mapped_column(String(100), default="")
    host_id: Mapped[str] = mapped_column(String(36))
    check_in: Mapped[date] = mapped_column(Date)
    check_out: Mapped[date] = mapped_column(Date)
    guests: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20))
    # price frozen at booking time (paise)
    nightly_rate: Mapped[int] = mapped_column(Integer)
    nights: Mapped[int] = mapped_column(Integer)
    cleaning_fee: Mapped[int] = mapped_column(Integer)
    service_fee: Mapped[int] = mapped_column(Integer)
    taxes: Mapped[int] = mapped_column(Integer)
    total: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3), default="INR")
    idempotency_key: Mapped[str] = mapped_column(String(100))
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)
    cancelled_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class BookedNight(Base):
    __tablename__ = "booked_nights"
    __table_args__ = (CheckConstraint("kind IN ('booking','host_block')", name="kind"),)

    listing_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    night: Mapped[date] = mapped_column(Date, primary_key=True)
    booking_id: Mapped[str | None] = mapped_column(
        ForeignKey("bookings.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20), default="booking")


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    booking_id: Mapped[str] = mapped_column(
        ForeignKey("bookings.id", ondelete="CASCADE"), index=True
    )
    provider: Mapped[str] = mapped_column(String(20), default="mock")
    status: Mapped[str] = mapped_column(String(20))
    amount: Mapped[int] = mapped_column(Integer)  # paise
    card_last4: Mapped[str] = mapped_column(String(4))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
