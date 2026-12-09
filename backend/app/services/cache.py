"""可选 Redis 缓存：未配置或连接失败时自动退化为进程内缓存。"""

import json
import time
from typing import Any, Optional

from ..config import settings

try:
    import redis  # type: ignore
except Exception:  # noqa: BLE001
    redis = None

_client = None
_client_checked = False
_memory = {}


def get_client():
    global _client, _client_checked
    if _client_checked:
        return _client
    _client_checked = True
    if not settings.REDIS_URL or redis is None:
        return None
    try:
        client = redis.Redis.from_url(settings.REDIS_URL, decode_responses=True, socket_timeout=2)
        client.ping()
        _client = client
    except Exception:  # noqa: BLE001
        _client = None
    return _client


def get_json(key: str) -> Optional[Any]:
    client = get_client()
    if client:
        try:
            raw = client.get(key)
            return json.loads(raw) if raw else None
        except Exception:  # noqa: BLE001
            pass
    item = _memory.get(key)
    if not item or item[1] < time.time():
        _memory.pop(key, None)
        return None
    return item[0]


def set_json(key: str, value: Any, ttl: int = 60):
    client = get_client()
    if client:
        try:
            client.setex(key, ttl, json.dumps(value, ensure_ascii=False))
            return
        except Exception:  # noqa: BLE001
            pass
    _memory[key] = (value, time.time() + ttl)


def delete(key: str):
    client = get_client()
    if client:
        try:
            client.delete(key)
        except Exception:  # noqa: BLE001
            pass
    _memory.pop(key, None)
