"""PII 加密与脱敏工具。

- 邮箱等 PII 使用 Fernet 对称加密后落库（email_enc），明文列不再保存。
- 列表接口默认脱敏展示，本人/本人资料接口返回明文。
"""

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from ..config import settings


def _fernet() -> Fernet:
    raw = settings.PII_KEY or settings.JWT_SECRET or "flowmind-dev-secret"
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(raw.encode("utf-8")).digest()))


def encrypt_text(value: str) -> str:
    if not value:
        return ""
    return _fernet().encrypt(value.encode("utf-8")).decode("utf-8")


def decrypt_text(token: str) -> str:
    if not token:
        return ""
    try:
        return _fernet().decrypt(token.encode("utf-8")).decode("utf-8")
    except (InvalidToken, ValueError):
        return ""


def user_email(user) -> str:
    """读取用户邮箱：优先解密 email_enc，兼容历史明文数据。"""
    if user is None:
        return ""
    return decrypt_text(getattr(user, "email_enc", "") or "") or (getattr(user, "email", "") or "")


def set_user_email(user, email: str) -> None:
    """写入用户邮箱：只保存密文，明文列清空。"""
    email = (email or "").strip()
    user.email_enc = encrypt_text(email) if email else ""
    user.email = ""


def mask_email(email: str) -> str:
    if not email or "@" not in email:
        return "—"
    name, domain = email.split("@", 1)
    if len(name) <= 1:
        masked = name + "***"
    elif len(name) == 2:
        masked = name[0] + "***"
    else:
        masked = name[0] + "***" + name[-1]
    return masked + "@" + domain
