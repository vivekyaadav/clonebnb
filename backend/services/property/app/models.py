"""properties.db schema. Domain tables (users, listings, ...) are added in P1."""

from shared.db import make_base
from shared.models import OutboxMixin, ProcessedEventMixin

Base = make_base()


class Outbox(OutboxMixin, Base):
    pass


class ProcessedEvent(ProcessedEventMixin, Base):
    pass
