"""Live proof of the booking lock: 50 simultaneous bookings of the same dates.

Usage (stack running):  python scripts/concurrency_demo.py [BASE_URL]   (default http://localhost:8080)
Needs only the standard library + httpx.

1. picks a published listing and finds a 3-night window with no booked nights
2. logs in as every demo user who is not that listing's host (46 seeded users -> 45)
   and reuses logins round-robin until there are 50 requesters, each request with
   its own idempotency key (so none is treated as a retry)
3. fires all 50 POST /api/booking/bookings at once and prints the status counts.
Expected: exactly one 201 and 49 x 409 "Those dates were just booked".
"""

import asyncio
import sys
import uuid
from collections import Counter
from datetime import date, timedelta

import httpx

N = 50
NIGHTS = 3


async def find_free_window(c: httpx.AsyncClient, listing: dict) -> tuple[date, date]:
    start = date.today() + timedelta(days=30)
    r = await c.get(
        f"/api/booking/listings/{listing['id']}/availability",
        params={"start": start.isoformat(), "end": (start + timedelta(days=300)).isoformat()},
    )
    r.raise_for_status()
    avail = r.json()
    taken = {date.fromisoformat(d) for d in avail["unavailable"]}
    nights = max(NIGHTS, avail["min_nights"])
    day = start
    while any(day + timedelta(days=i) in taken for i in range(nights)):
        day += timedelta(days=1)
    return day, day + timedelta(days=nights)


async def main(base: str) -> int:
    async with httpx.AsyncClient(base_url=base, timeout=60) as c:
        listing = (await c.get("/api/property/listings", params={"limit": 1})).json()["items"][0]
        detail = (await c.get(f"/api/property/listings/{listing['id']}")).json()
        host_id = detail.get("host", {}).get("id") or detail.get("host_id")
        check_in, check_out = await find_free_window(c, listing)

        users = [
            u for u in (await c.get("/api/property/auth/demo-users")).json() if u["id"] != host_id
        ]
        logins = await asyncio.gather(
            *(c.post("/api/property/auth/demo-login", json={"user_id": u["id"]}) for u in users)
        )
        tokens = [r.json()["access_token"] for r in logins]
        print(
            f"listing {listing['id']} ({listing.get('title', '')}), {check_in} -> {check_out}, "
            f"{len(tokens)} distinct users for {N} requests"
        )

        start = asyncio.Event()

        async def attempt(i: int) -> tuple[int, str]:
            await start.wait()
            r = await c.post(
                "/api/booking/bookings",
                headers={"Authorization": f"Bearer {tokens[i % len(tokens)]}"},
                json={
                    "listing_id": listing["id"],
                    "check_in": check_in.isoformat(),
                    "check_out": check_out.isoformat(),
                    "guests": 1,
                    "idempotency_key": f"demo-{uuid.uuid4()}",
                    "card_number": "4242424242424242",
                },
            )
            return r.status_code, r.json().get("detail", "")

        tasks = [asyncio.create_task(attempt(i)) for i in range(N)]
        await asyncio.sleep(0.1)
        start.set()  # release all 50 at once
        results = await asyncio.gather(*tasks)

    counts = Counter(code for code, _ in results)
    print(
        f"{N} concurrent requests: "
        + ", ".join(f"{n} x {code}" for code, n in sorted(counts.items()))
    )
    for detail in sorted({d for code, d in results if code != 201}):
        print(f"  detail: {detail}")
    return 0 if counts == Counter({201: 1, 409: N - 1}) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080")))
