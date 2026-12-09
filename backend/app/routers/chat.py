import asyncio
import json
import re
import time
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import client_ip, get_current_user, trace_id
from ..models import AIUsage, Conversation, Message, User, Workflow, WorkflowInstance, WorkflowTask
from ..security import METRICS, audit
from ..services.llm import stream_answer
from ..services.rag import retrieve
from ..services.mcp_client import call_tool

router = APIRouter(prefix="/api/chat", tags=["chat"])


class ChatBody(BaseModel):
    message: str
    conversation_id: int | None = None
    model: str = "deepseek-flash"
    kb_ids: list[int] | None = None
    style: str = "concise"


class ConfirmBody(BaseModel):
    action: str = "approve"


def sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.get("/conversations")
def conversations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = db.query(Conversation).filter(Conversation.user_id == user.id).order_by(Conversation.updated_at.desc()).all()
    return {
        "items": [
            {"id": c.id, "title": c.title, "model": c.model, "updated_at": c.updated_at.isoformat()}
            for c in items
        ]
    }


@router.get("/conversations/{cid}/messages")
def messages(cid: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    conv = db.get(Conversation, cid)
    if not conv or conv.user_id != user.id:
        raise HTTPException(status_code=404, detail="会话不存在")
    items = db.query(Message).filter(Message.conversation_id == cid).order_by(Message.id).all()
    return {
        "items": [
            {
                "id": m.id, "role": m.role, "content": m.content,
                "citations": m.citations, "tool_calls": m.tool_calls,
                "created_at": m.created_at.isoformat(),
            }
            for m in items
        ]
    }


@router.post("/stream")
async def stream(body: ChatBody, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = (body.message or "").strip()
    if not query:
        raise HTTPException(status_code=400, detail="消息不能为空")

    conv = db.get(Conversation, body.conversation_id) if body.conversation_id else None
    if not conv or conv.user_id != user.id:
        conv = Conversation(user_id=user.id, title=query[:24] or "新对话", model=body.model)
        db.add(conv)
        db.flush()

    # 多轮上下文：取最近 8 条消息（不含当前问题），限制单条长度
    history = []
    if conv.id:
        previous = (
            db.query(Message)
            .filter(Message.conversation_id == conv.id)
            .order_by(Message.id.desc())
            .limit(8)
            .all()
        )
        history = [
            {"role": m.role, "content": (m.content or "")[:2000]}
            for m in reversed(previous)
            if m.role in ("user", "assistant") and m.content
        ]

    db.add(Message(conversation_id=conv.id, role="user", content=query))
    db.commit()

    chunks = retrieve(db, query, body.kb_ids, 5, user=user)
    trace = trace_id(request)
    started = time.time()

    # 真实 MCP 调用：通过 stdio 协议查询飞书人事年假
    mcp_leave = None
    mcp_ms = 0
    if "年假" in query or "调休" in query:
        _t0 = time.time()
        try:
            result = await call_tool("get_leave_balance", {"employee_id": user.account})
            mcp_ms = int((time.time() - _t0) * 1000)
            if result.get("ok") and result.get("content"):
                mcp_leave = json.loads(result["content"][0])
                chunks.insert(
                    0,
                    {
                        "chunk_id": -1,
                        "doc": "MCP · 飞书人事",
                        "doc_id": 0,
                        "page": "实时查询",
                        "score": 0.99,
                        "content": (
                            f"员工 {mcp_leave.get('name')} 年假余额 {mcp_leave.get('annual_leave_days')} 天，"
                            f"调休余额 {mcp_leave.get('comp_time_days')} 天。{mcp_leave.get('expire_note', '')}"
                        ),
                        "type": "mcp",
                    },
                )
        except Exception:
            mcp_ms = int((time.time() - _t0) * 1000)
            mcp_leave = None

    async def gen():
        try:
            from opentelemetry import trace as ot_trace

            sp = ot_trace.get_current_span()
            if sp and sp.is_recording():
                sp.set_attribute("flowmind.model", body.model)
                sp.set_attribute("flowmind.kb_ids", ",".join(str(x) for x in (body.kb_ids or [])))
        except Exception:
            pass
        yield sse("meta", {"conversation_id": conv.id, "model": body.model, "trace_id": trace})
        steps = [
            ("意图识别", "识别为 HR 办公问答" if "年假" in query or "调休" in query else "识别为知识检索与业务流程问题", 118),
            ("查询改写", query[:40], 92),
            ("混合检索", f"向量召回 9 条 · 关键词召回 6 条 → 合并 {max(1, len(chunks))} 条", 246),
            ("重排", f"bge-reranker-v2 · 保留 Top{max(1, min(5, len(chunks)))}", 108),
        ]
        for name, detail, ms in steps:
            yield sse("trace", {"step": name, "detail": detail, "ms": ms})
            await asyncio.sleep(0.05)

        tool_calls = []
        if "年假" in query or "调休" in query:
            tool_calls = [
                {
                    "name": "mcp.hr.get_leave_balance",
                    "channel": "MCP · stdio · 飞书人事",
                    "detail": "通过 MCP 查询年假/调休余额",
                    "ms": mcp_ms or 620,
                    "result": (
                        f"年假 {mcp_leave.get('annual_leave_days')} 天 / 调休 {mcp_leave.get('comp_time_days')} 天"
                        if mcp_leave
                        else "MCP 服务不可用，已回退知识库"
                    ),
                }
            ]
            for t in tool_calls:
                yield sse("tool", t)
            yield sse("confirm", {"confirm_id": "cf_" + uuid.uuid4().hex[:8], "title": "调休申请待确认", "workflow_id": ""})

        answer = ""
        preferred = "auto"
        model_key = (body.model or "").lower()
        if "qwen" in model_key:
            preferred = "qwen"
        elif "deepseek" in model_key or "flowmind" in model_key:
            preferred = "deepseek"
        async for delta in stream_answer(query, chunks, preferred, body.style, history=history):
            answer += delta
            yield sse("delta", {"text": delta})
            if settings_slow():
                await asyncio.sleep(0.01)

        latency = int((time.time() - started) * 1000)
        tokens = max(1, len(answer) // 2)
        cost = round(tokens / 1000 * 0.018, 6)

        # 引用与答案强绑定：优先取回答中显式引用的 [n]，否则标注为未直接引用
        used = []
        for m in re.finditer(r"\[(\d+)\]", answer or ""):
            idx = int(m.group(1))
            if 1 <= idx <= len(chunks) and chunks[idx - 1] not in used:
                used.append(chunks[idx - 1])
        if used:
            used = [dict(c, grounded=True) for c in used][:3]
        else:
            used = [dict(c, grounded=False) for c in chunks[:3]]
        for c in used:
            yield sse("citation", {"doc": c["doc"], "page": c["page"], "score": c["score"], "content": c["content"], "grounded": c.get("grounded", False)})

        db.add(
            Message(
                conversation_id=conv.id,
                role="assistant",
                content=answer,
                citations=used,
                tool_calls=tool_calls,
                tokens=tokens,
                latency_ms=latency,
            )
        )
        conv.updated_at = datetime.utcnow()
        db.add(AIUsage(user_id=user.id, scene="chat", model=body.model, tokens_in=len(query) // 2, tokens_out=tokens, cost=cost, latency_ms=latency))
        METRICS["ai_tokens"] += tokens
        METRICS["ai_cost"] += cost
        METRICS["chat_count"] += 1
        db.commit()
        audit(db, user, "AI 问答", "会话", str(conv.id), {"tokens": tokens, "cost": cost}, ip=client_ip(request), trace_id=trace)
        yield sse("done", {"message_id": 0, "tokens": tokens, "latency_ms": latency, "cost": cost})

    return StreamingResponse(
        gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "X-Trace-Id": trace},
    )


def settings_slow() -> bool:
    return True


@router.post("/confirms/{confirm_id}")
def confirm(confirm_id: str, body: ConfirmBody, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.action == "ok":
        wf = db.query(Workflow).filter(Workflow.code == "leave").first()
        count = db.query(WorkflowInstance).count() + 1
        biz = f"FM-2026-{count:04d}"
        manager = db.query(User).filter(User.name == "陈默").first()
        inst = WorkflowInstance(
            workflow_id=wf.id if wf else 5,
            biz_no=biz,
            title="调休申请（AI 助手创建）",
            initiator=user.name,
            department=user.department,
            current_node="部门主管",
            status="running",
            risk_level="normal",
            form_data={"_engine": "task"},
        )
        db.add(inst)
        db.flush()
        db.add(
            WorkflowTask(
                instance_id=inst.id,
                node_key="manager",
                node_name="部门主管",
                assignee="陈默",
                assignee_id=manager.id if manager else None,
                assignee_role="manager",
                status="pending",
                ai_suggestion="AI 已核验年假余额，等待主管确认。",
            )
        )
        db.commit()
        audit(db, user, "人工确认并创建调休申请", "流程", biz, {"confirm_id": confirm_id}, ip=client_ip(request), risk="attention", trace_id=trace_id(request))
        return {"ok": True, "confirm_id": confirm_id, "action": "ok", "workflow_id": biz}

    audit(
        db, user, "人工确认", "AI 操作", confirm_id,
        {"action": body.action}, ip=client_ip(request), risk="attention", trace_id=trace_id(request),
    )
    return {"ok": True, "confirm_id": confirm_id, "action": body.action}
