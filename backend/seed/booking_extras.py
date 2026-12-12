"""P4 demo data: recent completed stays WITHOUT reviews, so the review flow and the
"leave a review" notifications can be demoed. Runs inside the booking container
after the main booking seed: `python -m seed booking-extras`.

Unlike the historical stays in seed/booking.py, these DO emit booking.completed
(through the outbox, like the scheduler does): the property service turns them into
review_eligibility rows and the notification service into "How was your stay?"
notifications. Booking ids are derived from a fixed seed, so re-running skips
stays that already exist.
"""

import logging
import random
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from seed.booking import wait_for_snapshots
from seed.generate import EPOCH, SEED, generate, seeded_uuid7
from services.booking.app.clock import today_ist
from services.booking.app.models import (
    BookedNight,
    Booking,
    ListingSnapshot,
    Outbox,
    Payment,
)
from services.booking.app.pricing import price_stay
from services.booking.app.service import BOOKING_COMPLETED, booking_payload, nights_between
from shared.db import Database
from shared.events import add_outbox_event
from shared.ids import new_id

log = logging.getLogger("seed.booking_extras")
N_STAYS = 20
ATTEMPTS = 25  # listings/dates tried per guest before giving up on a free slot


def run(db: Database) -> int:
    data = generate()
    wait_for_snapshots(db, {li.id for li in data.listings})
    # Same order as the demo login picker (non-hosts sorted by name), so the first
    # guests someone is likely to pick all have a stay to review.
    guests = sorted(data.guests, key=lambda u: u.name)
    id_rng = random.Random(SEED + 40)
    ids = [seeded_uuid7(id_rng, EPOCH) for _ in range(N_STAYS)]
    rng = random.Random(SEED + 41)
    today = today_ist()
    made = 0
    with db.write() as s:
        for i, booking_id in enumerate(ids):
            if s.get(Booking, booking_id) is not None:
                continue
            guest = guests[i % len(guests)]
            for _ in range(ATTEMPTS):
                listing = rng.choice(data.listings)
                snap = s.get(ListingSnapshot, listing.id)
                if snap is None or snap.deleted or snap.status != "published":
                    continue
                nights = max(snap.min_nights, rng.randint(2, 4))
                check_out = today - timedelta(days=rng.randint(1, 28))
                check_in = check_out - timedelta(days=nights)
                taken = s.scalar(
                    select(BookedNight.night).where(
                        BookedNight.listing_id == listing.id,
                        BookedNight.night >= check_in,
                        BookedNight.night < check_out,
                    )
                )
                if taken is None:
                    break
            else:
                log.warning("no free slot found for extra stay %d", i)
                continue
            price = price_stay(snap.price_per_night, nights, snap.cleaning_fee)
            booked_at = datetime.combine(check_in, datetime.min.time(), UTC) - timedelta(days=21)
            b = Booking(
                id=booking_id,
                listing_id=listing.id,
                guest_id=guest.id,
                guest_name=guest.name,
                host_id=snap.host_id,
                check_in=check_in,
                check_out=check_out,
                guests=rng.randint(1, snap.max_guests),
                status="completed",
                nightly_rate=price.nightly_rate,
                nights=nights,
                cleaning_fee=price.cleaning_fee,
                service_fee=price.service_fee,
                taxes=price.taxes,
                total=price.total,
                currency=snap.currency,
                idempotency_key=f"seed-extra-{booking_id}",
                version=2,
                created_at=booked_at,
                updated_at=booked_at,
            )
            s.add(b)
            s.flush()
            s.add_all(
                BookedNight(listing_id=listing.id, night=d, booking_id=booking_id)
                for d in nights_between(check_in, check_out)
            )
            s.add(
                Payment(
                    id=new_id(),
                    booking_id=booking_id,
                    status="succeeded",
                    amount=price.total,
                    card_last4="4242",
                    created_at=booked_at,
                )
            )
            add_outbox_event(
                s,
                Outbox,
                event_type=BOOKING_COMPLETED,
                aggregate_id=booking_id,
                version=b.version,
                payload=booking_payload(b),
            )
            made += 1
    log.info("seeded %d completed stays awaiting reviews", made)
    return made
