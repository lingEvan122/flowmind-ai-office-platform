"""站内通知与邮件通知。

- 站内通知写入 ``notifications`` 表，由顶栏通知中心读取；
- 邮件通知仅在配置了 SMTP 时发送，未配置时静默跳过，不影响主流程；
- 是否发送受用户通知偏好控制。
"""

import logging
import smtplib
import threading
from email.mime.text import MIMEText
from email.header import Header

from sqlalchemy.orm import Session

from ..config import settings
from ..models import Notification, User, UserPreference
from .crypto import user_email
from .im import send_im

logger = logging.getLogger("flowmind.notify")


def _send_email(to_addr: str, subject: str, content: str):
    def run():
        try:
            msg = MIMEText(content, "plain", "utf-8")
            msg["Subject"] = Header(subject, "utf-8")
            msg["From"] = settings.SMTP_FROM or settings.SMTP_USER
            msg["To"] = to_addr
            if settings.SMTP_TLS:
                server = smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=8)
            else:
                server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=8)
                server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.sendmail(msg["From"], [to_addr], msg.as_string())
            server.quit()
        except Exception as exc:  # noqa: BLE001
            logger.warning("邮件通知发送失败 to=%s error=%s", to_addr, exc)

    threading.Thread(target=run, daemon=True).start()


def notify(
    db: Session,
    user: User,
    ntype: str,
    title: str,
    content: str = "",
    link: str = "",
    email: bool = True,
):
    """按用户偏好创建站内通知，并按需发送邮件。"""
    if not user:
        return None
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    inapp = bool(pref.notify_inapp) if pref and pref.notify_inapp is not None else True
    mail = bool(pref.notify_email) if pref and pref.notify_email is not None else True
    ai_task = bool(pref.notify_ai_task) if pref and pref.notify_ai_task is not None else True

    if ntype == "ai_task":
        inapp = inapp and ai_task

    item = None
    if inapp:
        item = Notification(
            tenant_id=user.tenant_id or 1,
            user_id=user.id,
            type=ntype,
            title=title,
            content=content,
            link=link,
        )
        db.add(item)
        db.commit()
        db.refresh(item)

    if email and mail and settings.smtp_configured and user_email(user):
        _send_email(user_email(user), "智流 FlowMind · " + title, content or title)
    send_im(title, content or title)
    return item


def notify_by_name(db: Session, name: str, ntype: str, title: str, content: str = "", link: str = "", email: bool = True):
    user = db.query(User).filter(User.name == name, User.status == 1).first()
    if user:
        return notify(db, user, ntype, title, content, link, email)
    return None
