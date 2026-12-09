import base64
import hashlib
import json
import random
import time
import uuid
from datetime import datetime, timedelta
from typing import Optional

import bcrypt
import jwt
import pyotp
from sqlalchemy.orm import Session

from .config import settings
from .models import AuditLog, User

# ---------------- Metrics ----------------

METRICS = {
    "requests": 0,
    "errors": 0,
    "errors_4xx": 0,
    "errors_5xx": 0,
    "ai_tokens": 0,
    "ai_cost": 0.0,
    "chat_count": 0,
    "latency_sum": 0,
    "latency_count": 0,
    # <=50,100,200,500,1000,2000 ms 的请求数（非累计，输出时转累计）
    "latency_buckets": [0, 0, 0, 0, 0, 0],
}

LATENCY_BUCKETS = (50, 100, 200, 500, 1000, 2000)

# ---------------- Captcha ----------------

_CAPTCHA_STORE = {}
CAPTCHA_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
CAPTCHA_TTL = 120


def _captcha_code() -> str:
    return "".join(random.choice(CAPTCHA_CHARS) for _ in range(4))


def _captcha_image(code: str) -> str:
    """用 SVG 生成验证码图，避免引入图像处理依赖（无 CVE、体积更小）。"""
    width, height = 120, 44
    colors = ["#1d4ed8", "#0f766e", "#6d28d9", "#0e1729"]
    noise = []
    for _ in range(3):
        noise.append(
            f'<line x1="{random.randint(0, width)}" y1="{random.randint(0, height)}" '
            f'x2="{random.randint(0, width)}" y2="{random.randint(0, height)}" '
            'stroke="#b4c6e6" stroke-width="1"/>'
        )
    for _ in range(40):
        noise.append(
            f'<circle cx="{random.randint(0, width)}" cy="{random.randint(0, height)}" r="1" fill="#7896d2"/>'
        )
    chars = "".join(
        f'<text x="{12 + i * 26}" y="{random.randint(32, 39)}" font-family="Arial, sans-serif" '
        f'font-size="28" font-weight="700" fill="{colors[i % len(colors)]}" '
        f'transform="rotate({random.randint(-8, 8)} {12 + i * 26} {random.randint(20, 28)})">{ch}</text>'
        for i, ch in enumerate(code)
    )
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}"><rect width="100%" height="100%" fill="#f3f7fe"/>'
        + "".join(noise)
        + chars
        + "</svg>"
    )
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode("utf-8")).decode()


def create_captcha() -> dict:
    code = "TEST" if settings.test_mode else _captcha_code()
    cid = "cap_" + uuid.uuid4().hex[:16]
    _CAPTCHA_STORE[cid] = {"code": code, "exp": time.time() + CAPTCHA_TTL}
    data = {
        "captcha_id": cid,
        "image_base64": _captcha_image(code),
        "expires_in": CAPTCHA_TTL,
    }
    if settings.test_mode:
        data["debug_code"] = code
    return data


def verify_captcha(captcha_id: str, code: str) -> bool:
    item = _CAPTCHA_STORE.pop(captcha_id or "", None)
    if not item:
        return False
    if item["exp"] < time.time():
        return False
    return str(code or "").strip().upper() == item["code"].upper()


# ---------------- Password / JWT ----------------

AUTH_COOKIE = "flowmind_token"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_token(user: User, sid: str | None = None) -> str:
    payload = {
        "sub": str(user.id),
        "tid": user.tenant_id or 1,
        "account": user.account,
        "role": user.role,
        "name": user.name,
        "tv": user.token_version or 0,
        "exp": datetime.utcnow() + timedelta(minutes=settings.JWT_EXPIRE_MINUTES),
        "iat": datetime.utcnow(),
    }
    if sid:
        payload["sid"] = sid
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str) -> Optional[dict]:
    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    except Exception:
        return None


def create_mfa_token(user: User) -> str:
    payload = {
        "sub": str(user.id),
        "purpose": "mfa",
        "exp": datetime.utcnow() + timedelta(minutes=5),
        "iat": datetime.utcnow(),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


# ---------------- RBAC ----------------

BASE_PERMS = {
    "dashboard:read",
    "assistant:use",
    "document:read",
    "document:write",
    "report:read",
    "report:write",
    "workflow:read",
    "form:write",
    "knowledge:read",
    "analytics:read",
}

ROLE_PERMISSIONS = {
    "employee": BASE_PERMS,
    "manager": BASE_PERMS
    | {"workflow:approve", "workflow:design", "knowledge:manage"},
    "admin": BASE_PERMS
    | {
        "workflow:approve",
        "workflow:design",
        "knowledge:manage",
        "user:manage",
        "audit:read",
        "evaluation:manage",
        "ai:manage",
        "system:manage",
    },
}


def has_permission(role: str, perm: str) -> bool:
    return perm in ROLE_PERMISSIONS.get(role, set())


# ---------------- MFA (TOTP) ----------------


def new_totp_secret() -> str:
    return pyotp.random_base32()


def totp_uri(secret: str, account: str) -> str:
    return pyotp.TOTP(secret).provisioning_uri(name=account, issuer_name=settings.APP_NAME)


def verify_totp(secret: str, code: str) -> bool:
    if not secret or not code:
        return False
    try:
        return bool(pyotp.TOTP(secret).verify(str(code).strip(), valid_window=1))
    except Exception:  # noqa: BLE001
        return False


# ---------------- Audit ----------------


def _audit_hash(log: AuditLog, prev_hash: str) -> str:
    raw = "|".join(
        [
            str(log.tenant_id or 1),
            str(log.user_id or ""),
            log.user_name or "",
            log.user_role or "",
            log.action or "",
            log.object_type or "",
            log.object_id or "",
            json.dumps(log.detail or {}, sort_keys=True, ensure_ascii=False),
            log.ip or "",
            log.result or "",
            log.risk or "",
            log.trace_id or "",
            log.created_at.isoformat() if log.created_at else "",
            prev_hash or "",
        ]
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def audit(
    db: Session,
    user: Optional[User],
    action: str,
    object_type: str = "",
    object_id: str = "",
    detail: Optional[dict] = None,
    ip: str = "",
    result: str = "success",
    risk: str = "normal",
    trace_id: str = "",
):
    tenant_id = (user.tenant_id if user else 1) or 1
    log = AuditLog(
        tenant_id=tenant_id,
        user_id=user.id if user else None,
        user_name=user.name if user else "未知账号",
        user_role=user.role if user else "",
        action=action,
        object_type=object_type,
        object_id=str(object_id or ""),
        detail=detail or {},
        ip=ip,
        result=result,
        risk=risk,
        trace_id=trace_id,
        created_at=datetime.utcnow(),
    )
    last = (
        db.query(AuditLog)
        .filter(AuditLog.tenant_id == tenant_id, AuditLog.hash != "")
        .order_by(AuditLog.id.desc())
        .first()
    )
    log.prev_hash = last.hash if last else ""
    log.hash = _audit_hash(log, log.prev_hash)
    db.add(log)
    db.commit()
    return log
