"""offerings + offering_photos (experiences and services)

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-13 16:30:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

import shared.db

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "offerings",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("kind", sa.String(length=12), nullable=False),
        sa.Column("host_id", sa.String(length=36), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("city", sa.String(length=100), nullable=False),
        sa.Column("state", sa.String(length=100), nullable=False),
        sa.Column("price", sa.Integer(), nullable=False),
        sa.Column("price_unit", sa.String(length=10), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False),
        sa.Column("max_guests", sa.Integer(), nullable=False),
        sa.Column("rating_avg", sa.Float(), nullable=True),
        sa.Column("review_count", sa.Integer(), nullable=False),
        sa.Column("created_at", shared.db.UTCDateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_offerings")),
        sa.ForeignKeyConstraint(["host_id"], ["users.id"], name=op.f("fk_offerings_host_id_users")),
        sa.CheckConstraint("kind IN ('experience','service')", name=op.f("ck_offerings_kind")),
        sa.CheckConstraint("price > 0", name=op.f("ck_offerings_offering_price_positive")),
        sa.CheckConstraint(
            "price_unit IN ('guest','group','session')", name=op.f("ck_offerings_price_unit")
        ),
    )
    op.create_index("ix_offerings_kind_city", "offerings", ["kind", "city"], unique=False)
    op.create_table(
        "offering_photos",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("offering_id", sa.String(length=36), nullable=False),
        sa.Column("object_key", sa.String(length=300), nullable=False),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_offering_photos")),
        sa.ForeignKeyConstraint(
            ["offering_id"],
            ["offerings.id"],
            name=op.f("fk_offering_photos_offering_id_offerings"),
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint(
            "offering_id", "position", name=op.f("uq_offering_photos_offering_id_position")
        ),
    )


def downgrade() -> None:
    op.drop_table("offering_photos")
    op.drop_index("ix_offerings_kind_city", table_name="offerings")
    op.drop_table("offerings")
