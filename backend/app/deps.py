from datetime import datetime, timedelta

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .database import get_db
from .models import User, UserSession
from .security import AUTH_COOKIE, decode_token
from .services.permissions import role_has_permission
from .services.tenant import set_tenant

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    # 优先 Bearer（CLI / pytest / 旧客户端），其次 HttpOnly Cookie（浏览器）
    token = credentials.credentials if credentials and credentials.credentials else request.cookies.get(AUTH_COOKIE, "")
    if not token:
        raise HTTPException(status_code=401, detail="请先登录")
    payload = decode_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="登录已过期，请重新登录")
    user = db.get(User, int(payload.get("sub", 0)))
    if not user or user.status != 1:
        raise HTTPException(status_code=401, detail="账号不存在或已停用")
    if int(payload.get("tv", 0)) != (user.token_version or 0):
        raise HTTPException(status_code=401, detail="会话已失效，请重新登录")
    tenant_id = int(payload.get("tid") or 1)
    if tenant_id != (user.tenant_id or 1):
        raise HTTPException(status_code=401, detail="租户信息已变更，请重新登录")
    set_tenant(tenant_id)

    sid = payload.get("sid") or ""
    request.state.session_id = sid
    if sid:
        session = db.query(UserSession).filter(UserSession.sid == sid, UserSession.user_id == user.id).first()
        if not session or session.revoked:
            raise HTTPException(status_code=401, detail="该设备会话已退出，请重新登录")
        now = datetime.utcnow()
        if not session.last_seen_at or now - session.last_seen_at > timedelta(minutes=5):
            session.last_seen_at = now
            db.commit()
    return user


def require_perm(perm: str):
    def checker(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> User:
        if not role_has_permission(db, user.role, perm):
            raise HTTPException(status_code=403, detail="无权限访问该资源")
        return user

    return checker


def trace_id(request: Request) -> str:
    return getattr(request.state, "trace_id", "")


def client_ip(request: Request) -> str:
    return request.client.host if request.client else ""
