"""normalize batch status values

Revision ID: d9a7c4e18b32
Revises: bfe465251d66
Create Date: 2026-12-18

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d9a7c4e18b32"
down_revision: Union[str, Sequence[str], None] = "bfe465251d66"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Replace legacy completion labels with the current batch lifecycle values.
    op.drop_constraint("ck_batch_status", "batches", type_="check")
    op.execute(
        sa.text(
            "UPDATE batches SET status = CASE lower(status) "
            "WHEN 'completed' THEN 'Completed' "
            "WHEN 'in progress' THEN 'In Progress' "
            "WHEN 'paused' THEN 'Paused' "
            "WHEN 'not started' THEN 'Not Started' "
            "WHEN 'not_completed' THEN 'Not Started' "
            "ELSE 'Not Started' END"
        )
    )
    op.alter_column(
        "batches",
        "status",
        existing_type=sa.String(length=20),
        server_default="Not Started",
    )
    op.create_check_constraint(
        "ck_batch_status_v2",
        "batches",
        "status IN ('Not Started', 'In Progress', 'Paused', 'Completed')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_batch_status_v2", "batches", type_="check")
    op.execute(
        sa.text(
            "UPDATE batches SET status = CASE status "
            "WHEN 'Completed' THEN 'completed' "
            "WHEN 'Not Started' THEN 'not_completed' "
            "WHEN 'In Progress' THEN 'not_completed' "
            "WHEN 'Paused' THEN 'not_completed' "
            "ELSE 'not_completed' END"
        )
    )
    op.alter_column(
        "batches",
        "status",
        existing_type=sa.String(length=20),
        server_default="not_completed",
    )
    op.create_check_constraint(
        "ck_batch_status",
        "batches",
        "status IN ('completed', 'not_completed')",
    )
