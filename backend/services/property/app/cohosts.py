"""Co-host directory: experienced hosts a new host could ask for help (Airbnb's
"Find a co-host"). Read-only and derived from users + their published listings."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from shared.deps import get_read_session

from . import models as m
from . import schemas as s
from .settings import API_PREFIX

router = APIRouter(prefix=API_PREFIX, tags=["hosts"])
DB = Annotated[Session, Depends(get_read_session)]


@router.get("/cohosts", response_model=list[s.CoHost])
def list_cohosts(db: DB, city: str | None = None):
    """Hosts with at least one published home (in `city`, if given): Superhosts first,
    then by number of reviews. Rating = review-weighted average over their homes."""
    live = (m.Listing.status == "published", m.Listing.deleted_at.is_(None))
    stats = (
        select(
            m.Listing.host_id,
            func.count().label("listing_count"),
            func.sum(m.Listing.review_count).label("review_count"),
            (
                func.sum(m.Listing.rating_avg * m.Listing.review_count)
                / func.nullif(func.sum(m.Listing.review_count), 0)
            ).label("rating_avg"),
            func.group_concat(m.Listing.city.distinct()).label("cities"),
        )
        .where(*live)
        .group_by(m.Listing.host_id)
    )
    if city:
        hosts_in_city = select(m.Listing.host_id).where(*live, m.Listing.city == city)
        stats = stats.where(m.Listing.host_id.in_(hosts_in_city))
    sub = stats.subquery()
    rows = db.execute(
        select(m.User, sub.c.listing_count, sub.c.review_count, sub.c.rating_avg, sub.c.cities)
        .join(sub, sub.c.host_id == m.User.id)
        .order_by(m.User.is_superhost.desc(), sub.c.review_count.desc(), m.User.id)
    ).all()
    return [
        s.CoHost(
            id=user.id,
            name=user.name,
            avatar_url=user.avatar_url,
            is_superhost=user.is_superhost,
            host_since=user.host_since,
            bio=user.bio,
            listing_count=listing_count,
            review_count=review_count or 0,
            rating_avg=round(rating_avg, 2) if rating_avg is not None else None,
            cities=sorted(cities.split(",")),
        )
        for user, listing_count, review_count, rating_avg, cities in rows
    ]
