import pytest

from shared.config import BaseServiceSettings
from shared.db import Database, make_base
from shared.models import OutboxMixin, ProcessedEventMixin

TestBase = make_base()


class Outbox(OutboxMixin, TestBase):
    pass


class ProcessedEvent(ProcessedEventMixin, TestBase):
    pass


@pytest.fixture
def settings() -> BaseServiceSettings:
    return BaseServiceSettings(jwt_secret="x" * 40)


@pytest.fixture
def db(tmp_path):
    database = Database(str(tmp_path / "test.db"), busy_timeout_ms=200)
    TestBase.metadata.create_all(database.engine)
    yield database
    database.dispose()
