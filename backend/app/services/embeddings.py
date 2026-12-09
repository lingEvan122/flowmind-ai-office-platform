import math
from typing import List, Optional

import httpx

from ..config import settings


def embed_texts(texts: List[str]) -> Optional[List[List[float]]]:
    """调用本地 Ollama bge-m3；失败返回 None，检索自动回退关键词。"""
    if not settings.EMBEDDING_ENABLED or not texts:
        return None
    try:
        resp = httpx.post(
            settings.EMBEDDING_URL,
            json={"model": settings.EMBEDDING_MODEL, "input": texts},
            timeout=60,
        )
        if resp.status_code >= 400:
            return None
        data = resp.json()
        vectors = data.get("embeddings")
        if not vectors or len(vectors) != len(texts):
            return None
        return vectors
    except Exception:
        return None


def cosine(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if not na or not nb:
        return 0.0
    return dot / (na * nb)
