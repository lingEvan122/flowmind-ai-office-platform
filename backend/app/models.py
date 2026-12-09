from datetime import datetime

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    Integer,
    JSON,
    String,
    Text,
)

from .database import Base


class Tenant(Base):
    """租户：业务数据按 tenant_id 隔离；平台级配置（模型/Prompt/MCP）保持全局。"""

    __tablename__ = "tenants"

    id = Column(Integer, primary_key=True)
    code = Column(String(32), unique=True, nullable=False, index=True)
    name = Column(String(128), nullable=False)
    plan = Column(String(32), default="enterprise")
    status = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.utcnow)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    account = Column(String(64), unique=True, nullable=False, index=True)
    email = Column(String(128), default="")
    email_enc = Column(Text, default="")
    password_hash = Column(String(255), nullable=False)
    name = Column(String(64), nullable=False)
    role = Column(String(32), default="employee", index=True)
    department = Column(String(64), default="")
    title = Column(String(64), default="")
    tone = Column(Integer, default=1)
    avatar = Column(Text, default="")
    status = Column(Integer, default=1)
    mfa_secret = Column(String(64), default="")
    mfa_enabled = Column(Integer, default=0)
    failed_attempts = Column(Integer, default=0)
    locked_until = Column(DateTime, nullable=True)
    last_login_at = Column(DateTime, nullable=True)
    token_version = Column(Integer, default=0)
    deletion_requested_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Department(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    parent_id = Column(Integer, nullable=True)
    name = Column(String(64), nullable=False)
    headcount = Column(Integer, default=0)
    sort_order = Column(Integer, default=0)


class KnowledgeBase(Base):
    __tablename__ = "knowledge_bases"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    name = Column(String(128), nullable=False)
    description = Column(String(512), default="")
    visibility = Column(String(32), default="department")
    doc_count = Column(Integer, default=0)
    chunk_count = Column(Integer, default=0)
    tone = Column(String(16), default="brand")
    icon = Column(String(32), default="book-open")
    created_at = Column(DateTime, default=datetime.utcnow)


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    kb_id = Column(Integer, index=True)
    name = Column(String(255), nullable=False)
    file_type = Column(String(16), default="txt")
    file_size = Column(Integer, default=0)
    pages = Column(Integer, default=1)
    status = Column(String(16), default="pending", index=True)
    progress = Column(Integer, default=0)
    chunk_count = Column(Integer, default=0)
    storage_key = Column(String(512), default="")
    owner = Column(String(64), default="人力资源部")
    version = Column(Integer, default=1)
    is_deleted = Column(Boolean, default=False, index=True)
    error_message = Column(String(512), default="")
    uploaded_by = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class Chunk(Base):
    __tablename__ = "document_chunks"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1)
    document_id = Column(Integer, index=True)
    kb_id = Column(Integer, index=True)
    chunk_index = Column(Integer, default=0)
    page = Column(Integer, default=1)
    sheet = Column(String(64), default="")
    content = Column(Text, nullable=False)
    token_count = Column(Integer, default=0)
    embedding = Column(Text, default="")


class Workflow(Base):
    __tablename__ = "workflows"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1)
    code = Column(String(64), unique=True, nullable=False)
    name = Column(String(128), nullable=False)
    category = Column(String(64), default="")
    description = Column(String(512), default="")
    version = Column(String(32), default="v1.0.0")
    status = Column(String(16), default="published")
    graph_json = Column(JSON, default=dict)


class WorkflowInstance(Base):
    __tablename__ = "workflow_instances"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1)
    workflow_id = Column(Integer, index=True)
    biz_no = Column(String(64), unique=True, nullable=False)
    title = Column(String(255), nullable=False)
    initiator = Column(String(64), default="")
    initiator_id = Column(Integer, nullable=True)
    department = Column(String(64), default="")
    amount = Column(Float, nullable=True)
    form_data = Column(JSON, default=dict)
    current_node = Column(String(64), default="")
    status = Column(String(24), default="running", index=True)
    risk_level = Column(String(16), default="normal")
    ai_risk = Column(Text, default="")
    started_at = Column(DateTime, default=datetime.utcnow)
    finished_at = Column(DateTime, nullable=True)


class WorkflowTask(Base):
    __tablename__ = "workflow_tasks"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    instance_id = Column(Integer, index=True)
    assignee_id = Column(Integer, nullable=True)
    node_key = Column(String(64), default="")
    node_name = Column(String(128), default="")
    assignee = Column(String(64), default="")
    assignee_role = Column(String(32), default="")
    status = Column(String(16), default="pending", index=True)
    comment = Column(String(1024), default="")
    ai_suggestion = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    acted_at = Column(DateTime, nullable=True)


class WorkflowNodeLog(Base):
    __tablename__ = "workflow_node_logs"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    instance_id = Column(Integer, index=True)
    node_key = Column(String(64), default="")
    node_name = Column(String(128), default="")
    actor = Column(String(64), default="")
    action = Column(String(32), default="")
    decision = Column(String(32), default="")
    comment = Column(String(1024), default="")
    payload = Column(JSON, default=dict)
    model = Column(String(64), default="")
    tokens = Column(Integer, default=0)
    latency_ms = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1)
    title = Column(String(255), nullable=False)
    report_type = Column(String(32), default="monthly")
    status = Column(String(16), default="completed")
    progress = Column(Integer, default=100)
    summary = Column(Text, default="")
    content = Column(Text, default="")
    data_sources = Column(JSON, default=list)
    pages = Column(Integer, default=6)
    created_by = Column(String(64), default="AI")
    created_at = Column(DateTime, default=datetime.utcnow)


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    user_id = Column(Integer, index=True)
    title = Column(String(255), default="新对话")
    model = Column(String(64), default="deepseek-flash")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    conversation_id = Column(Integer, index=True)
    role = Column(String(16), default="user")
    content = Column(Text, default="")
    citations = Column(JSON, default=list)
    tool_calls = Column(JSON, default=list)
    tokens = Column(Integer, default=0)
    latency_ms = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    user_id = Column(Integer, index=True)
    type = Column(String(32), default="system")
    title = Column(String(255), default="")
    content = Column(Text, default="")
    link = Column(String(255), default="")
    is_read = Column(Integer, default=0, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class UserSession(Base):
    __tablename__ = "user_sessions"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    user_id = Column(Integer, index=True)
    sid = Column(String(64), unique=True, index=True)
    device = Column(String(128), default="")
    ip = Column(String(64), default="")
    user_agent = Column(String(255), default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    last_seen_at = Column(DateTime, default=datetime.utcnow)
    revoked = Column(Integer, default=0, index=True)


class RolePermission(Base):
    __tablename__ = "role_permissions"

    id = Column(Integer, primary_key=True)
    role = Column(String(32), unique=True, nullable=False, index=True)
    permissions = Column(JSON, default=list)
    updated_at = Column(DateTime, default=datetime.utcnow)


class SystemSetting(Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True)
    key = Column(String(64), unique=True, nullable=False, index=True)
    value = Column(Text, default="")
    value_type = Column(String(16), default="string")
    description = Column(String(255), default="")
    updated_at = Column(DateTime, default=datetime.utcnow)


class IdempotencyKey(Base):
    __tablename__ = "idempotency_keys"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    user_id = Column(Integer, index=True)
    endpoint = Column(String(128), default="")
    key = Column(String(128), nullable=False, index=True)
    status_code = Column(Integer, default=200)
    payload = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)


class Job(Base):
    """异步任务持久化：Redis/RQ 与本地线程池共用同一张状态表。"""

    __tablename__ = "jobs"

    id = Column(String(40), primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    name = Column(String(80), index=True)
    status = Column(String(20), default="queued", index=True)
    owner_id = Column(Integer, index=True)
    payload = Column(Text, default="")
    result = Column(Text, default="")
    error = Column(String(300), default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    started_at = Column(DateTime)
    finished_at = Column(DateTime)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1)
    user_id = Column(Integer, nullable=True)
    user_name = Column(String(64), default="")
    user_role = Column(String(32), default="")
    action = Column(String(128), default="", index=True)
    object_type = Column(String(64), default="")
    object_id = Column(String(128), default="")
    detail = Column(JSON, default=dict)
    ip = Column(String(64), default="")
    result = Column(String(16), default="success")
    risk = Column(String(16), default="normal")
    trace_id = Column(String(64), default="", index=True)
    prev_hash = Column(String(64), default="")
    hash = Column(String(64), default="", index=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class AIUsage(Base):
    __tablename__ = "ai_usage"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1)
    user_id = Column(Integer, nullable=True)
    scene = Column(String(64), default="chat")
    model = Column(String(64), default="deepseek-flash")
    tokens_in = Column(Integer, default=0)
    tokens_out = Column(Integer, default=0)
    cost = Column(Float, default=0)
    latency_ms = Column(Integer, default=0)
    success = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class EvalRun(Base):
    __tablename__ = "eval_runs"

    id = Column(Integer, primary_key=True)
    tenant_id = Column(Integer, default=1, index=True)
    name = Column(String(255), nullable=False)
    dataset = Column(String(128), default="HR 制度问答集 v3")
    accuracy = Column(Float, default=0)
    recall = Column(Float, default=0)
    hallucination = Column(Float, default=0)
    cost = Column(Float, default=0)
    latency = Column(String(16), default="1.8s")
    status = Column(String(16), default="completed")
    judge_score = Column(Float, nullable=True)  # LLM-as-judge 均分（0-10），未启用为 NULL
    created_at = Column(DateTime, default=datetime.utcnow)


class ModelConfig(Base):
    __tablename__ = "model_configs"

    id = Column(Integer, primary_key=True)
    name = Column(String(64), unique=True, nullable=False)
    provider = Column(String(64), default="")
    type = Column(String(32), default="主模型")
    status = Column(String(16), default="启用")
    latency = Column(String(16), default="")
    cost = Column(String(64), default="")
    qps = Column(String(16), default="")
    share = Column(Integer, default=0)


class PromptConfig(Base):
    __tablename__ = "prompts"

    id = Column(Integer, primary_key=True)
    name = Column(String(64), unique=True, nullable=False)
    description = Column(String(255), default="")
    version = Column(String(32), default="v1.0.0")
    status = Column(String(16), default="已发布")
    owner = Column(String(64), default="")
    content = Column(Text, default="")


class McpConnector(Base):
    __tablename__ = "mcp_connectors"

    id = Column(Integer, primary_key=True)
    name = Column(String(64), unique=True, nullable=False)
    description = Column(String(255), default="")
    status = Column(String(16), default="未连接")
    latency = Column(String(16), default="—")
    tools = Column(Integer, default=0)
    icon = Column(String(32), default="plug")
    tone = Column(String(16), default="neutral")


class AgentTool(Base):
    __tablename__ = "agent_tools"

    id = Column(Integer, primary_key=True)
    name = Column(String(128), unique=True, nullable=False)
    description = Column(String(255), default="")
    calls = Column(Integer, default=0)
    success = Column(Float, default=100)
    status = Column(Integer, default=1)
    schema_json = Column(JSON, default=dict)


class UserPreference(Base):
    __tablename__ = "user_preferences"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, unique=True, nullable=False, index=True)
    default_model = Column(String(32), default="auto")
    answer_style = Column(String(32), default="concise")
    default_kb_id = Column(Integer, nullable=True)
    notify_email = Column(Integer, default=1)
    notify_inapp = Column(Integer, default=1)
    notify_ai_task = Column(Integer, default=1)
    language = Column(String(16), default="zh-CN")
    timezone = Column(String(64), default="Asia/Shanghai")
    date_format = Column(String(16), default="24h")
    updated_at = Column(DateTime, default=datetime.utcnow)
