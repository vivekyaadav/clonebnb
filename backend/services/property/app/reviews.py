"""Guest reviews: one per completed stay.

Eligibility arrives asynchronously: the booking service emits booking.completed,
and this service's consumer stores a review_eligibility row (booking_events.py).
Posting a review is one write transaction: the review, the listing's rating
summary, the host's superhost badge and the resulting events (listing.updated,
review.created, user.upserted) all commit together or not at all.
"""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from shared.auth import CurrentUser
from shared.db import Database, utcnow
from shared.deps import get_db, get_read_session
from shared.ids import new_id

from . import models as m
from . import schemas as s
from .aggregates import recompute_listing_rating, recompute_superhost
from .auth import get_current_user
from .events import LISTING_UPDATED, emit_listing_event, emit_review_created, emit_user_event
from .settings import API_PREFIX

router = APIRouter(prefix=f"{API_PREFIX}/reviews", tags=["reviews"])
User = Annotated[CurrentUser, Depends(get_current_user)]
ReadDB = Annotated[Session, Depends(get_read_session)]
Db = Annotated[Database, Depends(get_db)]

Score = Annotated[int, Field(ge=1, le=5)]


class PendingReview(BaseModel):
    booking_id: str
    listing_id: str
    listing_title: str
    photo_key: str | None
    city: str
    checkout_date: date


class ReviewIn(BaseModel):
    booking_id: str
    rating: Score
    cleanliness: Score
    accuracy: Score
    check_in: Score
    communication: Score
    location: Score
    value: Score
    body: str = Field(min_length=10, max_length=2000)


@router.get("/pending", response_model=list[PendingReview])
def pending_reviews(user: User, db: ReadDB):
    """Completed stays of the current user that have no review yet, newest first."""
    rows = db.execute(
        select(m.ReviewEligibility, m.Listing)
        .join(m.Listing, m.Listing.id == m.ReviewEligibility.listing_id)
        .outerjoin(m.Review, m.Review.booking_id == m.ReviewEligibility.booking_id)
        .where(m.ReviewEligibility.guest_id == user.id, m.Review.id.is_(None))
        .order_by(m.ReviewEligibility.checkout_date.desc())
    ).all()
    return [
        PendingReview(
            booking_id=e.booking_id,
            listing_id=listing.id,
            listing_title=listing.title,
            photo_key=listing.photos[0].object_key if listing.photos else None,
            city=listing.city,
            checkout_date=e.checkout_date,
        )
        for e, listing in rows
    ]


@router.post("", response_model=s.Review, status_code=status.HTTP_201_CREATED)
def create_review(body: ReviewIn, user: User, db: Db):
    try:
        with db.write() as session:
            eligibility = session.get(m.ReviewEligibility, body.booking_id)
            if eligibility is None or eligibility.guest_id != user.id:
                raise HTTPException(
                    status.HTTP_403_FORBIDDEN, "You can only review your own completed stays"
                )
            if session.scalar(select(m.Review.id).where(m.Review.booking_id == body.booking_id)):
                raise HTTPException(status.HTTP_409_CONFLICT, "You already reviewed this stay")
            listing = session.get(m.Listing, eligibility.listing_id)
            author = session.get(m.User, user.id)
            if listing is None or author is None:
                raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found")

            review = m.Review(
                id=new_id(),
                listing_id=listing.id,
                author_id=author.id,
                created_at=utcnow(),
                **body.model_dump(),
            )
            session.add(review)
            session.flush()
            _apply_review(session, listing, review, author)
            session.flush()
            return s.Review.model_validate(review)
    except IntegrityError:
        # Lost a race with a concurrent submit for the same stay (reviews.booking_id UQ).
        raise HTTPException(status.HTTP_409_CONFLICT, "You already reviewed this stay") from None


def _apply_review(session: Session, listing: m.Listing, review: m.Review, author: m.User) -> None:
    """Derived data + events for a new review (caller's transaction)."""
    now = utcnow()
    recompute_listing_rating(session, listing)
    host = listing.host
    badge_changed = recompute_superhost(session, host)

    # The badge shows on every card of the host, so all their listings change then.
    changed = [listing]
    if badge_changed:
        changed += session.scalars(
            select(m.Listing).where(
                m.Listing.host_id == host.id,
                m.Listing.id != listing.id,
                m.Listing.deleted_at.is_(None),
            )
        ).all()
    for li in changed:
        li.version += 1
        li.updated_at = now
        emit_listing_event(session, li, LISTING_UPDATED)
    emit_review_created(session, review, listing, author)
    if badge_changed:
        emit_user_event(session, host)
