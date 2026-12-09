"""baseline schema

Revision ID: 20261208_0001
Revises:
Create Date: 2026-12-08
"""
from alembic import op

from app import models  # noqa: F401
from app.database import Base

revision = "20261208_0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    # 基线：按当前 ORM 元数据创建全部表；后续变更请使用 alembic revision --autogenerate
    Base.metadata.create_all(bind=op.get_bind())


def downgrade():
    Base.metadata.drop_all(bind=op.get_bind())
