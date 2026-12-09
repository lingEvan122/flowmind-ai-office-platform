"""异步任务：优先投递到 Redis + RQ，未配置 Redis 时退化为持久化任务表 + 后台线程。

任务状态统一落库到 jobs 表，进程重启后未完成任务会被重新排队；
RQ Worker 与本地线程共用同一套 handler，便于容器化横向扩展。
"""

import json
import threading
import time
import uuid
from datetime import datetime
from typing import Any, Callable, Dict, Optional

from ..database import SessionLocal
from ..models import Job

_lock = threading.Lock()


def _handlers() -> Dict[str, Callable]:
    from ..routers.reports import _async_report_job

    return {"report.generate": _async_report_job}


def _redis_queue():
    try:
        from redis import Redis
        from rq import Queue

        from ..config import settings

        if not settings.REDIS_URL:
            return None
        conn = Redis.from_url(settings.REDIS_URL)
        conn.ping()
        return Queue("flowmind", connection=conn)
    except Exception:  # noqa: BLE001
        return None


def run_job(name: str, args: list, kwargs: dict, job_id: str = "") -> Any:
    """RQ Worker 入口：按任务名分发到对应 handler，并同步任务状态到 jobs 表。"""
    handler = _handlers().get(name)
    if not handler:
        raise ValueError(f"未知任务类型: {name}")
    if job_id:
        _mark(job_id, status="running", started_at=datetime.utcnow())

    # 后台线程/Worker 也还原任务所属租户上下文，避免跨租户读写
    from ..models import User
    from .tenant import clear_tenant, set_tenant

    owner_id = None
    db0 = SessionLocal()
    try:
        job = db0.get(Job, job_id) if job_id else None
        owner_id = job.owner_id if job else None
        if owner_id:
            owner = db0.get(User, owner_id)
            if owner:
                set_tenant(owner.tenant_id or 1)
    finally:
        db0.close()

    try:
        result = handler(*args, **kwargs)
    except Exception as exc:  # noqa: BLE001
        if job_id:
            _mark(job_id, status="failed", error=str(exc)[:300], finished_at=datetime.utcnow())
        raise
    finally:
        clear_tenant()
    if job_id:
        _mark(
            job_id,
            status="success",
            result=json.dumps(result, ensure_ascii=False),
            finished_at=datetime.utcnow(),
        )
    return result


def _mark(job_id: str, **fields):
    db = SessionLocal()
    try:
        job = db.get(Job, job_id)
        if job:
            for key, value in fields.items():
                setattr(job, key, value)
            db.commit()
    finally:
        db.close()


def _run_in_thread(job_id: str, name: str, args: list, kwargs: dict):
    def run():
        _mark(job_id, status="running", started_at=datetime.utcnow())
        try:
            result = run_job(name, args, kwargs)
            _mark(
                job_id,
                status="success",
                result=json.dumps(result, ensure_ascii=False),
                finished_at=datetime.utcnow(),
            )
        except Exception as exc:  # noqa: BLE001
            _mark(job_id, status="failed", error=str(exc)[:300], finished_at=datetime.utcnow())

    threading.Thread(target=run, daemon=True).start()


def submit(name: str, *args, owner_id: Optional[int] = None, **kwargs) -> str:
    job_id = "job_" + uuid.uuid4().hex[:12]
    payload = json.dumps({"args": list(args), "kwargs": kwargs}, ensure_ascii=False)
    db = SessionLocal()
    try:
        db.add(Job(id=job_id, name=name, status="queued", owner_id=owner_id, payload=payload))
        db.commit()
    finally:
        db.close()

    queue = _redis_queue()
    if queue is not None:
        try:
            queue.enqueue(run_job, name, list(args), kwargs, job_id, job_id=job_id)
            return job_id
        except Exception:  # noqa: BLE001
            pass
    _run_in_thread(job_id, name, list(args), kwargs)
    return job_id


def get(job_id: str) -> Optional[Dict[str, Any]]:
    db = SessionLocal()
    try:
        job = db.get(Job, job_id)
        if not job:
            return None
        result = None
        if job.result:
            try:
                result = json.loads(job.result)
            except ValueError:
                result = job.result
        return {
            "id": job.id,
            "name": job.name,
            "status": job.status,
            "owner_id": job.owner_id,
            "result": result,
            "error": job.error or "",
            "created": job.created_at.timestamp() if job.created_at else time.time(),
        }
    finally:
        db.close()


def recover() -> None:
    """进程启动时恢复未完成任务（RQ 模式下队列本身持久化，无需处理）。"""
    if _redis_queue() is not None:
        return
    db = SessionLocal()
    try:
        rows = db.query(Job).filter(Job.status.in_(("queued", "running"))).all()
        for row in rows:
            row.status = "queued"
            db.commit()
            try:
                payload = json.loads(row.payload or "{}")
            except ValueError:
                payload = {}
            _run_in_thread(row.id, row.name, payload.get("args", []), payload.get("kwargs", {}))
    finally:
        db.close()
