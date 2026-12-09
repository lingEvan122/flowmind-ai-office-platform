from fastapi import APIRouter, Depends, HTTPException

from ..deps import get_current_user
from ..models import User
from ..services import tasks

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


@router.get("/{job_id}")
def task_status(job_id: str, user: User = Depends(get_current_user)):
    job = tasks.get(job_id)
    if not job or (user.role != "admin" and job.get("owner_id") != user.id):
        raise HTTPException(status_code=404, detail="任务不存在或已过期")
    return job
