"""Experiences and services for the Experiences / Services tabs (added after P6).

Fills `offerings` only while it is empty, independently of the main property seed, so it
can run on a database seeded earlier without touching existing users, listings, bookings
or reviews:  python -m seed offerings

Hosts are existing seeded hosts; photos come from seed/offering_photos.json (CC0,
StockSnap via Openverse) and are uploaded to the bucket like listing photos. Ratings are
generated (these offerings have no bookings or reviews behind them).
"""

import json
import logging
import random
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import func, select

from seed.generate import seeded_uuid7
from seed.property import upload_photos
from services.property.app import models as m
from shared.db import Database

log = logging.getLogger("seed.offerings")
MANIFEST = Path(__file__).with_name("offering_photos.json")
EPOCH = datetime(2025, 3, 1, tzinfo=UTC)

# (photo group, category, title, city, state, price in rupees, unit, minutes, max guests, description)
EXPERIENCES = [
    (
        "exp:food",
        "Food & drink",
        "Old Delhi street-food walk",
        "New Delhi",
        "Delhi",
        1800,
        "guest",
        180,
        8,
        "Taste your way through the lanes around Chandni Chowk: parathas, chaat, kebabs and a sweet shop that has been open for over a century.",
    ),
    (
        "exp:food",
        "Food & drink",
        "Goan home-cooking class",
        "Goa",
        "Goa",
        2500,
        "guest",
        210,
        6,
        "Grind a recheado masala from scratch, cook a fish curry and a vegetarian xacuti, then eat together on the verandah.",
    ),
    (
        "exp:food",
        "Food & drink",
        "Kerala sadya on a banana leaf",
        "Alappuzha",
        "Kerala",
        1600,
        "guest",
        150,
        10,
        "Learn the order of a traditional feast, help prepare avial and payasam, and eat it the proper way: with your hands.",
    ),
    (
        "exp:food",
        "Food & drink",
        "Mumbai Khau Galli evening",
        "Mumbai",
        "Maharashtra",
        1500,
        "guest",
        150,
        8,
        "Vada pav, pav bhaji and kulfi on a guided evening through Mumbai's busiest food lanes.",
    ),
    (
        "exp:food",
        "Food & drink",
        "Hyderabadi biryani masterclass",
        "Hyderabad",
        "Telangana",
        2800,
        "guest",
        240,
        6,
        "Layer and seal a dum biryani with a home cook, plus mirchi ka salan and double ka meetha.",
    ),
    (
        "exp:heritage",
        "History & culture",
        "Pink City heritage walk",
        "Jaipur",
        "Rajasthan",
        1200,
        "guest",
        150,
        12,
        "Stepwells, havelis and bazaars of the walled city with a local historian, ending with chai on a rooftop.",
    ),
    (
        "exp:heritage",
        "History & culture",
        "Lake palaces at sunset",
        "Udaipur",
        "Rajasthan",
        2200,
        "guest",
        120,
        10,
        "A slow walk along the ghats of Lake Pichola and a boat ride as the City Palace lights up.",
    ),
    (
        "exp:heritage",
        "History & culture",
        "Colonial Kolkata on foot",
        "Kolkata",
        "West Bengal",
        1000,
        "guest",
        180,
        12,
        "Dalhousie Square, old trading houses and the stories behind them, with a stop for kathi rolls.",
    ),
    (
        "exp:heritage",
        "History & culture",
        "French Quarter photo walk",
        "Puducherry",
        "Puducherry",
        900,
        "guest",
        120,
        10,
        "Mustard-yellow villas, bougainvillea and quiet streets in White Town, early in the morning when the light is soft.",
    ),
    (
        "exp:heritage",
        "History & culture",
        "Hampi-style temple architecture talk",
        "Bengaluru",
        "Karnataka",
        1400,
        "guest",
        120,
        15,
        "An illustrated evening on how South Indian temples were designed and built, with a sketching session.",
    ),
    (
        "exp:outdoors",
        "Nature & outdoors",
        "Sunrise trek to Triund ridge",
        "Kasol",
        "Himachal Pradesh",
        3200,
        "guest",
        480,
        8,
        "A guided day hike with packed breakfast at the top and views across the Dhauladhar range.",
    ),
    (
        "exp:outdoors",
        "Nature & outdoors",
        "Backwater kayaking",
        "Alappuzha",
        "Kerala",
        1700,
        "guest",
        180,
        8,
        "Paddle narrow canals past paddy fields and village homes that the big houseboats can't reach.",
    ),
    (
        "exp:outdoors",
        "Nature & outdoors",
        "Tea estate trail",
        "Darjeeling",
        "West Bengal",
        1500,
        "guest",
        210,
        10,
        "Walk through working tea gardens, meet the pluckers and finish with a tasting of first and second flush.",
    ),
    (
        "exp:outdoors",
        "Nature & outdoors",
        "Ganga rafting, grade III",
        "Rishikesh",
        "Uttarakhand",
        1900,
        "guest",
        180,
        8,
        "Sixteen kilometres of rapids with certified guides, safety briefing and all gear included.",
    ),
    (
        "exp:outdoors",
        "Nature & outdoors",
        "Coffee plantation walk",
        "Coorg",
        "Karnataka",
        1300,
        "guest",
        150,
        10,
        "From berry to cup: walk a family estate, see the drying yards and roast a small batch to take home.",
    ),
    (
        "exp:outdoors",
        "Nature & outdoors",
        "Shikara ride at dawn",
        "Srinagar",
        "Jammu and Kashmir",
        1600,
        "guest",
        120,
        4,
        "Glide across Dal Lake to the floating vegetable market while the city wakes up.",
    ),
    (
        "exp:wellness",
        "Wellness",
        "Riverside morning yoga",
        "Rishikesh",
        "Uttarakhand",
        900,
        "guest",
        90,
        12,
        "Hatha yoga and pranayama on a quiet ghat, suitable for every level, followed by herbal tea.",
    ),
    (
        "exp:wellness",
        "Wellness",
        "Beach yoga at sunset",
        "Varkala",
        "Kerala",
        800,
        "guest",
        75,
        15,
        "A gentle flow on the cliff-top above the Arabian Sea, ending in a guided relaxation.",
    ),
    (
        "exp:wellness",
        "Wellness",
        "Forest bathing and meditation",
        "Munnar",
        "Kerala",
        1100,
        "guest",
        120,
        10,
        "A slow, silent walk through shola forest with breathing exercises and a short meditation.",
    ),
    (
        "exp:wellness",
        "Wellness",
        "Himalayan sound bath",
        "Manali",
        "Himachal Pradesh",
        1300,
        "guest",
        75,
        12,
        "Singing bowls and gongs in a wooden studio facing the snow peaks.",
    ),
    (
        "exp:art",
        "Art & craft",
        "Blue pottery workshop",
        "Jaipur",
        "Rajasthan",
        2000,
        "guest",
        180,
        8,
        "Shape, paint and glaze a piece in Jaipur's famous blue pottery style; we ship it to you after firing.",
    ),
    (
        "exp:art",
        "Art & craft",
        "Wheel-throwing for beginners",
        "Pune",
        "Maharashtra",
        1800,
        "guest",
        150,
        6,
        "Centre clay on the wheel and throw your first bowls in a small studio class.",
    ),
    (
        "exp:art",
        "Art & craft",
        "Madhubani painting session",
        "New Delhi",
        "Delhi",
        1500,
        "guest",
        150,
        10,
        "Learn the line work and motifs of Mithila art and paint your own piece with natural colours.",
    ),
    (
        "exp:art",
        "Art & craft",
        "Block printing by hand",
        "Udaipur",
        "Rajasthan",
        1700,
        "guest",
        150,
        8,
        "Carved wooden blocks, natural dyes and a cotton scarf you print yourself.",
    ),
]

SERVICES = [
    (
        "svc:chef",
        "Private chef",
        "Coastal seafood dinner at your stay",
        "Goa",
        "Goa",
        3500,
        "guest",
        180,
        10,
        "A chef comes to your villa with fresh catch from the morning market and cooks a four-course Goan dinner.",
    ),
    (
        "svc:chef",
        "Private chef",
        "Royal Rajasthani thali",
        "Udaipur",
        "Rajasthan",
        3000,
        "guest",
        180,
        12,
        "Dal baati churma, gatte ki sabzi, laal maas and more, cooked and served at your home.",
    ),
    (
        "svc:chef",
        "Private chef",
        "Kerala breakfast spread",
        "Munnar",
        "Kerala",
        1500,
        "guest",
        90,
        8,
        "Appam with stew, puttu and kadala curry, fresh fruit and filter coffee, cooked in your kitchen.",
    ),
    (
        "svc:chef",
        "Private chef",
        "Modern Indian tasting menu",
        "Mumbai",
        "Maharashtra",
        5500,
        "guest",
        210,
        8,
        "Seven seasonal courses with a pastry finish, plated at your table by a restaurant-trained chef.",
    ),
    (
        "svc:photo",
        "Photography",
        "Holiday photoshoot on the beach",
        "Goa",
        "Goa",
        9000,
        "session",
        90,
        6,
        "A relaxed golden-hour shoot for couples or families; 40 edited photos within three days.",
    ),
    (
        "svc:photo",
        "Photography",
        "Palace portraits",
        "Jaipur",
        "Rajasthan",
        11000,
        "session",
        120,
        6,
        "Portraits at two heritage locations with a local photographer who knows the best light and angles.",
    ),
    (
        "svc:photo",
        "Photography",
        "Mountain proposal shoot",
        "Shimla",
        "Himachal Pradesh",
        12000,
        "session",
        120,
        2,
        "Discreet photos of the big moment and a short portrait session afterwards.",
    ),
    (
        "svc:massage",
        "Massage",
        "Ayurvedic abhyanga at your stay",
        "Varkala",
        "Kerala",
        3500,
        "session",
        75,
        1,
        "A full-body warm herbal-oil massage by a trained therapist, with a portable table brought to you.",
    ),
    (
        "svc:massage",
        "Massage",
        "Deep-tissue recovery massage",
        "Manali",
        "Himachal Pradesh",
        3000,
        "session",
        60,
        1,
        "Ideal after a trek: focused work on legs, back and shoulders.",
    ),
    (
        "svc:massage",
        "Massage",
        "Couples spa evening",
        "Alibaug",
        "Maharashtra",
        6500,
        "group",
        90,
        2,
        "Side-by-side aromatherapy massages at your villa, with calming music and herbal tea.",
    ),
    (
        "svc:beauty",
        "Hair & makeup",
        "Wedding guest makeup",
        "New Delhi",
        "Delhi",
        4500,
        "guest",
        90,
        4,
        "Long-wear makeup and hair styling at your stay before the celebration.",
    ),
    (
        "svc:beauty",
        "Hair & makeup",
        "Bridal mehndi artist",
        "Jaipur",
        "Rajasthan",
        6000,
        "session",
        180,
        1,
        "Intricate bridal henna for hands and feet, with designs chosen in advance.",
    ),
    (
        "svc:beauty",
        "Hair & makeup",
        "Blow-dry and styling",
        "Bengaluru",
        "Karnataka",
        1800,
        "guest",
        60,
        3,
        "Wash, blow-dry and style at home before a night out.",
    ),
    (
        "svc:fitness",
        "Personal training",
        "Beach bootcamp",
        "Goa",
        "Goa",
        1200,
        "guest",
        60,
        8,
        "A high-energy group workout on the sand with a certified trainer.",
    ),
    (
        "svc:fitness",
        "Personal training",
        "Private strength session",
        "Pune",
        "Maharashtra",
        1500,
        "session",
        60,
        2,
        "A tailored session at your stay or a nearby gym, with a plan to take home.",
    ),
    (
        "svc:fitness",
        "Personal training",
        "Trail running coach",
        "Mussoorie",
        "Uttarakhand",
        1600,
        "guest",
        75,
        6,
        "Hill-running technique and a guided trail run on the Camel's Back road.",
    ),
]


def _photos(manifest: dict) -> dict[str, list[dict]]:
    groups: dict[str, list[dict]] = {}
    for p in manifest["photos"]:
        groups.setdefault(p["groups"][0], []).append(p)
    return groups


def run(db: Database, upload: bool = True) -> None:
    with db.write() as session:
        if session.scalar(select(func.count()).select_from(m.Offering)):
            log.info("offerings already seeded, skipping")
            return
        hosts = session.scalars(
            select(m.User)
            .where(m.User.is_host.is_(True), m.User.google_sub.is_(None))
            .order_by(m.User.id)
        ).all()
        if not hosts:
            raise SystemExit("seed the property database first (no hosts)")

    if upload:  # tests have no bucket
        upload_photos(MANIFEST)
    photos = _photos(json.loads(MANIFEST.read_text()))
    rng = random.Random(20261213)  # deterministic, like the main seed
    used: dict[str, int] = {}

    with db.write() as session:
        for kind, rows in (("experience", EXPERIENCES), ("service", SERVICES)):
            for i, (
                group,
                category,
                title,
                city,
                state,
                rupees,
                unit,
                minutes,
                guests,
                text,
            ) in enumerate(rows):
                at = EPOCH + timedelta(days=i * 7, hours=rng.randint(0, 23))
                offering = m.Offering(
                    id=seeded_uuid7(rng, at),
                    kind=kind,
                    host_id=hosts[rng.randrange(len(hosts))].id,
                    title=title,
                    category=category,
                    description=text,
                    city=city,
                    state=state,
                    price=rupees * 100,
                    price_unit=unit,
                    duration_minutes=minutes,
                    max_guests=guests,
                    rating_avg=round(rng.uniform(4.6, 5.0), 2),
                    review_count=rng.randint(12, 420),
                    created_at=at,
                )
                # Three photos each, rotating through the category's pool.
                pool = photos[group]
                start = used.get(group, 0)
                used[group] = start + 1
                offering.photos = [
                    m.OfferingPhoto(
                        id=seeded_uuid7(rng, at),
                        object_key=p["key"],
                        width=p["width"],
                        height=p["height"],
                        position=k,
                    )
                    for k, p in enumerate(pool[(start + j) % len(pool)] for j in range(3))
                ]
                session.add(offering)
    log.info("offerings: %d experiences, %d services", len(EXPERIENCES), len(SERVICES))
