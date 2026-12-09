"""流程节点级证据日志：让每个流程节点都可追溯、可点击查看详情。"""

from ..config import settings
from ..models import WorkflowNodeLog


def append(
    db,
    inst,
    node_key="",
    node_name="",
    actor="",
    action="",
    decision="",
    comment="",
    payload=None,
    model="",
    tokens=0,
    latency_ms=0,
):
    log = WorkflowNodeLog(
        instance_id=inst.id,
        node_key=node_key or "",
        node_name=node_name or "",
        actor=actor or "",
        action=action or "",
        decision=decision or "",
        comment=comment or "",
        payload=payload or {},
        model=model or "",
        tokens=int(tokens or 0),
        latency_ms=int(latency_ms or 0),
    )
    db.add(log)
    db.flush()
    return log


def list_logs(db, inst):
    return (
        db.query(WorkflowNodeLog)
        .filter(WorkflowNodeLog.instance_id == inst.id)
        .order_by(WorkflowNodeLog.id)
        .all()
    )


def has_logs(db, inst) -> bool:
    return db.query(WorkflowNodeLog).filter(WorkflowNodeLog.instance_id == inst.id).count() > 0


def serialize(log) -> dict:
    return {
        "id": log.id,
        "node_key": log.node_key,
        "node": log.node_name,
        "actor": log.actor,
        "action": log.action,
        "decision": log.decision,
        "comment": log.comment,
        "payload": log.payload or {},
        "model": log.model,
        "tokens": log.tokens,
        "latency_ms": log.latency_ms,
        "time": log.created_at.strftime("%m-%d %H:%M:%S") if log.created_at else "",
    }


STATUS_ACTION = {
    "approved": "同意",
    "rejected": "驳回",
    "pending": "待处理",
    "transferred": "转交",
    "skipped": "跳过",
    "cancelled": "已取消",
}


def _fmt(dt) -> str:
    return dt.strftime("%m-%d %H:%M:%S") if dt else ""


def timeline(db, inst, precheck, tasks) -> list:
    """把 AI 预审 + 各任务节点 + 归档聚合成可点击的节点时间线（天然持久、不重复）。"""
    latest = {}
    for log in (
        db.query(WorkflowNodeLog)
        .filter(WorkflowNodeLog.instance_id == inst.id)
        .order_by(WorkflowNodeLog.id)
        .all()
    ):
        if log.node_key:
            latest[log.node_key] = log

    checks = (precheck or {}).get("checks", [])
    ai_action = "风险提示" if any(c.get("result") in ("warn", "fail") for c in checks) else "通过"
    items = [
        {
            "id": "node-ai",
            "node_key": "ai",
            "node": "AI 单据预审",
            "actor": "AI 助手",
            "action": ai_action,
            "decision": "",
            "comment": (precheck or {}).get("summary", ""),
            "payload": {
                "materials": (precheck or {}).get("materials", []),
                "fields": (precheck or {}).get("fields", []),
                "checks": checks,
                "flow": (precheck or {}).get("flow", ""),
            },
            "model": settings.LLM_MODEL,
            "tokens": 0,
            "latency_ms": 820,
            "time": _fmt(inst.started_at),
            "status": "done",
        }
    ]

    for t in tasks:
        log = latest.get(t.node_key)
        items.append(
            {
                "id": "node-%s-%s" % (t.node_key, t.id),
                "node_key": t.node_key,
                "node": t.node_name,
                "actor": log.actor if log else t.assignee,
                "action": log.action if log else STATUS_ACTION.get(t.status, t.status),
                "decision": log.decision if log else "",
                "comment": (log.comment if log and log.comment else (t.comment or t.ai_suggestion or "")),
                "payload": {**(log.payload if log else {}), "suggestion": t.ai_suggestion or ""},
                "model": log.model if log else "",
                "tokens": log.tokens if log else 0,
                "latency_ms": log.latency_ms if log else 0,
                "time": _fmt(t.acted_at or t.created_at),
                "status": t.status,
            }
        )

    task_keys = {t.node_key for t in tasks}
    for key, log in latest.items():
        if key in task_keys or key in ("ai", "archive"):
            continue
        items.append(
            {
                "id": "log-%s" % log.id,
                "node_key": log.node_key,
                "node": log.node_name,
                "actor": log.actor,
                "action": log.action,
                "decision": log.decision,
                "comment": log.comment,
                "payload": log.payload or {},
                "model": log.model,
                "tokens": log.tokens,
                "latency_ms": log.latency_ms,
                "time": _fmt(log.created_at),
                "status": "done",
            }
        )

    if inst.status in ("approved", "archived"):
        items.append(
            {
                "id": "node-archive",
                "node_key": "archive",
                "node": "归档",
                "actor": "系统",
                "action": "归档",
                "decision": "",
                "comment": "流程资料已归档，可随时追溯。",
                "payload": {"source": "system"},
                "model": "",
                "tokens": 0,
                "latency_ms": 0,
                "time": _fmt(inst.finished_at),
                "status": "done",
            }
        )
    return items

