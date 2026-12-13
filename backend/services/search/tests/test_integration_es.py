"""End-to-end against a REAL Elasticsearch (skipped when ELASTICSEARCH_URL isn't
reachable): events go through the ingestion indexer into a throwaway index, then
the search API queries it. Never touches the real `listings` alias.

Run: docker run --rm --network clonebnb_default -e ELASTICSEARCH_URL=http://elasticsearch:9200 \
       -v $PWD/backend:/app clonebnb-backend:test pytest -q services/search
"""

import os
import uuid
from datetime import timedelta

import httpx
import pytest
from fastapi.testclient import TestClient

from services.search.app.clock import get_today
from services.search.app.main import app
from services.search.app.routes import get_es
from services.search.app.settings import Settings, get_settings
from services.search_ingestion.indexer import Indexer
from services.search_ingestion.tests.test_indexer import booking_payload, env, listing_payload
from shared.es import ensure_index

ES = os.environ.get("ELASTICSEARCH_URL", "")


def _reachable() -> bool:
    if not ES:
        return False
    try:
        return httpx.get(f"{ES}/_cluster/health", timeout=2).status_code == 200
    except httpx.HTTPError:
        return False


pytestmark = pytest.mark.skipif(not _reachable(), reason="no Elasticsearch reachable")

TODAY = get_today()


def d(days: int) -> str:
    return (TODAY + timedelta(days=days)).isoformat()


@pytest.fixture
async def es_index():
    suffix = uuid.uuid4().hex[:8]
    index, alias = f"listings_test_{suffix}", f"listings_test_alias_{suffix}"
    async with httpx.AsyncClient(base_url=ES, timeout=10) as es:
        assert await ensure_index(es, index=index, alias=alias, replicas=0) is True
        # idempotent; False tells the worker not to replay the topics
        assert await ensure_index(es, index=index, alias=alias, replicas=0) is False
        yield es, alias
        await es.delete(f"/{index}")


async def _apply(es, alias, events):
    ix = Indexer(es, index=alias)
    results = [await ix.apply(e) for e in events]
    await es.post(f"/{alias}/_refresh")
    return results


def _client(alias):
    """API client reading the test alias through its own ES connection."""
    es = httpx.AsyncClient(base_url=ES, timeout=10)
    app.dependency_overrides[get_es] = lambda: es
    app.dependency_overrides[get_settings] = lambda: Settings(es_alias=alias)
    return TestClient(app)


@pytest.fixture(autouse=True)
def _clear_overrides():
    yield
    app.dependency_overrides.clear()


def ids(r) -> list[str]:
    assert r.status_code == 200, r.text
    return [i["id"] for i in r.json()["items"]]


async def test_end_to_end_filters_dates_versions(es_index):
    es, alias = es_index
    listings = [
        listing_payload(
            listing_id="goa-1", title="Sea view villa", lat=15.5, lng=73.8, max_guests=6
        ),
        listing_payload(
            listing_id="goa-2",
            title="Beach hut",
            lat=15.6,
            lng=73.7,
            max_guests=2,
            price_per_night=300_000,
        ),
        listing_payload(
            listing_id="man-1",
            title="Pine cabin",
            city="Manali",
            state="Himachal Pradesh",
            lat=32.2,
            lng=77.2,
            max_guests=4,
        ),
        listing_payload(listing_id="draft-1", title="Draft", status="draft"),
    ]
    await _apply(
        es,
        alias,
        [env("listing.created", p, version=1, event_id=p["listing_id"]) for p in listings],
    )
    # A booking whose listing hasn't been indexed: stub doc, never returned by search.
    await _apply(
        es,
        alias,
        [
            env(
                "booking.confirmed",
                booking_payload(
                    booking_id="BX", listing_id="ghost-1", check_in=d(10), check_out=d(12)
                ),
            )
        ],
    )

    with _client(alias) as c:
        assert sorted(ids(c.get("/api/search/listings"))) == ["goa-1", "goa-2", "man-1"]
        assert sorted(ids(c.get("/api/search/listings", params={"q": "goa"}))) == ["goa-1", "goa-2"]
        assert ids(c.get("/api/search/listings", params={"q": "manali"})) == ["man-1"]
        assert sorted(ids(c.get("/api/search/listings", params={"guests": 4}))) == [
            "goa-1",
            "man-1",
        ]
        goa_box = {"bbox": "73.0,15.0,74.5,16.0"}
        assert sorted(ids(c.get("/api/search/listings", params=goa_box))) == ["goa-1", "goa-2"]

        # Book goa-1 for [d30, d33): overlapping searches exclude it, touching ones don't.
        await _apply(
            es,
            alias,
            [
                env(
                    "booking.confirmed",
                    booking_payload(
                        booking_id="B1", listing_id="goa-1", check_in=d(30), check_out=d(33)
                    ),
                    version=1,
                )
            ],
        )
        overlap = {"check_in": d(32), "check_out": d(35)}
        touching = {"check_in": d(33), "check_out": d(35)}  # check-in on their checkout day
        assert "goa-1" not in ids(c.get("/api/search/listings", params=overlap))
        assert "goa-1" in ids(c.get("/api/search/listings", params=touching))

        # Duplicate delivery of the same event: no-op.
        dup = await _apply(
            es,
            alias,
            [
                env(
                    "booking.confirmed",
                    booking_payload(
                        booking_id="B1", listing_id="goa-1", check_in=d(30), check_out=d(33)
                    ),
                    version=1,
                )
            ],
        )
        assert dup == ["noop"]

        # Cancel (v2) frees the dates; a late, older confirm (v1) can't re-block them.
        await _apply(
            es,
            alias,
            [
                env(
                    "booking.cancelled",
                    booking_payload(
                        booking_id="B1", listing_id="goa-1", check_in=d(30), check_out=d(33)
                    ),
                    version=2,
                ),
                env(
                    "booking.confirmed",
                    booking_payload(
                        booking_id="B1", listing_id="goa-1", check_in=d(30), check_out=d(33)
                    ),
                    version=1,
                ),
            ],
        )
        assert "goa-1" in ids(c.get("/api/search/listings", params=overlap))

        # Listing versions: v3 renames, a stale v2 arriving later is ignored.
        res = await _apply(
            es,
            alias,
            [
                env(
                    "listing.updated", listing_payload(listing_id="goa-1", title="Renamed villa"), 3
                ),
                env("listing.updated", listing_payload(listing_id="goa-1", title="Old title"), 2),
            ],
        )
        assert res == ["updated", "noop"]
        item = next(i for i in c.get("/api/search/listings").json()["items"] if i["id"] == "goa-1")
        assert item["title"] == "Renamed villa"

        # Booking data survives listing updates.
        await _apply(
            es,
            alias,
            [
                env(
                    "booking.confirmed",
                    booking_payload(
                        booking_id="B2", listing_id="goa-1", check_in=d(40), check_out=d(42)
                    ),
                    version=1,
                )
            ],
        )
        await _apply(
            es,
            alias,
            [env("listing.updated", listing_payload(listing_id="goa-1", title="Renamed villa"), 4)],
        )
        assert "goa-1" not in ids(
            c.get("/api/search/listings", params={"check_in": d(41), "check_out": d(43)})
        )

        # Delete hides it.
        await _apply(
            es,
            alias,
            [env("listing.deleted", listing_payload(listing_id="goa-2", deleted=True), 2)],
        )
        assert "goa-2" not in ids(c.get("/api/search/listings"))


async def test_cursor_pagination_has_no_duplicates(es_index):
    es, alias = es_index
    events = [
        env(
            "listing.created",
            listing_payload(
                listing_id=f"p-{i:02d}", price_per_night=100_000 * (i % 4 + 1), review_count=i % 3
            ),
            1,
            f"p{i}",
        )
        for i in range(23)
    ]
    await _apply(es, alias, events)
    with _client(alias) as c:
        for sort in ("relevance", "price_asc", "price_desc", "rating"):
            seen, cursor, pages = [], None, 0
            while True:
                params = {"limit": 5, "sort": sort} | ({"cursor": cursor} if cursor else {})
                body = c.get("/api/search/listings", params=params).json()
                seen += [i["id"] for i in body["items"]]
                assert body["total"] == 23
                cursor, pages = body["next_cursor"], pages + 1
                if not cursor:
                    break
            assert len(seen) == 23 == len(set(seen)), sort
            assert pages == 5
        cheap = c.get("/api/search/listings", params={"sort": "price_asc", "limit": 50}).json()
        p = [i["price_per_night"] for i in cheap["items"]]
        assert p == sorted(p)
        h = c.get("/api/search/price-histogram").json()
        assert h["min"] == 100_000 and h["max"] == 400_000
        assert sum(b["count"] for b in h["buckets"]) == 23
