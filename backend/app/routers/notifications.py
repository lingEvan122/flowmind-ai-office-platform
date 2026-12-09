from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Notification, User
from ..services.serializers import fmt_time

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("")
def list_notifications(limit: int = 20, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.id.desc())
        .limit(max(1, min(limit, 100)))
        .all()
    )
    unread = db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read == 0).count()
    return {
        "items": [
            {
                "id": n.id,
                "type": n.type,
                "title": n.title,
                "content": n.content,
                "link": n.link,
                "read": bool(n.is_read),
                "time": fmt_time(n.created_at),
            }
            for n in items
        ],
        "unread": unread,
    }


@router.post("/read-all")
def read_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read == 0).update({"is_read": 1})
    db.commit()
    return {"ok": True}


@router.post("/{nid}/read")
def read_one(nid: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.get(Notification, nid)
    if not item or item.user_id != user.id:
        raise HTTPException(status_code=404, detail="通知不存在")
    item.is_read = 1
    db.commit()
    return {"ok": True}
