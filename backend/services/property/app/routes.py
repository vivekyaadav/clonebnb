"""Read API for the explore grid, listing page and demo auth.

Until search lands (P3), the explore grid pages straight through properties.db
with keyset pagination on id (UUIDv7, so newest first), never OFFSET.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from shared.auth import COOKIE_NAME, CurrentUser, Role, issue_token
from shared.deps import get_read_session

from . import models as m
from . import schemas as s
from .auth import get_current_user, get_optional_user
from .settings import API_PREFIX, Settings, get_settings

router = APIRouter(prefix=API_PREFIX)
DB = Annotated[Session, Depends(get_read_session)]


def _visible():
    return (m.Listing.status == "published", m.Listing.deleted_at.is_(None))


def _card(listing: m.Listing, max_photos: int | None = 6) -> dict:
    data = s.ListingCard.model_validate(
        {
            **{c: getattr(listing, c) for c in s.ListingCard.model_fields if c != "is_superhost"},
            "is_superhost": listing.host.is_superhost,
            "photos": listing.photos[:max_photos],
        }
    )
    return data.model_dump()


def listing_detail(db: Session, listing: m.Listing) -> dict:
    """Full ListingDetail payload (rating breakdown + host stats). Shared with host routes."""
    ratings = None
    if listing.review_count:
        R = m.Review
        avgs = db.execute(
            select(
                *(
                    func.avg(getattr(R, c))
                    for c in (
                        "cleanliness",
                        "accuracy",
                        "check_in",
                        "communication",
                        "location",
                        "value",
                    )
                )
            ).where(R.listing_id == listing.id)
        ).one()
        dist = dict(
            db.execute(
                select(R.rating, func.count()).where(R.listing_id == listing.id).group_by(R.rating)
            ).all()
        )
        ratings = s.RatingBreakdown(
            cleanliness=avgs[0],
            accuracy=avgs[1],
            check_in=avgs[2],
            communication=avgs[3],
            location=avgs[4],
            value=avgs[5],
            distribution={star: dist.get(star, 0) for star in range(5, 0, -1)},
        )

    host_listing_count, host_review_count = db.execute(
        select(func.count(), func.coalesce(func.sum(m.Listing.review_count), 0)).where(
            m.Listing.host_id == listing.host_id, *_visible()
        )
    ).one()

    return {
        **_card(listing, max_photos=None),
        **{
            c: getattr(listing, c)
            for c in ("description", "bathrooms", "cleaning_fee", "min_nights", "status", "version")
        },
        "host": listing.host,
        "host_listing_count": host_listing_count,
        "host_review_count": host_review_count,
        "amenities": listing.amenities,
        "categories": listing.categories,
        "ratings": ratings,
    }


# ---------------------------------------------------------------- reference data
@router.get("/categories", response_model=list[s.Category], tags=["reference"])
def list_categories(db: DB):
    # Curated display order = insertion order; ids are UUIDv7 (monotonic), so sort by id.
    return db.scalars(select(m.Category).order_by(m.Category.id)).all()


@router.get("/amenities", response_model=list[s.Amenity], tags=["reference"])
def list_amenities(db: DB):
    return db.scalars(select(m.Amenity).order_by(m.Amenity.category, m.Amenity.name)).all()


# ---------------------------------------------------------------- listings
@router.get("/listings", response_model=s.Page[s.ListingCard], tags=["listings"])
def list_listings(
    db: DB,
    category: str | None = None,
    city: str | None = None,
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 24,
):
    q = (
        select(m.Listing)
        .where(*_visible())
        .options(selectinload(m.Listing.photos))
        .order_by(m.Listing.id.desc())
        .limit(limit + 1)  # one extra row tells us whether another page exists
    )
    if category:
        q = q.where(m.Listing.categories.any(m.Category.slug == category))
    if city:
        q = q.where(func.lower(m.Listing.city) == city.lower())
    if cursor:
        q = q.where(m.Listing.id < cursor)
    rows = db.scalars(q).unique().all()
    page = rows[:limit]
    return {
        "items": [_card(r) for r in page],
        "next_cursor": page[-1].id if len(rows) > limit else None,
    }


@router.get("/listings/{listing_id}", response_model=s.ListingDetail, tags=["listings"])
def get_listing(listing_id: str, db: DB):
    listing = db.scalars(
        select(m.Listing)
        .where(m.Listing.id == listing_id, m.Listing.deleted_at.is_(None))
        .options(
            selectinload(m.Listing.photos),
            selectinload(m.Listing.amenities),
            selectinload(m.Listing.categories),
        )
    ).first()
    if listing is None or listing.status != "published":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found")

    return listing_detail(db, listing)


@router.get("/listings/{listing_id}/reviews", response_model=s.Page[s.Review], tags=["reviews"])
def list_reviews(
    listing_id: str,
    db: DB,
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 10,
):
    q = (
        select(m.Review)
        .where(m.Review.listing_id == listing_id)
        .order_by(m.Review.created_at.desc(), m.Review.id.desc())
        .limit(limit + 1)
    )
    if cursor:
        # cursor = id of the last review seen; resolve its sort key
        last = db.get(m.Review, cursor)
        if last is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid cursor")
        q = q.where(
            (m.Review.created_at < last.created_at)
            | ((m.Review.created_at == last.created_at) & (m.Review.id < last.id))
        )
    rows = db.scalars(q).all()
    page = rows[:limit]
    return {"items": page, "next_cursor": page[-1].id if len(rows) > limit else None}


# ---------------------------------------------------------------- demo auth
def cookie_secure(request: Request, settings: Settings) -> bool:
    """Secure behind HTTPS (Cloudflare -> gateway forwards X-Forwarded-Proto=https and
    uvicorn's --proxy-headers applies it), plain-HTTP dev still works."""
    return settings.auth_cookie_secure or request.url.scheme == "https"


@router.get("/auth/demo-users", response_model=list[s.UserPublic], tags=["auth"])
def demo_users(db: DB):
    """Seeded accounts shown in the 'log in as' picker (auth is mocked)."""
    return db.scalars(
        select(m.User)
        .where(m.User.google_sub.is_(None))  # real Google accounts are never listed
        .order_by(m.User.is_host.desc(), m.User.name)
    ).all()


@router.post("/auth/demo-login", response_model=s.LoginResponse, tags=["auth"])
def demo_login(
    body: s.DemoLoginRequest,
    request: Request,
    response: Response,
    db: DB,
    settings: Annotated[Settings, Depends(get_settings)],
):
    user = db.get(m.User, body.user_id)
    # Only seeded demo accounts: real (Google) accounts need their own sign-in.
    if user is None or user.google_sub is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown demo user")
    token = start_session(response, request, settings, user)
    return {"access_token": token, "user": user}


def start_session(response: Response, request: Request, settings: Settings, user: m.User) -> str:
    """Issue the JWT for `user` and set it as the session cookie. Shared by demo and
    Google sign-in, so every service sees the same kind of session either way."""
    roles = [Role.GUEST, Role.HOST] if user.is_host else [Role.GUEST]
    token = issue_token(settings, user_id=user.id, name=user.name, roles=roles)
    # HttpOnly cookie: every service behind the gateway (same origin) receives it,
    # JS cannot read it, SameSite=Lax blocks cross-site POSTs (CSRF).
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=settings.jwt_ttl_seconds,
        httponly=True,
        samesite="lax",
        secure=cookie_secure(request, settings),
        path="/",
    )
    return token


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT, tags=["auth"])
def logout(
    request: Request, response: Response, settings: Annotated[Settings, Depends(get_settings)]
):
    response.delete_cookie(
        COOKIE_NAME,
        path="/",
        httponly=True,
        samesite="lax",
        secure=cookie_secure(request, settings),
    )


@router.get("/auth/session", response_model=s.Session, tags=["auth"])
def session(user: Annotated[CurrentUser | None, Depends(get_optional_user)], db: DB):
    """Who is logged in, or user=null. Always 200, so the UI can check on every page
    load without logging a 401 (an expired/invalid cookie is still a 401)."""
    return {"user": db.get(m.User, user.id) if user else None}


@router.get("/auth/me", response_model=s.UserPublic, tags=["auth"])
def me(user: Annotated[CurrentUser, Depends(get_current_user)], db: DB):
    db_user = db.get(m.User, user.id)
    if db_user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User no longer exists")
    return db_user
