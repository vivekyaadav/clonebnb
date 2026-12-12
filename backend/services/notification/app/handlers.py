"""Turns domain events into in-app notifications (+ mock emails).

`EventHandler.__call__` runs inside shared.consumer.EventConsumer's write
transaction (once per event_id, thanks to processed_events). Side effects that
must not happen unless the transaction commits -- pushing to SSE clients and
sending email -- are queued and run from SQLAlchemy's after_commit hook.

Delivery is at-least-once: if the process dies after commit but before the Kafka
offset commit, the event is redelivered, skipped as a duplicate, and nothing is
re-sent. If it dies after the email but before the DB commit, the redelivery sends
that email again: acceptable for a mock mailer, and documented here on purpose.
"""

import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Any

from sqlalchemy import event
from sqlalchemy.orm import Session

from shared.db import utcnow
from shared.ids import new_id

from .mailer import Mailer
from .models import Notification, Recipient
from .pubsub import Broker

log = logging.getLogger(__name__)
AFTER_COMMIT_KEY = "after_commit_actions"


def format_stay(check_in: date, check_out: date) -> str:
    """'18–20 Jan 2027', '30 Jan – 2 Feb 2027', '30 Dec 2026 – 2 Jan 2027'."""
    if check_in.year != check_out.year:
        return f"{check_in:%-d %b %Y} – {check_out:%-d %b %Y}"
    if check_in.month != check_out.month:
        return f"{check_in:%-d %b} – {check_out:%-d %b %Y}"
    return f"{check_in.day}–{check_out:%-d %b %Y}"


def notification_json(n: Notification) -> dict[str, Any]:
    return {
        "id": n.id,
        "type": n.type,
        "title": n.title,
        "body": n.body,
        "link": n.link,
        "read_at": n.read_at.isoformat() if n.read_at else None,
        "created_at": n.created_at.isoformat(),
    }


def on_commit(session: Session, action: Callable[[], None]) -> None:
    """Run `action` after the surrounding transaction commits (never on rollback)."""
    actions = session.info.setdefault(AFTER_COMMIT_KEY, [])
    if not actions:

        @event.listens_for(session, "after_commit", once=True)
        def _run(sess: Session) -> None:
            for fn in sess.info.pop(AFTER_COMMIT_KEY, []):
                try:
                    fn()
                except Exception:
                    log.exception("after-commit action failed")

        @event.listens_for(session, "after_rollback", once=True)
        def _drop(sess: Session) -> None:
            sess.info.pop(AFTER_COMMIT_KEY, None)

    actions.append(action)


@dataclass
class Email:
    user_id: str
    subject: str
    body: str


class EventHandler:
    def __init__(self, broker: Broker, mailer: Mailer):
        self.broker = broker
        self.mailer = mailer

    def __call__(self, session: Session, envelope: dict[str, Any]) -> None:
        kind = envelope.get("event_type")
        p = envelope.get("payload", {})
        if kind == "user.upserted":
            self._upsert_recipient(session, p, envelope.get("version", 0))
            return
        notes, emails = build_notifications(kind, p)
        for user_id, type_, title, body, link in notes:
            n = Notification(
                id=new_id(),
                user_id=user_id,
                type=type_,
                title=title,
                body=body,
                link=link,
                created_at=utcnow(),
            )
            session.add(n)
            data = notification_json(n)
            on_commit(session, lambda uid=user_id, d=data: self.broker.publish_threadsafe(uid, d))
        for mail in emails:
            r = session.get(Recipient, mail.user_id)
            if r is None:
                log.info("no email address for %s; skipping mail", mail.user_id)
                continue
            on_commit(
                session,
                lambda r=r.name, e=r.email, m=mail: self.mailer.send(r, e, m.subject, m.body),
            )

    @staticmethod
    def _upsert_recipient(session: Session, p: dict[str, Any], version: int) -> None:
        r = session.get(Recipient, p["user_id"])
        if r is None:
            session.add(
                Recipient(
                    user_id=p["user_id"], name=p["name"], email=p["email"], updated_version=version
                )
            )
        elif version > r.updated_version:
            r.name, r.email, r.updated_version = p["name"], p["email"], version


Note = tuple[str, str, str, str, str]  # user_id, type, title, body, link
SIGNATURE = "\n\n— clonebnb (demo)"


def build_notifications(kind: str | None, p: dict[str, Any]) -> tuple[list[Note], list[Email]]:
    """Pure mapping event -> notifications/emails (easy to test)."""
    if kind == "review.created":
        stars = f"{p['rating']}★"
        return [
            (
                p["host_id"],
                "review_created",
                "New review",
                f"{p.get('author_name') or 'A guest'} rated {p['listing_title']} {stars}",
                f"/rooms/{p['listing_id']}",
            )
        ], []
    if kind not in ("booking.confirmed", "booking.cancelled", "booking.completed"):
        return [], []

    title = p.get("listing_title") or "your stay"
    guest = p.get("guest_name") or "A guest"
    stay = format_stay(date.fromisoformat(p["check_in"]), date.fromisoformat(p["check_out"]))
    guests = f"{p['guests']} guest{'s' if p['guests'] != 1 else ''}"
    trip = f"/trips/{p['booking_id']}"
    host_res = "/host?tab=reservations"

    if kind == "booking.confirmed":
        g = (
            p["guest_id"],
            "booking_confirmed",
            "Reservation confirmed",
            f"{title} · {stay} · {guests}",
            trip,
        )
        h = (
            p["host_id"],
            "booking_received",
            "New reservation",
            f"{guest} booked {title} for {stay}",
            host_res,
        )
        emails = [
            Email(
                p["guest_id"],
                f"Your reservation is confirmed: {title}",
                f"You're going to {title} for {stay} ({guests}).\n\nTrip: {trip}{SIGNATURE}",
            ),
            Email(
                p["host_id"],
                f"New reservation: {title}",
                f"{guest} booked {title} for {stay} ({guests}).\n\nSee {host_res}{SIGNATURE}",
            ),
        ]
        return [g, h], emails
    if kind == "booking.cancelled":
        g = (p["guest_id"], "booking_cancelled", "Reservation cancelled", f"{title} · {stay}", trip)
        h = (
            p["host_id"],
            "booking_cancelled",
            "Reservation cancelled",
            f"{guest}'s stay at {title} ({stay}) was cancelled",
            host_res,
        )
        emails = [
            Email(
                p["guest_id"],
                f"Reservation cancelled: {title}",
                f"Your stay at {title} for {stay} was cancelled.{SIGNATURE}",
            ),
            Email(
                p["host_id"],
                f"Reservation cancelled: {title}",
                f"{guest}'s stay at {title} for {stay} was cancelled.{SIGNATURE}",
            ),
        ]
        return [g, h], emails
    # booking.completed
    return [
        (
            p["guest_id"],
            "review_reminder",
            "How was your stay?",
            f"Leave a review for {title} ({stay})",
            "/trips?tab=past",
        )
    ], []
