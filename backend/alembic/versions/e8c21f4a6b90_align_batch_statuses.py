"""align persisted batch statuses with the API lifecycle

Revision ID: e8c21f4a6b90
Revises: f4c9b7a2d61e
Create Date: 2026-12-23

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e8c21f4a6b90"
down_revision: Union[str, Sequence[str], None] = "f4c9b7a2d61e"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Some databases applied the previous migration while retaining its legacy
    # status constraint and values. Normalize rows before enforcing the API set.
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
