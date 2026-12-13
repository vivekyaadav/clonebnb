"""users.google_sub for Google sign-in

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-13 10:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # SQLite can't add a UNIQUE column in place; a unique index gives the same guarantee
    # (NULLs don't collide, so every demo account can have none).
    op.add_column("users", sa.Column("google_sub", sa.String(length=255), nullable=True))
    op.create_index("uq_users_google_sub", "users", ["google_sub"], unique=True)


def downgrade() -> None:
    op.drop_index("uq_users_google_sub", table_name="users")
    op.drop_column("users", "google_sub")
