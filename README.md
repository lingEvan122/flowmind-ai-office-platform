# 智流 FlowMind

> AI 智能办公与企业流程自动化平台 · 企业级作品集项目  
> 三层业务架构 + AI 能力中台 + 真实后端最小闭环

## 一句话介绍

面向人力资源、行政、运营部门的企业级 AI 办公平台：员工可以问制度、读文档、生成周报月报、发起审批；主管可以审批和编排流程；管理员可以看数据、管权限、管 AI 模型与评测。

## 快速开始

### 方式一：真实后端（推荐）

```bash
cd backend
python -m pip install -r requirements.txt
python -m alembic upgrade head   # 建表 / 升级到最新迁移
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

打开 **http://127.0.0.1:8000/index.html**

- 前端、API、SQLite 数据库由同一个 FastAPI 服务提供，无需单独起前端。
- 迁移与演示数据自动执行；`alembic upgrade head` 对已有库幂等。
- 验证码为服务端生成；测试模式可通过 `APP_ENV=test` 使用 `TEST` 验证码。

演示账号（密码均为 `123456`）：

| 账号 | 角色 | 部门 |
|---|---|---|
| `linxiao` | 员工 | 人力资源部 |
| `chenmo` | 部门主管 | 人力资源部 |
| `wanglu` | 财务主管 | 财务部 |
| `yuqing` | 财务专员 | 财务部 |
| `hejing` | 会计 | 财务部 |
| `sunqian` | 采购专员 | 采购部 |
| `majun` | 采购经理 | 采购部 |
| `zhaomin` | 行政专员 | 行政部 |
| `zhengnan` | 法务主管 | 法务部 |
| `liubo` | 高级工程师 | 研发中心 |
| `guhao` | 研发工程师 | 研发中心 |
| `luoyi` | 运营专员 | 运营管理部 |
| `tangxin` | 销售代表 | 销售部 |
| `zhouyuan` | 系统管理员 | 信息技术部 |

### 方式二：纯前端 Mock（离线演示）

```bash
python -m http.server 8765
```

打开 **http://127.0.0.1:8765/index.html**。不依赖后端，使用内置 Mock 数据与脚本化 AI，适合断网演示。

### 方式三：Docker 一键启动（推荐演示）

```bash
docker compose up -d --build
```

打开 **http://127.0.0.1:8000**（初始账号 `zhouyuan / 123456`）。默认单容器：内置 SQLite（数据持久化在 `flowmind-data` 卷），无需任何外部依赖即可完整体验。

- 镜像一体化打包后端与前端静态资源，`docker build -t flowmind .` 也可单独构建。
- LLM 可选：`LLM_API_KEY` 不配置时 AI 自动回退本地脚本回答，页面功能完整。
- 可选接入 MySQL 8 / Redis 7（生产形态）：`docker compose --profile mysql up -d`，然后把 `DATABASE_URL` 指向 mysql 服务。

```bash
DATABASE_URL=mysql+pymysql://flowmind:flowmind-pass@mysql:3306/flowmind?charset=utf8mb4
REDIS_URL=redis://redis:6379/0
```

本地不用 Docker 也可以连接自建服务，在 `backend/.env` 中覆盖：

```bash
DATABASE_URL=mysql+pymysql://user:pass@127.0.0.1:3306/flowmind?charset=utf8mb4
REDIS_URL=redis://127.0.0.1:6379/0
```

未配置 `REDIS_URL` 或 Redis 不可用时，限流、权限缓存、异步任务自动回退为进程内实现，便于本地开发。


### 多角色并排演示（同一浏览器多窗口）

同一个浏览器默认共享登录 Cookie，多个标签页会互相顶掉登录态。要同时查看员工 / 主管 / 财务 / 管理员，可为每个角色使用独立的浏览器配置目录：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\open_multi_role.ps1
```

- 会用独立 `user-data-dir` 打开 4 个 Chrome/Edge 窗口，并自动带上 `?account=linxiao|chenmo|wanglu|zhouyuan` 预填账号（验证码仍需手动输入）。
- 每个窗口登录态独立、互不影响；首次登录后该窗口会记住账号。
- 加 `-DryRun` 可先检查浏览器与地址，不实际开窗口；也可用 `-Roles linxiao,chenmo,zhouyuan` 自定义。

## 核心能力

- **登录与权限**：服务端图形验证码、bcrypt 密码、JWT + HttpOnly Cookie、接口级 RBAC、登录失败 5 次锁定 5 分钟、会话吊销、审计日志。
- **多租户**：`tenants` 表 + 请求级租户上下文，业务数据（用户、知识库、文档、流程、报告、会话、通知、任务、审计）按 `tenant_id` 自动隔离；JWT 携带 `tid`，跨租户访问返回 404。
- **企业登录**：TOTP 两步验证（绑定/开启/关闭 + 登录二次验证）、飞书扫码/授权登录、通用 OIDC（JWKS 验签）；未配置对应凭据时自动隐藏入口。
- **安全加固**：Cookie 登录态（SameSite=Lax）、完整 CSP、写请求 Origin 校验、上传病毒扫描（ClamAV 或 EICAR/危险扩展名规则）、PII 邮箱加密落库 + 列表脱敏、审计日志 SHA-256 哈希链可校验、`pip-audit` 0 已知漏洞。审批按 `user_id` 校验（改名无法冒名），`WorkflowTask` 纳入租户隔离，后台任务还原租户上下文，`/bootstrap` 按角色裁剪用户/审计/模型等敏感数据；生产环境弱 `JWT_SECRET` 拒绝启动，演示种子仅在 `SEED_DEMO=1` 时写入。
- **AI 助手**：DeepSeek-Chat 主 + 本地 Qwen2.5-7B 备，SSE 流式回答；bge-m3 向量检索；引用溯源、Agent 工具调用、人工确认。引用与回答强绑定（只标注回答实际引用的切片，低置信明确提示未命中、不编造），MCP 工具为真实调用，人工确认会真实创建调休审批单。
- **个人设置**：真实资料保存与头像文件上传、部门/岗位联动下拉（目录来自部门表与员工实际部门，保存时校验）、默认模型（自动 / DeepSeek / 本地 Qwen）、回答风格、默认知识库、通知偏好、时区与时间格式、外观主题；支持修改密码、TOTP 两步验证、登录设备管理与单独退出、导出个人数据与注销申请。
- **通知中心**：流程待办/通过/驳回、报告生成等事件写入站内通知；顶栏铃铛展示未读并支持全部已读；配置 SMTP 发邮件、企业微信/飞书群机器人 Webhook。
- **注销审批**：管理员在「用户与权限 → 注销申请」中可通过并停用账号，或驳回并通知用户。
- **权限真实生效**：角色权限矩阵写入数据库，接口鉴权实时读取；修改后立即影响访问。
- **后台配置落库**：企业信息、品牌、通知、安全策略、Prompt 版本、模型/MCP/Agent 开关均可持久化并审计；AI 中台的模型启停、新建 Agent 工具（写入 agent_tools 表）、「测试连接」（读取真实模型/MCP/工具状态）、「重建索引」（重算切片向量并返回真实规模与耗时）、MCP 连接（走真实测试接口）与设置页升级意向均真实落库。
- **API 治理**：统一错误码与 Trace ID、分页规范、幂等键、登录/接口限流、安全响应头。
- **可观测性**：`/api/health/live`、`/api/health/ready`、`/api/metrics/prometheus`（请求/错误/延迟/任务队列/AI Token）、慢请求日志；OpenTelemetry Trace（Tempo）、Loki 日志聚合、Sentry 错误追踪均可开关；指标采用标准 Counter/Histogram，5xx 比例与 P95 延迟告警口径准确；`EvalRun` 已纳入租户隔离。
- **工程化**：Alembic 迁移（含可回滚的 0002：节点日志 / 租户字段）、MySQL 8 + Redis 7 + RQ Worker、K8s/Helm（HPA/PDB/蓝绿/金丝雀）、多环境配置分层、GitHub Actions（ruff + pytest 覆盖率门禁 + Playwright E2E + Bandit + pip-audit + Trivy + ZAP）。
- **文档中心**：上传 PDF / Word / Excel / TXT / 图片，自动解析、OCR（扫描 PDF/图片）、切片、入库；保留原件并支持下载原文、跨知识库移动与软删除；全文预览；知识库归属。
- **单据材料库**：内置 `materials/` 仓库，启动自动生成并入库存放发票、报销单、合同、采购申请单、报价单、入职/离职申请表、交接清单等 18 份样例材料；流程详情的「AI 单据预审」可直接点击材料卡预览原文。
- **报告中心**：按模板与数据源生成报告，返回真实报告内容，支持预览、导出 Markdown / Word（python-docx）与删除。
- **流程中心**：待办、详情、同意/驳回/转交；后端持久化；报销由 LangGraph 编排，另有请假、采购、合同、入职、离职、用印等模板审批链。四类流程的「AI 单据预审」会展示具体材料（发票+报销单、合同文本、采购申请单+报价单、入职申请表+材料清单）、字段抽取与校验结论。**仅当前节点处理人可审批（管理员可代办）**，其他人在列表与详情中只读并提示等待；材料卡支持「原件影像 / 识别字段 / 原文」三视图，每条校验可点「依据」溯源到对应原件；执行轨迹中每个节点可点击查看输入、AI 建议、依据材料、识别字段、校验结论与处理记录，LangGraph 检查点持久化到 SQLite，重启不丢断点；**发起人可在流程完成前撤回自己发起的流程**（待办作废、已审批记录保留）。
- **MCP 集成**：本地 MCP Server（飞书人事）通过 stdio 真客户端连接，AI 助手可实时查询年假余额；管理后台“测试连接”返回真实工具清单与延迟。
- **流程设计器**：节点面板、画布连线、属性面板、试运行、发布。
- **数据填报**：在线表格、校验、汇总、批量导入。
- **知识空间**：知识库、文档、成员权限、检索测试（私有库对员工隔离）。
- **数据看板**：AI 使用、流程效率、部门分布、成本、排行。
- **管理后台**：用户与角色、审计日志（哈希链校验）、AI 评测、模型/Prompt/MCP/Agent 工具、系统设置。AI 评测按真实集计算 **Recall@5、答案要点命中率、无引用率**（离线规则口径，不再推算幻觉率）；可选 **LLM-as-judge**：调用主/备模型按忠实度与相关性对每条回答打分（0-10），均分随评测记录持久化，模型不可用时自动退回纯规则口径。
- **国际化**：中英文一键切换，覆盖登录与 15 个页面；新增日期/数字/相对时间格式化与图表标签本地化，语言偏好写入后端。
- **主题系统**：4 套预设 × 明暗 × 8 种强调色，localStorage 持久化。

## 技术架构

```
前端：原生 HTML / CSS / JS（15 个页面，零构建）
后端：FastAPI + SQLAlchemy + SQLite（本地）/ MySQL 8（生产）
租户：tenants + 请求级 tenant_id + ORM 自动过滤
认证：JWT/HttpOnly Cookie + TOTP + 飞书/OIDC SSO
AI：DeepSeek-Chat 主 + 本地 Qwen2.5-7B 备 + bge-m3 向量检索 + 关键词混合 + 脚本回退
编排：LangGraph 状态图（报销审批、人工中断/恢复）+ MCP stdio 客户端
异步：Redis + RQ Worker（未配置 Redis 时回退持久化任务表 + 线程）
观测：Prometheus + Grafana + Tempo(OTel) + Loki/Promtail + Sentry（可选）
交付：Docker Compose、K8s/Helm（蓝绿/金丝雀）、多环境 .env 分层
国际化：运行时词典 + MutationObserver + 日期/数字格式化
工程：pytest、Playwright、locust、Bandit、pip-audit、Trivy、ZAP、GitHub Actions
```

详细设计见 [系统架构设计](docs/01-系统架构设计.md)。

## 目录结构

```
.
├─ index.html / pages/          前端页面
├─ assets/                      设计系统、组件、页面脚本
├─ backend/
│  ├─ app/                      FastAPI 应用
│  │  ├─ routers/               认证、看板、文档、流程、报告、聊天、后台
│  │  ├─ services/              RAG、LLM、解析、权限、缓存、异步任务、序列化
│  │  ├─ models.py              SQLAlchemy 模型
│  │  └─ seed.py                演示数据
│  ├─ tests/                    pytest 接口测试（48 条，含 AI 多轮上下文/会话隔离/MCP 防越权/LLM 评审边界用例）
│  ├─ tests_e2e/                Playwright 端到端测试
│  └─ loadtest/                 locust 压测脚本与报告
├─ deploy/                      Nginx、Prometheus 告警、Grafana 面板
├─ database/schema.sql          MySQL 生产建表脚本
├─ docs/                        架构、数据库、API、部署、测试
├─ Dockerfile / docker-compose.yml
└─ PRD.md / prd.html            产品需求文档
```

## 真实模型：DeepSeek 主 + 本地 Qwen 备

项目采用主备策略，配置在 `.env`（已加入 `.gitignore`）：

```bash
# 主模型
LLM_API_KEY=sk-你的DeepSeekKey
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat

# 备用模型（本地 Ollama）
LLM_FALLBACK_API_KEY=ollama
LLM_FALLBACK_BASE_URL=http://127.0.0.1:11434/v1
LLM_FALLBACK_MODEL=qwen2.5:7b

# 向量检索
EMBEDDING_ENABLED=1
EMBEDDING_URL=http://127.0.0.1:11434/api/embed
EMBEDDING_MODEL=bge-m3
```

- 问答：优先 DeepSeek-Chat；超时、断网、Key 失效自动切本地 Qwen2.5-7B；两者都不可用才回退脚本。
- 检索：bge-m3 1024 维向量 + 关键词混合检索。
- 实测：同一 HR 制度问题，DeepSeek 约 3.3 秒，本地 Qwen 约 10–12 秒。
- 本地 Ollama 准备：

```bash
ollama serve
ollama pull qwen2.5:7b
ollama pull bge-m3
```

## 短信二次验证（已关闭，预留）

- 当前 `.env` 配置 `SMS_MFA_ENABLED=0`，登录只需账号密码 + 图形验证码。
- 功能代码保留：开启后管理员登录会追加短信验证码环节（演示码 `123456`）。
- 未接真实短信商，后续接入阿里云/腾讯云短信即可替换。

## 测试与压测

```bash
cd backend

# 接口测试（48 条，覆盖率 73%+，CI 门禁 70%）
python -m pytest tests -q --cov=app --cov-report=term

# 端到端测试（自动拉起 8011 测试服务；登录 / 16 页冒烟 / AI 多轮 / 报告 / 审批 / 发布新版本）
python -m pytest tests_e2e -q

# 压测（需先以 APP_ENV=test 启动 8012 测试服务）
python -m locust -f loadtest/locustfile.py --headless -u 50 -r 10 -t 3m \
  --host http://127.0.0.1:8012 --html loadtest/report.html --csv loadtest/result
```

接口测试覆盖（41 条）：健康 / 就绪 / Prometheus、验证码、登录成功与失败锁定、Cookie 登录态、跨站写请求拦截、RBAC 越权、多租户隔离、TOTP 两步验证、飞书 SSO、PII 加密与脱敏、审计哈希链篡改检测、病毒扫描、文档全文预览、文档跨知识库移动、报告 Markdown/Word 导出与删除、多节点审批链、IM Webhook、bootstrap、文档上传、流程审批、报告生成与异步任务、SSE 多轮问答、RAG 权限隔离、幂等键、分页、通知、会话吊销、部门岗位目录与个人资料更新、错误响应格式、安全响应头。

压测结果：
- SQLite WAL（50 并发 / 3 分钟）：4,285 次请求，**0 失败**，23.85 req/s；非 SSE P95 ≤ 67ms。
- MySQL 8 + Redis（50 并发 / 3 分钟）：4,077 次请求，**0 失败**，22.71 req/s；非 SSE P95 ≤ 280ms。
- 报告见 `backend/loadtest/report.html` 与 `report-mysql.html`。

## 监控与日志（Docker Compose）

```bash
docker compose up -d --build
```

| 服务 | 地址 | 说明 |
|---|---|---|
| 应用 | http://127.0.0.1:8000 | FastAPI + 前端 + MySQL + Redis |
| Prometheus | http://127.0.0.1:9090 | 抓取 `/api/metrics/prometheus`，加载 `deploy/prometheus/alerts.yml` |
| Grafana | http://127.0.0.1:3000 | 匿名可访问，预置「FlowMind 运行监控」面板与 Loki/Tempo 数据源 |
| Tempo | http://127.0.0.1:3200 | OpenTelemetry Trace（OTLP HTTP 4318） |
| Loki / Promtail | http://127.0.0.1:3100 | 采集 `flowmind-*` 容器日志并按 trace_id 查询 |
| Sentry | 外部 | 配置 `SENTRY_DSN` 后自动上报错误 |
| RQ Worker | — | `flowmind-worker` 容器消费 `flowmind` 队列 |

告警规则：API 掉线、5xx 比例 > 5%、平均延迟 > 1s、任务积压 > 20、10 分钟任务失败 > 5 次。

容器路径已实测：镜像构建（含 tesseract OCR）、MySQL 8 建表与登录、RQ Worker 消费异步报告、Prometheus target up、Grafana 三个数据源、Tempo 收到 Trace、Loki 推送与查询成功。

## Kubernetes

```bash
helm upgrade --install flowmind deploy/k8s/helm/flowmind -n flowmind-prod \
  -f deploy/k8s/helm/flowmind/values-prod.yaml
```

- Chart 含 API/Worker Deployment、Service、Ingress、ConfigMap、Secret、HPA、PDB、ServiceAccount。
- 发布策略：`rollout.strategy=rolling|blueGreen|canary`，蓝绿通过 activeColor 切流，金丝雀通过 Ingress `canary-weight` 放量。
- 多环境：`values-dev.yaml` / `values-staging.yaml` / `values-prod.yaml`；应用侧支持 `.env` + `.env.{APP_ENV}` 分层。
- 校验：`helm lint` 与三套 values 的 `helm template` 均通过（详见 `deploy/k8s/README.md`）。

## API 速览

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查 |
| GET | `/api/auth/captcha` | 服务端验证码 |
| POST | `/api/auth/login` | 登录，返回 JWT 并写入 HttpOnly Cookie |
| GET | `/api/bootstrap` | 一次性拉取前端全量数据 |
| GET/POST | `/api/documents` | 文档列表 / 上传解析（保留原件） |
| PATCH/DELETE | `/api/documents/{id}` | 跨知识库移动 / 软删除 |
| GET | `/api/documents/{id}/download` | 下载原件 |
| GET | `/api/profile/departments` | 部门与岗位目录（个人设置下拉） |
| GET | `/api/workflows` | 流程列表 |
| POST | `/api/workflows/{id}/approve` | 审批同意 |
| POST | `/api/reports/generate` | 生成报告 |
| GET/DELETE | `/api/reports/{id}` | 报告详情 / 删除 |
| GET | `/api/reports/{id}/export` | 导出 Markdown / Word |
| POST | `/api/chat/stream` | SSE 问答（真实模型/回退） |
| GET/PATCH | `/api/profile` | 个人汇总 / 更新资料 |
| POST | `/api/profile/avatar` | 上传头像（保存为文件并返回 URL） |
| POST | `/api/auth/password` | 修改密码（旧 token 立即失效） |
| GET/POST | `/api/auth/sessions` | 登录设备列表 / 单独吊销 |
| GET/POST | `/api/notifications` | 站内通知列表 / 已读 |
| GET | `/api/deletion-requests` | 注销申请列表（管理员） |
| GET | `/api/preferences` | 模型、通知、时区等个人偏好 |
| GET | `/api/profile/export` | 导出个人数据 |
| GET/PUT | `/api/role-permissions` | 角色权限矩阵 |
| GET/PUT | `/api/settings` | 系统设置读取 / 保存 |
| PATCH | `/api/platform/prompts/{name}` | Prompt 内容与版本 |
| POST | `/api/reports/generate/async` | 异步生成报告（返回 job_id） |
| GET | `/api/tasks/{job_id}` | 异步任务状态 |
| GET | `/api/health/ready` | 数据库 / Redis 就绪检查 |
| GET | `/api/metrics/prometheus` | Prometheus 指标 |
| POST | `/api/auth/mfa/setup` | 生成 TOTP 密钥 |
| POST | `/api/auth/mfa/enable` | 校验动态码并开启两步验证 |
| POST | `/api/auth/mfa/disable` | 关闭两步验证 |
| GET | `/api/auth/sso/providers` | 可用的飞书 / OIDC 登录方式 |
| GET | `/api/auth/sso/feishu/login` | 跳转飞书扫码/授权 |
| GET | `/api/auth/sso/oidc/login` | 跳转企业 OIDC 登录 |
| GET | `/api/documents/{id}/preview` | 文档全文预览 |
| GET | `/api/audit-logs/verify` | 校验审计日志哈希链 |
| GET | `/api/workflows` | 流程列表（含请假/采购/合同/入职/离职/用印模板） |
| GET | `/api/users` | 用户列表（管理员） |
| GET | `/api/audit-logs` | 审计日志（管理员） |
| GET | `/api/metrics` | 运行指标 |

完整契约见 [API 接口契约](docs/03-API接口契约.md)。

## 文档

- [项目总览（一页纸）](docs/00-项目总览.md)
- [PRD](PRD.md) / [PRD 阅读版](prd.html)
- [系统架构设计](docs/01-系统架构设计.md)
- [数据库设计](docs/02-数据库设计.md) / [MySQL 脚本](database/schema.sql)
- [API 接口契约](docs/03-API接口契约.md)
- [部署与运维指南](docs/04-部署与运维指南.md)
- [测试报告](docs/05-测试报告.md)
- [面试讲稿与追问](docs/08-面试讲稿与追问.md)

## 说明

- 全部企业、人员、业务数据均为虚构演示数据。
- AI 指标为「自建 500 条问答集 · 离线评测 / 演示环境」口径，不代表生产效果。
- 生产环境请修改 `JWT_SECRET`、使用 MySQL、关闭演示账号、配置 HTTPS 与备份。
