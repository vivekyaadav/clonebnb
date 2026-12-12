"""Wishlists: named collections of saved listings, private to their owner.

Every query filters by the current user, so someone else's wishlist id behaves
exactly like a missing one (404) and never leaks that it exists.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from shared.auth import CurrentUser
from shared.db import Database, utcnow
from shared.deps import get_db, get_read_session
from shared.ids import new_id

from . import models as m
from . import schemas as s
from .auth import get_current_user
from .routes import _card, _visible
from .settings import API_PREFIX

router = APIRouter(prefix=f"{API_PREFIX}/wishlists", tags=["wishlists"])
User = Annotated[CurrentUser, Depends(get_current_user)]
ReadDB = Annotated[Session, Depends(get_read_session)]
Db = Annotated[Database, Depends(get_db)]

Name = Annotated[str, Field(min_length=1, max_length=50)]


class WishlistIn(BaseModel):
    name: Name
    listing_id: str | None = None


class WishlistRename(BaseModel):
    name: Name


class WishlistSummary(BaseModel):
    id: str
    name: str
    count: int
    cover_photo_key: str | None
    listing_ids: list[str]


class WishlistDetail(BaseModel):
    id: str
    name: str
    listings: list[s.ListingCard]


def _own(session: Session, wishlist_id: str, user: CurrentUser) -> m.Wishlist:
    wl = session.get(m.Wishlist, wishlist_id)
    if wl is None or wl.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Wishlist not found")
    return wl


def _items(session: Session, wishlist_id: str) -> list[tuple[m.WishlistItem, m.Listing]]:
    """Items whose listing is still visible, most recently saved first."""
    return session.execute(
        select(m.WishlistItem, m.Listing)
        .join(m.Listing, m.Listing.id == m.WishlistItem.listing_id)
        .where(m.WishlistItem.wishlist_id == wishlist_id, *_visible())
        .order_by(m.WishlistItem.added_at.desc())
    ).all()


def _summary(session: Session, wl: m.Wishlist) -> WishlistSummary:
    items = _items(session, wl.id)
    cover = next((li.photos[0].object_key for _, li in items if li.photos), None)
    return WishlistSummary(
        id=wl.id,
        name=wl.name,
        count=len(items),
        cover_photo_key=cover,
        listing_ids=[li.id for _, li in items],
    )


def _add_item(session: Session, wishlist_id: str, listing_id: str) -> None:
    listing = session.get(m.Listing, listing_id)
    if listing is None or listing.deleted_at is not None or listing.status != "published":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Listing not found")
    if session.get(m.WishlistItem, (wishlist_id, listing_id)) is None:
        session.add(
            m.WishlistItem(wishlist_id=wishlist_id, listing_id=listing_id, added_at=utcnow())
        )


@router.get("", response_model=list[WishlistSummary])
def list_wishlists(user: User, db: ReadDB):
    wls = db.scalars(
        select(m.Wishlist).where(m.Wishlist.user_id == user.id).order_by(m.Wishlist.id.desc())
    ).all()
    return [_summary(db, wl) for wl in wls]


@router.post("", response_model=WishlistSummary, status_code=status.HTTP_201_CREATED)
def create_wishlist(body: WishlistIn, user: User, db: Db):
    with db.write() as session:
        if session.get(m.User, user.id) is None:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User no longer exists")
        wl = m.Wishlist(id=new_id(), user_id=user.id, name=body.name.strip())
        session.add(wl)
        session.flush()
        if body.listing_id:
            _add_item(session, wl.id, body.listing_id)
            session.flush()
        return _summary(session, wl)


@router.get("/{wishlist_id}", response_model=WishlistDetail)
def get_wishlist(wishlist_id: str, user: User, db: ReadDB):
    wl = _own(db, wishlist_id, user)
    return WishlistDetail(
        id=wl.id,
        name=wl.name,
        listings=[_card(li) for _, li in _items(db, wl.id)],
    )


@router.patch("/{wishlist_id}", response_model=WishlistSummary)
def rename_wishlist(wishlist_id: str, body: WishlistRename, user: User, db: Db):
    with db.write() as session:
        wl = _own(session, wishlist_id, user)
        wl.name = body.name.strip()
        session.flush()
        return _summary(session, wl)


@router.delete("/{wishlist_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_wishlist(wishlist_id: str, user: User, db: Db):
    with db.write() as session:
        wl = _own(session, wishlist_id, user)
        session.execute(delete(m.WishlistItem).where(m.WishlistItem.wishlist_id == wl.id))
        session.delete(wl)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/{wishlist_id}/items/{listing_id}", status_code=status.HTTP_204_NO_CONTENT)
def add_item(wishlist_id: str, listing_id: str, user: User, db: Db):
    with db.write() as session:
        _own(session, wishlist_id, user)
        _add_item(session, wishlist_id, listing_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{wishlist_id}/items/{listing_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_item(wishlist_id: str, listing_id: str, user: User, db: Db):
    with db.write() as session:
        _own(session, wishlist_id, user)
        session.execute(
            delete(m.WishlistItem).where(
                m.WishlistItem.wishlist_id == wishlist_id,
                m.WishlistItem.listing_id == listing_id,
            )
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
