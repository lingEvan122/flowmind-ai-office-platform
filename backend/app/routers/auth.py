from datetime import datetime, timedelta
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import client_ip, get_current_user, trace_id
from ..models import SystemSetting, User, UserSession
from ..security import (
    AUTH_COOKIE,
    ROLE_PERMISSIONS,
    audit,
    create_captcha,
    create_mfa_token,
    create_token,
    decode_token,
    hash_password,
    new_totp_secret,
    totp_uri,
    verify_captcha,
    verify_password,
    verify_totp,
)
from ..services.crypto import user_email

router = APIRouter(prefix="/api/auth", tags=["auth"])

AUTH_COOKIE_MAX_AGE = 60 * 60 * 12


def _set_auth_cookie(response: Response, token: str) -> None:
    """登录态写入 HttpOnly Cookie，避免 localStorage 被 XSS 直接读取。"""
    response.set_cookie(
        key=AUTH_COOKIE,
        value=token,
        max_age=AUTH_COOKIE_MAX_AGE,
        httponly=True,
        samesite="lax",
        secure=settings.COOKIE_SECURE,
        path="/",
    )


def _clear_auth_cookie(response: Response) -> None:
    response.delete_cookie(key=AUTH_COOKIE, path="/")


def _device_name(user_agent: str) -> str:
    ua = user_agent or ""
    os_name = (
        "Windows" if "Windows" in ua
        else "macOS" if "Mac OS" in ua
        else "iPhone" if "iPhone" in ua
        else "Android" if "Android" in ua
        else "Linux" if "Linux" in ua
        else "未知设备"
    )
    browser = (
        "Edge" if "Edg/" in ua
        else "Chrome" if "Chrome/" in ua
        else "Firefox" if "Firefox/" in ua
        else "Safari" if "Safari/" in ua
        else "浏览器"
    )
    return f"{browser} · {os_name}"


def _start_session(db: Session, user: User, request: Request) -> UserSession:
    ua = (request.headers.get("user-agent") or "")[:255]
    session = UserSession(
        user_id=user.id,
        tenant_id=user.tenant_id or 1,
        sid=uuid.uuid4().hex,
        device=_device_name(ua),
        ip=client_ip(request),
        user_agent=ua,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def _revoke_all_sessions(db: Session, user: User):
    db.query(UserSession).filter(UserSession.user_id == user.id, UserSession.revoked == 0).update({"revoked": 1})
    db.commit()


class LoginBody(BaseModel):
    account: str
    password: str
    captcha_id: str = ""
    captcha: str = ""


@router.get("/captcha")
def captcha():
    return create_captcha()


@router.post("/login")
def login(body: LoginBody, request: Request, response: Response, db: Session = Depends(get_db)):
    # 登录前清空租户上下文，避免携带旧 Cookie 时把账号查找限制在旧租户
    from ..services.tenant import clear_tenant

    clear_tenant()
    if not verify_captcha(body.captcha_id, body.captcha):
        raise HTTPException(status_code=400, detail="验证码不正确或已过期")

    user = db.query(User).filter(User.account == body.account.strip().lower()).first()
    if not user:
        raise HTTPException(status_code=400, detail="账号不存在")
    if user.status != 1:
        raise HTTPException(status_code=403, detail="账号已停用，请联系管理员")
    if user.locked_until and user.locked_until > datetime.utcnow():
        seconds = int((user.locked_until - datetime.utcnow()).total_seconds())
        raise HTTPException(status_code=423, detail=f"账号已锁定，请 {seconds} 秒后再试")
    if not verify_password(body.password, user.password_hash):
        user.failed_attempts = (user.failed_attempts or 0) + 1
        if user.failed_attempts >= 5:
            # 连续失败 5 次锁定 5 分钟，防止暴力破解
            user.locked_until = datetime.utcnow() + timedelta(minutes=5)
            user.failed_attempts = 0
        db.commit()
        audit(db, user, "登录失败", "账号", user.account, ip=client_ip(request), result="failed", risk="attention", trace_id=trace_id(request))
        raise HTTPException(status_code=400, detail="密码不正确")

    user.failed_attempts = 0
    user.locked_until = None
    user.last_login_at = datetime.utcnow()
    db.commit()

    if user.mfa_enabled or (settings.SMS_MFA_ENABLED and user.role == "admin"):
        audit(db, user, "登录待二次验证", "账号", user.account, ip=client_ip(request), trace_id=trace_id(request))
        mfa_type = "totp" if user.mfa_enabled else "sms"
        return {
            "mfa_required": True,
            "mfa_type": mfa_type,
            "mfa_token": create_mfa_token(user),
            "phone": settings.SMS_MFA_PHONE if mfa_type == "sms" else "",
            "demo_code": (
                settings.SMS_MFA_CODE
                if mfa_type == "sms" and settings.APP_ENV != "production"
                else None
            ),
            "message": "请输入 6 位动态验证码",
        }

    audit(db, user, "登录控制台", "账号", user.account, ip=client_ip(request), trace_id=trace_id(request))
    session = _start_session(db, user, request)
    payload = _login_payload(user, session.sid)
    _set_auth_cookie(response, payload["access_token"])
    return payload


def _login_payload(user: User, sid: str | None = None) -> dict:
    return {
        "access_token": create_token(user, sid),
        "token_type": "bearer",
        "expires_in": 60 * 60 * 12,
        "user": {
            "id": user.id,
            "name": user.name,
            "account": user.account,
            "role": user.role,
            "dept": user.department,
            "title": user.title,
            "email": user_email(user),
            "avatar": user.avatar or "",
            "initials": user.name[:1],
            "tone": user.tone,
            "permissions": sorted(ROLE_PERMISSIONS.get(user.role, [])),
        },
    }


class MfaBody(BaseModel):
    mfa_token: str
    code: str


@router.post("/mfa/verify")
def mfa_verify(body: MfaBody, request: Request, response: Response, db: Session = Depends(get_db)):
    from ..services.tenant import clear_tenant

    clear_tenant()
    payload = decode_token(body.mfa_token)
    if not payload or payload.get("purpose") != "mfa":
        raise HTTPException(status_code=400, detail="验证会话已过期，请重新登录")
    user = db.get(User, int(payload.get("sub", 0)))
    if not user or user.status != 1:
        raise HTTPException(status_code=401, detail="账号不存在或已停用")
    if user.mfa_enabled:
        ok = verify_totp(user.mfa_secret, body.code)
    else:
        ok = str(body.code).strip() == settings.SMS_MFA_CODE
    if not ok:
        audit(db, user, "二次验证失败", "账号", user.account, ip=client_ip(request), result="failed", risk="attention", trace_id=trace_id(request))
        raise HTTPException(status_code=400, detail="验证码不正确")
    audit(db, user, "二次验证通过", "账号", user.account, ip=client_ip(request), trace_id=trace_id(request))
    session = _start_session(db, user, request)
    result = _login_payload(user, session.sid)
    _set_auth_cookie(response, result["access_token"])
    return result


@router.get("/me")
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {
        "id": user.id,
        "name": user.name,
        "account": user.account,
        "role": user.role,
        "dept": user.department,
        "title": user.title,
        "email": user_email(user),
        "mfa_enabled": bool(user.mfa_enabled),
        "avatar": user.avatar or "",
        "deletion_requested_at": user.deletion_requested_at.isoformat() + "Z" if user.deletion_requested_at else None,
        "initials": user.name[:1],
        "tone": user.tone,
        "permissions": sorted(ROLE_PERMISSIONS.get(user.role, [])),
    }


class PasswordBody(BaseModel):
    old_password: str
    new_password: str


@router.post("/password")
def change_password(body: PasswordBody, request: Request, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.old_password, user.password_hash):
        audit(db, user, "修改密码失败", "账号", user.account, {"reason": "旧密码不正确"}, ip=client_ip(request), result="failed", risk="attention", trace_id=trace_id(request))
        raise HTTPException(status_code=400, detail="当前密码不正确")
    if len(body.new_password or "") < 8:
        raise HTTPException(status_code=400, detail="新密码至少 8 位")
    policy = db.query(SystemSetting).filter(SystemSetting.key == "security.password_min_length").first()
    min_len = int(policy.value) if policy and str(policy.value).isdigit() else 8
    if len(body.new_password or "") < min_len:
        raise HTTPException(status_code=400, detail=f"新密码至少 {min_len} 位")
    if body.new_password == body.old_password:
        raise HTTPException(status_code=400, detail="新密码不能与当前密码相同")
    user.password_hash = hash_password(body.new_password)
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    _revoke_all_sessions(db, user)
    session = _start_session(db, user, request)
    audit(db, user, "修改登录密码", "账号", user.account, ip=client_ip(request), risk="attention", trace_id=trace_id(request))
    token = create_token(user, session.sid)
    _set_auth_cookie(response, token)
    return {"ok": True, "access_token": token, "token_type": "bearer"}


@router.post("/mfa/setup")
def mfa_setup(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.mfa_enabled:
        raise HTTPException(status_code=400, detail="已开启两步验证，请先关闭再重新绑定")
    secret = new_totp_secret()
    user.mfa_secret = secret
    db.commit()
    audit(db, user, "生成两步验证密钥", "账号", user.account, ip=client_ip(request), trace_id=trace_id(request))
    return {"secret": secret, "otpauth_uri": totp_uri(secret, user.account)}


class MfaCodeBody(BaseModel):
    code: str


@router.post("/mfa/enable")
def mfa_enable(body: MfaCodeBody, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user.mfa_secret:
        raise HTTPException(status_code=400, detail="请先生成两步验证密钥")
    if not verify_totp(user.mfa_secret, body.code):
        raise HTTPException(status_code=400, detail="动态验证码不正确")
    user.mfa_enabled = 1
    db.commit()
    audit(db, user, "开启两步验证", "账号", user.account, ip=client_ip(request), risk="attention", trace_id=trace_id(request))
    return {"ok": True, "mfa_enabled": True}


class MfaDisableBody(BaseModel):
    password: str


@router.post("/mfa/disable")
def mfa_disable(body: MfaDisableBody, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=400, detail="密码不正确")
    user.mfa_enabled = 0
    user.mfa_secret = ""
    db.commit()
    audit(db, user, "关闭两步验证", "账号", user.account, ip=client_ip(request), risk="attention", trace_id=trace_id(request))
    return {"ok": True, "mfa_enabled": False}


@router.post("/sessions/revoke-others")
def revoke_other_sessions(request: Request, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    _revoke_all_sessions(db, user)
    session = _start_session(db, user, request)
    audit(db, user, "退出其他设备会话", "账号", user.account, ip=client_ip(request), risk="attention", trace_id=trace_id(request))
    token = create_token(user, session.sid)
    _set_auth_cookie(response, token)
    return {"ok": True, "access_token": token, "token_type": "bearer"}


@router.get("/sessions")
def list_sessions(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    current_sid = getattr(request.state, "session_id", "")
    items = (
        db.query(UserSession)
        .filter(UserSession.user_id == user.id, UserSession.revoked == 0)
        .order_by(UserSession.last_seen_at.desc())
        .all()
    )
    return {
        "items": [
            {
                "id": s.id,
                "device": s.device or "未知设备",
                "ip": s.ip or "—",
                "created_at": s.created_at.isoformat() + "Z" if s.created_at else None,
                "last_seen_at": s.last_seen_at.isoformat() + "Z" if s.last_seen_at else None,
                "current": bool(current_sid and s.sid == current_sid),
            }
            for s in items
        ]
    }


@router.post("/sessions/{session_id}/revoke")
def revoke_session(session_id: int, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    target = db.get(UserSession, session_id)
    if not target or target.user_id != user.id:
        raise HTTPException(status_code=404, detail="会话不存在")
    target.revoked = 1
    db.commit()
    audit(db, user, "退出指定设备会话", "账号", user.account, {"device": target.device}, ip=client_ip(request), risk="attention", trace_id=trace_id(request))
    current = bool(getattr(request.state, "session_id", "") == target.sid)
    return {"ok": True, "current": current}


@router.post("/logout")
def logout(request: Request, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sid = getattr(request.state, "session_id", "")
    if sid:
        db.query(UserSession).filter(UserSession.sid == sid, UserSession.user_id == user.id).update({"revoked": 1})
        db.commit()
    _clear_auth_cookie(response)
    audit(db, user, "退出登录", "账号", user.account, ip=client_ip(request), trace_id=trace_id(request))
    return {"ok": True}
