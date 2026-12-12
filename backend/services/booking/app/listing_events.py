"""Applies property-service listing events to the local listing_snapshot replica."""

import logging
from typing import Any

from sqlalchemy.orm import Session

from .models import ListingCalendar, ListingSnapshot

log = logging.getLogger(__name__)

LISTING_EVENTS = {"listing.created", "listing.updated", "listing.deleted"}


def apply_property_event(s: Session, envelope: dict[str, Any]) -> None:
    """Upsert the snapshot only if the event is newer than what we hold.

    Events carry the listing's version; an older or equal version (redelivery,
    out-of-order) is ignored, so the replica only moves forward. Unknown event
    types are ignored (the consumer still marks them processed).
    """
    if envelope["event_type"] not in LISTING_EVENTS:
        return
    p = envelope["payload"]
    version = envelope["version"]
    snap = s.get(ListingSnapshot, p["listing_id"])
    if snap is not None and snap.source_version >= version:
        log.info(
            "ignoring stale %s v%s (have v%s)", envelope["event_type"], version, snap.source_version
        )
        return
    if snap is None:
        snap = ListingSnapshot(listing_id=p["listing_id"])
        s.add(snap)
    photos = p.get("photos") or []
    snap.host_id = p["host_id"]
    snap.host_name = p.get("host_name", "")
    snap.title = p.get("title", "")
    snap.city = p.get("city", "")
    snap.state = p.get("state", "")
    snap.country = p.get("country", "")
    snap.photo_key = photos[0]["key"] if photos else None
    snap.price_per_night = p["price_per_night"]
    snap.cleaning_fee = p.get("cleaning_fee", 0)
    snap.currency = p.get("currency", "INR")
    snap.max_guests = p["max_guests"]
    snap.min_nights = p.get("min_nights", 1)
    snap.status = p["status"]
    snap.deleted = bool(p.get("deleted")) or envelope["event_type"] == "listing.deleted"
    snap.source_version = version
    if s.get(ListingCalendar, p["listing_id"]) is None:
        s.add(ListingCalendar(listing_id=p["listing_id"], version=0))
