"""企业 IM 通知：企业微信 / 飞书群机器人 Webhook。

未配置 Webhook 时静默跳过，不影响站内通知与主流程。
"""

import logging

import httpx

from ..config import settings

logger = logging.getLogger("flowmind.im")


def send_im(title: str, content: str) -> None:
    text = f"**{title}**\n{content}" if title else content
    if settings.WECOM_WEBHOOK:
        _post(settings.WECOM_WEBHOOK, {"msgtype": "markdown", "markdown": {"content": text}}, "wecom")
    if settings.FEISHU_WEBHOOK:
        _post(settings.FEISHU_WEBHOOK, {"msg_type": "text", "content": {"text": f"{title}\n{content}"}}, "feishu")


def _post(url: str, payload: dict, channel: str) -> None:
    try:
        httpx.post(url, json=payload, timeout=5)
    except Exception as exc:  # noqa: BLE001
        logger.warning("send %s webhook failed: %s", channel, exc)
