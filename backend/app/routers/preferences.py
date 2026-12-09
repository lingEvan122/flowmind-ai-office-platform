from datetime import datetime

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import client_ip, get_current_user, trace_id
from ..models import User, UserPreference
from ..security import audit

router = APIRouter(prefix="/api", tags=["preferences"])


class PreferenceBody(BaseModel):
    default_model: str | None = None
    answer_style: str | None = None
    default_kb_id: int | None = None
    notify_email: bool | None = None
    notify_inapp: bool | None = None
    notify_ai_task: bool | None = None
    timezone: str | None = None
    date_format: str | None = None
    language: str | None = None


TIMEZONES = {
    "Asia/Shanghai",
    "Asia/Tokyo",
    "Asia/Singapore",
    "UTC",
    "Europe/London",
    "America/New_York",
    "America/Los_Angeles",
}


def _get_or_create(db: Session, user_id: int) -> UserPreference:
    pref = db.query(UserPreference).filter(UserPreference.user_id == user_id).first()
    if pref:
        return pref
    pref = UserPreference(user_id=user_id)
    db.add(pref)
    try:
        db.commit()
    except IntegrityError:
        # 并发请求同时初始化：唯一键冲突时回滚并读取已存在的那条
        db.rollback()
        pref = db.query(UserPreference).filter(UserPreference.user_id == user_id).first()
        if pref:
            return pref
        raise
    db.refresh(pref)
    return pref


@router.get("/preferences")
def get_preferences(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = _get_or_create(db, user.id)
    return {
        "default_model": pref.default_model or "auto",
        "answer_style": pref.answer_style or "concise",
        "default_kb_id": pref.default_kb_id,
        "notify_email": bool(pref.notify_email if pref.notify_email is not None else 1),
        "notify_inapp": bool(pref.notify_inapp if pref.notify_inapp is not None else 1),
        "notify_ai_task": bool(pref.notify_ai_task if pref.notify_ai_task is not None else 1),
        "language": pref.language or "zh-CN",
        "timezone": pref.timezone or "Asia/Shanghai",
        "date_format": pref.date_format or "24h",
        "features": {"sms_mfa_enabled": settings.SMS_MFA_ENABLED},
    }


@router.put("/preferences")
def update_preferences(body: PreferenceBody, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = _get_or_create(db, user.id)
    if body.default_model is not None:
        pref.default_model = body.default_model if body.default_model in ("auto", "deepseek", "qwen") else "auto"
    if body.answer_style is not None:
        pref.answer_style = body.answer_style if body.answer_style in ("concise", "detailed") else "concise"
    if "default_kb_id" in body.model_fields_set:
        pref.default_kb_id = body.default_kb_id
    if body.notify_email is not None:
        pref.notify_email = 1 if body.notify_email else 0
    if body.notify_inapp is not None:
        pref.notify_inapp = 1 if body.notify_inapp else 0
    if body.notify_ai_task is not None:
        pref.notify_ai_task = 1 if body.notify_ai_task else 0
    if body.timezone is not None:
        pref.timezone = body.timezone if body.timezone in TIMEZONES else "Asia/Shanghai"
    if body.date_format is not None:
        pref.date_format = body.date_format if body.date_format in ("24h", "12h") else "24h"
    if body.language is not None:
        pref.language = body.language if body.language in ("zh-CN", "en-US") else "zh-CN"
    pref.updated_at = datetime.utcnow()
    db.commit()
    audit(db, user, "更新个人偏好", "用户偏好", str(user.id), {"model": pref.default_model, "timezone": pref.timezone}, ip=client_ip(request), trace_id=trace_id(request))
    return {
        "default_model": pref.default_model,
        "answer_style": pref.answer_style,
        "default_kb_id": pref.default_kb_id,
        "notify_email": bool(pref.notify_email),
        "notify_inapp": bool(pref.notify_inapp),
        "notify_ai_task": bool(pref.notify_ai_task),
        "language": pref.language or "zh-CN",
        "timezone": pref.timezone,
        "date_format": pref.date_format,
    }


@router.get("/models")
def available_models(user: User = Depends(get_current_user)):
    return {
        "items": [
            {
                "id": "auto",
                "name": "自动选择",
                "desc": "DeepSeek 优先，异常时自动切本地 Qwen",
                "latency": "约 3–10s",
                "badge": "推荐",
                "enabled": settings.llm_ready,
            },
            {
                "id": "deepseek",
                "name": "DeepSeek-Chat",
                "desc": "质量优先，适合分析、报告与复杂问答",
                "latency": "约 3.5s",
                "badge": "质量优先",
                "enabled": settings.llm_configured,
            },
            {
                "id": "qwen",
                "name": "本地 Qwen2.5-7B",
                "desc": "数据不出内网，断网可用，适合演示",
                "latency": "约 10s",
                "badge": "本地",
                "enabled": settings.llm_fallback_configured,
            },
        ],
        "default": "auto",
    }
