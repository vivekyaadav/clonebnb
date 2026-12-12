"""Request-scoped FastAPI dependencies."""

from collections.abc import Iterator

from fastapi import Request
from sqlalchemy.orm import Session

from shared.db import Database


def get_db(request: Request) -> Database:
    return request.app.state.db


def get_read_session(request: Request) -> Iterator[Session]:
    with get_db(request).read() as session:
        yield session
