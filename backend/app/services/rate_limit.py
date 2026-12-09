"""限流：优先 Redis 固定窗口，未配置时退化为进程内计数。"""

import time
from typing import Dict, Tuple

from .cache import get_client

RULES: Dict[str, Tuple[int, int]] = {
    # 企业内网常见 NAT 出口，按 IP 限流需给足正常并发；暴力破解由账号锁定（5 次/5 分钟）兜底
    "/api/auth/login": (60, 60),
    "/api/auth/captcha": (120, 60),
    "/api/chat/stream": (120, 60),
}
DEFAULT_LIMIT = (600, 60)

_store: Dict[str, Tuple[float, int]] = {}


def check(ip: str, path: str) -> bool:
    limit, window = RULES.get(path, DEFAULT_LIMIT)
    client = get_client()
    if client:
        key = f"flowmind:rl:{ip}|{path}"
        try:
            count = client.incr(key)
            if count == 1:
                client.expire(key, window)
            return int(count) <= limit
        except Exception:  # noqa: BLE001
            pass

    key = f"{ip}|{path}"
    now = time.monotonic()
    start, count = _store.get(key, (now, 0))
    if now - start >= window:
        start, count = now, 0
    count += 1
    _store[key] = (start, count)
    return count <= limit
