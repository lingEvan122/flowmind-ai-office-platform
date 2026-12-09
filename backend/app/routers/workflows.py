from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import client_ip, get_current_user, require_perm, trace_id
from ..models import Document, User, Workflow, WorkflowInstance, WorkflowTask
from ..security import audit
from ..services import langgraph_flow as flow
from ..services import node_logs
from ..services.idempotency import get_cached, store
from ..services.notifications import notify_by_name
from ..services.serializers import fmt_time, workflow_json

router = APIRouter(prefix="/api/workflows", tags=["workflows"])

# 模板审批链：节点 = (key, 名称, 处理人, 角色, AI 建议)
CHAIN_MAP = {
    "leave": [("manager", "部门主管", "陈默", "manager", "确认请假时间与工作交接安排。")],
    "purchase": [
        ("manager", "部门主管", "陈默", "manager", "确认采购必要性与预算来源。"),
        ("finance", "财务复核", "王璐", "manager", "核对预算余额与付款方式。"),
    ],
    "contract": [
        ("manager", "部门主管", "陈默", "manager", "确认业务背景与履约安排。"),
        ("legal", "法务审查", "郑楠", "manager", "审查付款、续约、违约与数据合规条款。"),
    ],
    "onboard": [
        ("manager", "部门主管", "陈默", "manager", "确认岗位与入职日期。"),
        ("it", "IT 开通", "周远", "admin", "开通邮箱、账号与权限。"),
    ],
    "offboard": [
        ("manager", "部门主管", "陈默", "manager", "确认离职日期与工作交接。"),
        ("hr", "HR 交接", "林晓", "employee", "收回资产并完成离职手续。"),
        ("it", "IT 回收", "周远", "admin", "关闭账号并回收权限。"),
    ],
    "seal": [
        ("manager", "部门主管", "陈默", "manager", "确认用印事由与文件版本。"),
        ("legal", "法务审查", "郑楠", "manager", "核对用印文件合法性。"),
    ],
}


class ActionBody(BaseModel):
    comment: str = ""


class TransferBody(BaseModel):
    assignee: str
    comment: str = ""


class CreateBody(BaseModel):
    workflow_code: str
    title: str
    amount: float = 0
    form_data: dict = {}


class WithdrawBody(BaseModel):
    comment: str = ""


@router.get("")
def list_workflows(
    status: str = "",
    type: str = "",
    keyword: str = "",
    page: int = 1,
    page_size: int = 50,
    user: User = Depends(require_perm("workflow:read")),
    db: Session = Depends(get_db),
):
    q = db.query(WorkflowInstance)
    if status:
        q = q.filter(WorkflowInstance.status == status)
    if keyword:
        q = q.filter(WorkflowInstance.title.contains(keyword) | WorkflowInstance.biz_no.contains(keyword))
    items = q.order_by(WorkflowInstance.id.desc()).all()
    if type:
        code_map = {w.code: w.name for w in db.query(Workflow).all()}
        items = [i for i in items if code_map.get(db.get(Workflow, i.workflow_id).code) == type]
    total = len(items)
    page = max(1, page)
    page_size = max(1, min(page_size, 200))
    items = items[(page - 1) * page_size : (page - 1) * page_size + page_size]
    return {"items": [workflow_json(i, db) for i in items], "total": total, "page": page, "page_size": page_size}


def _uses_graph(inst: WorkflowInstance) -> bool:
    return (inst.form_data or {}).get("_engine") == "langgraph" and flow.has_checkpoint(inst.biz_no)


def _current_task(inst: WorkflowInstance, db: Session):
    return (
        db.query(WorkflowTask)
        .filter(WorkflowTask.instance_id == inst.id, WorkflowTask.status == "pending")
        .order_by(WorkflowTask.id)
        .first()
    )


def _assignee_id(db: Session, name: str):
    if not name:
        return None
    u = db.query(User).filter(User.name == name).first()
    return u.id if u else None


def _ensure_can_act(user: User, task: WorkflowTask):
    """仅当前处理人本人可操作；管理员可代办；按 user_id 校验，改名也无法冒名。"""
    if user.role == "admin":
        return
    if task.assignee_id is not None:
        allowed = user.id == task.assignee_id
    else:
        allowed = user.name == task.assignee
    if not allowed:
        raise HTTPException(
            status_code=403,
            detail=f"该流程当前由 {task.assignee} 处理，你无权审批，请等待处理结果。",
        )


def _money(value) -> str:
    try:
        return f"¥{float(value):,.2f}"
    except (TypeError, ValueError):
        return "—"


def _precheck(inst: WorkflowInstance, wf: Workflow | None, db: Session | None = None) -> dict:
    """为四类流程生成「AI 单据预审」结构化数据：材料清单 + 字段抽取 + 校验项 + 结论。"""
    code = (wf.code if wf else "") or "reimburse"
    amount = _money(inst.amount)
    applicant = (inst.title or "").split("·")[0].strip() or inst.initiator

    builders = {
        "reimburse": lambda: {
            "title": "费用报销 · 单据预审",
            "materials": [
                {"name": "增值税电子普通发票.pdf", "kind": "发票", "status": "已识别", "ok": True},
                {"name": "费用报销单.docx", "kind": "报销单", "status": "已识别", "ok": True},
            ],
            "fields": [
                {"label": "发票号码", "value": "FP20261206018"},
                {"label": "发票抬头", "value": "晨宇科技有限公司"},
                {"label": "纳税人识别号", "value": "91310115MA1K4X2Y3Z"},
                {"label": "价税合计", "value": amount},
                {"label": "费用类型", "value": "差旅费"},
                {"label": "预算科目", "value": "销售费用 · 差旅费"},
            ],
            "checks": [
                {"label": "发票抬头与税号一致", "result": "pass", "note": "与开票信息匹配"},
                {"label": "金额未超差旅标准", "result": "pass", "note": "住宿与交通均在标准内"},
                {"label": "无重复报销", "result": "pass", "note": "近 90 天无相同发票号"},
                {"label": "预算科目匹配", "result": "pass", "note": "销售费用-差旅费余额充足"},
            ],
            "summary": "发票与报销单关键字段一致，金额在标准内，未发现重复报销，可进入人工审批。",
        },
        "contract": lambda: {
            "title": "合同审批 · 条款预审",
            "materials": [
                {"name": "云服务年度采购合同.pdf", "kind": "合同正文", "status": "已审查", "ok": True},
                {"name": "供应商资质证明.pdf", "kind": "资质", "status": "已核验", "ok": True},
            ],
            "fields": [
                {"label": "甲方", "value": "晨宇科技集团"},
                {"label": "乙方", "value": "云启数据服务有限公司"},
                {"label": "合同金额", "value": amount},
                {"label": "合同期限", "value": "2027-01-01 至 2027-12-31"},
                {"label": "付款方式", "value": "预付 70% / 验收 30%"},
                {"label": "自动续约", "value": "未约定提前通知"},
            ],
            "checks": [
                {"label": "自动续约条款", "result": "warn", "note": "缺提前 30 天书面通知约定"},
                {"label": "预付款比例", "result": "warn", "note": "70% 高于集团 50% 标准"},
                {"label": "违约赔偿上限", "result": "warn", "note": "缺少赔偿上限条款"},
                {"label": "供应商资质", "result": "pass", "note": "营业执照与授权书有效"},
            ],
            "summary": "识别到 3 处需关注条款，建议法务复核后再提交总经理审批。",
        },
        "purchase": lambda: {
            "title": "采购申请 · 单据预审",
            "materials": [
                {"name": "采购申请单.xlsx", "kind": "申请单", "status": "已识别", "ok": True},
                {"name": "供应商报价单.pdf", "kind": "报价单", "status": "已识别", "ok": True},
            ],
            "fields": [
                {"label": "采购物品", "value": "办公笔记本 / 显示器"},
                {"label": "数量", "value": "12 台"},
                {"label": "申请金额", "value": amount},
                {"label": "预算科目", "value": "管理费用 · 办公设备"},
                {"label": "预算余额", "value": "¥86,400.00"},
                {"label": "期望到货", "value": "2026-12-20"},
            ],
            "checks": [
                {"label": "预算充足", "result": "pass", "note": "余额覆盖申请金额"},
                {"label": "已取得多家报价", "result": "pass", "note": "2 家供应商报价"},
                {"label": "单价合理性", "result": "warn", "note": "建议与上月采购价再比对"},
                {"label": "供应商准入", "result": "pass", "note": "在合格供应商名录内"},
            ],
            "summary": "预算充足、报价齐全，建议完成比价后进入审批。",
        },
        "onboard": lambda: {
            "title": "入职办理 · 材料核验",
            "materials": [
                {"name": "入职申请表.pdf", "kind": "申请表", "status": "已识别", "ok": True},
                {"name": "身份证.pdf", "kind": "证件", "status": "已核验", "ok": True},
                {"name": "学历学位证书.pdf", "kind": "学历", "status": "已核验", "ok": True},
                {"name": "体检报告.pdf", "kind": "体检", "status": "已核验", "ok": True},
                {"name": "离职证明.pdf", "kind": "离职证明", "status": "缺失", "ok": False},
            ],
            "fields": [
                {"label": "姓名", "value": applicant},
                {"label": "岗位", "value": "高级工程师"},
                {"label": "部门", "value": inst.department or "—"},
                {"label": "入职日期", "value": "2026-12-09"},
                {"label": "材料进度", "value": "4 / 5"},
            ],
            "checks": [
                {"label": "身份与学历材料", "result": "pass", "note": "身份证与学历证书齐全"},
                {"label": "体检报告", "result": "pass", "note": "在有效期内"},
                {"label": "离职证明", "result": "fail", "note": "尚未提供，需入职前补齐"},
            ],
            "summary": "材料 4/5 已齐，缺离职证明，需补齐后再完成入职。",
        },
        "leave": lambda: {
            "title": "请假申请 · 单据预审",
            "materials": [
                {"name": "请假申请表.pdf", "kind": "申请表", "status": "已识别", "ok": True},
                {"name": "工作交接单.pdf", "kind": "交接单", "status": "已识别", "ok": True},
            ],
            "fields": [
                {"label": "申请人", "value": inst.initiator},
                {"label": "部门", "value": inst.department or "—"},
                {"label": "请假类型", "value": "年假"},
                {"label": "请假天数", "value": "3 天"},
                {"label": "起止时间", "value": "2026-12-15 至 2026-12-17"},
            ],
            "checks": [
                {"label": "年假余额", "result": "pass", "note": "剩余 5 天，可覆盖本次请假"},
                {"label": "工作交接", "result": "pass", "note": "已指定交接人"},
                {"label": "连续请假时长", "result": "pass", "note": "未超过 3 个工作日限制"},
            ],
            "summary": "请假信息与交接安排完整，年假余额充足，可进入主管审批。",
        },
        "offboard": lambda: {
            "title": "离职办理 · 材料核验",
            "materials": [
                {"name": "离职申请表.pdf", "kind": "申请表", "status": "已识别", "ok": True},
                {"name": "工作交接清单.xlsx", "kind": "交接清单", "status": "已识别", "ok": True},
                {"name": "资产归还单.pdf", "kind": "资产", "status": "待确认", "ok": False},
            ],
            "fields": [
                {"label": "申请人", "value": applicant},
                {"label": "部门", "value": inst.department or "—"},
                {"label": "最后工作日", "value": "2026-12-31"},
                {"label": "交接进度", "value": "2 / 3"},
            ],
            "checks": [
                {"label": "离职申请", "result": "pass", "note": "已提交"},
                {"label": "工作交接", "result": "pass", "note": "交接清单已确认"},
                {"label": "资产归还", "result": "warn", "note": "笔记本与门禁卡待归还"},
            ],
            "summary": "离职材料基本齐全，待资产归还后完成账号关闭。",
        },
        "seal": lambda: {
            "title": "用印申请 · 文件预审",
            "materials": [
                {"name": "用印申请单.pdf", "kind": "申请单", "status": "已识别", "ok": True},
                {"name": "待用印合同.pdf", "kind": "用印文件", "status": "已审查", "ok": True},
            ],
            "fields": [
                {"label": "用印类型", "value": "合同专用章"},
                {"label": "文件份数", "value": "2 份"},
                {"label": "申请人", "value": inst.initiator},
                {"label": "用印事由", "value": inst.title or "—"},
            ],
            "checks": [
                {"label": "文件版本", "result": "pass", "note": "与法务确认版一致"},
                {"label": "用印权限", "result": "pass", "note": "在授权范围内"},
                {"label": "法务审查", "result": "warn", "note": "需法务复核后盖章"},
            ],
            "summary": "用印文件与申请信息一致，建议法务复核后盖章。",
        },
    }

    data = (builders.get(code) or builders["reimburse"])()
    data["flow"] = code
    data["amount"] = inst.amount
    data["ai_risk"] = inst.ai_risk or ""

    materials = data.get("materials", [])
    first_ref = materials[0]["name"] if materials else ""

    def _ref_for(label: str) -> str:
        for keyword, needle in (("报价", "报价单"), ("体检", "体检"), ("资产", "资产"), ("交接", "交接")):
            if keyword in label:
                for m in materials:
                    if needle in m["name"]:
                        return m["name"]
        return first_ref

    for c in data.get("checks", []):
        c.setdefault("ref", _ref_for(c.get("label", "")))

    names = [m.get("name") for m in data.get("materials", []) if m.get("name")]
    if db is not None and names:
        doc_ids = {}
        for doc in db.query(Document).filter(Document.name.in_(names), Document.is_deleted == False).all():  # noqa: E712
            doc_ids.setdefault(doc.name, doc.id)
        for m in data.get("materials", []):
            if m.get("name") in doc_ids:
                m["doc_id"] = doc_ids[m["name"]]
    return data


@router.get("/{biz_no}")
def detail(biz_no: str, user: User = Depends(require_perm("workflow:read")), db: Session = Depends(get_db)):
    inst = db.query(WorkflowInstance).filter(WorkflowInstance.biz_no == biz_no).first()
    if not inst:
        raise HTTPException(status_code=404, detail="流程不存在")
    wf = db.get(Workflow, inst.workflow_id)
    tasks = db.query(WorkflowTask).filter(WorkflowTask.instance_id == inst.id).order_by(WorkflowTask.id).all()
    ev = _precheck(inst, wf, db)
    return {
        **workflow_json(inst, db),
        "workflow": wf.name if wf else "",
        "ai_risk": inst.ai_risk,
        "precheck": ev,
        "node_logs": node_logs.timeline(db, inst, ev, tasks),
        "form_data": inst.form_data,
        "engine": (inst.form_data or {}).get("_engine", "task"),
        "trace": flow.trace(biz_no) if _uses_graph(inst) else [],
        "tasks": [
            {
                "id": t.id,
                "node": t.node_name,
                "assignee": t.assignee,
                "role": t.assignee_role,
                "status": t.status,
                "suggestion": t.ai_suggestion,
                "comment": t.comment,
                "time": fmt_time(t.acted_at or t.created_at),
            }
            for t in tasks
        ],
    }


@router.get("/{biz_no}/nodes")
def workflow_nodes(biz_no: str, user: User = Depends(require_perm("workflow:read")), db: Session = Depends(get_db)):
    inst = db.query(WorkflowInstance).filter(WorkflowInstance.biz_no == biz_no).first()
    if not inst:
        raise HTTPException(status_code=404, detail="流程不存在")
    wf = db.get(Workflow, inst.workflow_id)
    tasks = db.query(WorkflowTask).filter(WorkflowTask.instance_id == inst.id).order_by(WorkflowTask.id).all()
    ev = _precheck(inst, wf, db)
    return {"items": node_logs.timeline(db, inst, ev, tasks)}


@router.get("/{biz_no}/nodes/{node_key}")
def workflow_node_detail(biz_no: str, node_key: str, user: User = Depends(require_perm("workflow:read")), db: Session = Depends(get_db)):
    inst = db.query(WorkflowInstance).filter(WorkflowInstance.biz_no == biz_no).first()
    if not inst:
        raise HTTPException(status_code=404, detail="流程不存在")
    wf = db.get(Workflow, inst.workflow_id)
    tasks = db.query(WorkflowTask).filter(WorkflowTask.instance_id == inst.id).order_by(WorkflowTask.id).all()
    ev = _precheck(inst, wf, db)
    for item in node_logs.timeline(db, inst, ev, tasks):
        if item.get("node_key") == node_key or item.get("id") == node_key:
            return item
    raise HTTPException(status_code=404, detail="节点不存在")


def _advance(inst: WorkflowInstance, db: Session):
    pending = (
        db.query(WorkflowTask)
        .filter(WorkflowTask.instance_id == inst.id, WorkflowTask.status == "pending")
        .order_by(WorkflowTask.id)
        .first()
    )
    if pending:
        inst.current_node = pending.node_name
        inst.status = "running"
        return
    form = dict(inst.form_data or {})
    chain = form.get("_chain") or []
    index = int(form.get("_node_index", 0))
    if chain and index + 1 < len(chain):
        nxt = chain[index + 1]
        form["_node_index"] = index + 1
        inst.form_data = form
        db.add(
            WorkflowTask(
                instance_id=inst.id,
                node_key=nxt[0],
                node_name=nxt[1],
                assignee=nxt[2],
                assignee_id=_assignee_id(db, nxt[2]),
                assignee_role=nxt[3],
                status="pending",
                ai_suggestion=nxt[4],
            )
        )
        db.flush()
        inst.current_node = nxt[1]
        inst.status = "running"
        return
    inst.status = "approved"
    inst.current_node = "已完成"
    inst.finished_at = datetime.utcnow()


@router.post("/{biz_no}/approve")
def approve(biz_no: str, body: ActionBody, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    idem = request.headers.get("Idempotency-Key", "")
    endpoint = f"workflows:{biz_no}:approve"
    cached = get_cached(db, idem, user.id, endpoint)
    if cached:
        return cached
    inst = db.query(WorkflowInstance).filter(WorkflowInstance.biz_no == biz_no).first()
    if not inst:
        raise HTTPException(status_code=404, detail="流程不存在")
    task = _current_task(inst, db)
    if not task:
        raise HTTPException(status_code=409, detail="当前没有待处理节点")
    _ensure_can_act(user, task)
    task.status = "approved"
    task.comment = body.comment or "同意"
    task.acted_at = datetime.utcnow()
    node_logs.append(db, inst, task.node_key, task.node_name, user.name, "同意", "approve", task.comment, {"suggestion": task.ai_suggestion or ""})
    db.flush()
    if _uses_graph(inst):
        state = flow.resume(biz_no, "approve", task.comment, user.name)
        flow.sync_instance(db, inst, state)
    else:
        _advance(inst, db)
    db.commit()
    if inst.status == "approved":
        notify_by_name(db, inst.initiator, "workflow", "流程已通过", f"「{inst.title}」已审批通过并归档。", f"workflows.html?id={biz_no}")
    else:
        next_task = _current_task(inst, db)
        if next_task:
            notify_by_name(
                db, next_task.assignee, "workflow", "新的审批待办",
                f"「{inst.title}」已流转至「{next_task.node_name}」，请及时处理。",
                f"workflows.html?id={biz_no}",
            )
    audit(db, user, "审批同意", "流程", biz_no, {"comment": body.comment}, ip=client_ip(request), trace_id=trace_id(request))
    result = workflow_json(inst, db)
    store(db, idem, user.id, endpoint, result)
    return result


@router.post("/{biz_no}/reject")
def reject(biz_no: str, body: ActionBody, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    inst = db.query(WorkflowInstance).filter(WorkflowInstance.biz_no == biz_no).first()
    if not inst:
        raise HTTPException(status_code=404, detail="流程不存在")
    task = _current_task(inst, db)
    if not task:
        raise HTTPException(status_code=409, detail="当前没有待处理节点")
    _ensure_can_act(user, task)
    if not body.comment:
        raise HTTPException(status_code=400, detail="驳回必须填写原因")
    task.status = "rejected"
    task.comment = body.comment
    task.acted_at = datetime.utcnow()
    node_logs.append(db, inst, task.node_key, task.node_name, user.name, "驳回", "reject", body.comment, {"suggestion": task.ai_suggestion or ""})
    if _uses_graph(inst):
        state = flow.resume(biz_no, "reject", body.comment, user.name)
        flow.sync_instance(db, inst, state)
    else:
        inst.status = "rejected"
        inst.current_node = "已驳回"
        inst.finished_at = datetime.utcnow()
    db.commit()
    notify_by_name(db, inst.initiator, "workflow", "流程被驳回", f"「{inst.title}」被驳回：{body.comment}", f"workflows.html?id={biz_no}")
    audit(db, user, "审批驳回", "流程", biz_no, {"comment": body.comment}, ip=client_ip(request), risk="attention", trace_id=trace_id(request))
    return workflow_json(inst, db)


@router.post("/{biz_no}/transfer")
def transfer(biz_no: str, body: TransferBody, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    inst = db.query(WorkflowInstance).filter(WorkflowInstance.biz_no == biz_no).first()
    if not inst:
        raise HTTPException(status_code=404, detail="流程不存在")
    task = (
        db.query(WorkflowTask)
        .filter(WorkflowTask.instance_id == inst.id, WorkflowTask.status == "pending")
        .order_by(WorkflowTask.id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=409, detail="当前没有待处理节点")
    _ensure_can_act(user, task)
    task.status = "transferred"
    task.comment = f"转交给 {body.assignee}。" + body.comment
    task.acted_at = datetime.utcnow()
    node_logs.append(db, inst, task.node_key, task.node_name, user.name, "转交", "transfer", task.comment, {"to": body.assignee, "suggestion": task.ai_suggestion or ""})
    db.add(
        WorkflowTask(
            instance_id=inst.id,
            node_key=task.node_key,
            node_name=task.node_name,
            assignee=body.assignee,
            assignee_id=_assignee_id(db, body.assignee),
            assignee_role=task.assignee_role,
            status="pending",
            ai_suggestion=task.ai_suggestion,
        )
    )
    db.commit()
    notify_by_name(
        db, body.assignee, "workflow", "流程已转交给你",
        f"「{inst.title}」已转交，请继续处理。{body.comment}",
        f"workflows.html?id={biz_no}",
    )
    audit(db, user, "转交流程", "流程", biz_no, {"to": body.assignee}, ip=client_ip(request), trace_id=trace_id(request))
    return workflow_json(inst, db)


@router.post("/{biz_no}/withdraw")
def withdraw(biz_no: str, body: WithdrawBody, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """发起人撤回自己发起的流程：完成前任意时点可用，待办作废、已审批记录保留。"""
    inst = db.query(WorkflowInstance).filter(WorkflowInstance.biz_no == biz_no).first()
    if not inst:
        raise HTTPException(status_code=404, detail="流程不存在")
    if inst.status != "running":
        raise HTTPException(status_code=409, detail="当前流程状态不可撤回")
    allowed = (inst.initiator_id is not None and user.id == inst.initiator_id) or (
        inst.initiator_id is None and user.name == inst.initiator
    )
    if not allowed:
        raise HTTPException(status_code=403, detail="只有发起人可以撤回该流程")

    prev_node = inst.current_node
    now = datetime.utcnow()
    inst.status = "withdrawn"
    inst.current_node = "已撤回"
    inst.finished_at = now
    pending = (
        db.query(WorkflowTask)
        .filter(WorkflowTask.instance_id == inst.id, WorkflowTask.status == "pending")
        .all()
    )
    for t in pending:
        t.status = "cancelled"
        t.comment = (t.comment or "") + "（发起人撤回）"
        t.acted_at = now
    node_logs.append(
        db, inst, "withdraw", "撤回", user.name, "撤回", "withdraw",
        body.comment or "发起人撤回流程", {"from_node": prev_node},
    )
    db.commit()
    for t in pending:
        notify_by_name(
            db, t.assignee, "workflow", "流程已撤回",
            f"「{inst.title}」已被发起人 {user.name} 撤回，无需继续处理。",
            f"workflows.html?id={biz_no}",
        )
    audit(
        db, user, "撤回流程", "流程", biz_no,
        {"comment": body.comment, "from": prev_node}, ip=client_ip(request), risk="attention", trace_id=trace_id(request),
    )
    return workflow_json(inst, db)


@router.post("")
def create_workflow(body: CreateBody, request: Request, user: User = Depends(require_perm("workflow:read")), db: Session = Depends(get_db)):
    idem = request.headers.get("Idempotency-Key", "")
    endpoint = "workflows:create"
    cached = get_cached(db, idem, user.id, endpoint)
    if cached:
        return cached
    wf = db.query(Workflow).filter(Workflow.code == body.workflow_code).first()
    if not wf:
        raise HTTPException(status_code=404, detail="流程定义不存在")
    count = db.query(WorkflowInstance).count() + 1
    biz = f"FM-2026-{count:04d}"
    inst = WorkflowInstance(
        workflow_id=wf.id,
        biz_no=biz,
        title=body.title,
        initiator=user.name,
        initiator_id=user.id,
        department=user.department,
        amount=body.amount or None,
        form_data=body.form_data,
        current_node="部门主管",
        status="running",
        risk_level="normal",
    )
    db.add(inst)
    db.flush()

    if wf.code == "reimburse":
        # 真实 LangGraph：执行 AI 预审，停在部门主管节点前等待人工审批
        state = flow.start(biz, body.title, body.amount, user.name, user.department)
        flow.sync_instance(db, inst, state)
    else:
        chain = CHAIN_MAP.get(wf.code)
        if chain:
            inst.form_data = {**(body.form_data or {}), "_chain": chain, "_node_index": 0}
            first = chain[0]
            inst.current_node = first[1]
            db.add(
                WorkflowTask(
                    instance_id=inst.id,
                    node_key=first[0],
                    node_name=first[1],
                    assignee=first[2],
                    assignee_id=_assignee_id(db, first[2]),
                    assignee_role=first[3],
                    status="pending",
                    ai_suggestion=first[4],
                )
            )
        else:
            db.add(
                WorkflowTask(
                    instance_id=inst.id,
                    node_key="manager",
                    node_name="部门主管",
                    assignee="陈默",
                    assignee_id=_assignee_id(db, "陈默"),
                    assignee_role="manager",
                    status="pending",
                    ai_suggestion="AI 已完成单据预审，等待主管确认。",
                )
            )
    db.commit()
    notify_by_name(
        db, "陈默", "workflow", "新的审批待办",
        f"{user.name} 发起了「{body.title}」，请及时处理。",
        f"workflows.html?id={biz}",
    )
    audit(db, user, "发起流程", "流程", biz, {"type": wf.name, "engine": (inst.form_data or {}).get("_engine", "task")}, ip=client_ip(request), trace_id=trace_id(request))
    result = workflow_json(inst, db)
    store(db, idem, user.id, endpoint, result)
    return result
