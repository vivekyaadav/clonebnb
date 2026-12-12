"""Search API against a fake Elasticsearch (httpx.MockTransport): checks the ES
request each set of parameters produces, cursor handling and 400s."""

import json
from datetime import date

import httpx
import pytest
from fastapi.testclient import TestClient

from services.search.app import query as qb
from services.search.app.clock import get_today
from services.search.app.main import app
from services.search.app.routes import get_es

TODAY = date(2026, 12, 13)
P = "/api/search"


def _source(i: int) -> dict:
    return {
        "listing_id": f"id-{i:02d}",
        "title": f"Listing {i}",
        "city": "Goa",
        "state": "Goa",
        "country": "India",
        "property_type": "Villa",
        "room_type": "entire_place",
        "max_guests": 4,
        "bedrooms": 2,
        "beds": 2,
        "price_per_night": 500_000 + i,
        "currency": "INR",
        "rating_avg": 4.8,
        "review_count": 10,
        "lat": 15.5,
        "lng": 73.8,
        "is_superhost": True,
        "photos": [{"key": "seed/a.jpg", "width": 960, "height": 640}],
    }


class FakeES:
    def __init__(self, hits: int = 2, status: int = 200):
        self.requests: list[dict] = []
        self.hits = hits
        self.status = status

    def handler(self, request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        self.requests.append({"path": request.url.path, "body": body})
        if self.status != 200:
            return httpx.Response(self.status, json={"error": "x"})
        if "aggs" in body and "price" in body["aggs"]:
            return httpx.Response(
                200,
                json={
                    "hits": {"total": {"value": 3}, "hits": []},
                    "aggregations": {"price": {"count": 3, "min": 100_000, "max": 400_000}},
                },
            )
        if "aggs" in body and "hist" in body["aggs"]:
            ranges = body["aggs"]["hist"]["range"]["ranges"]
            buckets = [
                {"from": r["from"], "to": r["to"], "doc_count": 1 if i == 0 else 0}
                for i, r in enumerate(ranges)
            ]
            return httpx.Response(
                200,
                json={
                    "hits": {"total": {"value": 3}, "hits": []},
                    "aggregations": {"hist": {"buckets": buckets}},
                },
            )
        hits = [{"_source": _source(i), "sort": [1.0, 10, f"id-{i:02d}"]} for i in range(self.hits)]
        return httpx.Response(200, json={"hits": {"total": {"value": 57}, "hits": hits}})


def _const(value):
    """Dependency override returning `value` (a lambda default arg would be seen by
    FastAPI as a query parameter)."""
    return lambda: value


@pytest.fixture
def fake():
    return FakeES()


@pytest.fixture
def client(fake):
    es = httpx.AsyncClient(base_url="http://es", transport=httpx.MockTransport(fake.handler))
    app.dependency_overrides[get_es] = lambda: es
    app.dependency_overrides[get_today] = lambda: TODAY
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _query(fake) -> dict:
    return fake.requests[-1]["body"]


def _filters(fake) -> list[dict]:
    return _query(fake)["query"]["bool"]["filter"]


def test_defaults_published_only_and_relevance_sort(client, fake):
    r = client.get(f"{P}/listings")
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 57 and len(body["items"]) == 2 and body["next_cursor"] is None
    item = body["items"][0]
    assert item["id"] == "id-00" and item["photos"][0] == {
        "id": "seed/a.jpg",
        "object_key": "seed/a.jpg",
        "width": 960,
        "height": 640,
    }
    assert item["nights"] is None and item["stay_total"] is None
    q = _query(fake)
    assert fake.requests[-1]["path"] == "/listings/_search"
    assert {"term": {"status": "published"}} in q["query"]["bool"]["filter"]
    assert q["query"]["bool"]["must"] == [{"match_all": {}}]
    assert q["sort"][-1] == {"listing_id": "asc"} and q["size"] == 24
    assert q["track_total_hits"] is True


def test_all_filters(client, fake):
    r = client.get(
        f"{P}/listings",
        params=[
            ("guests", 3),
            ("min_price", 100000),
            ("max_price", 900000),
            ("property_type", "Villa"),
            ("property_type", "Cabin"),
            ("room_type", "entire_place"),
            ("amenities", "wifi"),
            ("amenities", "pool"),
            ("category", "beachfront"),
            ("bedrooms", 2),
            ("beds", 3),
            ("bathrooms", 1.5),
            ("superhost", "true"),
            ("bbox", "72.5,15.0,74.5,16.0"),
        ],
    )
    assert r.status_code == 200, r.text
    f = _filters(fake)
    assert {"range": {"max_guests": {"gte": 3}}} in f
    assert {"range": {"price_per_night": {"gte": 100000, "lte": 900000}}} in f
    assert {"terms": {"property_type": ["Villa", "Cabin"]}} in f
    assert {"terms": {"room_type": ["entire_place"]}} in f
    assert {"term": {"amenities": "wifi"}} in f and {"term": {"amenities": "pool"}} in f
    assert {"term": {"categories": "beachfront"}} in f
    assert {"range": {"bedrooms": {"gte": 2}}} in f and {"range": {"bathrooms": {"gte": 1.5}}} in f
    assert {"term": {"is_superhost": True}} in f
    box = next(c for c in f if "geo_bounding_box" in c)["geo_bounding_box"]["location"]
    assert box == {
        "top_left": {"lat": 16.0, "lon": 72.5},
        "bottom_right": {"lat": 15.0, "lon": 74.5},
    }


def test_dates_exclude_intersecting_ranges_and_price_total(client, fake):
    r = client.get(f"{P}/listings", params={"check_in": "2026-12-20", "check_out": "2026-12-23"})
    assert r.status_code == 200
    q = _query(fake)["query"]["bool"]
    assert q["must_not"] == [
        {
            "range": {
                "unavailable": {"gte": "2026-12-20", "lt": "2026-12-23", "relation": "intersects"}
            }
        }
    ]
    assert {"range": {"min_nights": {"lte": 3}}} in q["filter"]
    item = r.json()["items"][1]
    assert item["nights"] == 3 and item["stay_total"] == item["price_per_night"] * 3


def test_text_query_boosts_destination(client, fake):
    client.get(f"{P}/listings", params={"q": "  Goa "})
    should = _query(fake)["query"]["bool"]["must"][0]["bool"]["should"]
    assert should[0]["multi_match"]["query"] == "Goa"
    assert "city.text^4" in should[0]["multi_match"]["fields"]
    assert should[1]["match"]["title"]["fuzziness"] == "AUTO"


@pytest.mark.parametrize("sort", list(qb.SORTS))
def test_sorts(client, fake, sort):
    assert client.get(f"{P}/listings", params={"sort": sort}).status_code == 200
    assert _query(fake)["sort"] == qb.SORTS[sort]


def test_cursor_round_trip(client):
    fake2 = FakeES(hits=2)
    es = httpx.AsyncClient(base_url="http://es", transport=httpx.MockTransport(fake2.handler))
    app.dependency_overrides[get_es] = lambda: es
    r = client.get(f"{P}/listings", params={"limit": 2})
    cursor = r.json()["next_cursor"]
    assert cursor and qb.decode_cursor(cursor) == [1.0, 10, "id-01"]
    client.get(f"{P}/listings", params={"limit": 2, "cursor": cursor})
    assert fake2.requests[-1]["body"]["search_after"] == [1.0, 10, "id-01"]


@pytest.mark.parametrize(
    "params, needle",
    [
        ({"check_in": "2026-12-20"}, "together"),
        ({"check_in": "2026-12-20", "check_out": "2026-12-20"}, "after"),
        ({"check_in": "2026-12-01", "check_out": "2026-12-03"}, "past"),
        ({"bbox": "1,2,3"}, "bbox"),
        ({"bbox": "10,20,5,30"}, "antimeridian"),
        ({"sort": "cheapest"}, "sort"),
        ({"cursor": "%%%"}, "cursor"),
        ({"limit": 500}, "limit"),
        ({"min_price": 5, "max_price": 1}, "min_price"),
        ({"guests": "many"}, "guests"),
    ],
)
def test_bad_params_400(client, params, needle):
    r = client.get(f"{P}/listings", params=params)
    assert r.status_code == 400 and needle in r.json()["detail"]


def test_missing_index_is_empty_and_es_down_is_503(client):
    for status_code, expected in ((404, 200), (500, 503)):
        f = FakeES(status=status_code)
        es = httpx.AsyncClient(base_url="http://es", transport=httpx.MockTransport(f.handler))
        app.dependency_overrides[get_es] = _const(es)
        r = client.get(f"{P}/listings")
        assert r.status_code == expected
    assert r.json()["detail"] == "Search is unavailable"


def test_price_histogram_ignores_price_filter(client, fake):
    r = client.get(f"{P}/price-histogram", params={"min_price": 200000, "guests": 2})
    assert r.status_code == 200
    h = r.json()
    assert h["min"] == 100_000 and h["max"] == 400_000 and len(h["buckets"]) == 30
    assert h["buckets"][0] == {"from": 100_000, "to": h["buckets"][1]["from"], "count": 1}
    assert h["buckets"][-1]["to"] > 400_000  # last bucket includes the max
    for req in fake.requests:
        assert not any(
            "price_per_night" in json.dumps(c) for c in req["body"]["query"]["bool"]["filter"]
        )


def test_histogram_ranges_cover_bounds():
    ranges = qb.histogram_ranges(100, 130, 30)
    assert ranges[0][0] == 100 and ranges[-1][1] > 130 and len(ranges) == 30
