"""eval runs llm judge score

Revision ID: 20261209_0003
Revises: 20261208_0002
Create Date: 2026-12-09
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect

revision = "20261209_0003"
down_revision = "20261208_0002"
branch_labels = None
depends_on = None


def _columns(bind, table):
    try:
        return {c["name"] for c in inspect(bind).get_columns(table)}
    except Exception:
        return set()


def upgrade():
    bind = op.get_bind()
    if "eval_runs" in inspect(bind).get_table_names() and "judge_score" not in _columns(bind, "eval_runs"):
        op.add_column("eval_runs", sa.Column("judge_score", sa.Float, nullable=True))


def downgrade():
    bind = op.get_bind()
    if "judge_score" in _columns(bind, "eval_runs"):
        op.drop_column("eval_runs", "judge_score")
