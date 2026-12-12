"""Derived values that must stay consistent with reviews: a listing's rating
summary and its host's superhost badge. Used by the review API and by the seed,
so the rule lives in exactly one place."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models as m

SUPERHOST_MIN_REVIEWS = 10
SUPERHOST_MIN_RATING = 4.8


def qualifies_as_superhost(review_count: int, rating_avg: float | None) -> bool:
    """Superhost = at least 10 reviews across all of the host's listings and an
    average overall rating of at least 4.8."""
    return (
        review_count >= SUPERHOST_MIN_REVIEWS
        and rating_avg is not None
        and rating_avg >= SUPERHOST_MIN_RATING
    )


def recompute_listing_rating(session: Session, listing: m.Listing) -> None:
    count, avg = session.execute(
        select(func.count(m.Review.id), func.avg(m.Review.rating)).where(
            m.Review.listing_id == listing.id
        )
    ).one()
    listing.review_count = count
    listing.rating_avg = round(avg, 2) if avg is not None else None


def recompute_superhost(session: Session, host: m.User) -> bool:
    """Update host.is_superhost from all reviews of their listings; True if it changed."""
    count, avg = session.execute(
        select(func.count(m.Review.id), func.avg(m.Review.rating))
        .join(m.Listing, m.Listing.id == m.Review.listing_id)
        .where(m.Listing.host_id == host.id)
    ).one()
    new = qualifies_as_superhost(count, avg)
    changed = bool(host.is_superhost) != new
    host.is_superhost = new
    return changed
