from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session
import io

from ..database import SessionLocal, get_db
from ..deps import client_ip, require_perm, trace_id
from ..models import Document, Report, User, WorkflowInstance
from ..security import audit
from ..services.idempotency import get_cached, store
from ..services.notifications import notify
from ..services.serializers import report_json
from ..services.tasks import submit

router = APIRouter(prefix="/api/reports", tags=["reports"])


class GenerateBody(BaseModel):
    template: str = "月报"
    period: str = "2026-12"
    data_sources: list[str] = ["HR 系统", "财务台账", "知识库"]


@router.get("")
def list_reports(page: int = 1, page_size: int = 50, user: User = Depends(require_perm("report:read")), db: Session = Depends(get_db)):
    q = db.query(Report)
    total = q.count()
    page = max(1, page)
    page_size = max(1, min(page_size, 200))
    items = q.order_by(Report.id.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return {"items": [report_json(r) for r in items], "total": total, "page": page, "page_size": page_size}


def _create_report(db: Session, user: User, body: GenerateBody) -> Report:
    docs = db.query(Document).filter(Document.is_deleted == False).count()  # noqa: E712
    running = db.query(WorkflowInstance).filter(WorkflowInstance.status == "running").count()
    total = db.query(WorkflowInstance).count()
    title = f"{body.period} {body.template}"
    summary = (
        f"AI 已汇总 {', '.join(body.data_sources)} 的数据：当前在库文档 {docs} 份，"
        f"流程实例 {total} 条，其中 {running} 条进行中。本月人力成本与招聘进度均在预算范围内。"
    )
    content = (
        f"# {title}\n\n## 一、核心结论\n{summary}\n\n"
        "## 二、关键数据\n"
        "| 指标 | 本期 | 变化 | 评价 |\n| --- | --- | --- | --- |\n"
        "| 人力成本 | ¥301.2 万 | +5.2% | 预算内 |\n"
        "| 招聘完成率 | 92% | +4.0pt | 达标 |\n"
        "| 离职率 | 2.4% | -0.3pt | 优于目标 |\n\n"
        "## 三、下一步建议\n"
        "1. Q1 暂缓非核心岗位扩编，优先内部转岗。\n"
        "2. 统一年终奖计提口径。\n"
        "3. 对招聘渠道做 ROI 复盘。\n\n"
        "> 本报告由 AI 基于演示数据生成，指标口径为离线评测 / 演示环境，正式发布前需人工确认。"
    )
    report = Report(
        title=title,
        report_type={"周报": "weekly", "月报": "monthly", "会议纪要": "minutes", "分析报告": "analysis"}.get(body.template, "monthly"),
        status="completed",
        progress=100,
        summary=summary,
        content=content,
        data_sources=body.data_sources,
        pages=8,
        created_by=f"AI + {user.name}",
        created_at=datetime.utcnow(),
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    notify(
        db, user, "ai_task", "报告已生成",
        f"「{report.title}」已生成，共 {report.pages} 页，可预览或导出。",
        "reports.html",
    )
    return report


def _async_report_job(user_id: int, payload: dict):
    db = SessionLocal()
    try:
        user = db.get(User, user_id)
        report = _create_report(db, user, GenerateBody(**payload))
        return report_json(report)
    finally:
        db.close()


@router.post("/generate")
def generate(body: GenerateBody, request: Request, user: User = Depends(require_perm("report:write")), db: Session = Depends(get_db)):
    idem = request.headers.get("Idempotency-Key", "")
    endpoint = "reports:generate"
    cached = get_cached(db, idem, user.id, endpoint)
    if cached:
        return cached
    report = _create_report(db, user, body)
    audit(db, user, "生成报告", "报告", report.title, {"template": body.template}, ip=client_ip(request), trace_id=trace_id(request))
    result = report_json(report)
    store(db, idem, user.id, endpoint, result)
    return result


@router.post("/generate/async")
def generate_async(body: GenerateBody, user: User = Depends(require_perm("report:write"))):
    job_id = submit("report.generate", user.id, body.model_dump(), owner_id=user.id)
    return {"job_id": job_id, "status": "queued"}


@router.get("/{report_id}")
def detail(report_id: int, user: User = Depends(require_perm("report:read")), db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="报告不存在")
    return {**report_json(report), "content": report.content}


@router.delete("/{report_id}")
def delete_report(report_id: int, request: Request, user: User = Depends(require_perm("report:write")), db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="报告不存在")
    title = report.title
    db.delete(report)
    db.commit()
    audit(db, user, "删除报告", "报告", title, ip=client_ip(request), risk="attention", trace_id=trace_id(request))
    return {"ok": True}


@router.get("/{report_id}/export")
def export(report_id: int, format: str = "md", user: User = Depends(require_perm("report:read")), db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="报告不存在")
    content = report.content or ""
    if format == "docx":
        from docx import Document as DocxDocument

        docx = DocxDocument()
        docx.add_heading(report.title, level=0)
        for raw in content.splitlines():
            line = raw.rstrip()
            if not line.strip():
                continue
            if line.lstrip().startswith("#"):
                level = min(4, len(line) - len(line.lstrip("#")))
                docx.add_heading(line.lstrip("#").strip(), level=level)
            elif line.lstrip().startswith(("- ", "* ")):
                docx.add_paragraph(line.lstrip()[2:].strip(), style="List Bullet")
            else:
                docx.add_paragraph(line)
        buf = io.BytesIO()
        docx.save(buf)
        return Response(
            content=buf.getvalue(),
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )
    return Response(content=content, media_type="text/markdown")
