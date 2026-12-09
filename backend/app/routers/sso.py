"""SSO 路由：飞书授权登录、通用 OIDC 登录。"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import client_ip, trace_id
from ..models import User
from ..security import hash_password, audit
from ..services import sso
from ..services.crypto import user_email
from ..services.tenant import clear_tenant
from .auth import _login_payload, _set_auth_cookie, _start_session

router = APIRouter(prefix="/api/auth/sso", tags=["sso"])


def _base_url(request: Request) -> str:
    host = request.headers.get("host", "127.0.0.1:8000")
    scheme = request.headers.get("x-forwarded-proto", request.url.scheme)
    return f"{scheme}://{host}"


@router.get("/providers")
def sso_providers():
    return {"items": sso.providers()}


@router.get("/feishu/login")
def feishu_login(request: Request, redirect: str = "pages/dashboard.html"):
    try:
        url = sso.feishu_authorize_url(_base_url(request), redirect)
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return RedirectResponse(url)


@router.get("/feishu/callback")
def feishu_callback(
    request: Request,
    code: str = "",
    state: str = "",
    db: Session = Depends(get_db),
):
    clear_tenant()
    try:
        profile = sso.feishu_exchange(code)
    except Exception as exc:  # noqa: BLE001
        return RedirectResponse(f"/index.html?sso_error=feishu&reason={type(exc).__name__}")
    return _finish_login(request, db, profile, sso.parse_state(state))


@router.get("/oidc/login")
def oidc_login(request: Request, redirect: str = "pages/dashboard.html"):
    try:
        url = sso.oidc_authorize_url(_base_url(request), redirect)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"OIDC 未就绪：{exc}")
    return RedirectResponse(url)


@router.get("/oidc/callback")
def oidc_callback(
    request: Request,
    code: str = "",
    state: str = "",
    db: Session = Depends(get_db),
):
    clear_tenant()
    try:
        profile = sso.oidc_exchange(code, _base_url(request))
    except Exception as exc:  # noqa: BLE001
        return RedirectResponse(f"/index.html?sso_error=oidc&reason={type(exc).__name__}")
    return _finish_login(request, db, profile, sso.parse_state(state))


def _find_or_provision(db: Session, profile: dict) -> User:
    email = (profile.get("email") or "").strip().lower()
    for u in db.query(User).all():
        if email and user_email(u).lower() == email:
            return u
        if profile.get("name") and u.name == profile["name"] and not email:
            return u
    if not sso.settings.SSO_AUTO_PROVISION:
        raise HTTPException(status_code=403, detail="账号未开通，请联系管理员")
    account = (email.split("@")[0] if email else f"user_{profile.get('id', '')[:8]}") or "sso_user"
    base = account
    idx = 1
    while db.query(User).filter(User.account == account).first():
        idx += 1
        account = f"{base}{idx}"
    user = User(
        account=account,
        name=profile.get("name") or account,
        role="employee",
        department="未分配",
        title="员工",
        avatar=profile.get("avatar") or "",
        password_hash=hash_password(f"sso-{profile.get('id', '')[:12]}-{datetime.utcnow().timestamp()}"),
    )
    if email:
        from ..services.crypto import set_user_email

        set_user_email(user, email)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _finish_login(request: Request, db: Session, profile: dict, redirect: str):
    user = _find_or_provision(db, profile)
    if user.status != 1:
        return RedirectResponse("/index.html?sso_error=disabled")
    session = _start_session(db, user, request)
    payload = _login_payload(user, session.sid)
    audit(
        db,
        user,
        f"{profile.get('source', 'sso')} 单点登录",
        "账号",
        user.account,
        ip=client_ip(request),
        trace_id=trace_id(request),
    )
    target = redirect if redirect.startswith("pages/") else "pages/dashboard.html"
    response = RedirectResponse("/index.html?sso=ok&redirect=" + target)
    _set_auth_cookie(response, payload["access_token"])
    return response
