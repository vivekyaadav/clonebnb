"""Consumer side of booking-events in the property service.

booking.completed -> review_eligibility row (the guest may now review that stay).
Runs inside shared.consumer.EventConsumer, which wraps each call in one write
transaction together with the processed_events insert, so a redelivered event is
skipped; the existence check below also makes the handler itself idempotent.
"""

from datetime import date
from typing import Any

from sqlalchemy.orm import Session

from .models import ReviewEligibility

BOOKING_COMPLETED = "booking.completed"


def apply_booking_event(session: Session, envelope: dict[str, Any]) -> None:
    if envelope.get("event_type") != BOOKING_COMPLETED:
        return  # other booking events don't concern this service
    p = envelope["payload"]
    if session.get(ReviewEligibility, p["booking_id"]) is not None:
        return
    session.add(
        ReviewEligibility(
            booking_id=p["booking_id"],
            listing_id=p["listing_id"],
            guest_id=p["guest_id"],
            checkout_date=date.fromisoformat(p["check_out"]),
        )
    )
