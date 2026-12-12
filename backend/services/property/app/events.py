"""Listing events (event-carried state transfer).

Every listing event carries the listing's full current state, so consumers
(booking: listing_snapshot; search: ES document) never call back into this
service. `version` = listings.version after the change.
"""

from typing import Any

from sqlalchemy.orm import Session

from shared.events import add_outbox_event

from .models import Listing, Outbox

LISTING_CREATED = "listing.created"
LISTING_UPDATED = "listing.updated"
LISTING_DELETED = "listing.deleted"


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
