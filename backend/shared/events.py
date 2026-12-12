"""Event envelope and the helper that writes an event into the outbox.

Envelope: {event_id, event_type, aggregate_id, occurred_at, version, payload}
  * event_id     UUIDv7, used by consumers for idempotency (processed_events)
  * version      aggregate version after the change; lets consumers (e.g. ES with
                 external versioning) ignore stale or out-of-order updates
"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from shared.db import utcnow
from shared.ids import new_id


class EventEnvelope(BaseModel):
    event_id: str = Field(default_factory=new_id)
    event_type: str
    aggregate_id: str
    occurred_at: datetime = Field(default_factory=utcnow)
    version: int
    payload: dict[str, Any]


def add_outbox_event(
    session: Session,
    outbox_model: type,
    *,
    event_type: str,
    aggregate_id: str,
    version: int,
    payload: dict[str, Any],
) -> EventEnvelope:
    """Stage an event in the caller's transaction. It becomes visible to the relay
    only if the surrounding domain change commits, which is the point of the outbox."""
    envelope = EventEnvelope(
        event_type=event_type, aggregate_id=aggregate_id, version=version, payload=payload
    )
    session.add(
        outbox_model(
            event_id=envelope.event_id,
            aggregate_id=aggregate_id,
            event_type=event_type,
            payload=envelope.model_dump(mode="json"),
            created_at=envelope.occurred_at,
        )
    )
    return envelope
