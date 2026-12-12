"""Turns listing/booking events into Elasticsearch scripted upserts.

One ES document per listing gets written by TWO independent event streams:
property-events (the listing's own fields) and booking-events (its booked date
ranges). ES's built-in `version_type=external` keeps a single version per document,
so it cannot order both streams at once. Instead each script below carries its own
version guard for the part of the document it owns (ADR 0008):

* listing fields  -> `listing_version` (listings.version from the property service)
* each booking    -> `bookings[<booking id>].version` (bookings.version)

A replayed or out-of-order event finds a version >= its own and becomes a no-op
(`ctx.op = 'none'`), so ingestion is idempotent without a processed-events table.
"""

from typing import Any

import httpx

LISTING_EVENTS = {"listing.created", "listing.updated", "listing.deleted"}
BOOKING_EVENTS = {"booking.confirmed", "booking.cancelled", "booking.completed"}

# Applies the listing fields only if this event is newer; keeps booking data intact.
LISTING_SCRIPT = """
if (ctx._source.listing_version != null && ctx._source.listing_version >= params.version) {
  ctx.op = 'none';
  return;
}
for (entry in params.doc.entrySet()) { ctx._source[entry.getKey()] = entry.getValue(); }
ctx._source.listing_version = params.version;
if (ctx._source.bookings == null) { ctx._source.bookings = [:]; }
if (ctx._source.unavailable == null) { ctx._source.unavailable = []; }
"""

# Adds (active) or tombstones (cancelled/completed) one booking, then rebuilds the
# `unavailable` ranges. The tombstone keeps the version, so an older
# `booking.confirmed` arriving late cannot re-block the dates.
BOOKING_SCRIPT = """
if (ctx._source.bookings == null) { ctx._source.bookings = [:]; }
if (ctx._source.listing_version == null) {
  ctx._source.listing_version = 0;
  ctx._source.listing_id = params.listing_id;
}
def b = ctx._source.bookings;
def cur = b.get(params.booking_id);
if (cur != null && cur.version >= params.version) { ctx.op = 'none'; return; }
if (params.active) {
  b.put(params.booking_id, ['gte': params.gte, 'lt': params.lt, 'version': params.version]);
} else {
  b.put(params.booking_id, ['version': params.version]);
}
def ranges = [];
for (v in b.values()) { if (v.gte != null) { ranges.add(['gte': v.gte, 'lt': v.lt]); } }
ctx._source.unavailable = ranges;
"""


class TransientError(Exception):
    """ES unreachable / overloaded: retry the same event later, don't dead-letter it."""


def listing_doc(p: dict[str, Any]) -> dict[str, Any]:
    """Pick the searchable fields from a listing event's full-state payload."""
    deleted = bool(p.get("deleted"))
    return {
        "listing_id": p["listing_id"],
        "host_id": p["host_id"],
        "host_name": p.get("host_name"),
        "title": p["title"],
        "description": p.get("description", ""),
        "property_type": p["property_type"],
        "room_type": p["room_type"],
        "city": p["city"],
        "state": p["state"],
        "country": p["country"],
        "amenities": p.get("amenities", []),
        "categories": p.get("categories", []),
        "location": {"lat": p["lat"], "lon": p["lng"]},
        "lat": p["lat"],
        "lng": p["lng"],
        "price_per_night": p["price_per_night"],
        "cleaning_fee": p.get("cleaning_fee", 0),
        "currency": p.get("currency", "INR"),
        "max_guests": p["max_guests"],
        "bedrooms": p["bedrooms"],
        "beds": p["beds"],
        "bathrooms": p["bathrooms"],
        "min_nights": p.get("min_nights", 1),
        "rating_avg": p.get("rating_avg"),
        "review_count": p.get("review_count", 0),
        "is_superhost": bool(p.get("is_superhost")),
        # Deleted listings keep their document (so late events stay ordered) but
        # leave search, which only returns status=published.
        "status": "deleted" if deleted else p["status"],
        "photos": p.get("photos", []),
    }


def build_update(envelope: dict[str, Any]) -> tuple[str, dict[str, Any]] | None:
    """(document id, _update body) for an event, or None if search ignores it."""
    etype = envelope.get("event_type")
    p = envelope.get("payload") or {}
    version = int(envelope["version"])
    if etype in LISTING_EVENTS:
        doc_id = p["listing_id"]
        return doc_id, {
            "scripted_upsert": True,
            "upsert": {},
            "script": {
                "lang": "painless",
                "source": LISTING_SCRIPT,
                "params": {"version": version, "doc": listing_doc(p)},
            },
        }
    if etype in BOOKING_EVENTS:
        doc_id = p["listing_id"]
        return doc_id, {
            "scripted_upsert": True,
            "upsert": {},
            "script": {
                "lang": "painless",
                "source": BOOKING_SCRIPT,
                "params": {
                    "listing_id": doc_id,
                    "booking_id": p["booking_id"],
                    "version": version,
                    # past stays never matter for availability: completed drops the range
                    "active": etype == "booking.confirmed",
                    "gte": p["check_in"],
                    "lt": p["check_out"],
                },
            },
        }
    return None


class Indexer:
    def __init__(self, client: httpx.AsyncClient, *, index: str):
        self.client = client
        self.index = index  # alias or concrete index (writes via a 1-index alias are fine)

    async def apply(self, envelope: dict[str, Any]) -> str:
        """Apply one event. Returns 'updated'/'noop'/'created' or 'skipped'.

        Raises TransientError for connection problems / 429 / 5xx, any other
        exception for a bad event (the caller dead-letters it)."""
        built = build_update(envelope)
        if built is None:
            return "skipped"
        doc_id, body = built
        try:
            r = await self.client.post(
                f"/{self.index}/_update/{doc_id}",
                params={"retry_on_conflict": 5},
                json=body,
            )
        except httpx.TransportError as exc:
            raise TransientError(str(exc)) from exc
        if r.status_code == 429 or r.status_code >= 500:
            raise TransientError(f"ES {r.status_code}: {r.text[:200]}")
        if r.status_code >= 400:
            raise ValueError(f"ES rejected update: {r.status_code} {r.text[:500]}")
        return r.json().get("result", "updated")
