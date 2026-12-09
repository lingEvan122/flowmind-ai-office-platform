-- =============================================================
-- 智流 FlowMind · AI 智能办公与企业流程自动化平台
-- MySQL 8.0 数据库脚本（演示 / 交付版）
-- 所有组织、人员、业务数据均为虚构演示数据
-- =============================================================

CREATE DATABASE IF NOT EXISTS flowmind
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_general_ci;

USE flowmind;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- -------------------------------------------------------------
-- 1. 租户与组织
-- -------------------------------------------------------------

DROP TABLE IF EXISTS tenants;
CREATE TABLE tenants (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '租户 ID',
  name            VARCHAR(128)    NOT NULL COMMENT '企业名称',
  short_name      VARCHAR(64)     DEFAULT NULL COMMENT '企业简称',
  industry        VARCHAR(64)     DEFAULT NULL COMMENT '行业',
  scale           VARCHAR(32)     DEFAULT NULL COMMENT '规模',
  plan            VARCHAR(32)     NOT NULL DEFAULT 'enterprise' COMMENT '套餐：basic/pro/enterprise',
  admin_email     VARCHAR(128)    DEFAULT NULL COMMENT '管理员邮箱',
  status          TINYINT         NOT NULL DEFAULT 1 COMMENT '1 启用 0 停用',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB COMMENT='租户';

DROP TABLE IF EXISTS departments;
CREATE TABLE departments (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  parent_id       BIGINT UNSIGNED DEFAULT NULL COMMENT '上级部门',
  name            VARCHAR(128)    NOT NULL,
  code            VARCHAR(64)     DEFAULT NULL,
  leader_user_id  BIGINT UNSIGNED DEFAULT NULL COMMENT '负责人',
  headcount       INT             NOT NULL DEFAULT 0 COMMENT '编制人数',
  sort_order      INT             NOT NULL DEFAULT 0,
  status          TINYINT         NOT NULL DEFAULT 1,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_dept_tenant_parent (tenant_id, parent_id),
  KEY idx_dept_name (tenant_id, name)
) ENGINE=InnoDB COMMENT='组织架构';

-- -------------------------------------------------------------
-- 2. 用户、角色、权限
-- -------------------------------------------------------------

DROP TABLE IF EXISTS users;
CREATE TABLE users (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  department_id   BIGINT UNSIGNED DEFAULT NULL,
  account         VARCHAR(64)     NOT NULL COMMENT '登录账号',
  email           VARCHAR(128)    DEFAULT NULL,
  mobile          VARCHAR(32)     DEFAULT NULL,
  password_hash   VARCHAR(255)    NOT NULL COMMENT 'bcrypt / argon2',
  real_name       VARCHAR(64)     NOT NULL,
  avatar          VARCHAR(255)    DEFAULT NULL,
  title           VARCHAR(64)     DEFAULT NULL COMMENT '岗位',
  status          TINYINT         NOT NULL DEFAULT 1 COMMENT '1 启用 0 停用',
  last_login_at   DATETIME        DEFAULT NULL,
  last_login_ip   VARCHAR(64)     DEFAULT NULL,
  failed_attempts INT             NOT NULL DEFAULT 0,
  locked_until    DATETIME        DEFAULT NULL,
  token_version   INT             NOT NULL DEFAULT 0 COMMENT '会话版本号，改密/退出其他会话时递增',
  deletion_requested_at DATETIME  DEFAULT NULL COMMENT '账号注销申请时间，可撤销',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_user_account (tenant_id, account),
  KEY idx_user_dept (department_id),
  KEY idx_user_status (tenant_id, status)
) ENGINE=InnoDB COMMENT='用户';

DROP TABLE IF EXISTS roles;
CREATE TABLE roles (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  code            VARCHAR(64)     NOT NULL COMMENT 'employee / manager / admin',
  name            VARCHAR(64)     NOT NULL,
  description     VARCHAR(255)    DEFAULT NULL,
  is_builtin      TINYINT         NOT NULL DEFAULT 0,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_role_code (tenant_id, code)
) ENGINE=InnoDB COMMENT='角色';

DROP TABLE IF EXISTS permissions;
CREATE TABLE permissions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code            VARCHAR(128)    NOT NULL COMMENT '例如 document:read',
  name            VARCHAR(128)    NOT NULL,
  module          VARCHAR(64)     NOT NULL COMMENT '模块',
  description     VARCHAR(255)    DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_perm_code (code)
) ENGINE=InnoDB COMMENT='权限点';

DROP TABLE IF EXISTS role_permissions;
CREATE TABLE role_permissions (
  role_id         BIGINT UNSIGNED NOT NULL,
  permission_id   BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  KEY idx_rp_perm (permission_id)
) ENGINE=InnoDB COMMENT='角色权限';

DROP TABLE IF EXISTS user_roles;
CREATE TABLE user_roles (
  user_id         BIGINT UNSIGNED NOT NULL,
  role_id         BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, role_id),
  KEY idx_ur_role (role_id)
) ENGINE=InnoDB COMMENT='用户角色';

-- -------------------------------------------------------------
-- 3. 知识库与文档
-- -------------------------------------------------------------

DROP TABLE IF EXISTS knowledge_bases;
CREATE TABLE knowledge_bases (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  department_id   BIGINT UNSIGNED DEFAULT NULL,
  name            VARCHAR(128)    NOT NULL,
  description     VARCHAR(512)    DEFAULT NULL,
  visibility      VARCHAR(32)     NOT NULL DEFAULT 'department' COMMENT 'public/department/private',
  embedding_model VARCHAR(64)     NOT NULL DEFAULT 'bge-m3',
  vector_collection VARCHAR(128)  NOT NULL COMMENT '向量库 collection',
  doc_count       INT             NOT NULL DEFAULT 0,
  chunk_count     INT             NOT NULL DEFAULT 0,
  created_by      BIGINT UNSIGNED DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_kb_tenant (tenant_id)
) ENGINE=InnoDB COMMENT='知识库';

DROP TABLE IF EXISTS kb_members;
CREATE TABLE kb_members (
  kb_id           BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  role            VARCHAR(16)     NOT NULL DEFAULT 'viewer' COMMENT 'viewer/editor/admin',
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (kb_id, user_id)
) ENGINE=InnoDB COMMENT='知识库成员';

DROP TABLE IF EXISTS documents;
CREATE TABLE documents (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  kb_id           BIGINT UNSIGNED NOT NULL,
  folder_id       BIGINT UNSIGNED DEFAULT NULL,
  name            VARCHAR(255)    NOT NULL,
  file_type       VARCHAR(16)     NOT NULL COMMENT 'pdf/word/excel/txt',
  file_size       BIGINT          NOT NULL DEFAULT 0,
  page_count      INT             NOT NULL DEFAULT 0,
  storage_key     VARCHAR(512)    NOT NULL COMMENT '对象存储 key',
  checksum        VARCHAR(64)     DEFAULT NULL,
  status          VARCHAR(16)     NOT NULL DEFAULT 'pending' COMMENT 'pending/parsing/parsed/failed',
  parse_progress  TINYINT         NOT NULL DEFAULT 0,
  chunk_count     INT             NOT NULL DEFAULT 0,
  error_message   VARCHAR(512)    DEFAULT NULL,
  uploaded_by     BIGINT UNSIGNED DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_doc_kb_status (kb_id, status),
  KEY idx_doc_tenant_time (tenant_id, created_at),
  KEY idx_doc_name (name)
) ENGINE=InnoDB COMMENT='文档';

DROP TABLE IF EXISTS document_chunks;
CREATE TABLE document_chunks (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  document_id     BIGINT UNSIGNED NOT NULL,
  kb_id           BIGINT UNSIGNED NOT NULL,
  chunk_index     INT             NOT NULL,
  page_no         INT             DEFAULT NULL,
  sheet_name      VARCHAR(64)     DEFAULT NULL,
  content         MEDIUMTEXT      NOT NULL,
  token_count     INT             NOT NULL DEFAULT 0,
  vector_id       VARCHAR(128)    DEFAULT NULL COMMENT '向量库主键',
  embedding       MEDIUMTEXT      DEFAULT NULL COMMENT '本地/离线向量 JSON（演示用；生产放向量库）',
  metadata_json   JSON            DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_chunk_doc (document_id, chunk_index),
  KEY idx_chunk_kb (kb_id)
) ENGINE=InnoDB COMMENT='文档切片';

-- -------------------------------------------------------------
-- 4. 会话与消息
-- -------------------------------------------------------------

DROP TABLE IF EXISTS conversations;
CREATE TABLE conversations (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(255)    NOT NULL DEFAULT '新对话',
  model           VARCHAR(64)     NOT NULL DEFAULT 'deepseek-chat',
  kb_ids          JSON            DEFAULT NULL,
  message_count   INT             NOT NULL DEFAULT 0,
  token_total     INT             NOT NULL DEFAULT 0,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_conv_user_time (user_id, updated_at)
) ENGINE=InnoDB COMMENT='会话';

DROP TABLE IF EXISTS messages;
CREATE TABLE messages (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  conversation_id BIGINT UNSIGNED NOT NULL,
  role            VARCHAR(16)     NOT NULL COMMENT 'user/assistant/tool',
  content         MEDIUMTEXT      NOT NULL,
  tool_calls      JSON            DEFAULT NULL,
  citations       JSON            DEFAULT NULL,
  token_in        INT             NOT NULL DEFAULT 0,
  token_out       INT             NOT NULL DEFAULT 0,
  latency_ms      INT             NOT NULL DEFAULT 0,
  trace_id        VARCHAR(64)     DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_msg_conv (conversation_id, id),
  KEY idx_msg_trace (trace_id)
) ENGINE=InnoDB COMMENT='消息';

-- -------------------------------------------------------------
-- 5. 流程
-- -------------------------------------------------------------

DROP TABLE IF EXISTS workflows;
CREATE TABLE workflows (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  code            VARCHAR(64)     NOT NULL COMMENT 'reimburse/contract/purchase/onboard',
  name            VARCHAR(128)    NOT NULL,
  category        VARCHAR(64)     DEFAULT NULL,
  description     VARCHAR(512)    DEFAULT NULL,
  version         VARCHAR(32)     NOT NULL DEFAULT 'v1.0.0',
  graph_json      JSON            NOT NULL COMMENT 'LangGraph / 前端设计器节点与边',
  status          VARCHAR(16)     NOT NULL DEFAULT 'draft' COMMENT 'draft/published/offline',
  created_by      BIGINT UNSIGNED DEFAULT NULL,
  published_at    DATETIME        DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_wf_code_version (tenant_id, code, version)
) ENGINE=InnoDB COMMENT='流程定义';

DROP TABLE IF EXISTS workflow_instances;
CREATE TABLE workflow_instances (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  workflow_id     BIGINT UNSIGNED NOT NULL,
  biz_no          VARCHAR(64)     NOT NULL COMMENT '业务单号',
  title           VARCHAR(255)    NOT NULL,
  initiator_id    BIGINT UNSIGNED NOT NULL,
  department_id   BIGINT UNSIGNED DEFAULT NULL,
  amount          DECIMAL(14,2)   DEFAULT NULL,
  form_data       JSON            DEFAULT NULL,
  current_node    VARCHAR(64)     DEFAULT NULL,
  status          VARCHAR(24)     NOT NULL DEFAULT 'running' COMMENT 'running/approved/rejected/cancelled/archived',
  risk_level      VARCHAR(16)     DEFAULT 'normal' COMMENT 'normal/warning/high',
  started_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at     DATETIME        DEFAULT NULL,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_instance_biz (tenant_id, biz_no),
  KEY idx_inst_status (tenant_id, status),
  KEY idx_inst_initiator (initiator_id)
) ENGINE=InnoDB COMMENT='流程实例';

DROP TABLE IF EXISTS workflow_tasks;
CREATE TABLE workflow_tasks (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  instance_id     BIGINT UNSIGNED NOT NULL,
  node_key        VARCHAR(64)     NOT NULL,
  node_name       VARCHAR(128)    NOT NULL,
  assignee_id     BIGINT UNSIGNED DEFAULT NULL,
  assignee_role   VARCHAR(64)     DEFAULT NULL,
  status          VARCHAR(16)     NOT NULL DEFAULT 'pending' COMMENT 'pending/approved/rejected/transferred/skipped',
  comment         VARCHAR(1024)   DEFAULT NULL,
  ai_suggestion   TEXT            DEFAULT NULL COMMENT 'AI 预审建议',
  due_at          DATETIME        DEFAULT NULL,
  acted_at        DATETIME        DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_task_instance (instance_id, id),
  KEY idx_task_assignee (assignee_id, status)
) ENGINE=InnoDB COMMENT='审批任务';

-- -------------------------------------------------------------
-- 6. 报告与填报
-- -------------------------------------------------------------

DROP TABLE IF EXISTS reports;
CREATE TABLE reports (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  title           VARCHAR(255)    NOT NULL,
  report_type     VARCHAR(32)     NOT NULL COMMENT 'weekly/monthly/minutes/analysis',
  template_id     BIGINT UNSIGNED DEFAULT NULL,
  data_sources    JSON            DEFAULT NULL,
  content         MEDIUMTEXT      DEFAULT NULL COMMENT 'Markdown / 富文本',
  status          VARCHAR(16)     NOT NULL DEFAULT 'draft' COMMENT 'draft/generating/reviewing/completed/archived',
  progress        TINYINT         NOT NULL DEFAULT 0,
  created_by      BIGINT UNSIGNED DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_report_tenant_time (tenant_id, created_at),
  KEY idx_report_type (report_type)
) ENGINE=InnoDB COMMENT='报告';

DROP TABLE IF EXISTS form_templates;
CREATE TABLE form_templates (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  name            VARCHAR(255)    NOT NULL,
  department_id   BIGINT UNSIGNED DEFAULT NULL,
  schema_json     JSON            NOT NULL COMMENT '字段、校验、汇总规则',
  due_date        DATE            DEFAULT NULL,
  status          TINYINT         NOT NULL DEFAULT 1,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_form_tenant (tenant_id)
) ENGINE=InnoDB COMMENT='填报模板';

DROP TABLE IF EXISTS form_submissions;
CREATE TABLE form_submissions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  template_id     BIGINT UNSIGNED NOT NULL,
  submitter_id    BIGINT UNSIGNED NOT NULL,
  department_id   BIGINT UNSIGNED DEFAULT NULL,
  status          VARCHAR(16)     NOT NULL DEFAULT 'draft' COMMENT 'draft/submitted/approved/rejected',
  data_json       JSON            NOT NULL,
  submitted_at    DATETIME        DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_form_sub (template_id, status),
  KEY idx_form_user (submitter_id)
) ENGINE=InnoDB COMMENT='填报表单';

-- -------------------------------------------------------------
-- 7. AI 能力中台
-- -------------------------------------------------------------

DROP TABLE IF EXISTS model_configs;
CREATE TABLE model_configs (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  name            VARCHAR(64)     NOT NULL,
  provider        VARCHAR(64)     NOT NULL COMMENT '自建网关 / OpenAI / DeepSeek',
  model_key       VARCHAR(128)    NOT NULL,
  capability      VARCHAR(32)     NOT NULL DEFAULT 'chat' COMMENT 'chat/embedding/rerank/vlm',
  base_url        VARCHAR(255)    DEFAULT NULL,
  api_key_cipher  VARCHAR(512)    DEFAULT NULL COMMENT '加密存储',
  max_tokens      INT             NOT NULL DEFAULT 4096,
  input_price     DECIMAL(10,6)   NOT NULL DEFAULT 0 COMMENT '每千 token',
  output_price    DECIMAL(10,6)   NOT NULL DEFAULT 0,
  priority        INT             NOT NULL DEFAULT 100,
  status          TINYINT         NOT NULL DEFAULT 1,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_model_tenant (tenant_id, status)
) ENGINE=InnoDB COMMENT='模型配置';

DROP TABLE IF EXISTS prompts;
CREATE TABLE prompts (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  name            VARCHAR(128)    NOT NULL,
  scene           VARCHAR(64)     NOT NULL COMMENT 'qa/report/contract/minutes',
  description     VARCHAR(512)    DEFAULT NULL,
  current_version VARCHAR(32)     NOT NULL DEFAULT 'v1.0.0',
  status          VARCHAR(16)     NOT NULL DEFAULT 'draft' COMMENT 'draft/published/gray/rollback',
  updated_by      BIGINT UNSIGNED DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_prompt_name (tenant_id, name)
) ENGINE=InnoDB COMMENT='Prompt';

DROP TABLE IF EXISTS prompt_versions;
CREATE TABLE prompt_versions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  prompt_id       BIGINT UNSIGNED NOT NULL,
  version         VARCHAR(32)     NOT NULL,
  content         MEDIUMTEXT      NOT NULL,
  variables       JSON            DEFAULT NULL,
  eval_score      DECIMAL(5,2)    DEFAULT NULL COMMENT '离线评测得分',
  created_by      BIGINT UNSIGNED DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_prompt_version (prompt_id, version)
) ENGINE=InnoDB COMMENT='Prompt 版本';

DROP TABLE IF EXISTS agent_tools;
CREATE TABLE agent_tools (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  name            VARCHAR(128)    NOT NULL COMMENT '例如 hr.get_leave_balance',
  description     VARCHAR(512)    DEFAULT NULL,
  params_schema   JSON            NOT NULL COMMENT 'JSON Schema',
  endpoint        VARCHAR(512)    DEFAULT NULL,
  auth_type       VARCHAR(32)     DEFAULT NULL,
  timeout_ms      INT             NOT NULL DEFAULT 5000,
  rate_limit      INT             NOT NULL DEFAULT 60 COMMENT '每分钟',
  require_confirm TINYINT         NOT NULL DEFAULT 0,
  status          TINYINT         NOT NULL DEFAULT 1,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_tool_name (tenant_id, name)
) ENGINE=InnoDB COMMENT='Agent 工具';

DROP TABLE IF EXISTS mcp_connectors;
CREATE TABLE mcp_connectors (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  name            VARCHAR(128)    NOT NULL,
  provider        VARCHAR(64)     NOT NULL COMMENT 'feishu/wecom/yonyou/sap/dingtalk',
  endpoint        VARCHAR(512)    NOT NULL,
  auth_cipher     VARCHAR(512)    DEFAULT NULL,
  tool_count      INT             NOT NULL DEFAULT 0,
  latency_ms      INT             DEFAULT NULL,
  status          VARCHAR(16)     NOT NULL DEFAULT 'disconnected' COMMENT 'connected/disconnected/error',
  last_checked_at DATETIME        DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_mcp_tenant (tenant_id, status)
) ENGINE=InnoDB COMMENT='MCP 连接器';

-- -------------------------------------------------------------
-- 8. 评测
-- -------------------------------------------------------------

DROP TABLE IF EXISTS eval_datasets;
CREATE TABLE eval_datasets (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  name            VARCHAR(128)    NOT NULL,
  eval_type       VARCHAR(32)     NOT NULL COMMENT 'rag/agent/prompt',
  item_count      INT             NOT NULL DEFAULT 0,
  description     VARCHAR(512)    DEFAULT NULL,
  quality_status  VARCHAR(16)     NOT NULL DEFAULT 'verified' COMMENT 'verified/spot_checking',
  created_by      BIGINT UNSIGNED DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB COMMENT='评测集';

DROP TABLE IF EXISTS eval_items;
CREATE TABLE eval_items (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  dataset_id      BIGINT UNSIGNED NOT NULL,
  question        TEXT            NOT NULL,
  ground_truth    TEXT            NOT NULL,
  expected_docs   JSON            DEFAULT NULL,
  tags            JSON            DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_item_dataset (dataset_id)
) ENGINE=InnoDB COMMENT='评测样本';

DROP TABLE IF EXISTS eval_runs;
CREATE TABLE eval_runs (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  name            VARCHAR(255)    NOT NULL,
  dataset_id      BIGINT UNSIGNED NOT NULL,
  model_name      VARCHAR(64)     DEFAULT NULL,
  prompt_version  VARCHAR(32)     DEFAULT NULL,
  accuracy        DECIMAL(5,2)    DEFAULT NULL,
  recall_at5      DECIMAL(5,4)    DEFAULT NULL,
  hallucination   DECIMAL(5,2)    DEFAULT NULL,
  avg_latency_ms  INT             DEFAULT NULL,
  cost_per_query  DECIMAL(10,4)   DEFAULT NULL,
  status          VARCHAR(16)     NOT NULL DEFAULT 'running' COMMENT 'running/completed/rolled_back',
  created_by      BIGINT UNSIGNED DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at     DATETIME        DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_eval_tenant_time (tenant_id, created_at)
) ENGINE=InnoDB COMMENT='评测任务';

DROP TABLE IF EXISTS eval_results;
CREATE TABLE eval_results (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  run_id          BIGINT UNSIGNED NOT NULL,
  item_id         BIGINT UNSIGNED NOT NULL,
  answer          MEDIUMTEXT      DEFAULT NULL,
  is_correct      TINYINT         DEFAULT NULL,
  is_hallucinated TINYINT         DEFAULT NULL,
  retrieval_hit   TINYINT         DEFAULT NULL,
  latency_ms      INT             DEFAULT NULL,
  error_type      VARCHAR(64)     DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_result_run (run_id)
) ENGINE=InnoDB COMMENT='评测明细';

-- -------------------------------------------------------------
-- 9. 审计与用量
-- -------------------------------------------------------------

DROP TABLE IF EXISTS audit_logs;
CREATE TABLE audit_logs (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED DEFAULT NULL,
  user_name       VARCHAR(64)     DEFAULT NULL,
  user_role       VARCHAR(64)     DEFAULT NULL,
  action          VARCHAR(128)    NOT NULL,
  object_type     VARCHAR(64)     DEFAULT NULL,
  object_id       VARCHAR(128)    DEFAULT NULL,
  detail_json     JSON            DEFAULT NULL,
  ip              VARCHAR(64)     DEFAULT NULL,
  user_agent      VARCHAR(512)    DEFAULT NULL,
  result          VARCHAR(16)     NOT NULL DEFAULT 'success' COMMENT 'success/failed',
  risk_level      VARCHAR(16)     NOT NULL DEFAULT 'normal' COMMENT 'normal/attention/high',
  trace_id        VARCHAR(64)     DEFAULT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_tenant_time (tenant_id, created_at),
  KEY idx_audit_user (user_id),
  KEY idx_audit_risk (tenant_id, risk_level)
) ENGINE=InnoDB COMMENT='审计日志';

DROP TABLE IF EXISTS ai_usage;
CREATE TABLE ai_usage (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED DEFAULT NULL,
  scene           VARCHAR(64)     NOT NULL COMMENT 'qa/report/agent/embedding',
  model_name      VARCHAR(64)     NOT NULL,
  input_tokens    INT             NOT NULL DEFAULT 0,
  output_tokens   INT             NOT NULL DEFAULT 0,
  cost            DECIMAL(12,6)   NOT NULL DEFAULT 0,
  latency_ms      INT             NOT NULL DEFAULT 0,
  success         TINYINT         NOT NULL DEFAULT 1,
  stat_date       DATE            NOT NULL,
  created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_usage_tenant_date (tenant_id, stat_date),
  KEY idx_usage_scene (scene)
) ENGINE=InnoDB COMMENT='AI 用量';

DROP TABLE IF EXISTS system_settings;
CREATE TABLE system_settings (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id       BIGINT UNSIGNED NOT NULL,
  setting_key     VARCHAR(128)    NOT NULL,
  setting_value   TEXT            DEFAULT NULL,
  value_type      VARCHAR(16)     NOT NULL DEFAULT 'string' COMMENT 'string/json/bool/number',
  description     VARCHAR(255)    DEFAULT NULL,
  updated_by      BIGINT UNSIGNED DEFAULT NULL,
  updated_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_setting (tenant_id, setting_key)
) ENGINE=InnoDB COMMENT='系统设置';

SET FOREIGN_KEY_CHECKS = 1;

-- =============================================================
-- 种子数据（演示）
-- =============================================================

INSERT INTO tenants (id, name, short_name, industry, scale, plan, admin_email)
VALUES (1, '晨宇科技集团', '晨宇科技', '智能制造 · 企业服务', '1000-5000 人', 'enterprise', 'admin@chenyu-tech.com');

INSERT INTO departments (id, tenant_id, parent_id, name, code, headcount, sort_order) VALUES
(1, 1, NULL, '晨宇科技集团', 'GROUP', 1286, 0),
(2, 1, 1, '集团管理层', 'EXEC', 8, 1),
(3, 1, 1, '人力资源部', 'HR', 26, 2),
(4, 1, 1, '财务部', 'FIN', 42, 3),
(5, 1, 1, '行政部', 'ADM', 35, 4),
(6, 1, 1, '采购部', 'PUR', 28, 5),
(7, 1, 1, '法务部', 'LEGAL', 14, 6),
(8, 1, 1, '研发中心', 'RND', 486, 7),
(9, 1, 1, '运营管理部', 'OPS', 168, 8),
(10, 1, 1, '销售部', 'SALES', 312, 9);

INSERT INTO roles (id, tenant_id, code, name, description, is_builtin) VALUES
(1, 1, 'employee', '员工', '基础办公与流程发起', 1),
(2, 1, 'manager', '部门主管', '团队审批与流程设计', 1),
(3, 1, 'admin', '系统管理员', '平台配置与治理', 1),
(4, 1, 'executive', '高管', '经营数据只读', 0);

INSERT INTO permissions (code, name, module) VALUES
('dashboard:read', '查看工作台', '工作台'),
('assistant:use', '使用 AI 助手', 'AI 助手'),
('document:read', '查看文档', '文档'),
('document:write', '上传/解析文档', '文档'),
('report:read', '查看报告', '报告'),
('report:write', '生成/导出报告', '报告'),
('workflow:read', '查看流程', '流程'),
('workflow:approve', '审批流程', '流程'),
('workflow:design', '设计流程', '流程'),
('form:write', '填报数据', '填报'),
('knowledge:read', '查看知识库', '知识'),
('knowledge:manage', '管理知识库', '知识'),
('analytics:read', '查看数据看板', '看板'),
('user:manage', '管理用户', '后台'),
('audit:read', '查看审计', '后台'),
('evaluation:manage', '管理评测', '后台'),
('ai:manage', '管理 AI 中台', '中台'),
('system:manage', '系统设置', '系统');

INSERT INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions WHERE code IN
('dashboard:read','assistant:use','document:read','document:write','report:read','report:write','workflow:read','form:write','knowledge:read','analytics:read');

INSERT INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions;

INSERT INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions;

INSERT INTO role_permissions (role_id, permission_id)
SELECT 4, id FROM permissions WHERE code IN ('dashboard:read','report:read','analytics:read');

-- 演示密码均为 123456；生产环境必须使用 bcrypt / argon2 重新生成
INSERT INTO users (id, tenant_id, department_id, account, email, password_hash, real_name, title, status) VALUES
(1, 1, 2, 'guchengyu', 'guchengyu@chenyu-tech.com', '$2b$12$demo_hash_replace_in_production_000000000000000000000000', '顾承宇', '总经理', 1),
(2, 1, 3, 'chenmo', 'chenmo@chenyu-tech.com', '$2b$12$demo_hash_replace_in_production_000000000000000000000000', '陈默', '人力资源部主管', 1),
(3, 1, 3, 'linxiao', 'linxiao@chenyu-tech.com', '$2b$12$demo_hash_replace_in_production_000000000000000000000000', '林晓', '招聘专员', 1),
(4, 1, 4, 'wanglu', 'wanglu@chenyu-tech.com', '$2b$12$demo_hash_replace_in_production_000000000000000000000000', '王璐', '财务主管', 1),
(5, 1, 6, 'sunqian', 'sunqian@chenyu-tech.com', '$2b$12$demo_hash_replace_in_production_000000000000000000000000', '孙倩', '采购专员', 1),
(6, 1, 5, 'zhaomin', 'zhaomin@chenyu-tech.com', '$2b$12$demo_hash_replace_in_production_000000000000000000000000', '赵敏', '行政专员', 1),
(7, 1, 7, 'zhengnan', 'zhengnan@chenyu-tech.com', '$2b$12$demo_hash_replace_in_production_000000000000000000000000', '郑楠', '法务主管', 1),
(8, 1, 8, 'zhouyuan', 'zhouyuan@chenyu-tech.com', '$2b$12$demo_hash_replace_in_production_000000000000000000000000', '周远', '平台管理员', 1),
(9, 1, 8, 'liubo', 'liubo@chenyu-tech.com', '$2b$12$demo_hash_replace_in_production_000000000000000000000000', '刘博', '高级工程师', 1),
(10, 1, 9, 'limeng', 'limeng@chenyu-tech.com', '$2b$12$demo_hash_replace_in_production_000000000000000000000000', '李萌', '运营专员', 0);

INSERT INTO user_roles (user_id, role_id) VALUES
(1, 4), (2, 2), (3, 1), (4, 2), (5, 1), (6, 1), (7, 2), (8, 3), (9, 1), (10, 1);

INSERT INTO knowledge_bases (id, tenant_id, department_id, name, description, visibility, vector_collection, doc_count, chunk_count, created_by) VALUES
(1, 1, 3, '人力资源知识库', '制度、招聘、入离职、薪酬绩效', 'department', 'kb_hr', 186, 2840, 3),
(2, 1, 4, '财务制度与报销库', '报销标准、预算、税务与发票', 'department', 'kb_fin', 92, 1420, 4),
(3, 1, 7, '法务合同模板库', '合同模板、风险条款与法务意见', 'private', 'kb_legal', 48, 860, 7),
(4, 1, NULL, '全员公告与制度库', '公司公告、员工手册与行政制度', 'public', 'kb_all', 64, 980, 3);

INSERT INTO kb_members (kb_id, user_id, role) VALUES
(1, 3, 'admin'), (1, 2, 'editor'), (1, 4, 'viewer'),
(2, 4, 'admin'), (2, 3, 'viewer'),
(3, 7, 'admin'), (3, 8, 'viewer'),
(4, 3, 'editor'), (4, 6, 'editor'), (4, 8, 'admin');

INSERT INTO documents (id, tenant_id, kb_id, name, file_type, file_size, page_count, storage_key, status, parse_progress, chunk_count, uploaded_by) VALUES
(1, 1, 1, '2025 薪酬福利管理制度.pdf', 'pdf', 3355443, 42, 'docs/2025-comp-benefit.pdf', 'parsed', 100, 186, 3),
(2, 1, 1, '员工入职指引 V3.docx', 'word', 880640, 18, 'docs/onboarding-v3.docx', 'parsed', 100, 64, 3),
(3, 1, 1, '组织架构与岗位说明.xlsx', 'excel', 1468006, 6, 'docs/org-roles.xlsx', 'parsed', 100, 92, 3),
(4, 1, 2, '差旅费用报销标准.pdf', 'pdf', 1153434, 12, 'docs/travel-policy.pdf', 'parsing', 86, 41, 4),
(5, 1, 3, '劳动合同模板（2026 版）.docx', 'word', 430080, 9, 'docs/labor-contract-2026.docx', 'parsed', 100, 28, 7),
(6, 1, 1, '2026 校园招聘执行方案.pdf', 'pdf', 2726298, 24, 'docs/campus-recruit-2026.pdf', 'pending', 0, 0, 3);

INSERT INTO workflows (id, tenant_id, code, name, category, description, version, graph_json, status, created_by, published_at) VALUES
(1, 1, 'reimburse', '费用报销', '财务', '差旅/招待/团建等费用报销，金额分层审批', 'v1.0.0',
 '{"nodes":[{"id":"n1","type":"start","title":"提交申请"},{"id":"n2","type":"ai","title":"AI 单据预审"},{"id":"n3","type":"condition","title":"金额 > 5000"},{"id":"n4","type":"approval","title":"部门主管审批"},{"id":"n5","type":"approval","title":"财务复核"},{"id":"n6","type":"human","title":"人工确认"},{"id":"n7","type":"end","title":"完成"}],"edges":[{"from":"n1","to":"n2"},{"from":"n2","to":"n3"},{"from":"n3","to":"n4"},{"from":"n4","to":"n5"},{"from":"n5","to":"n6"},{"from":"n6","to":"n7"}]}',
 'published', 8, NOW()),
(2, 1, 'contract', '合同审批', '法务', '采购/服务/租赁合同会签，AI 风险条款审查', 'v1.0.0',
 '{"nodes":[{"id":"n1","type":"start","title":"提交合同"},{"id":"n2","type":"ai","title":"AI 条款审查"},{"id":"n3","type":"approval","title":"法务审查"},{"id":"n4","type":"approval","title":"财务审批"},{"id":"n5","type":"approval","title":"总经理审批"},{"id":"n6","type":"end","title":"完成"}],"edges":[{"from":"n1","to":"n2"},{"from":"n2","to":"n3"},{"from":"n3","to":"n4"},{"from":"n4","to":"n5"},{"from":"n5","to":"n6"}]}',
 'published', 8, NOW());

INSERT INTO workflow_instances (id, tenant_id, workflow_id, biz_no, title, initiator_id, department_id, amount, current_node, status, risk_level, started_at) VALUES
(1, 1, 1, 'FX-2026-1207-018', '华东区客户拜访差旅报销', 5, 6, 3860.00, '财务复核', 'running', 'normal', NOW()),
(2, 1, 2, 'CT-2026-1207-006', '云服务年度采购合同', 5, 6, 286000.00, '法务审查', 'running', 'high', NOW()),
(3, 1, 1, 'FX-2026-1206-032', '团队建设活动费用', 2, 3, 1280.00, '完成', 'approved', 'normal', DATE_SUB(NOW(), INTERVAL 1 DAY));

INSERT INTO workflow_tasks (instance_id, node_key, node_name, assignee_id, assignee_role, status, ai_suggestion) VALUES
(1, 'n2', 'AI 单据预审', NULL, 'AI', 'approved', '发票抬头与税号一致，金额在差旅标准内；建议通过。'),
(1, 'n4', '部门主管审批', 2, 'manager', 'approved', '已核对行程与客户拜访记录。'),
(1, 'n5', '财务复核', 4, 'manager', 'pending', '待核对预算科目。'),
(2, 'n2', 'AI 条款审查', NULL, 'AI', 'approved', '识别到 3 处风险：自动续约未约定提前通知、预付款 70% 高于标准、违约赔偿上限缺失。'),
(2, 'n3', '法务审查', 7, 'manager', 'pending', '建议补充 8.2 条提前 30 天书面通知义务。');

INSERT INTO reports (tenant_id, title, report_type, data_sources, content, status, progress, created_by) VALUES
(1, '2026 年 11 月人力资源月报', 'monthly', '["HR 系统","财务台账"]', '# 11 月人力资源月报\n\n本月人力成本 301.2 万元，环比 +5.2%……', 'completed', 100, 3),
(1, '第 49 周人力资源部周报', 'weekly', '["HR 系统","知识库"]', '# 第 49 周周报\n\n本周完成校招终面 12 人……', 'draft', 100, 3),
(1, '11 月经营分析会 · 会议纪要', 'minutes', '["会议录音","知识库"]', '# 经营分析会纪要\n\n结论：Q4 人力成本控制在 900 万以内……', 'archived', 100, 2);

INSERT INTO form_templates (tenant_id, name, department_id, schema_json, due_date) VALUES
(1, '2027 年人力编制填报', 3, '{"fields":[{"key":"dept","label":"部门","type":"text"},{"key":"plan","label":"编制数","type":"number","min":0},{"key":"current","label":"在职数","type":"number","min":0},{"key":"add","label":"新增编制","type":"number","min":0},{"key":"budget","label":"预算（万元）","type":"number","min":0},{"key":"note","label":"备注","type":"text"}]}', '2026-12-12');

INSERT INTO prompts (tenant_id, name, scene, description, current_version, status, updated_by) VALUES
(1, 'hr-copilot', 'qa', '人力资源问答主提示词', 'v2.4.1', 'published', 3),
(1, 'report-writer', 'report', '周报/月报生成提示词', 'v1.8.0', 'published', 2),
(1, 'contract-review', 'contract', '合同风险条款审查提示词', 'v1.2.3', 'gray', 7),
(1, 'meeting-minutes', 'minutes', '会议纪要结构化提示词', 'v1.4.2', 'draft', 3);

INSERT INTO prompt_versions (prompt_id, version, content, eval_score, created_by) VALUES
(1, 'v2.4.1', '你是晨宇科技集团的人力资源助手。仅依据检索到的制度回答，必须给出引用；无法确认时明确说明。', 86.20, 3),
(2, 'v1.8.0', '你是企业报告撰写助手。根据给定数据生成结构化报告，数字必须来自数据源，不得编造。', 88.60, 2);

INSERT INTO agent_tools (tenant_id, name, description, params_schema, timeout_ms, require_confirm) VALUES
(1, 'kb.search', '企业知识库混合检索', '{"type":"object","properties":{"query":{"type":"string"},"top_k":{"type":"integer"}},"required":["query"]}', 5000, 0),
(1, 'hr.get_leave_balance', '查询员工年假/调休余额', '{"type":"object","properties":{"employee_id":{"type":"string"}}}', 3000, 0),
(1, 'workflow.create_instance', '发起审批实例', '{"type":"object","properties":{"workflow_code":{"type":"string"},"form_data":{"type":"object"}}}', 8000, 1),
(1, 'mcp.feishu.send_message', '通过飞书发送通知', '{"type":"object","properties":{"user_id":{"type":"string"},"content":{"type":"string"}}}', 5000, 1);

INSERT INTO mcp_connectors (tenant_id, name, provider, endpoint, tool_count, latency_ms, status, last_checked_at) VALUES
(1, '飞书人事', 'feishu', 'https://mcp.feishu.cn/hr', 12, 86, 'connected', NOW()),
(1, '企业微信', 'wecom', 'https://mcp.wecom.qq.com/approval', 8, 98, 'connected', NOW()),
(1, '用友 U8', 'yonyou', 'https://mcp.yonyou.com/u8', 16, 142, 'connected', NOW()),
(1, 'SAP S/4HANA', 'sap', 'https://mcp.sap.com/s4', 0, NULL, 'disconnected', NULL);

INSERT INTO eval_datasets (id, tenant_id, name, eval_type, item_count, description, quality_status, created_by) VALUES
(1, 1, 'HR 制度问答集 v3', 'rag', 500, '覆盖薪酬、假期、入离职、绩效', 'verified', 3),
(2, 1, '流程工具调用集', 'agent', 220, '工具选择、参数正确性、人工确认', 'verified', 8),
(3, 1, '合同条款抽取集', 'rag', 180, '付款、续约、违约条款抽取', 'verified', 7);

INSERT INTO eval_runs (tenant_id, name, dataset_id, model_name, prompt_version, accuracy, recall_at5, hallucination, avg_latency_ms, cost_per_query, status, created_by, finished_at) VALUES
(1, 'RAG 混合检索 + 重排 v2.4.1', 1, 'deepseek-chat', 'v2.4.1', 86.20, 0.8100, 4.20, 1800, 0.0120, 'completed', 8, NOW()),
(1, 'Agent 工具编排 v1.9.2', 2, 'deepseek-chat', 'v1.9.2', 92.40, 0.8800, 1.60, 2400, 0.0210, 'completed', 8, DATE_SUB(NOW(), INTERVAL 1 DAY)),
(1, '合同条款抽取 v1.2.0', 3, 'deepseek-chat', 'v1.2.0', 88.60, 0.8400, 3.10, 2100, 0.0180, 'completed', 8, DATE_SUB(NOW(), INTERVAL 2 DAY));

INSERT INTO eval_items (dataset_id, question, ground_truth, expected_docs) VALUES
(1, '员工累计工作满 10 年，年休假多少天？', '10 天。', '["2025 薪酬福利管理制度.pdf"]'),
(1, '调休申请需要提前几个工作日提交？', '提前 3 个工作日，经直属主管与人力资源部确认。', '["员工考勤与假期管理办法.docx"]'),
(1, '试用期工资最低不低于多少？', '不低于相同岗位最低档工资的 80%，且不低于当地最低工资标准。', '["劳动合同模板（2026 版）.docx"]');

INSERT INTO system_settings (tenant_id, setting_key, setting_value, value_type, description) VALUES
(1, 'brand.theme', 'ocean', 'string', '默认主题'),
(1, 'brand.accent', 'auto', 'string', '默认强调色'),
(1, 'brand.allow_user_theme', 'true', 'bool', '允许员工自定义外观'),
(1, 'security.password_min_length', '10', 'number', '密码最小长度'),
(1, 'security.login_max_attempts', '5', 'number', '登录失败锁定阈值'),
(1, 'security.session_timeout_minutes', '120', 'number', '会话超时'),
(1, 'security.mfa_enabled', 'true', 'bool', '双因子认证'),
(1, 'notice.channels', '["email","inbox","feishu"]', 'json', '通知渠道');

DROP TABLE IF EXISTS notifications;
CREATE TABLE notifications (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  type        VARCHAR(32)     NOT NULL DEFAULT 'system' COMMENT 'workflow / ai_task / system',
  title       VARCHAR(255)    NOT NULL,
  content     TEXT            DEFAULT NULL,
  link        VARCHAR(255)    DEFAULT NULL,
  is_read     TINYINT         NOT NULL DEFAULT 0,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notification_user (user_id, is_read, created_at)
) ENGINE=InnoDB COMMENT='站内通知';

DROP TABLE IF EXISTS user_sessions;
CREATE TABLE user_sessions (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      BIGINT UNSIGNED NOT NULL,
  sid          VARCHAR(64)     NOT NULL COMMENT 'JWT 会话标识',
  device       VARCHAR(128)    DEFAULT NULL,
  ip           VARCHAR(64)     DEFAULT NULL,
  user_agent   VARCHAR(255)    DEFAULT NULL,
  created_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked      TINYINT         NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_session_sid (sid),
  KEY idx_session_user (user_id, revoked)
) ENGINE=InnoDB COMMENT='登录设备会话';

DROP TABLE IF EXISTS user_preferences;
CREATE TABLE user_preferences (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       BIGINT UNSIGNED NOT NULL,
  default_model VARCHAR(32)     NOT NULL DEFAULT 'auto',
  answer_style  VARCHAR(32)     NOT NULL DEFAULT 'concise',
  default_kb_id BIGINT UNSIGNED DEFAULT NULL,
  notify_email  TINYINT         NOT NULL DEFAULT 1,
  notify_inapp  TINYINT         NOT NULL DEFAULT 1,
  notify_ai_task TINYINT        NOT NULL DEFAULT 1,
  language      VARCHAR(16)     NOT NULL DEFAULT 'zh-CN',
  timezone      VARCHAR(64)     NOT NULL DEFAULT 'Asia/Shanghai',
  date_format   VARCHAR(16)     NOT NULL DEFAULT '24h',
  updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_pref_user (user_id)
) ENGINE=InnoDB COMMENT='用户偏好';

-- 说明：
-- 1. 演示密码 123456 仅用于原型，生产必须使用真实 bcrypt/argon2 哈希。
-- 2. graph_json、params_schema、schema_json 使用 JSON 字段，便于前端设计器与 Agent 直接消费。
-- 3. 向量库（Milvus/Qdrant）中的向量与 document_chunks.vector_id 对应，可按文档重建。
-- 4. 多租户隔离依赖 tenant_id，生产建议叠加行级权限或独立 schema。
