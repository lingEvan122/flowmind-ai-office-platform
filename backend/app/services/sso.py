"""企业单点登录：飞书授权/扫码 + 通用 OIDC。

- 飞书：app_access_token → user_access_token → user_info
- OIDC：discovery → authorization code → id_token（JWKS 验签 + issuer/audience 校验）
未配置时对应 provider 不展示，接口返回明确的未配置错误。
"""

import time
from typing import Any, Dict, Optional
from urllib.parse import urlencode

import httpx
import jwt

from ..config import settings

FEISHU_APP_TOKEN_URL = "https://open.feishu.cn/open-apis/auth/v3/app_access_token/internal"
FEISHU_CODE_TOKEN_URL = "https://open.feishu.cn/open-apis/authen/v1/oidc/access_token"
FEISHU_USERINFO_URL = "https://open.feishu.cn/open-apis/authen/v1/user_info"
FEISHU_AUTHORIZE_URL = "https://open.feishu.cn/open-apis/authen/v1/index"

_oidc_cache: Dict[str, Any] = {"data": None, "exp": 0.0}


def _state(redirect: str) -> str:
    return jwt.encode(
        {
            "purpose": "sso_state",
            "redirect": redirect or "pages/dashboard.html",
            "exp": time.time() + 600,
        },
        settings.JWT_SECRET,
        algorithm=settings.JWT_ALGORITHM,
    )


def parse_state(state: str) -> str:
    try:
        payload = jwt.decode(state, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    except Exception:  # noqa: BLE001
        return "pages/dashboard.html"
    if payload.get("purpose") != "sso_state":
        return "pages/dashboard.html"
    return payload.get("redirect") or "pages/dashboard.html"


def providers() -> list[dict]:
    return [
        {"id": "feishu", "name": "飞书扫码登录", "enabled": bool(settings.FEISHU_APP_ID and settings.FEISHU_APP_SECRET)},
        {"id": "oidc", "name": "企业 SSO", "enabled": bool(settings.OIDC_ISSUER and settings.OIDC_CLIENT_ID)},
    ]


def _redirect_uri(provider: str, base_url: str) -> str:
    if provider == "feishu":
        return settings.FEISHU_REDIRECT_URI or base_url + "/api/auth/sso/feishu/callback"
    return settings.OIDC_REDIRECT_URI or base_url + "/api/auth/sso/oidc/callback"


def feishu_authorize_url(base_url: str, redirect: str) -> str:
    if not (settings.FEISHU_APP_ID and settings.FEISHU_APP_SECRET):
        raise RuntimeError("飞书登录未配置")
    query = urlencode(
        {
            "app_id": settings.FEISHU_APP_ID,
            "redirect_uri": _redirect_uri("feishu", base_url),
            "state": _state(redirect),
        }
    )
    return f"{FEISHU_AUTHORIZE_URL}?{query}"


def _post_json(url: str, payload: dict, headers: Optional[dict] = None) -> dict:
    resp = httpx.post(url, json=payload, headers=headers or {}, timeout=10)
    return resp.json()


def _get_json(url: str, headers: Optional[dict] = None) -> dict:
    resp = httpx.get(url, headers=headers or {}, timeout=10)
    return resp.json()


def feishu_exchange(code: str) -> Dict[str, Any]:
    if not (settings.FEISHU_APP_ID and settings.FEISHU_APP_SECRET):
        raise RuntimeError("飞书登录未配置")
    app = _post_json(
        FEISHU_APP_TOKEN_URL,
        {"app_id": settings.FEISHU_APP_ID, "app_secret": settings.FEISHU_APP_SECRET},
    )
    app_token = app.get("app_access_token") or app.get("tenant_access_token")
    if not app_token:
        raise RuntimeError("飞书应用凭证获取失败")
    token = _post_json(
        FEISHU_CODE_TOKEN_URL,
        {"grant_type": "authorization_code", "code": code},
        headers={"Authorization": f"Bearer {app_token}"},
    )
    data = token.get("data") or {}
    user_token = data.get("access_token")
    if not user_token:
        raise RuntimeError("飞书授权码换取用户凭证失败")
    info = _get_json(FEISHU_USERINFO_URL, headers={"Authorization": f"Bearer {user_token}"})
    profile = info.get("data") or {}
    return {
        "id": profile.get("open_id") or profile.get("union_id") or "",
        "name": profile.get("name") or profile.get("en_name") or "飞书用户",
        "email": profile.get("email") or profile.get("enterprise_email") or "",
        "avatar": profile.get("avatar_url") or "",
        "source": "feishu",
    }


def oidc_discovery() -> dict:
    if not settings.OIDC_ISSUER:
        raise RuntimeError("OIDC 未配置")
    now = time.time()
    if _oidc_cache["data"] and _oidc_cache["exp"] > now:
        return _oidc_cache["data"]
    config = _get_json(settings.OIDC_ISSUER + "/.well-known/openid-configuration")
    _oidc_cache["data"] = config
    _oidc_cache["exp"] = now + 3600
    return config


def oidc_authorize_url(base_url: str, redirect: str) -> str:
    config = oidc_discovery()
    query = urlencode(
        {
            "response_type": "code",
            "client_id": settings.OIDC_CLIENT_ID,
            "redirect_uri": _redirect_uri("oidc", base_url),
            "scope": settings.OIDC_SCOPES,
            "state": _state(redirect),
        }
    )
    return config["authorization_endpoint"] + "?" + query


def oidc_exchange(code: str, base_url: str) -> Dict[str, Any]:
    config = oidc_discovery()
    token = _post_json(
        config["token_endpoint"],
        {
            "grant_type": "authorization_code",
            "code": code,
            "client_id": settings.OIDC_CLIENT_ID,
            "client_secret": settings.OIDC_CLIENT_SECRET,
            "redirect_uri": _redirect_uri("oidc", base_url),
        },
    )
    id_token = token.get("id_token")
    if not id_token:
        raise RuntimeError("OIDC 未返回 id_token")
    jwks = jwt.PyJWKClient(config["jwks_uri"])
    key = jwks.get_signing_key_from_jwt(id_token).key
    claims = jwt.decode(
        id_token,
        key,
        algorithms=["RS256", "RS384", "RS512", "ES256"],
        audience=settings.OIDC_CLIENT_ID,
        issuer=settings.OIDC_ISSUER,
    )
    return {
        "id": claims.get("sub", ""),
        "name": claims.get("name") or claims.get("preferred_username") or "SSO 用户",
        "email": claims.get("email", ""),
        "avatar": claims.get("picture", ""),
        "source": "oidc",
    }
