"""Builds Elasticsearch request bodies from search parameters (pure functions, unit tested)."""

import base64
import json
from dataclasses import dataclass, field
from datetime import date
from typing import Any

SORTS: dict[str, list[dict[str, Any]]] = {
    # `listing_id` is the unique tie-breaker that makes search_after pagination stable.
    "relevance": [{"_score": "desc"}, {"review_count": "desc"}, {"listing_id": "asc"}],
    "price_asc": [{"price_per_night": "asc"}, {"listing_id": "asc"}],
    "price_desc": [{"price_per_night": "desc"}, {"listing_id": "asc"}],
    "rating": [
        {"rating_avg": {"order": "desc", "missing": "_last"}},
        {"review_count": "desc"},
        {"listing_id": "asc"},
    ],
}


class InvalidParams(ValueError):
    """Bad request parameters (-> HTTP 400)."""


@dataclass
class SearchParams:
    q: str | None = None
    check_in: date | None = None
    check_out: date | None = None
    guests: int | None = None
    min_price: int | None = None
    max_price: int | None = None
    property_type: list[str] = field(default_factory=list)
    room_type: list[str] = field(default_factory=list)
    amenities: list[str] = field(default_factory=list)
    category: str | None = None
    bedrooms: int | None = None
    beds: int | None = None
    bathrooms: float | None = None
    superhost: bool = False
    bbox: tuple[float, float, float, float] | None = None  # west, south, east, north
    sort: str = "relevance"
    cursor: list[Any] | None = None
    limit: int = 24

    @property
    def nights(self) -> int | None:
        if self.check_in and self.check_out:
            return (self.check_out - self.check_in).days
        return None


def parse_bbox(raw: str | None) -> tuple[float, float, float, float] | None:
    if not raw:
        return None
    try:
        west, south, east, north = (float(x) for x in raw.split(","))
    except ValueError:
        raise InvalidParams("bbox must be 'west,south,east,north'") from None
    if not (-90 <= south <= north <= 90) or not (-180 <= west <= 180 and -180 <= east <= 180):
        raise InvalidParams("bbox out of range (needs south <= north, valid lat/lng)")
    if west > east:
        raise InvalidParams("bbox crossing the antimeridian is not supported")
    return west, south, east, north


def encode_cursor(sort_values: list[Any]) -> str:
    return base64.urlsafe_b64encode(json.dumps(sort_values).encode()).decode().rstrip("=")


def decode_cursor(cursor: str | None) -> list[Any] | None:
    if not cursor:
        return None
    try:
        padded = cursor + "=" * (-len(cursor) % 4)
        values = json.loads(base64.urlsafe_b64decode(padded))
    except ValueError:
        raise InvalidParams("invalid cursor") from None
    if not isinstance(values, list):
        raise InvalidParams("invalid cursor")
    return values


def validate_dates(p: SearchParams, today: date) -> None:
    if (p.check_in is None) != (p.check_out is None):
        raise InvalidParams("check_in and check_out must be given together")
    if p.check_in and p.check_out:
        if p.check_out <= p.check_in:
            raise InvalidParams("check_out must be after check_in")
        if p.check_in < today:
            raise InvalidParams("check_in can't be in the past")


def filters(p: SearchParams, *, with_price: bool = True) -> tuple[list[dict], list[dict]]:
    """(filter clauses, must_not clauses). Filters don't affect scoring and are cached."""
    f: list[dict] = [
        {"term": {"status": "published"}},
        {"range": {"listing_version": {"gt": 0}}},  # skip stubs created by early bookings
    ]
    must_not: list[dict] = []
    if p.guests:
        f.append({"range": {"max_guests": {"gte": p.guests}}})
    if with_price and (p.min_price is not None or p.max_price is not None):
        rng: dict[str, int] = {}
        if p.min_price is not None:
            rng["gte"] = p.min_price
        if p.max_price is not None:
            rng["lte"] = p.max_price
        f.append({"range": {"price_per_night": rng}})
    if p.property_type:
        f.append({"terms": {"property_type": p.property_type}})
    if p.room_type:
        f.append({"terms": {"room_type": p.room_type}})
    for code in p.amenities:  # ALL amenities must match -> one term clause each
        f.append({"term": {"amenities": code}})
    if p.category:
        f.append({"term": {"categories": p.category}})
    for name, value in (("bedrooms", p.bedrooms), ("beds", p.beds), ("bathrooms", p.bathrooms)):
        if value:
            f.append({"range": {name: {"gte": value}}})
    if p.superhost:
        f.append({"term": {"is_superhost": True}})
    if p.bbox:
        west, south, east, north = p.bbox
        f.append(
            {
                "geo_bounding_box": {
                    "location": {
                        "top_left": {"lat": north, "lon": west},
                        "bottom_right": {"lat": south, "lon": east},
                    }
                }
            }
        )
    if p.check_in and p.check_out:
        # Booked stays are half-open [check_in, check_out); so is the request.
        # Any overlap of the two ranges means the listing is not available.
        must_not.append(
            {
                "range": {
                    "unavailable": {
                        "gte": p.check_in.isoformat(),
                        "lt": p.check_out.isoformat(),
                        "relation": "intersects",
                    }
                }
            }
        )
        f.append({"range": {"min_nights": {"lte": p.nights}}})
    return f, must_not


def text_query(q: str | None) -> dict:
    if not q or not q.strip():
        return {"match_all": {}}
    q = q.strip()
    return {
        "bool": {
            "should": [
                # Destinations first: "Goa" should rank listings in Goa above a
                # listing that merely mentions Goa in its description.
                {
                    "multi_match": {
                        "query": q,
                        "fields": ["city.text^4", "state.text^3", "country.text^2"],
                    }
                },
                {"match": {"title": {"query": q, "boost": 2, "fuzziness": "AUTO"}}},
                {"match": {"description": {"query": q}}},
            ],
            "minimum_should_match": 1,
        }
    }


def search_body(p: SearchParams) -> dict:
    f, must_not = filters(p)
    body: dict[str, Any] = {
        "size": p.limit,
        "track_total_hits": True,
        "query": {"bool": {"must": [text_query(p.q)], "filter": f, "must_not": must_not}},
        "sort": SORTS[p.sort],
        "_source": {"excludes": ["bookings", "unavailable", "description"]},
    }
    if p.cursor:
        body["search_after"] = p.cursor
    return body


def stats_body(p: SearchParams) -> dict:
    f, must_not = filters(p, with_price=False)
    return {
        "size": 0,
        "query": {"bool": {"must": [text_query(p.q)], "filter": f, "must_not": must_not}},
        "aggs": {"price": {"stats": {"field": "price_per_night"}}},
    }


def histogram_ranges(lo: int, hi: int, buckets: int = 30) -> list[tuple[int, int]]:
    """`buckets` equal ranges covering [lo, hi]; the last one includes hi."""
    width = max(1, -(-(hi - lo + 1) // buckets))  # ceil division
    return [(lo + i * width, lo + (i + 1) * width) for i in range(buckets)]


def histogram_body(p: SearchParams, ranges: list[tuple[int, int]]) -> dict:
    body = stats_body(p)
    body["aggs"] = {
        "hist": {
            "range": {
                "field": "price_per_night",
                "ranges": [{"from": a, "to": b} for a, b in ranges],
            }
        }
    }
    return body
