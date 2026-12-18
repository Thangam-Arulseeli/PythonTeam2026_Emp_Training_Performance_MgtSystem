"""add attendance session ownership

Revision ID: a18c6d0f7b2e
Revises: e74044b8594f
Create Date: 2026-12-18

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a18c6d0f7b2e"
down_revision: str | Sequence[str] | None = "e74044b8594f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "attendance_sessions",
        sa.Column("created_by_user_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        "fk_attendance_sessions_created_by_user_id_users",
        "attendance_sessions",
        "users",
        ["created_by_user_id"],
        ["user_id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_attendance_sessions_created_by_user_id",
        "attendance_sessions",
        ["created_by_user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_attendance_sessions_created_by_user_id",
        table_name="attendance_sessions",
    )
    op.drop_constraint(
        "fk_attendance_sessions_created_by_user_id_users",
        "attendance_sessions",
        type_="foreignkey",
    )
    op.drop_column("attendance_sessions", "created_by_user_id")
