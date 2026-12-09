"""evidence and tenant fields

Revision ID: 20261208_0002
Revises: 20261208_0001
Create Date: 2026-12-08
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy import inspect

revision = "20261208_0002"
down_revision = "20261208_0001"
branch_labels = None
depends_on = None


def _tables(bind):
    return set(inspect(bind).get_table_names())


def _columns(bind, table):
    try:
        return {c["name"] for c in inspect(bind).get_columns(table)}
    except Exception:
        return set()


def upgrade():
    bind = op.get_bind()
    if "workflow_node_logs" not in _tables(bind):
        op.create_table(
            "workflow_node_logs",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("tenant_id", sa.Integer, server_default="1"),
            sa.Column("instance_id", sa.Integer, nullable=True),
            sa.Column("node_key", sa.String(64), server_default=""),
            sa.Column("node_name", sa.String(128), server_default=""),
            sa.Column("actor", sa.String(64), server_default=""),
            sa.Column("action", sa.String(32), server_default=""),
            sa.Column("decision", sa.String(32), server_default=""),
            sa.Column("comment", sa.String(1024), server_default=""),
            sa.Column("payload", sa.JSON, nullable=True),
            sa.Column("model", sa.String(64), server_default=""),
            sa.Column("tokens", sa.Integer, server_default="0"),
            sa.Column("latency_ms", sa.Integer, server_default="0"),
            sa.Column("created_at", sa.DateTime, nullable=True),
        )
        op.create_index("ix_workflow_node_logs_instance_id", "workflow_node_logs", ["instance_id"])

    cols = _columns(bind, "workflow_tasks")
    with op.batch_alter_table("workflow_tasks") as batch:
        if "assignee_id" not in cols:
            batch.add_column(sa.Column("assignee_id", sa.Integer, nullable=True))
        if "tenant_id" not in cols:
            batch.add_column(sa.Column("tenant_id", sa.Integer, server_default="1"))

    if "tenant_id" not in _columns(bind, "eval_runs"):
        with op.batch_alter_table("eval_runs") as batch:
            batch.add_column(sa.Column("tenant_id", sa.Integer, server_default="1"))


def _drop_index(bind, table, index):
    try:
        names = {i["name"] for i in inspect(bind).get_indexes(table)}
    except Exception:
        names = set()
    if index in names:
        op.drop_index(index, table_name=table)


def downgrade():
    bind = op.get_bind()
    if "workflow_node_logs" in _tables(bind):
        op.drop_table("workflow_node_logs")

    _drop_index(bind, "workflow_tasks", "ix_workflow_tasks_tenant_id")
    cols = _columns(bind, "workflow_tasks")
    with op.batch_alter_table("workflow_tasks") as batch:
        if "assignee_id" in cols:
            batch.drop_column("assignee_id")
        if "tenant_id" in cols:
            batch.drop_column("tenant_id")

    _drop_index(bind, "eval_runs", "ix_eval_runs_tenant_id")
    if "tenant_id" in _columns(bind, "eval_runs"):
        with op.batch_alter_table("eval_runs") as batch:
            batch.drop_column("tenant_id")
