"""notifications.db schema. The notifications table is added in P4."""

from shared.db import make_base
from shared.models import ProcessedEventMixin

Base = make_base()


class ProcessedEvent(ProcessedEventMixin, Base):
    pass
