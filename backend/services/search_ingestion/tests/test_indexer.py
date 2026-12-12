"""Unit tests for event -> ES update mapping and the ingestion retry/DLQ policy."""

import json

import httpx
import pytest

from services.search_ingestion.indexer import (
    BOOKING_SCRIPT,
    LISTING_SCRIPT,
    Indexer,
    build_update,
    listing_doc,
)
from services.search_ingestion.main import Ingestor


def listing_payload(**over) -> dict:
    p = {
        "listing_id": "L1",
        "host_id": "H1",
        "host_name": "Asha",
        "is_superhost": True,
        "title": "Sea view villa",
        "description": "Lovely",
        "property_type": "Villa",
        "room_type": "entire_place",
        "max_guests": 6,
        "bedrooms": 3,
        "beds": 3,
        "bathrooms": 2.5,
        "price_per_night": 800_000,
        "cleaning_fee": 100_000,
        "currency": "INR",
        "min_nights": 2,
        "city": "Goa",
        "state": "Goa",
        "country": "India",
        "lat": 15.5,
        "lng": 73.8,
        "status": "published",
        "rating_avg": 4.9,
        "review_count": 12,
        "amenities": ["pool", "wifi"],
        "categories": ["beachfront"],
        "photos": [{"key": "seed/x.jpg", "width": 960, "height": 640}],
        "deleted": False,
    }
    p.update(over)
    return p


def env(event_type: str, payload: dict, version: int = 1, event_id: str = "e1") -> dict:
    return {
        "event_id": event_id,
        "event_type": event_type,
        "aggregate_id": "x",
        "occurred_at": "2026-12-13T00:00:00Z",
        "version": version,
        "payload": payload,
    }


def booking_payload(**over) -> dict:
    p = {
        "booking_id": "B1",
        "listing_id": "L1",
        "guest_id": "G",
        "host_id": "H1",
        "check_in": "2027-01-10",
        "check_out": "2027-01-13",
        "guests": 2,
        "status": "confirmed",
        "total": 1,
        "currency": "INR",
    }
    p.update(over)
    return p


def test_listing_event_builds_guarded_scripted_upsert():
    doc_id, body = build_update(env("listing.updated", listing_payload(), version=7))
    assert doc_id == "L1" and body["scripted_upsert"] is True and body["upsert"] == {}
    assert body["script"]["source"] == LISTING_SCRIPT
    params = body["script"]["params"]
    assert params["version"] == 7
    assert params["doc"]["location"] == {"lat": 15.5, "lon": 73.8}
    assert params["doc"]["status"] == "published" and "deleted" not in params["doc"]


def test_deleted_listing_is_kept_with_status_deleted():
    assert listing_doc(listing_payload(deleted=True))["status"] == "deleted"
    _, body = build_update(env("listing.deleted", listing_payload(deleted=True), version=3))
    assert body["script"]["params"]["doc"]["status"] == "deleted"


@pytest.mark.parametrize(
    "etype, active",
    [("booking.confirmed", True), ("booking.cancelled", False), ("booking.completed", False)],
)
def test_booking_events(etype, active):
    doc_id, body = build_update(env(etype, booking_payload(), version=2))
    assert doc_id == "L1" and body["script"]["source"] == BOOKING_SCRIPT
    p = body["script"]["params"]
    assert p == {
        "listing_id": "L1",
        "booking_id": "B1",
        "version": 2,
        "active": active,
        "gte": "2027-01-10",
        "lt": "2027-01-13",
    }


def test_unknown_event_skipped():
    assert build_update(env("listing.p0_smoke", {})) is None


class FakeDLQ:
    def __init__(self):
        self.sent = []

    async def start(self): ...
    async def stop(self): ...

    async def publish(self, topic, key, value):
        self.sent.append((topic, key, value))


def make_ingestor(responses):
    """Indexer whose ES returns the given responses in order (an Exception = raise it)."""
    calls = []

    def handler(request):
        calls.append(json.loads(request.content))
        r = responses[min(len(calls) - 1, len(responses) - 1)]
        if isinstance(r, Exception):
            raise r
        return r

    es = httpx.AsyncClient(base_url="http://es", transport=httpx.MockTransport(handler))
    dlq = FakeDLQ()
    return Ingestor(Indexer(es, index="listings"), dlq, max_backoff=0.01), dlq, calls


async def test_success_and_skip():
    ing, dlq, calls = make_ingestor([httpx.Response(200, json={"result": "created"})])
    raw = json.dumps(env("listing.created", listing_payload())).encode()
    assert await ing.process("property-events", raw) == "created"
    raw = json.dumps(env("listing.p0_smoke", {})).encode()
    assert await ing.process("property-events", raw) == "skipped"
    assert len(calls) == 1 and dlq.sent == []


async def test_transient_errors_retried_until_es_is_back(monkeypatch):
    monkeypatch.setattr("services.search_ingestion.main.asyncio.sleep", _no_sleep)
    ing, dlq, calls = make_ingestor(
        [
            httpx.ConnectError("down"),
            httpx.Response(503, text="busy"),
            httpx.Response(429, text="slow"),
            httpx.Response(200, json={"result": "noop"}),
        ]
    )
    raw = json.dumps(env("booking.confirmed", booking_payload())).encode()
    assert await ing.process("booking-events", raw) == "noop"
    assert len(calls) == 4 and dlq.sent == []


async def test_rejected_event_dead_lettered_after_retries(monkeypatch):
    monkeypatch.setattr("services.search_ingestion.main.asyncio.sleep", _no_sleep)
    ing, dlq, calls = make_ingestor([httpx.Response(400, json={"error": "script"})])
    raw = json.dumps(env("booking.confirmed", booking_payload())).encode()
    assert await ing.process("booking-events", raw) == "dlq"
    assert len(calls) == 3
    topic, key, value = dlq.sent[0]
    assert topic == "booking-events.dlq" and key == "x" and "400" in value["error"]


async def test_bad_payload_and_garbage_dead_lettered(monkeypatch):
    monkeypatch.setattr("services.search_ingestion.main.asyncio.sleep", _no_sleep)
    ing, dlq, calls = make_ingestor([httpx.Response(200, json={"result": "updated"})])
    assert await ing.process("property-events", b"not json") == "dlq"
    raw = json.dumps(env("listing.created", {"listing_id": "L1"})).encode()  # missing fields
    assert await ing.process("property-events", raw) == "dlq"
    assert calls == [] and [t for t, *_ in dlq.sent] == ["property-events.dlq"] * 2


async def _no_sleep(_):
    return None
