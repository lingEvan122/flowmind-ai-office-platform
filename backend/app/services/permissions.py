"""角色权限的真实来源：数据库优先，未配置时回退到内置默认值。"""

from typing import Dict, Set

from sqlalchemy.orm import Session

from ..models import RolePermission
from ..security import ROLE_PERMISSIONS
from .cache import delete, get_json, set_json


def all_permissions() -> Set[str]:
    perms: Set[str] = set()
    for items in ROLE_PERMISSIONS.values():
        perms |= set(items)
    return perms


def get_role_permissions(db: Session, role: str) -> Set[str]:
    cached = get_json(f"flowmind:perms:{role}")
    if isinstance(cached, list):
        return set(cached)
    row = db.query(RolePermission).filter(RolePermission.role == role).first()
    if row and row.permissions is not None:
        result = set(row.permissions)
    else:
        result = set(ROLE_PERMISSIONS.get(role, set()))
    set_json(f"flowmind:perms:{role}", sorted(result), ttl=60)
    return result


def role_has_permission(db: Session, role: str, perm: str) -> bool:
    return perm in get_role_permissions(db, role)


def set_role_permissions(db: Session, mapping: Dict[str, list]) -> Dict[str, list]:
    valid = all_permissions()
    result: Dict[str, list] = {}
    for role, permissions in mapping.items():
        if role not in ROLE_PERMISSIONS:
            continue
        cleaned = sorted({p for p in (permissions or []) if p in valid})
        row = db.query(RolePermission).filter(RolePermission.role == role).first()
        if not row:
            row = RolePermission(role=role)
            db.add(row)
        row.permissions = cleaned
        result[role] = cleaned
        delete(f"flowmind:perms:{role}")
    db.commit()
    return result
