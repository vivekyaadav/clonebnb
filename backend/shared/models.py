"""Table mixins every database-owning service includes in its own metadata."""

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, Index, Integer, String, text
from sqlalchemy.orm import Mapped, declared_attr, mapped_column

from shared.db import UTCDateTime, utcnow


class OutboxMixin:
    """Transactional outbox row. `payload` holds the complete event envelope, so the
    relay publishes exactly what was written in the domain transaction."""

    __tablename__ = "outbox"

    @declared_attr.directive
    def __table_args__(cls):
        # A function, so each service's table gets its own Index object.
        # Partial index: the relay only ever scans unpublished rows.
        return (
            Index("ix_outbox_unpublished", "id", sqlite_where=text("published_at IS NULL")),
            {"sqlite_autoincrement": True},
        )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    event_id: Mapped[str] = mapped_column(String(36), unique=True)
    aggregate_id: Mapped[str] = mapped_column(String(36))
    event_type: Mapped[str] = mapped_column(String(100))
    payload: Mapped[dict[str, Any]] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    published_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)


class ProcessedEventMixin:
    """Consumer-side dedupe: an event_id is inserted in the same transaction as the
    side effect, so a redelivered event is detected and skipped."""

    __tablename__ = "processed_events"

    event_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    processed_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
