from datetime import datetime
from typing import List

from sqlalchemy.orm import Session

from ..models import (
    AgentTool,
    AuditLog,
    Document,
    EvalRun,
    KnowledgeBase,
    McpConnector,
    ModelConfig,
    PromptConfig,
    Report,
    User,
    Workflow,
    WorkflowInstance,
    WorkflowTask,
)


def human_size(n: int) -> str:
    if not n:
        return "—"
    if n < 1024 * 1024:
        return f"{n / 1024:.0f} KB"
    return f"{n / 1024 / 1024:.1f} MB"


def fmt_time(dt: datetime) -> str:
    if not dt:
        return ""
    now = datetime.utcnow()
    if dt.date() == now.date():
        return "今天 " + dt.strftime("%H:%M")
    return dt.strftime("%m-%d %H:%M")


def doc_json(d: Document) -> dict:
    return {
        "id": str(d.id),
        "name": d.name,
        "type": d.file_type,
        "size": human_size(d.file_size),
        "pages": f"{d.pages} 页" if d.file_type != "excel" else f"{d.pages} Sheet",
        "status": "已解析" if d.status == "parsed" else "解析中" if d.status == "parsing" else "待解析" if d.status == "pending" else "解析失败",
        "chunks": d.chunk_count,
        "updated": fmt_time(d.updated_at or d.created_at),
        "owner": d.owner,
        "kb_id": str(d.kb_id),
        "progress": d.progress,
    }


def workflow_json(w: WorkflowInstance, db: Session) -> dict:
    wf = db.get(Workflow, w.workflow_id)
    tasks = db.query(WorkflowTask).filter(WorkflowTask.instance_id == w.id).all()
    done = len([t for t in tasks if t.status in ("approved", "rejected", "skipped")])
    pending = next((t for t in tasks if t.status == "pending"), None)
    progress = int(done / len(tasks) * 100) if tasks else 40
    status_map = {
        "running": ("审批中", "warning"),
        "approved": ("已通过", "success"),
        "rejected": ("已驳回", "danger"),
        "archived": ("已归档", "neutral"),
        "cancelled": ("已取消", "neutral"),
        "withdrawn": ("已撤回", "neutral"),
    }
    if w.status == "running" and w.risk_level == "high":
        label, tone = "AI 风险提示", "danger"
    elif w.status == "running" and w.current_node in ("材料核验", "人工确认"):
        label, tone = "待人工确认", "brand"
    else:
        label, tone = status_map.get(w.status, ("进行中", "warning"))
    return {
        "id": w.biz_no,
        "type": wf.name if wf else "流程",
        "title": w.title,
        "initiator": w.initiator,
        "initiatorId": w.initiator_id,
        "dept": w.department,
        "amount": f"¥{w.amount:,.2f}" if w.amount else "—",
        "node": w.current_node,
        "status": label,
        "statusTone": tone,
        "assignee": pending.assignee if pending else "",
        "assigneeId": pending.assignee_id if pending else None,
        "assigneeRole": pending.assignee_role if pending else "",
        "time": fmt_time(w.started_at),
        "progress": progress,
    }


def report_json(r: Report) -> dict:
    type_map = {"weekly": "周报", "monthly": "月报", "minutes": "会议纪要", "analysis": "分析报告"}
    status_map = {"completed": "已完成", "draft": "草稿", "archived": "已归档", "generating": "生成中"}
    return {
        "id": str(r.id),
        "name": r.title,
        "type": type_map.get(r.report_type, "报告"),
        "status": status_map.get(r.status, r.status),
        "time": fmt_time(r.created_at),
        "pages": r.pages,
        "by": r.created_by,
        "summary": r.summary,
        "progress": r.progress,
    }


def user_json(u: User) -> dict:
    role_map = {"employee": "员工", "manager": "部门主管", "admin": "系统管理员", "executive": "高管"}
    from .crypto import mask_email, user_email

    return {
        "name": u.name,
        "account": u.account,
        "email": mask_email(user_email(u)),
        "dept": u.department,
        "title": u.title,
        "role": role_map.get(u.role, u.role),
        "status": "启用" if u.status == 1 else "已停用",
        "last": fmt_time(u.last_login_at) or "—",
        "tone": u.tone,
        "avatar": u.avatar or "",
        "initials": u.name[:1],
    }


def audit_json(a: AuditLog) -> dict:
    return {
        "time": a.created_at.strftime("%H:%M:%S") if a.created_at else "",
        "date": a.created_at.strftime("%Y-%m-%d") if a.created_at else "",
        "user": a.user_name,
        "role": a.user_role or "—",
        "action": a.action,
        "object": a.object_id or a.object_type,
        "ip": a.ip,
        "result": {"success": "成功", "failed": "失败", "pending": "待审批"}.get(a.result, a.result),
        "risk": {"normal": "正常", "attention": "需关注", "high": "高风险"}.get(a.risk, a.risk),
    }


def bootstrap(db: Session, user: User) -> dict:
    docs = db.query(Document).filter(Document.is_deleted == False).order_by(Document.id).all()  # noqa: E712
    instances = db.query(WorkflowInstance).order_by(WorkflowInstance.id).all()
    reports = db.query(Report).order_by(Report.id.desc()).all()
    kbs = db.query(KnowledgeBase).order_by(KnowledgeBase.id).all()
    users = db.query(User).order_by(User.id).all()
    audits = db.query(AuditLog).order_by(AuditLog.id.desc()).limit(30).all()
    runs = db.query(EvalRun).order_by(EvalRun.id.desc()).all()
    models = db.query(ModelConfig).order_by(ModelConfig.id).all()
    prompts = db.query(PromptConfig).order_by(PromptConfig.id).all()
    mcps = db.query(McpConnector).order_by(McpConnector.id).all()
    tools = db.query(AgentTool).order_by(AgentTool.id).all()

    pending_tasks = db.query(WorkflowTask).filter(WorkflowTask.status == "pending").all()
    if user.role != "admin":
        pending_tasks = [
            t for t in pending_tasks
            if (t.assignee_id == user.id if t.assignee_id is not None else t.assignee == user.name)
        ]
    todos = []
    for t in pending_tasks[:8]:
        inst = db.get(WorkflowInstance, t.instance_id)
        if not inst:
            continue
        todos.append(
            {
                "id": inst.biz_no,
                "type": t.node_name,
                "typeTone": "warning" if inst.risk_level == "high" else "info",
                "title": inst.title,
                "meta": f"{inst.initiator} · {inst.department} · " + (f"¥{inst.amount:,.2f}" if inst.amount else "—"),
                "node": inst.current_node,
                "time": fmt_time(t.created_at),
                "urgent": inst.risk_level == "high",
                "avatar": inst.initiator[:1],
                "tone": 3,
            }
        )

    data = {
        "KPI": [
            {"key": "todo", "label": "待我处理", "value": str(len(pending_tasks)), "unit": "项", "trend": "+2", "trendDir": "up", "hint": "较昨日新增 2 项", "icon": "clipboard", "tone": "brand"},
            {"key": "running", "label": "进行中流程", "value": str(len([i for i in instances if i.status == "running"])), "unit": "条", "trend": "-1", "trendDir": "down", "hint": "平均处理时长 2.4h", "icon": "workflow", "tone": "info"},
            {"key": "chat", "label": "本周 AI 会话", "value": "42", "unit": "次", "trend": "+18%", "trendDir": "up", "hint": "较上周提升 18%", "icon": "sparkles", "tone": "violet"},
            {"key": "hit", "label": "知识命中率", "value": "86.4", "unit": "%", "trend": "+3.2pt", "trendDir": "up", "hint": "近 7 天离线评测口径", "icon": "target", "tone": "success"},
        ],
        "TODOS": todos,
        "DOCUMENTS": [doc_json(d) for d in docs],
        "WORKFLOWS": [workflow_json(w, db) for w in instances],
        "REPORTS": [report_json(r) for r in reports],
        "KB_SPACES": [
            {
                "id": str(k.id), "name": k.name, "docs": k.doc_count, "chunks": k.chunk_count,
                "members": 26, "updated": fmt_time(k.created_at), "desc": k.description,
                "tone": k.tone, "icon": k.icon,
            }
            for k in kbs
        ],
        "USERS_LIST": [user_json(u) for u in users],
        "AUDIT_LOGS": [audit_json(a) for a in audits],
        "EVAL_RUNS": [
            {
                "name": r.name, "dataset": r.dataset, "acc": r.accuracy, "recall": r.recall,
                "hall": r.hallucination, "cost": f"¥{r.cost:.3f}", "latency": r.latency,
                "time": fmt_time(r.created_at), "status": "已完成",
            }
            for r in runs
        ],
        "EVAL_DATASETS": [
            {"name": "HR 制度问答集 v3", "items": 500, "type": "RAG", "updated": "12-05", "owner": "林晓", "quality": "已校验"},
            {"name": "流程工具调用集", "items": 220, "type": "Agent", "updated": "12-03", "owner": "周远", "quality": "已校验"},
            {"name": "合同条款抽取集", "items": 180, "type": "RAG", "updated": "11-28", "owner": "郑楠", "quality": "已校验"},
        ],
        "MODELS": [
            {
                "name": m.name, "provider": m.provider, "type": m.type, "status": m.status,
                "latency": m.latency, "cost": m.cost, "qps": m.qps, "share": m.share,
            }
            for m in models
        ],
        "PROMPTS": [
            {
                "name": p.name, "desc": p.description, "version": p.version, "status": p.status,
                "updated": "今天 09:12", "owner": p.owner, "content": p.content,
            }
            for p in prompts
        ],
        "MCP_CONNECTORS": [
            {
                "name": m.name, "desc": m.description, "status": m.status, "latency": m.latency,
                "tools": m.tools, "icon": m.icon, "tone": m.tone,
            }
            for m in mcps
        ],
        "AGENT_TOOLS": [
            {"name": t.name, "desc": t.description, "calls": t.calls, "success": t.success, "enabled": bool(t.status)}
            for t in tools
        ],
    }
    # 非管理员不返回用户/审计/评测/模型/Prompt/MCP/工具等后台敏感数据
    if user.role != "admin":
        for key in ("USERS_LIST", "AUDIT_LOGS", "EVAL_RUNS", "EVAL_DATASETS", "MODELS", "PROMPTS", "MCP_CONNECTORS", "AGENT_TOOLS"):
            data[key] = []
    return data
