"""真实 LangGraph 报销审批流。

图结构：预审 → 部门主管 →（金额 < 1000 快速通道 / 财务复核）→ 归档。

- 使用 ``MemorySaver`` 做检查点，``interrupt_before`` 在人工节点前中断；
- 审批接口通过 ``update_state`` 写入决策，再 ``invoke(None)`` 恢复执行；
- 图状态是编排源，``workflow_instances / workflow_tasks`` 仍是列表与详情的展示源，
  由 ``sync_instance`` 把图状态同步回数据库。
"""

from __future__ import annotations

import operator
import os
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Annotated, Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from sqlalchemy.orm import Session

from ..models import User, WorkflowInstance, WorkflowTask

ROOT = Path(__file__).resolve().parents[2]

# 人工节点：key → (显示名, 默认处理人, 角色)
HUMAN_NODES = {
    "manager": ("部门主管", "陈默", "manager"),
    "finance": ("财务复核", "周远", "admin"),
}

# 金额阈值：低于快速通道金额时跳过财务复核
FAST_TRACK_AMOUNT = 1000
HIGH_RISK_AMOUNT = 50000


class ReimbState(TypedDict, total=False):
    biz_no: str
    title: str
    amount: float
    initiator: str
    department: str
    risk_level: str
    precheck_note: str
    decision: str
    comment: str
    actor: str
    current_node: str
    status: str
    history: Annotated[list, operator.add]


def _node_precheck(state: ReimbState) -> dict:
    amount = float(state.get("amount") or 0)
    if amount >= HIGH_RISK_AMOUNT:
        risk, note = "high", "金额超过 5 万，标记为高风险，需财务复核并留痕。"
    elif amount >= FAST_TRACK_AMOUNT:
        risk, note = "attention", "金额超过 1 千，需部门主管与财务复核。"
    else:
        risk, note = "normal", "金额低于 1 千，AI 预审通过，可走快速通道。"
    return {
        "risk_level": risk,
        "precheck_note": note,
        "current_node": HUMAN_NODES["manager"][0],
        "status": "running",
        "history": [
            {"node": "AI 预审", "actor": "FlowMind AI", "action": "通过", "comment": note}
        ],
    }


def _apply_decision(state: ReimbState, node_key: str) -> dict:
    name = HUMAN_NODES[node_key][0]
    actor = state.get("actor") or HUMAN_NODES[node_key][1]
    decision = state.get("decision") or "approve"
    comment = state.get("comment") or ("同意" if decision == "approve" else "不同意")

    if decision == "reject":
        return {
            "status": "rejected",
            "current_node": "已驳回",
            "history": [
                {"node": name, "actor": actor, "action": "驳回", "comment": comment}
            ],
        }

    next_node = "财务复核" if node_key == "manager" else "已完成"
    return {
        "status": "running",
        "current_node": next_node,
        "history": [
            {"node": name, "actor": actor, "action": "同意", "comment": comment}
        ],
    }


def _node_manager(state: ReimbState) -> dict:
    return _apply_decision(state, "manager")


def _node_finance(state: ReimbState) -> dict:
    return _apply_decision(state, "finance")


def _node_archive(state: ReimbState) -> dict:
    return {
        "status": "approved",
        "current_node": "已完成",
        "history": [
            {
                "node": "归档",
                "actor": "林晓",
                "action": "归档",
                "comment": "流程资料已归档，可随时追溯。",
            }
        ],
    }


def _route_after_manager(state: ReimbState) -> Literal["reject", "fast", "finance"]:
    if state.get("status") == "rejected":
        return "reject"
    if float(state.get("amount") or 0) < FAST_TRACK_AMOUNT:
        return "fast"
    return "finance"


def _make_checkpointer():
    """生产/本地开发使用 SQLite 持久化检查点（重启不丢断点）；测试用内存避免跨用例污染。"""
    if os.getenv("APP_ENV") == "test":
        from langgraph.checkpoint.memory import MemorySaver

        return MemorySaver()
    try:
        from langgraph.checkpoint.sqlite import SqliteSaver

        path = os.getenv("LANGGRAPH_CHECKPOINT_PATH") or str(ROOT / "langgraph_checkpoints.db")
        conn = sqlite3.connect(path, check_same_thread=False)
        saver = SqliteSaver(conn)
        try:
            saver.setup()
        except Exception:
            pass
        return saver
    except Exception:
        from langgraph.checkpoint.memory import MemorySaver

        return MemorySaver()


def build_graph():
    graph = StateGraph(ReimbState)
    graph.add_node("precheck", _node_precheck)
    graph.add_node("manager", _node_manager)
    graph.add_node("finance", _node_finance)
    graph.add_node("archive", _node_archive)

    graph.add_edge(START, "precheck")
    graph.add_edge("precheck", "manager")
    graph.add_conditional_edges(
        "manager",
        _route_after_manager,
        {"reject": END, "fast": "archive", "finance": "finance"},
    )
    graph.add_edge("finance", "archive")
    graph.add_edge("archive", END)

    # 人工节点前中断，等待审批接口写入决策后再恢复
    return graph.compile(
        checkpointer=_make_checkpointer(),
        interrupt_before=["manager", "finance"],
    )


GRAPH = build_graph()


def _config(biz_no: str) -> dict:
    return {"configurable": {"thread_id": biz_no}}


def _snapshot(biz_no: str) -> dict:
    snap = GRAPH.get_state(_config(biz_no))
    return {"values": dict(snap.values or {}), "next": list(snap.next or ())}


def has_checkpoint(biz_no: str) -> bool:
    return bool(_snapshot(biz_no)["values"])


def start(
    biz_no: str,
    title: str,
    amount: float,
    initiator: str,
    department: str,
) -> dict:
    """发起报销流程：执行 AI 预审后停在部门主管节点前。"""
    GRAPH.invoke(
        {
            "biz_no": biz_no,
            "title": title,
            "amount": float(amount or 0),
            "initiator": initiator,
            "department": department,
            "history": [],
        },
        _config(biz_no),
    )
    return _snapshot(biz_no)


def resume(biz_no: str, decision: str, comment: str, actor: str) -> dict:
    """提交人工决策并恢复图执行，直到下一个中断或结束。"""
    config = _config(biz_no)
    GRAPH.update_state(
        config,
        {"decision": decision, "comment": comment, "actor": actor},
    )
    GRAPH.invoke(None, config)
    return _snapshot(biz_no)


def current_step(biz_no: str) -> str | None:
    """返回当前暂停的人工节点 key，流程结束时返回 None。"""
    next_nodes = _snapshot(biz_no)["next"]
    return next_nodes[0] if next_nodes else None


def trace(biz_no: str) -> list:
    return list(_snapshot(biz_no)["values"].get("history") or [])


def sync_instance(db: Session, inst: WorkflowInstance, state: dict) -> WorkflowInstance:
    """把图状态同步到流程实例与待办任务。"""
    values = state.get("values") or {}
    next_nodes = state.get("next") or []

    inst.risk_level = values.get("risk_level") or inst.risk_level
    if values.get("precheck_note"):
        inst.ai_risk = values["precheck_note"]
    inst.form_data = {**(inst.form_data or {}), "_engine": "langgraph"}

    if next_nodes:
        node_key = next_nodes[0]
        name, assignee, role = HUMAN_NODES[node_key]
        exists = (
            db.query(WorkflowTask)
            .filter(
                WorkflowTask.instance_id == inst.id,
                WorkflowTask.node_key == node_key,
                WorkflowTask.status == "pending",
            )
            .first()
        )
        if not exists:
            owner = db.query(User).filter(User.name == assignee).first()
            db.add(
                WorkflowTask(
                    instance_id=inst.id,
                    node_key=node_key,
                    node_name=name,
                    assignee=assignee,
                    assignee_id=owner.id if owner else None,
                    assignee_role=role,
                    status="pending",
                    ai_suggestion=values.get("precheck_note") or "",
                )
            )
        inst.current_node = name
        inst.status = "running"
    else:
        status = values.get("status") or "approved"
        inst.status = status
        inst.current_node = "已驳回" if status == "rejected" else "已完成"
        if status in ("approved", "rejected"):
            inst.finished_at = datetime.utcnow()
    return inst
