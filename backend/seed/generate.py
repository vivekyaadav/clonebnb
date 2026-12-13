"""Deterministic demo-data generator (pure: no I/O, no DB).

Same seed -> same users, listings, photos, reviews and IDs on every run. This lets
the property seeder (P1) and the booking seeder (P2) each write their own database
while agreeing on IDs: e.g. each review's booking_id is a past stay that the
booking seeder recreates.

IDs are UUIDv7 built from a fixed timestamp plus seeded random bits, so they are
both reproducible and time-ordered like real ones.
"""

import json
import random
import re
import uuid
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from functools import cache
from pathlib import Path

from seed import catalog as c

SEED = 20261213
N_LISTINGS = 60
N_EXTRA = 30
PHOTOS_FILE = Path(__file__).with_name("photos.json")
EXTRA_PHOTOS_FILE = Path(__file__).with_name("photos_extra.json")
EPOCH = datetime(2026, 12, 1, tzinfo=UTC)  # fixed "now" for history, keeps output stable


def seeded_uuid7(rng: random.Random, at: datetime) -> str:
    """RFC 9562 UUIDv7: 48-bit unix ms timestamp, version 7, variant 10, random rest."""
    ms = int(at.timestamp() * 1000)
    value = (ms & ((1 << 48) - 1)) << 80
    value |= 0x7 << 76
    value |= rng.getrandbits(12) << 64
    value |= 0b10 << 62
    value |= rng.getrandbits(62)
    return str(uuid.UUID(int=value))


@dataclass
class SeedUser:
    id: str
    name: str
    email: str
    is_host: bool
    host_since: date | None
    bio: str | None
    created_at: datetime


@dataclass
class SeedPhoto:
    id: str
    key: str
    width: int
    height: int


@dataclass
class SeedReview:
    id: str
    booking_id: str
    author_id: str
    rating: int
    sub: dict[str, int]
    body: str
    check_in: date
    check_out: date
    guests: int
    created_at: datetime


@dataclass
class SeedListing:
    id: str
    host_id: str
    theme: str
    title: str
    description: str
    property_type: str
    room_type: str
    max_guests: int
    bedrooms: int
    beds: int
    bathrooms: float
    price_per_night: int  # paise
    cleaning_fee: int  # paise
    min_nights: int
    address: str
    city: str
    state: str
    lat: float
    lng: float
    created_at: datetime
    amenities: list[str]
    categories: list[str]
    photos: list[SeedPhoto]
    reviews: list[SeedReview] = field(default_factory=list)


@dataclass
class SeedData:
    hosts: list[SeedUser]
    guests: list[SeedUser]
    listings: list[SeedListing]

    @property
    def users(self) -> list[SeedUser]:
        return self.hosts + self.guests


def _email(name: str) -> str:
    return re.sub(r"[^a-z.]", "", name.lower().replace(" ", ".")) + "@example.com"


def _photo_groups() -> dict[str, list[dict]]:
    groups: dict[str, list[dict]] = {}
    for p in json.loads(PHOTOS_FILE.read_text())["photos"]:
        for g in p["groups"]:
            groups.setdefault(g, []).append(p)
    return groups


def _rounded_price(rng: random.Random, lo: int, hi: int) -> int:
    rupees = rng.randint(lo, hi)
    return (rupees // 100 * 100 - 1 if rupees > 1000 else rupees) * 100  # e.g. 4,499 -> paise


def _users(rng: random.Random) -> tuple[list[SeedUser], list[SeedUser]]:
    hosts, guests = [], []
    for i, name in enumerate(c.HOST_NAMES):
        since = date(2016, 1, 1) + timedelta(days=rng.randint(0, 365 * 8))
        created = datetime.combine(since, datetime.min.time(), UTC)
        hosts.append(
            SeedUser(
                seeded_uuid7(rng, created),
                name,
                _email(name),
                True,
                since,
                c.HOST_BIOS[i % len(c.HOST_BIOS)],
                created,
            )
        )
    for name in c.GUEST_NAMES:
        created = datetime(2019, 1, 1, tzinfo=UTC) + timedelta(days=rng.randint(0, 365 * 5))
        guests.append(
            SeedUser(seeded_uuid7(rng, created), name, _email(name), False, None, None, created)
        )
    return hosts, guests


def _reviews(
    rng: random.Random, listing: SeedListing, host_name: str, guests: list[SeedUser]
) -> list[SeedReview]:
    """Past stays + reviews. Quality varies per listing so ratings differ (4.3-5.0)."""
    n = rng.choice([0, 0, 3, 5, 8, 12, 15, 20, 26, 34]) if rng.random() > 0.08 else 0
    quality = rng.uniform(0.55, 0.98)  # probability a given sub-rating is 5 stars
    reviews: list[SeedReview] = []
    # stays are spread over the two years before EPOCH, never overlapping
    cursor = EPOCH - timedelta(days=730)
    for _ in range(n):
        cursor += timedelta(days=rng.randint(4, max(5, 700 // max(n, 1))))
        nights = max(listing.min_nights, rng.randint(1, 5))
        check_in = cursor.date()
        check_out = check_in + timedelta(days=nights)
        cursor += timedelta(days=nights)
        if check_out >= EPOCH.date():
            break
        sub = {
            k: 5 if rng.random() < quality else rng.choice([4, 4, 4, 3])
            for k in ("cleanliness", "accuracy", "check_in", "communication", "location", "value")
        }
        rating = round(sum(sub.values()) / 6)
        parts = [
            rng.choice(c.REVIEW_OPENERS),
            rng.choice(c.REVIEW_THEME_LINES[listing.theme]),
            rng.choice(c.REVIEW_HOST_LINES).format(host=host_name.split()[0]),
        ]
        if rating < 5 and rng.random() < 0.6:
            parts.append(rng.choice(c.REVIEW_NITPICKS))
        written = datetime.combine(check_out, datetime.min.time(), UTC) + timedelta(
            days=rng.randint(1, 6), hours=rng.randint(8, 22)
        )
        author = rng.choice(guests)
        reviews.append(
            SeedReview(
                id=seeded_uuid7(rng, written),
                booking_id=seeded_uuid7(rng, written - timedelta(days=30)),
                author_id=author.id,
                rating=rating,
                sub=sub,
                body=" ".join(parts),
                check_in=check_in,
                check_out=check_out,
                guests=rng.randint(1, listing.max_guests),
                created_at=written,
            )
        )
    return reviews


def _lng_offset(offset: float, lng: float, themes: list[str]) -> float:
    """Scatter beach stays landward only, so map pins don't land in the sea.

    Beach towns' reference points sit on the shoreline: on India's west coast
    the land is east (+lng), on the east coast (lng > 78) it is west (-lng).
    """
    if "beach" not in themes:
        return offset
    inland = max(abs(offset), 0.005)  # at least ~500 m from the shoreline point
    return inland if lng < 78 else -inland


def _listing(
    rng: random.Random,
    dest: tuple,
    theme: str,
    host: SeedUser,
    guests: list[SeedUser],
    groups: dict[str, list[dict]],
    hero: dict,
    titles: set[str],
    created_from: datetime,
) -> SeedListing:
    """One listing (with its past reviews) at a destination, in the given theme.

    The order of rng calls is part of the output: changing it changes every later ID.
    """
    city, state, lat, lng, themes, areas = dest
    t = c.THEMES[theme]
    while True:  # re-draw until the title is unique across the catalogue
        ptype = rng.choice(t["types"])
        adj = rng.choice(c.ADJECTIVES)
        area = rng.choice(areas)
        type_text = ptype if ptype.startswith("A-") else ptype.lower()  # keep "A-frame"
        title = rng.choice(t["titles"]).format(adj=adj, type=type_text, area=area)
        title = title[0].upper() + title[1:]
        if title not in titles:
            titles.add(title)
            break
    bedrooms = 1 if ptype in ("Studio", "Tiny home", "A-frame") else rng.randint(1, 5)
    beds = bedrooms + rng.randint(0, 2)
    max_guests = min(16, beds * 2)
    room_type = "private_room" if ptype == "Homestay" else "entire_place"
    lo, hi = t["price"]
    price = _rounded_price(rng, lo + bedrooms * 400, hi if bedrooms > 2 else (lo + hi) // 2)
    description = "\n\n".join(
        [
            t["opener"].format(adj_l=adj.lower(), type_l=ptype.lower(), city=city),
            f"The space: {bedrooms} bedroom{'s' if bedrooms > 1 else ''} with {beds} bed"
            f"{'s' if beds > 1 else ''}, sleeps up to {max_guests}. "
            "Linen, towels and toiletries are provided, and the home is cleaned "
            "professionally between every stay.",
            f"The neighbourhood: you're in {area}, {city}. Cafés, markets and local favourites "
            "are close by, and we're happy to arrange airport or station pickups.",
            "Guest access: the entire home is yours. Self check-in details are shared a day "
            "before arrival.",
        ]
    )

    # photos: the cover photo, then rooms and views
    picks = [hero]
    for g, k in (
        ("room:living", 1),
        ("room:bedroom", min(2, bedrooms)),
        ("room:kitchen", 1),
        (t["view"], 2),
        ("room:bathroom", 1 if rng.random() < 0.4 else 0),
    ):
        pool = [p for p in groups[g] if p not in picks]
        picks += rng.sample(pool, min(k, len(pool)))
    created = created_from + timedelta(hours=rng.randint(0, 23))
    listing_id = seeded_uuid7(rng, created)
    photos = [
        SeedPhoto(seeded_uuid7(rng, created), p["key"], p["width"], p["height"]) for p in picks
    ]

    amenities = sorted(
        set(c.ESSENTIALS)
        | set(rng.sample(t["amenities"], k=min(len(t["amenities"]), rng.randint(4, 7))))
    )
    categories = list(t["categories"][: rng.randint(1, len(t["categories"]))])

    listing = SeedListing(
        id=listing_id,
        host_id=host.id,
        theme=theme,
        title=title,
        description=description,
        property_type=ptype,
        room_type=room_type,
        max_guests=max_guests,
        bedrooms=bedrooms,
        beds=beds,
        bathrooms=max(1.0, bedrooms - rng.choice([0, 0, 0.5, 1])),
        price_per_night=price,
        cleaning_fee=rng.choice([0, 500, 750, 1000, 1500]) * 100,
        min_nights=rng.choice([1, 1, 1, 2, 2, 3]),
        address=f"{rng.randint(1, 250)}, {area}, {city}",
        city=city,
        state=state,
        lat=round(lat + rng.uniform(-0.03, 0.03), 6),
        lng=round(lng + _lng_offset(rng.uniform(-0.03, 0.03), lng, themes), 6),
        created_at=created,
        amenities=amenities,
        categories=categories,
        photos=photos,
    )
    listing.reviews = _reviews(rng, listing, host.name, guests)
    return listing


def _plan() -> list[tuple[tuple, str]]:
    """Destinations round-robin, with each destination's themes in turn."""
    return [(dest, dest[4][i % len(dest[4])]) for i in range(4) for dest in c.DESTINATIONS]


@cache
def generate() -> SeedData:
    rng = random.Random(SEED)
    hosts, guests = _users(rng)
    groups = _photo_groups()
    used_heroes: dict[str, int] = {}

    plan = _plan()[:N_LISTINGS]
    rng.shuffle(plan)

    listings: list[SeedListing] = []
    titles: set[str] = set()
    for n, (dest, theme) in enumerate(plan):
        # cover photo: rotate through the theme's pool
        hero_pool = groups[c.THEMES[theme]["hero"]]
        hero = hero_pool[used_heroes.get(theme, 0) % len(hero_pool)]
        used_heroes[theme] = used_heroes.get(theme, 0) + 1
        created_from = EPOCH - timedelta(days=900) + timedelta(days=n * 14)
        listings.append(
            _listing(
                rng, dest, theme, hosts[n % len(hosts)], guests, groups, hero, titles, created_from
            )
        )

    # "Trending" = the 8 most-reviewed listings
    for listing in sorted(listings, key=lambda li: -len(li.reviews))[:8]:
        if "trending" not in listing.categories:
            listing.categories.append("trending")
    return SeedData(hosts=hosts, guests=guests, listings=listings)


@cache
def generate_extra() -> list[SeedListing]:
    """30 more homes, added to an already seeded catalogue (python -m seed extra-homes).

    They continue the destination plan after the first N_LISTINGS, use their own rng (so
    generate() and its IDs are unchanged) and their own cover photos: covers no listing
    uses yet, then the ones from photos_extra.json, so no two homes share a cover.
    Hosts and review authors are the existing seeded users.
    """
    base = generate()
    rng = random.Random(SEED + 7)
    groups = _photo_groups()
    used = {li.photos[0].key for li in base.listings}
    extra = json.loads(EXTRA_PHOTOS_FILE.read_text())["photos"]
    covers = {
        g: [p for p in groups[g] if p["key"] not in used] + [p for p in extra if g in p["groups"]]
        for g in {t["hero"] for t in c.THEMES.values()}
    }
    titles = {li.title for li in base.listings}
    listings = []
    for n, (dest, theme) in enumerate(_plan()[N_LISTINGS : N_LISTINGS + N_EXTRA]):
        hero = covers[c.THEMES[theme]["hero"]].pop(0)  # IndexError = not enough covers
        host = base.hosts[(N_LISTINGS + n) % len(base.hosts)]
        # interleaved with the first listings' creation dates, all in the past
        created_from = EPOCH - timedelta(days=893) + timedelta(days=n * 28)
        listings.append(
            _listing(rng, dest, theme, host, base.guests, groups, hero, titles, created_from)
        )
    return listings
