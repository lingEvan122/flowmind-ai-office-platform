import base64
import json
import re
import uuid
from datetime import datetime, timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import client_ip, get_current_user, trace_id
from ..services.crypto import set_user_email, user_email
from ..models import (
    AuditLog,
    Conversation,
    Department,
    KnowledgeBase,
    Message,
    User,
    UserPreference,
    WorkflowInstance,
    WorkflowTask,
)
from ..security import audit

router = APIRouter(prefix="/api/profile", tags=["profile"])

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _iso(dt):
    return dt.isoformat() + "Z" if dt else None


@router.get("/summary")
def summary(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    week_ago = datetime.utcnow() - timedelta(days=7)
    ai_sessions = (
        db.query(Conversation)
        .filter(Conversation.user_id == user.id, Conversation.updated_at >= week_ago)
        .count()
    )
    pending_tasks = (
        db.query(WorkflowTask)
        .filter(
            WorkflowTask.status == "pending",
            or_(
                WorkflowTask.assignee_id == user.id,
                and_(WorkflowTask.assignee_id.is_(None), WorkflowTask.assignee == user.name),
            ),
        )
        .count()
    )
    kb_query = db.query(KnowledgeBase)
    if user.role != "admin":
        kb_query = kb_query.filter(KnowledgeBase.visibility != "private")
    return {
        "ai_sessions_week": ai_sessions,
        "pending_tasks": pending_tasks,
        "kb_count": kb_query.count(),
        "last_login_at": _iso(user.last_login_at),
        "created_at": _iso(user.created_at),
        "deletion_requested_at": _iso(user.deletion_requested_at),
    }


class ProfileBody(BaseModel):
    name: str | None = None
    email: str | None = None
    title: str | None = None
    department: str | None = None


GROUP_ROOT = "晨宇科技集团"


def _department_catalog(db: Session):
    """部门目录 = 部门表 ∪ 用户实际所在部门，保证每位员工的部门都可选、可保存。"""
    positions: dict[str, set[str]] = {}
    for u in db.query(User).all():
        if u.department and u.title:
            positions.setdefault(u.department, set()).add(u.title)
    names: list[str] = []
    for d in db.query(Department).order_by(Department.sort_order, Department.id).all():
        if d.name and d.name != GROUP_ROOT and d.name not in names:
            names.append(d.name)
    for name in positions:
        if name and name != GROUP_ROOT and name not in names:
            names.append(name)
    return [{"name": n, "positions": sorted(positions.get(n, set()))} for n in names]


@router.get("/departments")
def departments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """部门与岗位目录：部门下拉 + 部门下可选岗位。"""
    return {"items": _department_catalog(db)}


@router.patch("")
def update_profile(body: ProfileBody, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.name is not None:
        name = body.name.strip()
        if not name or len(name) > 32:
            raise HTTPException(status_code=400, detail="姓名需为 1–32 个字符")
        user.name = name
    if body.email is not None:
        email = body.email.strip()
        if email and not EMAIL_RE.match(email):
            raise HTTPException(status_code=400, detail="邮箱格式不正确")
        set_user_email(user, email)
    if body.title is not None:
        title = body.title.strip()
        if len(title) > 32:
            raise HTTPException(status_code=400, detail="岗位名称不超过 32 个字符")
        user.title = title
    if body.department is not None:
        dept = body.department.strip()
        if dept not in {d["name"] for d in _department_catalog(db)}:
            raise HTTPException(status_code=400, detail="部门不存在")
        user.department = dept
    db.commit()
    audit(db, user, "更新个人资料", "用户", user.account, {"name": user.name, "department": user.department}, ip=client_ip(request), trace_id=trace_id(request))
    return {
        "name": user.name,
        "email": user_email(user),
        "title": user.title,
        "dept": user.department,
        "avatar": user.avatar or "",
    }


class AvatarBody(BaseModel):
    data_url: str


@router.post("/avatar")
def upload_avatar(body: AvatarBody, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = (body.data_url or "").strip()
    matched = re.match(r"^data:image/(png|jpe?g|webp);base64,(.+)$", data)
    if not matched:
        raise HTTPException(status_code=400, detail="请上传 PNG / JPG / WebP 图片")
    try:
        raw = base64.b64decode(matched.group(2))
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=400, detail="图片数据无效")
    if len(raw) > 200 * 1024:
        raise HTTPException(status_code=400, detail="图片过大，请压缩到 200KB 以内")

    ext = "png" if matched.group(1) == "png" else "webp" if matched.group(1) == "webp" else "jpg"
    folder = Path(settings.UPLOAD_DIR) / "avatars"
    folder.mkdir(parents=True, exist_ok=True)
    filename = f"u{user.id}_{uuid.uuid4().hex[:8]}.{ext}"
    (folder / filename).write_bytes(raw)

    old = user.avatar or ""
    user.avatar = f"/uploads/avatars/{filename}"
    db.commit()
    if old.startswith("/uploads/avatars/"):
        try:
            (Path(settings.UPLOAD_DIR) / old.replace("/uploads/", "", 1)).unlink(missing_ok=True)
        except Exception:  # noqa: BLE001
            pass
    audit(db, user, "更新头像", "用户", user.account, ip=client_ip(request), trace_id=trace_id(request))
    return {"avatar": user.avatar}


@router.post("/delete-request")
def request_deletion(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "admin":
        raise HTTPException(status_code=400, detail="管理员账号不能自助注销，请联系平台负责人")
    if not user.deletion_requested_at:
        user.deletion_requested_at = datetime.utcnow()
        db.commit()
    audit(db, user, "提交账号注销申请", "用户", user.account, ip=client_ip(request), risk="attention", trace_id=trace_id(request))
    return {"deletion_requested_at": _iso(user.deletion_requested_at)}


@router.post("/delete-cancel")
def cancel_deletion(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.deletion_requested_at = None
    db.commit()
    audit(db, user, "撤销账号注销申请", "用户", user.account, ip=client_ip(request), trace_id=trace_id(request))
    return {"deletion_requested_at": None}


@router.get("/export")
def export_data(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    conversations = db.query(Conversation).filter(Conversation.user_id == user.id).order_by(Conversation.id).all()
    conv_items = []
    for c in conversations:
        messages = db.query(Message).filter(Message.conversation_id == c.id).order_by(Message.id).all()
        conv_items.append(
            {
                "id": c.id,
                "title": c.title,
                "model": c.model,
                "created_at": _iso(c.created_at),
                "messages": [
                    {
                        "role": m.role,
                        "content": m.content,
                        "citations": m.citations,
                        "tool_calls": m.tool_calls,
                        "created_at": _iso(m.created_at),
                    }
                    for m in messages
                ],
            }
        )
    workflows = db.query(WorkflowInstance).filter(WorkflowInstance.initiator == user.name).all()
    audits = db.query(AuditLog).filter(AuditLog.user_name == user.name).order_by(AuditLog.id.desc()).limit(100).all()

    payload = {
        "exported_at": _iso(datetime.utcnow()),
        "profile": {
            "account": user.account,
            "name": user.name,
            "email": user_email(user),
            "department": user.department,
            "title": user.title,
            "role": user.role,
            "created_at": _iso(user.created_at),
            "last_login_at": _iso(user.last_login_at),
        },
        "preferences": {
            "default_model": pref.default_model if pref else "auto",
            "answer_style": pref.answer_style if pref else "concise",
            "default_kb_id": pref.default_kb_id if pref else None,
            "notify_email": bool(pref.notify_email) if pref else True,
            "notify_inapp": bool(pref.notify_inapp) if pref else True,
            "notify_ai_task": bool(pref.notify_ai_task) if pref else True,
            "language": pref.language if pref else "zh-CN",
            "timezone": pref.timezone if pref else "Asia/Shanghai",
            "date_format": pref.date_format if pref else "24h",
        },
        "conversations": conv_items,
        "workflows": [
            {
                "biz_no": w.biz_no,
                "title": w.title,
                "status": w.status,
                "amount": w.amount,
                "started_at": _iso(w.started_at),
                "finished_at": _iso(w.finished_at),
            }
            for w in workflows
        ],
        "audit_logs": [
            {"time": _iso(a.created_at), "action": a.action, "object": a.object_id, "result": a.result}
            for a in audits
        ],
    }
    content = json.dumps(payload, ensure_ascii=False, indent=2)
    return Response(
        content=content,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="flowmind-{user.account}-export.json"'},
    )
