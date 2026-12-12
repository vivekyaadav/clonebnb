"""Alembic helpers shared by every service's migrations/env.py."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import MetaData

from shared.db import create_sqlite_engine


def run_alembic_env(context, target_metadata: MetaData, default_db_path: str) -> None:
    """Body of a service's env.py. Uses our engine (so WAL/FK pragmas apply) and
    batch mode, which SQLite needs for ALTER TABLE operations.
    `config.attributes["db_path"]` overrides the path (used by tests)."""
    db_path = context.config.attributes.get("db_path") or default_db_path
    engine = create_sqlite_engine(db_path)
    try:
        with engine.connect() as connection:
            context.configure(
                connection=connection,
                target_metadata=target_metadata,
                render_as_batch=True,
                compare_type=True,
            )
            with context.begin_transaction():
                context.run_migrations()
    finally:
        engine.dispose()


def upgrade_to_head(alembic_ini: str | Path, db_path: str) -> None:
    cfg = Config(str(alembic_ini))
    cfg.attributes["db_path"] = db_path
    command.upgrade(cfg, "head")
