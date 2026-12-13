"""Notification API: list / mark read, and a Server-Sent Events stream."""

import asyncio
import json
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from fastapi.responses import StreamingResponse
from prometheus_client import Gauge
from pydantic import BaseModel
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from shared.auth import CurrentUser
from shared.db import Database, utcnow
from shared.deps import get_db, get_read_session

from .auth import get_current_user
from .handlers import notification_json
from .models import Notification
from .pubsub import Broker
from .settings import API_PREFIX, Settings, get_settings

SSE_CONNECTIONS = Gauge("clonebnb_sse_connections", "Open notification event streams")

router = APIRouter(prefix=API_PREFIX, tags=["notifications"])
User = Annotated[CurrentUser, Depends(get_current_user)]
ReadDB = Annotated[Session, Depends(get_read_session)]
Db = Annotated[Database, Depends(get_db)]


class NotificationOut(BaseModel):
    id: str
    type: str
    title: str
    body: str
    link: str | None
    read_at: str | None
    created_at: str


class NotificationPage(BaseModel):
    items: list[NotificationOut]
    unread_count: int
    next_cursor: str | None


@router.get("", response_model=NotificationPage)
@router.get("/", response_model=NotificationPage, include_in_schema=False)
def list_notifications(
    user: User,
    db: ReadDB,
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
):
    """Newest first. Ids are UUIDv7 (time-ordered), so the cursor is the last id seen."""
    q = (
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.id.desc())
        .limit(limit + 1)
    )
    if cursor:
        q = q.where(Notification.id < cursor)
    rows = db.scalars(q).all()
    page = rows[:limit]
    unread = db.scalar(
        select(func.count())
        .select_from(Notification)
        .where(Notification.user_id == user.id, Notification.read_at.is_(None))
    )
    return {
        "items": [notification_json(n) for n in page],
        "unread_count": unread,
        "next_cursor": page[-1].id if len(rows) > limit else None,
    }


@router.post("/read-all", status_code=status.HTTP_204_NO_CONTENT)
def read_all(user: User, db: Db):
    with db.write() as s:
        s.execute(
            update(Notification)
            .where(Notification.user_id == user.id, Notification.read_at.is_(None))
            .values(read_at=utcnow())
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{notification_id}/read", status_code=status.HTTP_204_NO_CONTENT)
def read_one(notification_id: str, user: User, db: Db):
    with db.write() as s:
        n = s.get(Notification, notification_id)
        if n is None or n.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Notification not found")
        if n.read_at is None:
            n.read_at = utcnow()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


async def sse_events(
    broker: Broker,
    user_id: str,
    request: Request | None = None,
    ping_seconds: float = 15.0,
) -> AsyncIterator[str]:
    """SSE wire format: `retry` once, then one `notification` event per message and a
    comment line (`: ping`) when idle, which keeps proxies from closing the stream."""
    queue = broker.subscribe(user_id)
    SSE_CONNECTIONS.inc()
    try:
        yield "retry: 5000\n\n"
        while True:
            if request is not None and await request.is_disconnected():
                return
            try:
                data = await asyncio.wait_for(queue.get(), timeout=ping_seconds)
            except TimeoutError:
                yield ": ping\n\n"
                continue
            yield f"event: notification\ndata: {json.dumps(data)}\n\n"
    finally:
        SSE_CONNECTIONS.dec()
        broker.unsubscribe(user_id, queue)


@router.get("/stream")
async def stream(
    request: Request, user: User, settings: Annotated[Settings, Depends(get_settings)]
):
    broker: Broker = request.app.state.broker
    return StreamingResponse(
        sse_events(broker, user.id, request, settings.sse_ping_seconds),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
