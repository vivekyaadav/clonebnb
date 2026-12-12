"""Listing events (event-carried state transfer).

Every listing event carries the listing's full current state, so consumers
(booking: listing_snapshot; search: ES document) never call back into this
service. `version` = listings.version after the change.
"""

import uuid
from typing import Any

from sqlalchemy.orm import Session

from shared.db import utcnow
from shared.events import EventEnvelope, add_outbox_event

from .models import Listing, Outbox, Review, User

LISTING_CREATED = "listing.created"
LISTING_UPDATED = "listing.updated"
LISTING_DELETED = "listing.deleted"
USER_UPSERTED = "user.upserted"
REVIEW_CREATED = "review.created"

# Namespace for deterministic event ids (backfills can be re-run without duplicates).
_EVENT_NS = uuid.UUID("6f1c2a4e-8b0d-4c57-9a3e-2d5b7c9e1f00")


def listing_state(listing: Listing) -> dict[str, Any]:
    return {
        "listing_id": listing.id,
        "host_id": listing.host_id,
        "host_name": listing.host.name,
        "is_superhost": listing.host.is_superhost,
        "title": listing.title,
        "description": listing.description,
        "property_type": listing.property_type,
        "room_type": listing.room_type,
        "max_guests": listing.max_guests,
        "bedrooms": listing.bedrooms,
        "beds": listing.beds,
        "bathrooms": listing.bathrooms,
        "price_per_night": listing.price_per_night,
        "cleaning_fee": listing.cleaning_fee,
        "currency": listing.currency,
        "min_nights": listing.min_nights,
        "city": listing.city,
        "state": listing.state,
        "country": listing.country,
        "lat": listing.lat,
        "lng": listing.lng,
        "status": listing.status,
        "rating_avg": listing.rating_avg,
        "review_count": listing.review_count,
        "amenities": sorted(a.code for a in listing.amenities),
        "categories": sorted(c.slug for c in listing.categories),
        "photos": [
            {"key": p.object_key, "width": p.width, "height": p.height} for p in listing.photos[:5]
        ],
        "deleted": listing.deleted_at is not None,
    }


def emit_listing_event(session: Session, listing: Listing, event_type: str) -> None:
    add_outbox_event(
        session,
        Outbox,
        event_type=event_type,
        aggregate_id=listing.id,
        version=listing.version,
        payload=listing_state(listing),
    )


def user_state(user: User) -> dict[str, Any]:
    return {
        "user_id": user.id,
        "name": user.name,
        "email": user.email,
        "is_host": user.is_host,
        "is_superhost": user.is_superhost,
    }


def emit_user_event(session: Session, user: User, *, event_id: str | None = None) -> None:
    """user.upserted: feeds other services' user directories (e.g. notification
    recipients). Users have no version column, so the version is the change time in
    ms; consumers keep the newest. A backfill passes a fixed event_id and version 1,
    so re-running it is a no-op and it never overrides a live change."""
    if event_id is None:
        version = int(utcnow().timestamp() * 1000)
        add_outbox_event(
            session,
            Outbox,
            event_type=USER_UPSERTED,
            aggregate_id=user.id,
            version=version,
            payload=user_state(user),
        )
        return
    envelope = EventEnvelope(
        event_id=event_id,
        event_type=USER_UPSERTED,
        aggregate_id=user.id,
        version=1,
        payload=user_state(user),
    )
    session.add(
        Outbox(
            event_id=envelope.event_id,
            aggregate_id=user.id,
            event_type=USER_UPSERTED,
            payload=envelope.model_dump(mode="json"),
            created_at=envelope.occurred_at,
        )
    )


def backfill_user_event_id(user_id: str) -> str:
    return str(uuid.uuid5(_EVENT_NS, f"user.upserted:{user_id}:backfill"))


def emit_review_created(session: Session, review: Review, listing: Listing, author: User) -> None:
    """Keyed by listing (aggregate_id) so it stays ordered with that listing's events."""
    add_outbox_event(
        session,
        Outbox,
        event_type=REVIEW_CREATED,
        aggregate_id=listing.id,
        version=listing.version,
        payload={
            "review_id": review.id,
            "listing_id": listing.id,
            "listing_title": listing.title,
            "host_id": listing.host_id,
            "author_id": author.id,
            "author_name": author.name,
            "rating": review.rating,
        },
    )
