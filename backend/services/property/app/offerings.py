"""Experiences and services: read-only catalogue (see models.Offering)."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from shared.deps import get_read_session

from . import models as m
from . import schemas as s
from .settings import API_PREFIX

router = APIRouter(prefix=API_PREFIX, tags=["offerings"])
DB = Annotated[Session, Depends(get_read_session)]


@router.get("/offerings", response_model=list[s.OfferingCard])
def list_offerings(
    db: DB,
    kind: Literal["experience", "service"] | None = None,
    city: str | None = None,
    category: str | None = None,
):
    """All matching offerings, best rated first. The catalogue is small (tens of rows),
    so there is no pagination."""
    q = select(m.Offering).options(selectinload(m.Offering.photos))
    if kind:
        q = q.where(m.Offering.kind == kind)
    if city:
        q = q.where(m.Offering.city == city)
    if category:
        q = q.where(m.Offering.category == category)
    q = q.order_by(m.Offering.rating_avg.desc().nulls_last(), m.Offering.id)
    return db.scalars(q).all()


@router.get("/offerings/{offering_id}", response_model=s.OfferingDetail)
def get_offering(offering_id: str, db: DB):
    offering = db.scalars(
        select(m.Offering)
        .where(m.Offering.id == offering_id)
        .options(selectinload(m.Offering.photos), selectinload(m.Offering.host))
    ).first()
    if offering is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
    return offering
