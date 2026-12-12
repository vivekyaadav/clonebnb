"""REQUIRED: 50 concurrent requests for the same dates -> exactly 1 success, 49 x 409.

Each thread has its own HTTP client, guest token and idempotency key, and all
threads are released at the same instant by a Barrier, so the requests really
overlap inside the service (thread pool + SQLite file DB with WAL).
"""

import threading
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from services.booking.app.models import BookedNight, Booking, ListingCalendar

from .conftest import LISTING_ID, TODAY, auth

N = 50


def test_50_concurrent_bookings_same_dates(app, apply_event, db):
    from .conftest import listing_envelope

    apply_event(listing_envelope())
    body = {
        "listing_id": LISTING_ID,
        "check_in": "2026-12-20",
        "check_out": "2026-12-23",
        "guests": 2,
        "card_number": "4242424242424242",
    }
    barrier = threading.Barrier(N)

    with TestClient(app):  # runs the lifespan once (opens app.state.db)
        clients = [TestClient(app) for _ in range(N)]
        headers = [auth(f"guest-{i}", name=f"Guest {i}") for i in range(N)]

        def attempt(i: int) -> int:
            barrier.wait()  # release all 50 requests together
            r = clients[i].post(
                "/api/booking/bookings",
                headers=headers[i],
                json={**body, "idempotency_key": f"concurrency-{i:03d}"},
            )
            assert r.status_code == 201 or r.json()["detail"] == "Those dates were just booked"
            return r.status_code

        with ThreadPoolExecutor(max_workers=N) as pool:
            codes = Counter(pool.map(attempt, range(N)))

    print(
        f"\n{N} concurrent requests: {codes[201]} x 201, {codes[409]} x 409 "
        f"(today={TODAY}, other={sum(v for k, v in codes.items() if k not in (201, 409))})"
    )
    assert codes == Counter({201: 1, 409: N - 1})
    with db.read() as s:  # the database agrees: one booking, three nights, one version bump
        assert s.scalar(select(func.count()).select_from(Booking)) == 1
        assert s.scalar(select(func.count()).select_from(BookedNight)) == 3
        assert s.get(ListingCalendar, LISTING_ID).version == 1
