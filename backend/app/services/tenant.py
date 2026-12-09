"""多租户上下文：请求级 tenant_id + ORM 自动隔离。

登录前（无租户上下文）不做过滤，便于按账号查找用户；
鉴权成功后由 deps 写入当前租户，之后的 SELECT 自动追加 tenant_id 条件，
INSERT 自动补齐 tenant_id。平台级配置（模型/Prompt/MCP/角色权限/系统设置）不参与隔离。
"""

from contextvars import ContextVar
from typing import Optional

from sqlalchemy import event
from sqlalchemy.orm import Session, with_loader_criteria

from ..models import (
    AIUsage,
    AuditLog,
    Chunk,
    Conversation,
    Department,
    Document,
    EvalRun,
    IdempotencyKey,
    Job,
    KnowledgeBase,
    Message,
    Notification,
    Report,
    User,
    Workflow,
    WorkflowInstance,
    WorkflowTask,
)

_current: ContextVar[Optional[int]] = ContextVar("flowmind_tenant", default=None)
_installed = False

TENANT_MODELS = (
    User,
    Department,
    KnowledgeBase,
    Document,
    EvalRun,
    Chunk,
    Workflow,
    WorkflowInstance,
    WorkflowTask,
    Report,
    Conversation,
    Message,
    Notification,
    AuditLog,
    AIUsage,
    Job,
    IdempotencyKey,
)


def current_tenant() -> Optional[int]:
    return _current.get()


def set_tenant(tenant_id: Optional[int]) -> None:
    _current.set(tenant_id)


def clear_tenant() -> None:
    _current.set(None)


def install() -> None:
    global _installed
    if _installed:
        return
    _installed = True

    @event.listens_for(Session, "do_orm_execute")
    def _tenant_filter(state):  # noqa: ANN001
        tenant_id = _current.get()
        if not tenant_id or not state.is_select:
            return
        if state.is_column_load or state.is_relationship_load:
            return
        for model in TENANT_MODELS:
            state.statement = state.statement.options(
                with_loader_criteria(
                    model,
                    lambda cls: cls.tenant_id == tenant_id,
                    include_aliases=True,
                )
            )

    @event.listens_for(Session, "before_flush")
    def _assign_tenant(session, flush_context, instances):  # noqa: ANN001
        tenant_id = _current.get()
        if not tenant_id:
            return
        for obj in session.new:
            if isinstance(obj, TENANT_MODELS) and getattr(obj, "tenant_id", None) is None:
                obj.tenant_id = tenant_id
