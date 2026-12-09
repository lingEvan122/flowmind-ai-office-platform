"""幂等键：同一用户 + 接口 + Key 只执行一次，返回首次结果。"""

from typing import Any, Optional

from sqlalchemy.orm import Session

from ..models import IdempotencyKey


def get_cached(db: Session, key: str, user_id: int, endpoint: str) -> Optional[Any]:
    if not key:
        return None
    row = (
        db.query(IdempotencyKey)
        .filter(
            IdempotencyKey.key == key,
            IdempotencyKey.user_id == user_id,
            IdempotencyKey.endpoint == endpoint,
        )
        .first()
    )
    return row.payload if row else None


def store(db: Session, key: str, user_id: int, endpoint: str, payload: Any, status_code: int = 200):
    if not key:
        return
    exists = (
        db.query(IdempotencyKey)
        .filter(
            IdempotencyKey.key == key,
            IdempotencyKey.user_id == user_id,
            IdempotencyKey.endpoint == endpoint,
        )
        .first()
    )
    if exists:
        return
    db.add(
        IdempotencyKey(
            key=key[:128],
            user_id=user_id,
            endpoint=endpoint[:128],
            status_code=status_code,
            payload=payload if isinstance(payload, (dict, list)) else {"result": payload},
        )
    )
    db.commit()
