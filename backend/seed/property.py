"""Seeds properties.db and the photo bucket. Runs inside the property container."""

import json
import logging
from pathlib import Path

import httpx
from botocore.exceptions import ClientError
from sqlalchemy import func, select

from seed import catalog
from seed.generate import EXTRA_PHOTOS_FILE, PHOTOS_FILE, SeedListing, generate, generate_extra
from services.property.app import models as m
from services.property.app.aggregates import qualifies_as_superhost, recompute_superhost
from services.property.app.events import (
    LISTING_CREATED,
    LISTING_UPDATED,
    backfill_user_event_id,
    emit_listing_event,
    emit_user_event,
)
from services.property.app.settings import get_settings
from services.property.app.storage import s3_client
from shared.db import Database, utcnow
from shared.ids import new_id

log = logging.getLogger("seed.property")
CACHE_DIR = Path("/data/seed-cache")  # persistent volume: download each photo only once


def upload_photos(manifest: Path = PHOTOS_FILE) -> None:
    """Copy every photo in `manifest` to the bucket (skips ones already there)."""
    settings = get_settings()
    s3 = s3_client(settings)
    photos = json.loads(manifest.read_text())["photos"]
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    uploaded = 0
    # local_address=0.0.0.0 forces IPv4: Docker's default network has no IPv6 route.
    transport = httpx.HTTPTransport(local_address="0.0.0.0", retries=3)
    with httpx.Client(
        timeout=60, transport=transport, headers={"User-Agent": "clonebnb-seed"}
    ) as http:
        for p in photos:
            try:
                s3.head_object(Bucket=settings.s3_bucket, Key=p["key"])
                continue  # already in the bucket
            except ClientError as exc:
                if exc.response["Error"]["Code"] not in ("404", "NoSuchKey", "NotFound"):
                    raise
            cached = CACHE_DIR / Path(p["key"]).name
            if not cached.exists():
                r = http.get(p["url"], follow_redirects=True)
                r.raise_for_status()
                cached.write_bytes(r.content)
            s3.put_object(
                Bucket=settings.s3_bucket,
                Key=p["key"],
                Body=cached.read_bytes(),
                ContentType="image/jpeg",
            )
            uploaded += 1
    log.info("photos: %d uploaded, %d already present", uploaded, len(photos) - uploaded)


def seed_database(db: Database) -> None:
    with db.write() as s:
        if s.scalar(select(func.count()).select_from(m.User)):
            log.info("properties.db already seeded, skipping")
            return
        data = generate()

        categories = {
            slug: m.Category(id=new_id(), slug=slug, name=name, icon=icon)
            for slug, name, icon in catalog.CATEGORIES
        }
        amenities = {
            code: m.Amenity(id=new_id(), code=code, name=name, category=cat, icon=icon)
            for code, name, cat, icon in catalog.AMENITIES
        }
        s.add_all([*categories.values(), *amenities.values()])

        users = {
            u.id: m.User(
                id=u.id,
                name=u.name,
                email=u.email,
                is_host=u.is_host,
                host_since=u.host_since,
                bio=u.bio,
                created_at=u.created_at,
            )
            for u in data.users
        }
        s.add_all(users.values())

        listings = []
        for sl in data.listings:
            listing = _listing_row(sl, users[sl.host_id], amenities, categories)
            s.add(listing)
            s.add_all(_review_rows(sl))
            listings.append(listing)

        # Superhost: enough reviews across all their listings and a high average.
        for host in (u for u in users.values() if u.is_host):
            reviews = [
                r.rating for sl in data.listings if sl.host_id == host.id for r in sl.reviews
            ]
            host.is_superhost = qualifies_as_superhost(
                len(reviews), sum(reviews) / len(reviews) if reviews else None
            )

        s.flush()
        for listing in listings:  # same transaction: listings + their events, or nothing
            emit_listing_event(s, listing, LISTING_CREATED)
        for user in users.values():
            emit_user_event(s, user, event_id=backfill_user_event_id(user.id))

        log.info(
            "seeded %d users, %d listings, %d reviews, %d superhosts",
            len(users),
            len(listings),
            sum(len(sl.reviews) for sl in data.listings),
            sum(1 for u in users.values() if u.is_superhost),
        )


def _listing_row(
    sl: SeedListing,
    host: m.User,
    amenities: dict[str, m.Amenity],
    categories: dict[str, m.Category],
) -> m.Listing:
    ratings = [r.rating for r in sl.reviews]
    return m.Listing(
        id=sl.id,
        host=host,
        title=sl.title,
        description=sl.description,
        property_type=sl.property_type,
        room_type=sl.room_type,
        max_guests=sl.max_guests,
        bedrooms=sl.bedrooms,
        beds=sl.beds,
        bathrooms=sl.bathrooms,
        price_per_night=sl.price_per_night,
        cleaning_fee=sl.cleaning_fee,
        currency="INR",
        min_nights=sl.min_nights,
        address=sl.address,
        city=sl.city,
        state=sl.state,
        country="India",
        lat=sl.lat,
        lng=sl.lng,
        status="published",
        rating_avg=round(sum(ratings) / len(ratings), 2) if ratings else None,
        review_count=len(ratings),
        version=1,
        created_at=sl.created_at,
        updated_at=sl.created_at,
        photos=[
            m.ListingPhoto(id=p.id, object_key=p.key, width=p.width, height=p.height, position=i)
            for i, p in enumerate(sl.photos)
        ],
        amenities=[amenities[a] for a in sl.amenities],
        categories=[categories[cat] for cat in sl.categories],
    )


def _review_rows(sl: SeedListing) -> list[m.Review]:
    return [
        m.Review(
            id=r.id,
            listing_id=sl.id,
            booking_id=r.booking_id,
            author_id=r.author_id,
            rating=r.rating,
            body=r.body,
            created_at=r.created_at,
            **r.sub,
        )
        for r in sl.reviews
    ]


def seed_extra_homes(db: Database) -> int:
    """Add the 30 extra homes (generate_extra) to an already seeded properties.db.

    Idempotent: does nothing once they exist. Never changes existing listings except
    when a host's superhost badge changes with the new reviews; then, exactly like a new
    review in the app, their other listings get a version bump + listing.updated and
    the host a user.upserted, so search and notifications stay in step.
    """
    extra = generate_extra()
    with db.write() as s:
        if s.get(m.Listing, extra[0].id) is not None:
            log.info("extra homes already seeded, skipping")
            return 0
        if not s.scalar(select(func.count()).select_from(m.User)):
            raise SystemExit("seed the property database first")
        amenities = {a.code: a for a in s.scalars(select(m.Amenity))}
        categories = {c.slug: c for c in s.scalars(select(m.Category))}
        listings = []
        for sl in extra:
            listing = _listing_row(sl, s.get(m.User, sl.host_id), amenities, categories)
            s.add(listing)
            s.flush()  # Review has no relationship to Listing, so insert the listing first
            s.add_all(_review_rows(sl))
            listings.append(listing)
        s.flush()

        # Badges first, so the new listings' created events already carry them.
        new_ids = {li.id for li in listings}
        badges = 0
        for host in sorted({li.host for li in listings}, key=lambda u: u.id):
            if not recompute_superhost(s, host):
                continue
            badges += 1
            others = s.scalars(
                select(m.Listing).where(
                    m.Listing.host_id == host.id,
                    m.Listing.id.not_in(new_ids),
                    m.Listing.deleted_at.is_(None),
                )
            ).all()
            for li in others:
                li.version += 1
                li.updated_at = utcnow()
                emit_listing_event(s, li, LISTING_UPDATED)
            emit_user_event(s, host)
        for listing in listings:  # same transaction: listings + their events, or nothing
            emit_listing_event(s, listing, LISTING_CREATED)
    log.info(
        "extra homes: %d listings, %d reviews, %d superhost changes",
        len(extra),
        sum(len(sl.reviews) for sl in extra),
        badges,
    )
    return len(extra)


def backfill_user_events(db: Database) -> int:
    """Emit user.upserted for every user (for databases seeded before P4). Event ids
    are deterministic, so re-running adds nothing."""
    added = 0
    with db.write() as s:
        existing = set(
            s.scalars(select(m.Outbox.event_id).where(m.Outbox.event_type == "user.upserted"))
        )
        for user in s.scalars(select(m.User).order_by(m.User.id)):
            event_id = backfill_user_event_id(user.id)
            if event_id not in existing:
                emit_user_event(s, user, event_id=event_id)
                added += 1
    log.info("user.upserted backfill: %d events added", added)
    return added


def run(db: Database) -> None:
    upload_photos()
    seed_database(db)


def run_extra_homes(db: Database) -> None:
    upload_photos()  # skips photos already in the bucket
    upload_photos(EXTRA_PHOTOS_FILE)
    seed_extra_homes(db)
