"""align enrollment status values with the API

Revision ID: f4c9b7a2d61e
Revises: d9a7c4e18b32
Create Date: 2026-12-21

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f4c9b7a2d61e"
down_revision: Union[str, Sequence[str], None] = "d9a7c4e18b32"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("ck_enrollment_status", "enrollments", type_="check")
    op.execute(
        sa.text(
            "UPDATE enrollments SET status = CASE lower(status) "
            "WHEN 'enrolled' THEN 'Enrolled' "
            "WHEN 'paused' THEN 'Paused' "
            "WHEN 'cancelled' THEN 'Cancelled' "
            "WHEN 'completed' THEN 'Completed' "
            "ELSE status END"
        )
    )
    op.alter_column(
        "enrollments",
        "status",
        existing_type=sa.String(length=15),
        server_default="Enrolled",
    )
    op.create_check_constraint(
        "ck_enrollment_status",
        "enrollments",
        "status IN ('Enrolled', 'Paused', 'Cancelled', 'Completed')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_enrollment_status", "enrollments", type_="check")
    op.execute(
        sa.text(
            "UPDATE enrollments SET status = CASE status "
            "WHEN 'Enrolled' THEN 'enrolled' "
            "WHEN 'Paused' THEN 'paused' "
            "WHEN 'Cancelled' THEN 'cancelled' "
            "WHEN 'Completed' THEN 'completed' "
            "ELSE status END"
        )
    )
    op.alter_column(
        "enrollments",
        "status",
        existing_type=sa.String(length=15),
        server_default="enrolled",
    )
    op.create_check_constraint(
        "ck_enrollment_status",
        "enrollments",
        "status IN ('enrolled', 'paused', 'cancelled', 'completed')",
    )
