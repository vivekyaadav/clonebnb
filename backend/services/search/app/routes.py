"""Search endpoints (read side). Elasticsearch is a projection of the property and
booking services, kept up to date by search-ingestion; results are eventually
consistent (the booking service stays the source of truth for availability)."""

from datetime import date
from typing import Annotated, Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from . import query as qb
from .clock import get_today
from .schemas import PriceHistogram, SearchListing, SearchPage
from .settings import Settings, get_settings

router = APIRouter()


def get_es(request: Request) -> httpx.AsyncClient:
    return request.app.state.es


def search_params(
    today: Annotated[date, Depends(get_today)],
    q: Annotated[str | None, Query(max_length=200)] = None,
    check_in: date | None = None,
    check_out: date | None = None,
    guests: Annotated[int | None, Query(ge=1, le=50)] = None,
    min_price: Annotated[int | None, Query(ge=0)] = None,
    max_price: Annotated[int | None, Query(ge=0)] = None,
    property_type: Annotated[list[str], Query()] = [],  # noqa: B006 (FastAPI copies defaults)
    room_type: Annotated[list[str], Query()] = [],  # noqa: B006
    amenities: Annotated[list[str], Query()] = [],  # noqa: B006
    category: str | None = None,
    bedrooms: Annotated[int | None, Query(ge=0, le=50)] = None,
    beds: Annotated[int | None, Query(ge=0, le=50)] = None,
    bathrooms: Annotated[float | None, Query(ge=0, le=50)] = None,
    superhost: bool = False,
    bbox: str | None = None,
    sort: str = "relevance",
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 24,
) -> qb.SearchParams:
    try:
        if sort not in qb.SORTS:
            raise qb.InvalidParams(f"sort must be one of {', '.join(qb.SORTS)}")
        if min_price is not None and max_price is not None and min_price > max_price:
            raise qb.InvalidParams("min_price must be <= max_price")
        p = qb.SearchParams(
            q=q,
            check_in=check_in,
            check_out=check_out,
            guests=guests,
            min_price=min_price,
            max_price=max_price,
            property_type=property_type,
            room_type=room_type,
            amenities=amenities,
            category=category,
            bedrooms=bedrooms,
            beds=beds,
            bathrooms=bathrooms,
            superhost=superhost,
            bbox=qb.parse_bbox(bbox),
            sort=sort,
            cursor=qb.decode_cursor(cursor),
            limit=limit,
        )
        qb.validate_dates(p, today)
    except qb.InvalidParams as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from None
    return p


async def es_search(es: httpx.AsyncClient, index: str, body: dict) -> dict | None:
    """POST _search; None if the index doesn't exist yet (ingestion not started)."""
    try:
        r = await es.post(f"/{index}/_search", json=body)
    except httpx.TransportError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Search is unavailable") from None
    if r.status_code == 404:
        return None
    if r.status_code >= 400:
        if r.status_code == 400:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid search") from None
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Search is unavailable")
    return r.json()


def to_item(src: dict[str, Any], nights: int | None) -> SearchListing:
    return SearchListing(
        id=src["listing_id"],
        title=src["title"],
        city=src["city"],
        state=src["state"],
        country=src["country"],
        property_type=src["property_type"],
        room_type=src["room_type"],
        max_guests=src["max_guests"],
        bedrooms=src["bedrooms"],
        beds=src["beds"],
        price_per_night=src["price_per_night"],
        currency=src.get("currency", "INR"),
        rating_avg=src.get("rating_avg"),
        review_count=src.get("review_count", 0),
        lat=src["lat"],
        lng=src["lng"],
        is_superhost=src.get("is_superhost", False),
        photos=[
            {"id": ph["key"], "object_key": ph["key"], "width": ph["width"], "height": ph["height"]}
            for ph in src.get("photos", [])
        ],
        nights=nights,
        stay_total=src["price_per_night"] * nights if nights else None,
    )


@router.get("/listings", response_model=SearchPage)
async def search_listings(
    p: Annotated[qb.SearchParams, Depends(search_params)],
    es: Annotated[httpx.AsyncClient, Depends(get_es)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> SearchPage:
    res = await es_search(es, settings.es_alias, qb.search_body(p))
    if res is None:
        return SearchPage(items=[], next_cursor=None, total=0)
    hits = res["hits"]["hits"]
    items = [to_item(h["_source"], p.nights) for h in hits]
    # A full page may have more behind it; the last hit's sort values are the cursor.
    next_cursor = qb.encode_cursor(hits[-1]["sort"]) if len(hits) == p.limit else None
    return SearchPage(items=items, next_cursor=next_cursor, total=res["hits"]["total"]["value"])


@router.get("/price-histogram", response_model=PriceHistogram)
async def price_histogram(
    p: Annotated[qb.SearchParams, Depends(search_params)],
    es: Annotated[httpx.AsyncClient, Depends(get_es)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> PriceHistogram:
    """Price distribution of the current result set, ignoring the price filter itself."""
    res = await es_search(es, settings.es_alias, qb.stats_body(p))
    stats = (res or {}).get("aggregations", {}).get("price", {})
    if not stats.get("count"):
        return PriceHistogram(min=0, max=0, buckets=[])
    lo, hi = int(stats["min"]), int(stats["max"])
    ranges = qb.histogram_ranges(lo, hi)
    res = await es_search(es, settings.es_alias, qb.histogram_body(p, ranges))
    raw = (res or {}).get("aggregations", {}).get("hist", {}).get("buckets", [])
    buckets = [{"from": int(b["from"]), "to": int(b["to"]), "count": b["doc_count"]} for b in raw]
    return PriceHistogram(min=lo, max=hi, buckets=buckets)
