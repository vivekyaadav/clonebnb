"""The 30 extra homes: deterministic, distinct from the base catalogue, and added to a
seeded properties.db without touching it (beyond derived superhost badges)."""

from pathlib import Path

from sqlalchemy import func, select

from seed.generate import N_EXTRA, generate, generate_extra
from shared.db import Database
from shared.migrations import upgrade_to_head

PROPERTY_INI = Path(__file__).resolve().parents[1] / "services/property/alembic.ini"


def test_extra_homes_are_new_and_distinct():
    base, extra = generate().listings, generate_extra()
    assert len(extra) == N_EXTRA
    assert not {li.id for li in extra} & {li.id for li in base}
    assert len({li.title for li in base + extra}) == len(base) + len(extra)
    covers = [li.photos[0].key for li in base + extra]
    assert not {li.photos[0].key for li in extra} & {li.photos[0].key for li in base}
    assert len({li.photos[0].key for li in extra}) == N_EXTRA, covers
    hosts = {u.id for u in generate().hosts}
    assert {li.host_id for li in extra} <= hosts


def test_seed_extra_homes_is_additive_and_idempotent(tmp_path):
    from seed.property import seed_database, seed_extra_homes
    from services.property.app import models as m
    from services.property.app.aggregates import qualifies_as_superhost

    path = str(tmp_path / "properties.db")
    upgrade_to_head(PROPERTY_INI, path)
    db = Database(path)
    seed_database(db)
    with db.read() as s:
        before = {li.id: li.title for li in s.scalars(select(m.Listing))}

    assert seed_extra_homes(db) == N_EXTRA
    assert seed_extra_homes(db) == 0  # second run: nothing

    extra = generate_extra()
    with db.read() as s:
        listings = s.scalars(select(m.Listing)).all()
        assert len(listings) == len(before) + N_EXTRA
        assert {li.id: li.title for li in listings if li.id in before} == before
        created = s.scalars(
            select(m.Outbox.aggregate_id).where(m.Outbox.event_type == "listing.created")
        ).all()
        assert {li.id for li in extra} <= set(created)
        assert s.scalar(select(func.count()).select_from(m.Review)) == sum(
            len(li.reviews) for li in generate().listings + extra
        )
        # every host's badge matches all of their reviews, new ones included
        for host in s.scalars(select(m.User).where(m.User.is_host.is_(True))):
            ratings = s.scalars(
                select(m.Review.rating)
                .join(m.Listing, m.Listing.id == m.Review.listing_id)
                .where(m.Listing.host_id == host.id)
            ).all()
            avg = sum(ratings) / len(ratings) if ratings else None
            assert host.is_superhost == qualifies_as_superhost(len(ratings), avg)
