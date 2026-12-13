"""Seeds bookings.db. Runs inside the booking container, after the property seed.

Listing data comes from this service's own listing_snapshot (filled by property
events), never from properties.db, so the seed respects database-per-service.

(a) Past stays: one completed booking per seeded review (booking.id =
    review.booking_id), so every review points at a real stay. These are written
    directly WITHOUT outbox events: they are history, and nothing downstream needs
    to react to them (search only cares about future availability; reviews already
    exist, so no review_eligibility is needed).
(b) Future stays: ~30 confirmed bookings made through service.create_booking, the
    same code path as the API, so they emit booking.confirmed events (the search
    index needs them to hide booked dates).
"""

import logging
import random
import time
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select

from seed.generate import SEED, SeedListing, generate, generate_extra
from services.booking.app.clock import today_ist
from services.booking.app.models import BookedNight, Booking, ListingSnapshot, Payment
from services.booking.app.pricing import price_stay
from services.booking.app.service import BookingError, StayRequest, create_booking, nights_between
from shared.db import Database
from shared.ids import new_id

log = logging.getLogger("seed.booking")
WAIT_SECONDS = 180
N_FUTURE = 30


def wait_for_snapshots(db: Database, listing_ids: set[str], timeout: float = WAIT_SECONDS) -> None:
    deadline = time.monotonic() + timeout
    while True:
        with db.read() as s:
            have = s.scalar(
                select(func.count())
                .select_from(ListingSnapshot)
                .where(ListingSnapshot.listing_id.in_(listing_ids))
            )
        if have == len(listing_ids):
            return
        if time.monotonic() > deadline:
            raise SystemExit(
                f"only {have}/{len(listing_ids)} listing snapshots after {timeout}s; "
                "is the property seed done and the booking consumer running?"
            )
        log.info("waiting for listing snapshots: %d/%d", have, len(listing_ids))
        time.sleep(2)


def seed_past_stays(db: Database, listings: list[SeedListing] | None = None) -> int:
    """Completed bookings behind the reviews of `listings` (default: the base catalogue)."""
    data = generate()
    names = {u.id: u.name for u in data.users}
    n = 0
    with db.write() as s:
        for listing in data.listings if listings is None else listings:
            snap = s.get(ListingSnapshot, listing.id)
            for r in listing.reviews:
                nights = (r.check_out - r.check_in).days
                price = price_stay(snap.price_per_night, nights, snap.cleaning_fee)
                booked_at = datetime.combine(r.check_in, datetime.min.time(), UTC) - timedelta(
                    days=30
                )
                s.add(
                    Booking(
                        id=r.booking_id,
                        listing_id=listing.id,
                        guest_id=r.author_id,
                        guest_name=names[r.author_id],
                        host_id=snap.host_id,
                        check_in=r.check_in,
                        check_out=r.check_out,
                        guests=r.guests,
                        status="completed",
                        nightly_rate=price.nightly_rate,
                        nights=nights,
                        cleaning_fee=price.cleaning_fee,
                        service_fee=price.service_fee,
                        taxes=price.taxes,
                        total=price.total,
                        currency=snap.currency,
                        idempotency_key=f"seed-past-{r.booking_id}",
                        version=2,
                        created_at=booked_at,
                        updated_at=r.created_at,
                    )
                )
                s.flush()
                s.add_all(
                    BookedNight(listing_id=listing.id, night=d, booking_id=r.booking_id)
                    for d in nights_between(r.check_in, r.check_out)
                )
                s.add(
                    Payment(
                        id=new_id(),
                        booking_id=r.booking_id,
                        status="succeeded",
                        amount=price.total,
                        card_last4="4242",
                        created_at=booked_at,
                    )
                )
                n += 1
    return n


def seed_future_stays(db: Database) -> int:
    data = generate()
    rng = random.Random(SEED + 2)
    today = today_ist()
    made = 0
    for listing in rng.sample(data.listings, k=min(N_FUTURE, len(data.listings))):
        guest = rng.choice(data.guests)  # guests are never hosts
        nights = max(listing.min_nights, rng.randint(2, 5))
        check_in = today + timedelta(days=rng.randint(7, 120))
        req = StayRequest(
            listing.id,
            check_in,
            check_in + timedelta(days=nights),
            rng.randint(1, listing.max_guests),
        )
        try:
            create_booking(
                db,
                req,
                guest_id=guest.id,
                guest_name=guest.name,
                idempotency_key=f"seed-future-{listing.id}",
                card_number="4242424242424242",
                today=today,
            )
            made += 1
        except BookingError as exc:
            log.warning("skipped future booking for %s: %s", listing.id, exc.detail)
    return made


def run(db: Database) -> None:
    data = generate()
    wait_for_snapshots(db, {li.id for li in data.listings})
    with db.read() as s:
        if s.scalar(select(func.count()).select_from(Booking)):
            log.info("bookings.db already seeded, skipping")
            return
    past = seed_past_stays(db)
    future = seed_future_stays(db)
    log.info("seeded %d completed past stays and %d upcoming bookings", past, future)


def run_extra_stays(db: Database) -> None:
    """Past stays behind the extra homes' reviews (after python -m seed extra-homes).
    Waits until the booking consumer has their listing snapshots; idempotent."""
    extra = generate_extra()
    wait_for_snapshots(db, {li.id for li in extra})
    first = next(r.booking_id for li in extra for r in li.reviews)
    with db.read() as s:
        if s.get(Booking, first) is not None:
            log.info("extra homes' past stays already seeded, skipping")
            return
    log.info("seeded %d completed past stays for the extra homes", seed_past_stays(db, extra))
