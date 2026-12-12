"""bookings.db schema. Domain tables (bookings, calendar, ...) are added in P2."""

from shared.db import make_base
from shared.models import OutboxMixin, ProcessedEventMixin

Base = make_base()


class Outbox(OutboxMixin, Base):
    pass


class ProcessedEvent(ProcessedEventMixin, Base):
    pass
