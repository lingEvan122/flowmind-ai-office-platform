from datetime import datetime, timedelta

from sqlalchemy import text
from sqlalchemy.orm import Session

from .database import Base, SessionLocal, engine
from .config import settings
from .models import (
    AgentTool,
    AuditLog,
    Chunk,
    Department,
    Document,
    EvalRun,
    KnowledgeBase,
    McpConnector,
    ModelConfig,
    PromptConfig,
    Report,
    RolePermission,
    SystemSetting,
    Tenant,
    User,
    Workflow,
    WorkflowInstance,
    WorkflowTask,
)
from .security import ROLE_PERMISSIONS, _audit_hash, hash_password
from .services.crypto import set_user_email
from .services.embeddings import embed_texts
import json


def _sqlite_add_column(db: Session, table: str, column: str, ddl: str):
    cols = [row[1] for row in db.execute(text(f"PRAGMA table_info({table})")).fetchall()]
    if column not in cols:
        db.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
        db.commit()


def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # SQLite 轻量迁移：先补列，再查询 ORM（避免旧表缺列导致启动失败）
        if engine.url.get_backend_name() == "sqlite":
            _sqlite_add_column(db, "document_chunks", "embedding", "TEXT")
            _sqlite_add_column(db, "users", "avatar", "TEXT DEFAULT ''")
            _sqlite_add_column(db, "users", "token_version", "INTEGER DEFAULT 0")
            _sqlite_add_column(db, "users", "deletion_requested_at", "DATETIME")
            _sqlite_add_column(db, "user_preferences", "notify_email", "INTEGER DEFAULT 1")
            _sqlite_add_column(db, "user_preferences", "notify_inapp", "INTEGER DEFAULT 1")
            _sqlite_add_column(db, "user_preferences", "notify_ai_task", "INTEGER DEFAULT 1")
            _sqlite_add_column(db, "user_preferences", "language", "VARCHAR(16) DEFAULT 'zh-CN'")
            _sqlite_add_column(db, "user_preferences", "timezone", "VARCHAR(64) DEFAULT 'Asia/Shanghai'")
            _sqlite_add_column(db, "user_preferences", "date_format", "VARCHAR(16) DEFAULT '24h'")
            _sqlite_add_column(db, "notifications", "is_read", "INTEGER DEFAULT 0")
            _sqlite_add_column(db, "users", "email_enc", "TEXT DEFAULT ''")
            _sqlite_add_column(db, "users", "mfa_secret", "VARCHAR(64) DEFAULT ''")
            _sqlite_add_column(db, "users", "mfa_enabled", "INTEGER DEFAULT 0")
            _sqlite_add_column(db, "conversations", "tenant_id", "INTEGER DEFAULT 1")
            _sqlite_add_column(db, "messages", "tenant_id", "INTEGER DEFAULT 1")
            _sqlite_add_column(db, "notifications", "tenant_id", "INTEGER DEFAULT 1")
            _sqlite_add_column(db, "jobs", "tenant_id", "INTEGER DEFAULT 1")
            _sqlite_add_column(db, "idempotency_keys", "tenant_id", "INTEGER DEFAULT 1")
            _sqlite_add_column(db, "workflow_tasks", "tenant_id", "INTEGER DEFAULT 1")
            _sqlite_add_column(db, "workflow_tasks", "assignee_id", "INTEGER")
            _sqlite_add_column(db, "workflow_instances", "initiator_id", "INTEGER")
            _sqlite_add_column(db, "eval_runs", "tenant_id", "INTEGER DEFAULT 1")
            _sqlite_add_column(db, "eval_runs", "judge_score", "FLOAT")
            _sqlite_add_column(db, "user_sessions", "tenant_id", "INTEGER DEFAULT 1")
            _sqlite_add_column(db, "audit_logs", "prev_hash", "VARCHAR(64) DEFAULT ''")
            _sqlite_add_column(db, "audit_logs", "hash", "VARCHAR(64) DEFAULT ''")
        if db.query(Tenant).count() == 0:
            db.add(Tenant(id=1, code="chenyu", name="晨宇科技集团", plan="enterprise"))
            db.commit()
        demo = (not settings.IS_PRODUCTION) or settings.SEED_DEMO
        if demo and db.query(User).count() == 0:
            seed(db)
        if demo:
            ensure_users(db)
            from .material_library import seed_material_library
            seed_material_library(db)
        backfill_config(db)
        backfill_workflows(db)
        backfill_security(db)
        backfill_task_assignee_ids(db)
        backfill_instance_initiator_ids(db)
        backfill_embeddings(db)
    finally:
        db.close()


def backfill_config(db: Session):
    """老库补默认角色权限与系统设置。"""
    if db.query(RolePermission).count() == 0:
        for role, perms in ROLE_PERMISSIONS.items():
            db.add(RolePermission(role=role, permissions=sorted(perms)))
    existing = {s.key for s in db.query(SystemSetting).all()}
    defaults = [
        ("org.name", "晨宇科技集团", "string", "企业名称"),
        ("org.short", "晨宇科技", "string", "企业简称"),
        ("org.domain", "chenyu-tech.com", "string", "企业域名"),
        ("brand.theme", "ocean", "string", "默认主题"),
        ("brand.accent", "auto", "string", "默认强调色"),
        ("brand.allow_user_theme", "1", "bool", "允许员工自定义外观"),
        ("security.password_min_length", "8", "number", "密码最小长度"),
        ("security.login_max_attempts", "5", "number", "登录失败锁定次数"),
        ("security.session_timeout_minutes", "720", "number", "会话超时"),
        ("security.mfa_enabled", "0", "bool", "强制双因子认证"),
        ("notice.channels", '["email","inbox","feishu"]', "json", "通知渠道"),
        ("notice.events", '["approval","timeout","ai_task","security"]', "json", "订阅事件"),
    ]
    for key, value, vtype, desc in defaults:
        if key not in existing:
            db.add(SystemSetting(key=key, value=value, value_type=vtype, description=desc))
    db.commit()


def backfill_workflows(db: Session):
    """老库补齐新增审批模板。"""
    defaults = [
        ("leave", "请假申请", "人力资源", "年假/事假/病假申请与工作交接"),
        ("offboard", "离职办理", "人力资源", "离职交接、资产回收与账号关闭"),
        ("seal", "用印申请", "行政", "合同/证明文件用印与法务审查"),
    ]
    existing = {w.code for w in db.query(Workflow).all()}
    next_id = (db.query(Workflow).order_by(Workflow.id.desc()).first().id if existing else 0) + 1
    changed = False
    for code, name, category, desc in defaults:
        if code not in existing:
            db.add(Workflow(id=next_id, code=code, name=name, category=category, description=desc))
            next_id += 1
            changed = True
    if changed:
        db.commit()


def backfill_security(db: Session):
    """老库补 PII 加密与审计哈希链（只补空值，不修复被篡改的记录）。"""
    changed = False
    for user in db.query(User).all():
        if not user.email_enc and user.email:
            set_user_email(user, user.email)
            changed = True
    if changed:
        db.commit()
    prev_by_tenant = {}
    for log in db.query(AuditLog).order_by(AuditLog.id).all():
        prev = prev_by_tenant.get(log.tenant_id or 1, "")
        if not log.hash:
            log.prev_hash = prev
            log.hash = _audit_hash(log, prev)
            changed = True
        prev_by_tenant[log.tenant_id or 1] = log.hash or prev
    if changed:
        db.commit()


def backfill_embeddings(db: Session):
    """为没有向量的切片补 bge-m3 embedding；服务不可用时静默回退关键词检索。"""
    chunks = db.query(Chunk).filter((Chunk.embedding == None) | (Chunk.embedding == "")).all()  # noqa: E711
    if not chunks:
        return
    for i in range(0, len(chunks), 16):
        batch = chunks[i : i + 16]
        vectors = embed_texts([c.content for c in batch])
        if not vectors:
            return
        for chunk, vec in zip(batch, vectors):
            chunk.embedding = json.dumps(vec)
        db.commit()


SEED_USERS = [
    ("linxiao", "林晓", "employee", "人力资源部", "招聘专员", 1),
    ("chenmo", "陈默", "manager", "人力资源部", "人力资源部主管", 2),
    ("zhouyuan", "周远", "admin", "信息技术部", "平台管理员", 4),
    ("wanglu", "王璐", "manager", "财务部", "财务主管", 3),
    ("yuqing", "于晴", "employee", "财务部", "财务专员", 3),
    ("hejing", "何静", "employee", "财务部", "会计", 3),
    ("sunqian", "孙倩", "employee", "采购部", "采购专员", 5),
    ("majun", "马骏", "manager", "采购部", "采购经理", 5),
    ("zhaomin", "赵敏", "employee", "行政部", "行政专员", 4),
    ("zhengnan", "郑楠", "manager", "法务部", "法务主管", 2),
    ("liubo", "刘博", "employee", "研发中心", "高级工程师", 5),
    ("guhao", "顾浩", "employee", "研发中心", "研发工程师", 5),
    ("luoyi", "罗艺", "employee", "运营管理部", "运营专员", 4),
    ("tangxin", "唐昕", "employee", "销售部", "销售代表", 2),
]


def ensure_users(db: Session):
    existing = {u.account for u in db.query(User).all()}
    now = datetime.utcnow()
    added = False
    for account, name, role, dept, title, tone in SEED_USERS:
        if account in existing:
            continue
        u = User(
            account=account,
            password_hash=hash_password("123456"),
            name=name,
            role=role,
            department=dept,
            title=title,
            tone=tone,
            last_login_at=now - timedelta(hours=1),
        )
        set_user_email(u, f"{account}@chenyu-tech.com")
        db.add(u)
        added = True
    if added:
        db.commit()


def backfill_task_assignee_ids(db: Session):
    """把历史任务的 assignee 名称解析为 assignee_id，防止改名冒名审批。"""
    users = {u.name: u.id for u in db.query(User).all() if u.name}
    changed = False
    for t in db.query(WorkflowTask).filter(WorkflowTask.assignee_id == None).all():  # noqa: E711
        uid = users.get(t.assignee)
        if uid:
            t.assignee_id = uid
            changed = True
    if changed:
        db.commit()


def backfill_instance_initiator_ids(db: Session):
    """把历史流程实例的发起人名称解析为 initiator_id，防止改名冒名撤回。"""
    users = {u.name: u.id for u in db.query(User).all() if u.name}
    changed = False
    for inst in db.query(WorkflowInstance).filter(WorkflowInstance.initiator_id == None).all():  # noqa: E711
        uid = users.get(inst.initiator)
        if uid:
            inst.initiator_id = uid
            changed = True
    if changed:
        db.commit()


def seed(db: Session):
    now = datetime.utcnow()

    for account, name, role, dept, title, tone in SEED_USERS:
        u = User(
            account=account,
            password_hash=hash_password("123456"),
            name=name,
            role=role,
            department=dept,
            title=title,
            tone=tone,
            last_login_at=now - timedelta(hours=1),
        )
        set_user_email(u, f"{account}@chenyu-tech.com")
        db.add(u)

    depts = [
        (1, None, "晨宇科技集团", 1286, 0),
        (2, 1, "集团管理层", 8, 1),
        (3, 1, "人力资源部", 26, 2),
        (4, 1, "财务部", 42, 3),
        (5, 1, "行政部", 35, 4),
        (6, 1, "采购部", 28, 5),
        (7, 1, "法务部", 14, 6),
        (8, 1, "研发中心", 486, 7),
        (9, 1, "运营管理部", 168, 8),
        (10, 1, "销售部", 312, 9),
    ]
    for i, parent, name, headcount, order in depts:
        db.add(Department(id=i, parent_id=parent, name=name, headcount=headcount, sort_order=order))

    kbs = [
        (1, "人力资源知识库", "制度、招聘、入离职、薪酬绩效", "department", 186, 2840, "brand", "users"),
        (2, "财务制度与报销库", "报销标准、预算、税务与发票", "department", 92, 1420, "success", "bar-chart"),
        (3, "法务合同模板库", "合同模板、风险条款与法务意见", "private", 48, 860, "warning", "shield-check"),
        (4, "全员公告与制度库", "公司公告、员工手册与行政制度", "public", 64, 980, "violet", "book-open"),
    ]
    for i, name, desc, vis, docs, chunks, tone, icon in kbs:
        db.add(KnowledgeBase(id=i, name=name, description=desc, visibility=vis, doc_count=docs, chunk_count=chunks, tone=tone, icon=icon))

    documents = [
        (1, 1, "2025 薪酬福利管理制度.pdf", "pdf", 3355443, 42, "parsed", 100, 186, "人力资源部", "12-06 14:22"),
        (2, 1, "员工入职指引 V3.docx", "word", 880640, 18, "parsed", 100, 64, "人力资源部", "12-05 10:10"),
        (3, 1, "组织架构与岗位说明.xlsx", "excel", 1468006, 6, "parsed", 100, 92, "人力资源部", "12-03 09:35"),
        (4, 2, "差旅费用报销标准.pdf", "pdf", 1153434, 12, "parsing", 86, 41, "财务部", "今天 10:18"),
        (5, 3, "劳动合同模板（2026 版）.docx", "word", 430080, 9, "parsed", 100, 28, "法务部", "11-28 16:40"),
        (6, 1, "2026 校园招聘执行方案.pdf", "pdf", 2726298, 24, "pending", 0, 0, "人力资源部", "今天 09:52"),
    ]
    for i, kb, name, ftype, size, pages, status, progress, chunks, owner, updated in documents:
        db.add(
            Document(
                id=i, kb_id=kb, name=name, file_type=ftype, file_size=size, pages=pages,
                status=status, progress=progress, chunk_count=chunks, owner=owner,
                storage_key=f"seed/doc-{i}", uploaded_by=1
            )
        )

    chunks = [
        (1, 1, 1, 1, "员工累计工作满 1 年不满 10 年的，年休假 5 天；满 10 年不满 20 年的，年休假 10 天；满 20 年的，年休假 15 天。年休假原则上当年使用，未使用部分经审批可顺延至次年 3 月 31 日。"),
        (2, 1, 2, 3, "调休申请需提前 3 个工作日提交，经直属主管与人力资源部双重确认后生效。调休以半天为最小单位，单次连续调休不超过 3 个工作日。"),
        (3, 2, 1, 4, "入职材料包括身份证、学历学位证书、离职证明、银行卡与体检报告。材料齐全后由人力资源部发起入职流程，并通过企业微信开通账号。"),
        (4, 3, 1, 1, "10 月至 12 月人力成本分别为 286.4 万元、301.2 万元、预计 312.8 万元，环比增长 3.8%。研发中心扩编与年终奖计提是主要增长因素。"),
        (5, 4, 1, 1, "员工出差住宿标准：一线城市不超过 600 元/晚，二线城市不超过 450 元/晚。市内交通与餐饮按实际发生报销，需提供合规发票。"),
        (6, 5, 1, 7, "试用期工资不低于本单位相同岗位最低档工资的 80%，且不低于当地最低工资标准。合同自动续约需提前 30 天书面通知，否则视为不续约。"),
        (7, 3, 2, 2, "研发中心下设平台组、应用组与数据组，新增编制 12 人，于 2025 年 11 月 1 日起生效。"),
    ]
    for i, doc, kb, page, content in chunks:
        db.add(Chunk(id=i, document_id=doc, kb_id=kb, chunk_index=i, page=page, content=content, token_count=len(content)))

    workflows = [
        (1, "reimburse", "费用报销", "财务", "差旅/招待/团建等费用报销，金额分层审批"),
        (2, "contract", "合同审批", "法务", "采购/服务/租赁合同会签，AI 风险条款审查"),
        (3, "purchase", "采购申请", "采购", "设备/物料/服务采购"),
        (4, "onboard", "入职办理", "人力资源", "新员工材料核验与账号开通"),
        (5, "leave", "请假申请", "人力资源", "年假/事假/病假申请与工作交接"),
        (6, "offboard", "离职办理", "人力资源", "离职交接、资产回收与账号关闭"),
        (7, "seal", "用印申请", "行政", "合同/证明文件用印与法务审查"),
    ]
    for i, code, name, category, desc in workflows:
        db.add(Workflow(id=i, code=code, name=name, category=category, description=desc))

    instances = [
        (1, 1, "FX-2026-1207-018", "华东区客户拜访差旅报销", "张一凡", "销售部", 3860, "财务复核", "running", "normal", "发票抬头与税号一致，金额在差旅标准内。", "今天 08:42"),
        (2, 2, "CT-2026-1207-006", "云服务年度采购合同", "孙倩", "采购部", 286000, "法务审查", "running", "high", "识别到 3 处风险：自动续约未约定提前通知、预付款 70% 高于标准、违约赔偿上限缺失。", "今天 09:15"),
        (3, 3, "CG-2026-1207-011", "行政办公设备补充采购", "赵敏", "行政部", 42500, "部门主管", "running", "normal", "预算充足，建议比价后采购。", "今天 09:40"),
        (4, 4, "RZ-2026-1207-003", "王思远 · 研发中心入职", "林晓", "人力资源部", None, "材料核验", "running", "normal", "材料 4/5 已齐，缺离职证明。", "今天 10:05"),
        (5, 1, "FX-2026-1206-032", "团队建设活动费用", "陈默", "人力资源部", 1280, "已完成", "approved", "normal", "", "昨天 17:20"),
        (6, 6, "LZ-2026-1204-002", "李萌 · 运营管理部离职交接", "林晓", "人力资源部", None, "已完成", "archived", "normal", "", "12-04 15:10"),
    ]
    for i, wf, biz, title, init, dept, amount, node, status, risk, ai_risk, t in instances:
        db.add(
            WorkflowInstance(
                id=i, workflow_id=wf, biz_no=biz, title=title, initiator=init, department=dept,
                amount=amount, current_node=node, status=status, risk_level=risk, ai_risk=ai_risk,
                started_at=now - timedelta(hours=i)
            )
        )

    tasks = [
        (1, "ai", "AI 单据预审", "AI 助手", "AI", "approved", "发票与预算校验通过"),
        (1, "manager", "部门主管审批", "陈默", "manager", "approved", "已核对行程"),
        (1, "finance", "财务复核", "王璐", "manager", "pending", "待核对预算科目"),
        (2, "ai", "AI 条款审查", "AI 助手", "AI", "approved", "识别 3 处风险"),
        (2, "legal", "法务审查", "郑楠", "manager", "pending", "建议补充 8.2 条提前通知义务"),
        (3, "manager", "部门主管审批", "陈默", "manager", "pending", "预算内，建议通过"),
        (4, "hr", "材料核验", "林晓", "employee", "pending", "缺离职证明，需人工确认"),
    ]
    for inst, key, node, assignee, role, status, suggestion in tasks:
        db.add(WorkflowTask(instance_id=inst, node_key=str(key), node_name=node, assignee=assignee, assignee_role=role, status=status, ai_suggestion=suggestion))

    reports = [
        ("2026 年 11 月人力资源月报", "monthly", "completed", "本月人力成本 301.2 万元，环比上升 5.2%，研发中心扩编为主要驱动。", "已完成"),
        ("第 49 周人力资源部周报", "weekly", "draft", "本周完成校招终面 12 人、发放 offer 4 份，入职办理 3 人。", "草稿"),
        ("11 月经营分析会 · 会议纪要", "minutes", "archived", "会议确认 Q4 人力成本控制在 900 万元以内。", "已归档"),
        ("Q4 人力成本预测报告", "analysis", "completed", "预测 Q4 人力成本 900.4 万元，同比上升 8.6%。", "已完成"),
    ]
    for title, rtype, status, summary, _ in reports:
        db.add(Report(title=title, report_type=rtype, status=status, summary=summary, content=summary, created_by="AI + 林晓", pages=8))

    evals = [
        ("RAG 混合检索 + 重排 v2.4.1", "HR 制度问答集 v3", 86.2, 0.81, 4.2, 0.012, "1.8s", "completed"),
        ("Agent 工具编排 v1.9.2", "流程工具调用集", 92.4, 0.88, 1.6, 0.021, "2.4s", "completed"),
        ("合同条款抽取 v1.2.0", "合同条款抽取集", 88.6, 0.84, 3.1, 0.018, "2.1s", "completed"),
    ]
    for name, ds, acc, rec, hall, cost, lat, status in evals:
        db.add(EvalRun(name=name, dataset=ds, accuracy=acc, recall=rec, hallucination=hall, cost=cost, latency=lat, status=status))

    models = [
        ("deepseek-flash", "DeepSeek 官方接口", "主模型", "启用", "1.8s", "¥0.012 / 千 token", "42", 62),
        ("qwen2.5:7b", "本地 Ollama", "备用模型", "启用", "9.3s", "本地免费", "8", 24),
        ("bge-m3", "本地 Ollama", "向量模型", "启用", "120ms", "本地免费", "180", 14),
    ]
    # 按 name upsert，保证改名后旧演示数据（如 FlowMind-Pro）被清理而不是残留
    canonical = {m[0] for m in models}
    for row in db.query(ModelConfig).filter(ModelConfig.name.notin_(canonical)).all():
        db.delete(row)
    for name, provider, typ, status, lat, cost, qps, share in models:
        row = db.query(ModelConfig).filter(ModelConfig.name == name).first()
        if row:
            row.provider, row.type, row.status, row.latency, row.cost, row.qps, row.share = provider, typ, status, lat, cost, qps, share
        else:
            db.add(ModelConfig(name=name, provider=provider, type=typ, status=status, latency=lat, cost=cost, qps=qps, share=share))

    prompts = [
        ("hr-copilot", "人力资源问答主提示词", "v2.4.1", "已发布", "林晓"),
        ("report-writer", "周报 / 月报生成提示词", "v1.8.0", "已发布", "陈默"),
        ("contract-review", "合同风险条款审查提示词", "v1.2.3", "灰度中", "郑楠"),
        ("meeting-minutes", "会议纪要结构化提示词", "v1.4.2", "草稿", "林晓"),
    ]
    for name, desc, ver, status, owner in prompts:
        db.add(PromptConfig(name=name, description=desc, version=ver, status=status, owner=owner, content="你是晨宇科技集团的企业助手，仅依据检索到的资料回答，并给出引用。"))

    mcps = [
        ("飞书人事", "组织架构 / 假期余额 / 花名册", "已连接", "86 ms", 12, "users", "success"),
        ("企业微信", "消息通知 / 审批同步", "已连接", "98 ms", 8, "message-circle", "success"),
        ("用友 U8", "财务凭证 / 费用单据", "已连接", "142 ms", 16, "database", "success"),
        ("SAP S/4HANA", "供应链与主数据", "未连接", "—", 0, "server", "neutral"),
        ("钉钉", "考勤与待办同步", "未连接", "—", 0, "zap", "neutral"),
    ]
    for name, desc, status, lat, tools, icon, tone in mcps:
        db.add(McpConnector(name=name, description=desc, status=status, latency=lat, tools=tools, icon=icon, tone=tone))

    agent_tools = [
        ("hr.get_leave_balance", "查询员工年假 / 调休余额", 128, 98.4),
        ("finance.query_expense", "查询报销单与付款状态", 86, 97.1),
        ("kb.search", "企业知识库混合检索", 642, 99.2),
        ("workflow.create_instance", "发起审批 / 流程实例", 54, 96.3),
        ("excel.write_report", "生成并写入 Excel 报表", 39, 94.8),
        ("mcp.feishu.send_message", "通过飞书发送通知", 72, 99.6),
    ]
    for name, desc, calls, success in agent_tools:
        db.add(AgentTool(name=name, description=desc, calls=calls, success=success, schema_json={"type": "object", "properties": {}}))

    audits = [
        ("周远", "admin", "修改 MCP 连接器配置", "用友 U8 · v2.4.1", "10.20.8.12", "success", "normal", "今天 10:30:12"),
        ("林晓", "employee", "上传知识库文档", "差旅费用报销标准.pdf", "10.20.31.86", "success", "normal", "今天 10:18:05"),
        ("林晓", "employee", "登录控制台", "Web 控制台", "10.20.31.86", "success", "normal", "今天 10:12:44"),
        ("刘博", "employee", "申请敏感权限", "生产数据库只读权限", "10.20.44.19", "pending", "high", "今天 09:52:10"),
        ("王璐", "manager", "导出财务数据", "11 月人力成本台账", "10.20.12.30", "success", "attention", "今天 08:58:41"),
        ("未知账号", "", "登录失败", "Web 控制台", "203.0.113.42", "failed", "high", "今天 08:47:19"),
    ]
    for name, role, action, obj, ip, result, risk, t in audits:
        db.add(AuditLog(user_name=name, user_role=role, action=action, object_type="resource", object_id=obj, ip=ip, result=result, risk=risk, trace_id="tr_seed"))

    for role, perms in ROLE_PERMISSIONS.items():
        db.add(RolePermission(role=role, permissions=sorted(perms)))

    settings_seed = [
        ("org.name", "晨宇科技集团", "string", "企业名称"),
        ("org.short", "晨宇科技", "string", "企业简称"),
        ("org.domain", "chenyu-tech.com", "string", "企业域名"),
        ("brand.theme", "ocean", "string", "默认主题"),
        ("brand.accent", "auto", "string", "默认强调色"),
        ("brand.allow_user_theme", "1", "bool", "允许员工自定义外观"),
        ("security.password_min_length", "8", "number", "密码最小长度"),
        ("security.login_max_attempts", "5", "number", "登录失败锁定次数"),
        ("security.session_timeout_minutes", "720", "number", "会话超时"),
        ("security.mfa_enabled", "0", "bool", "强制双因子认证"),
        ("notice.channels", '["email","inbox","feishu"]', "json", "通知渠道"),
        ("notice.events", '["approval","timeout","ai_task","security"]', "json", "订阅事件"),
    ]
    for key, value, vtype, desc in settings_seed:
        db.add(SystemSetting(key=key, value=value, value_type=vtype, description=desc))

    db.commit()
