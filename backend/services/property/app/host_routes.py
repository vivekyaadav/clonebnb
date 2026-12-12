"""Host listing management: create / edit / delete own listings.

Every change and its listing event are written in ONE `db.write()` transaction
(transactional outbox). Edits use optimistic locking on `listings.version`: the
client sends the version it loaded, and the bump is a conditional UPDATE
(`... WHERE id = ? AND version = ?`). Zero rows updated means someone else saved
first, so we return 409 instead of silently overwriting their change.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload

from shared.auth import CurrentUser, Role
from shared.db import Database, utcnow
from shared.deps import get_db
from shared.ids import new_id

from . import models as m
from . import schemas as s
from .auth import require_role
from .events import LISTING_CREATED, LISTING_DELETED, LISTING_UPDATED, emit_listing_event
from .routes import listing_detail
from .settings import API_PREFIX
from .storage import ObjectChecker, get_object_checker

router = APIRouter(prefix=f"{API_PREFIX}/host", tags=["host"])

HostUser = Annotated[CurrentUser, Depends(require_role(Role.HOST))]
Db = Annotated[Database, Depends(get_db)]
Checker = Annotated[ObjectChecker, Depends(get_object_checker)]

STALE = "This listing was changed elsewhere. Reload and try again."
SCALAR_FIELDS = (
    "title", "description", "property_type", "room_type", "max_guests", "bedrooms", "beds",
    "bathrooms", "price_per_night", "cleaning_fee", "min_nights", "address", "city", "state",
    "country", "lat", "lng", "status",
)  # fmt: skip


class PhotoIn(BaseModel):
    object_key: str = Field(min_length=1, max_length=300)
    width: int = Field(ge=1, le=20000)
    height: int = Field(ge=1, le=20000)


class ListingIn(BaseModel):
    title: str = Field(min_length=5, max_length=120)
    description: str = Field(min_length=20, max_length=5000)
    property_type: str = Field(min_length=2, max_length=50)
    room_type: Literal["entire_place", "private_room", "shared_room"]
    max_guests: int = Field(ge=1, le=16)
    bedrooms: int = Field(ge=0, le=20)
    beds: int = Field(ge=1, le=30)
    bathrooms: float = Field(ge=0.5, le=20, multiple_of=0.5)
    price_per_night: int = Field(ge=50_000)  # paise; ₹500 minimum
    cleaning_fee: int = Field(ge=0)
    min_nights: int = Field(ge=1, le=30)
    address: str = Field(min_length=1, max_length=300)
    city: str = Field(min_length=1, max_length=100)
    state: str = Field(min_length=1, max_length=100)
    country: str = Field(default="India", min_length=1, max_length=100)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    amenities: list[str] = Field(default_factory=list, max_length=100)
    categories: list[str] = Field(default_factory=list, max_length=20)
    photos: list[PhotoIn] = Field(default_factory=list, max_length=30)
    status: Literal["draft", "published"] = "draft"


class ListingUpdate(ListingIn):
    version: int = Field(ge=1)


def _bad(msg: str) -> HTTPException:
    return HTTPException(status.HTTP_400_BAD_REQUEST, msg)


def _resolve(session: Session, body: ListingIn, user: CurrentUser, exists: ObjectChecker):
    """Validate references; return (amenities, categories, photos) ready to attach."""
    amenities = session.scalars(select(m.Amenity).where(m.Amenity.code.in_(body.amenities))).all()
    unknown = set(body.amenities) - {a.code for a in amenities}
    if unknown:
        raise _bad(f"Unknown amenity: {sorted(unknown)[0]}")
    categories = session.scalars(
        select(m.Category).where(m.Category.slug.in_(body.categories))
    ).all()
    unknown = set(body.categories) - {c.slug for c in categories}
    if unknown:
        raise _bad(f"Unknown category: {sorted(unknown)[0]}")

    own_prefix = f"uploads/{user.id}/"
    for p in body.photos:
        # Hosts may only attach their own uploads (or the shared seed library).
        if not (p.object_key.startswith(own_prefix) or p.object_key.startswith("seed/")):
            raise _bad(f"Photo is not one of your uploads: {p.object_key}")
        if ".." in p.object_key or not exists(p.object_key):
            raise _bad(f"Photo upload not found: {p.object_key}")
    if body.status == "published" and not body.photos:
        raise _bad("A published listing needs at least one photo")

    photos = [
        m.ListingPhoto(
            id=new_id(), object_key=p.object_key, width=p.width, height=p.height, position=i
        )
        for i, p in enumerate(body.photos)
    ]
    return list(amenities), list(categories), photos


def _own_listing(session: Session, listing_id: str, user: CurrentUser) -> m.Listing:
    """The caller's non-deleted listing, or 404 (also for other hosts' listings)."""
    listing = session.scalars(
        select(m.Listing)
        .where(
            m.Listing.id == listing_id,
            m.Listing.host_id == user.id,
            m.Listing.deleted_at.is_(None),
        )
        .options(
            selectinload(m.Listing.photos),
            selectinload(m.Listing.amenities),
            selectinload(m.Listing.categories),
        )
    ).first()
    if listing is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found")
    return listing


def _detail(session: Session, listing: m.Listing) -> s.HostListingDetail:
    # Serialize inside the session so lazy attributes are still loadable.
    return s.HostListingDetail.model_validate(
        {**listing_detail(session, listing), "address": listing.address}
    )


@router.get("/listings", response_model=list[s.HostListingDetail])
def my_listings(user: HostUser, db: Db):
    with db.read() as session:
        listings = session.scalars(
            select(m.Listing)
            .where(m.Listing.host_id == user.id, m.Listing.deleted_at.is_(None))
            .options(
                selectinload(m.Listing.photos),
                selectinload(m.Listing.amenities),
                selectinload(m.Listing.categories),
            )
            .order_by(m.Listing.id.desc())
        ).all()
        return [_detail(session, li) for li in listings]


@router.get("/listings/{listing_id}", response_model=s.HostListingDetail)
def my_listing(listing_id: str, user: HostUser, db: Db):
    with db.read() as session:
        return _detail(session, _own_listing(session, listing_id, user))


@router.post("/listings", response_model=s.HostListingDetail, status_code=status.HTTP_201_CREATED)
def create_listing(body: ListingIn, user: HostUser, db: Db, exists: Checker):
    with db.write() as session:
        if session.get(m.User, user.id) is None:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User no longer exists")
        amenities, categories, photos = _resolve(session, body, user, exists)
        now = utcnow()
        listing = m.Listing(
            id=new_id(),
            host_id=user.id,
            currency="INR",
            version=1,
            review_count=0,
            created_at=now,
            updated_at=now,
            **{f: getattr(body, f) for f in SCALAR_FIELDS},
        )
        listing.photos = photos
        listing.amenities = amenities
        listing.categories = categories
        session.add(listing)
        session.flush()
        emit_listing_event(session, listing, LISTING_CREATED)
        return _detail(session, listing)


@router.put("/listings/{listing_id}", response_model=s.HostListingDetail)
def update_listing(listing_id: str, body: ListingUpdate, user: HostUser, db: Db, exists: Checker):
    with db.write() as session:
        listing = _own_listing(session, listing_id, user)
        amenities, categories, photos = _resolve(session, body, user, exists)

        # Optimistic lock: bump the version only if it is still the one the client loaded.
        bumped = session.execute(
            update(m.Listing)
            .where(m.Listing.id == listing_id, m.Listing.version == body.version)
            .values(version=body.version + 1, updated_at=utcnow()),
            execution_options={"synchronize_session": False},
        )
        if bumped.rowcount == 0:
            raise HTTPException(status.HTTP_409_CONFLICT, STALE)
        listing.version = body.version + 1  # keep the loaded object in step

        for f in SCALAR_FIELDS:
            setattr(listing, f, getattr(body, f))
        # Remove old photos first: UNIQUE(listing_id, position) would clash otherwise.
        listing.photos.clear()
        session.flush()
        listing.photos = photos
        listing.amenities = amenities
        listing.categories = categories
        session.flush()
        emit_listing_event(session, listing, LISTING_UPDATED)
        return _detail(session, listing)


@router.delete("/listings/{listing_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_listing(listing_id: str, user: HostUser, db: Db):
    """Soft delete: past bookings and reviews keep referring to the listing."""
    with db.write() as session:
        listing = _own_listing(session, listing_id, user)
        listing.deleted_at = utcnow()
        listing.status = "archived"
        listing.version += 1
        session.flush()
        emit_listing_event(session, listing, LISTING_DELETED)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
