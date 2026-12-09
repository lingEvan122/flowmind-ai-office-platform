# 智流 FlowMind · API 接口契约

| 项目 | 内容 |
|---|---|
| Base URL | `https://api.flowmind.example.com/api/v1` |
| 协议 | HTTPS + JSON；对话使用 SSE |
| 鉴权 | `Authorization: Bearer <JWT>` |
| 编码 | UTF-8 |
| 版本 | v1 |

---

## 1. 通用约定

### 1.1 响应结构

```json
{
  "code": 0,
  "message": "ok",
  "data": {},
  "trace_id": "tr_9f2c81a0"
}
```

- `code=0` 成功；非 0 为业务错误。
- HTTP 状态码：200 成功、201 创建、400 参数错误、401 未登录、403 无权限、404 不存在、409 冲突、429 限流、500 服务异常。

### 1.2 分页

请求：`?page=1&page_size=20`
响应：

```json
{
  "code": 0,
  "data": {
    "items": [],
    "total": 286,
    "page": 1,
    "page_size": 20
  }
}
```

### 1.3 错误码

| code | 说明 |
|---|---|
| 1001 | 参数校验失败 |
| 1002 | 验证码错误 |
| 1003 | 账号或密码错误 |
| 1004 | 账号锁定 |
| 2001 | 无权限访问 |
| 2002 | 文档不存在 |
| 2003 | 流程状态不允许该操作 |
| 3001 | 模型调用失败 |
| 3002 | 工具调用失败 |
| 4001 | 限流 |
| 5000 | 服务异常 |

### 1.4 幂等与限流

- 写接口支持 `Idempotency-Key` 请求头，24 小时内幂等（落库 `idempotency_keys`，按用户 + 端点去重）。
- 限流按用户维度：登录 20 次/分钟、验证码 60 次/分钟、对话 30 次/分钟、其他默认 600 次/分钟；超限返回 429 与 `Retry-After`。
- 限流优先使用 Redis 计数，本地开发未启用 Redis 时回退为进程内内存计数。
- 统一错误响应体：`{ "code": <业务码>, "message": "...", "detail": ..., "trace_id": "..." }`，`detail` 仅在调试模式展开。

---

## 2. 认证

### 2.1 获取验证码

`GET /auth/captcha`

```json
{
  "code": 0,
  "data": {
    "captcha_id": "cap_01HQ...",
    "image_base64": "data:image/png;base64,...",
    "expires_in": 120
  }
}
```

### 2.2 登录

`POST /auth/login`

```json
{
  "account": "linxiao",
  "password": "123456",
  "captcha_id": "cap_01HQ...",
  "captcha": "A7K2"
}
```

响应：

```json
{
  "code": 0,
  "data": {
    "access_token": "eyJ...",
    "refresh_token": "eyJ...",
    "expires_in": 7200,
    "user": {
      "id": 3,
      "name": "林晓",
      "role": "employee",
      "department": "人力资源部",
      "title": "招聘专员"
    }
  }
}
```

失败：`1002/1003/1004`，连续 5 次失败锁定 5 分钟。

登录成功同时写入 `Set-Cookie: flowmind_token=...; HttpOnly; SameSite=Lax; Path=/`（生产 HTTPS 下追加 `Secure`）。浏览器后续请求自动携带 Cookie；`access_token` 仍返回，供 CLI / pytest 以 `Authorization: Bearer` 调用。

### 2.3 当前用户

`GET /auth/me` → 用户、角色、权限点、菜单。

### 2.4 退出 / 刷新

- `POST /auth/logout`：吊销当前设备会话并清除登录 Cookie。
- `POST /auth/refresh`：预留；当前使用 12 小时长效 token + 会话吊销（改密/退出其他设备会递增 `token_version`）。
- 写请求若携带 `Origin`，必须是本站或 `CORS_ORIGINS` 白名单，否则返回 403（防 CSRF）。

### 2.5 个人设置

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/profile/summary` | 本周 AI 会话、待办数、可用知识库、最近登录、注销申请状态 |
| PATCH | `/profile` | 更新姓名、邮箱、岗位 |
| POST | `/profile/avatar` | 上传头像（保存为文件，返回 `/uploads/...` URL） |
| POST | `/auth/password` | 校验当前密码后修改，递增 token_version 并返回新 token |
| POST | `/auth/sessions/revoke-others` | 会话版本 +1，其他设备 token 立即失效，返回当前新 token |
| GET | `/auth/sessions` | 当前账号有效登录设备（设备、IP、最近活跃、是否当前设备） |
| POST | `/auth/sessions/{id}/revoke` | 单独退出某个设备会话 |
| GET | `/notifications` | 站内通知列表与未读数 |
| POST | `/notifications/read-all` | 全部标为已读 |
| POST | `/notifications/{id}/read` | 单条已读 |
| GET | `/deletion-requests` | 注销申请列表（管理员） |
| POST | `/deletion-requests/{uid}/approve` | 通过注销并停用账号、吊销全部会话 |
| POST | `/deletion-requests/{uid}/reject` | 驳回注销申请并通知用户 |
| GET | `/preferences` | 模型、回答风格、默认知识库、通知、时区、时间格式与语言 |
| PUT | `/preferences` | 部分更新上述偏好（语言支持 `zh-CN` / `en-US`） |
| GET | `/profile/export` | 导出个人资料、偏好、会话、流程与审计 JSON |
| POST | `/profile/delete-request` | 提交注销申请（可撤销，不立即停用） |
| POST | `/profile/delete-cancel` | 撤销注销申请 |

### 2.6 多租户、两步验证与 SSO

- JWT 增加 `tid`（租户 ID）声明；服务端按请求上下文自动为业务查询追加 `tenant_id` 条件，跨租户访问返回 404。
- 登录 / MFA / SSO 流程开始前清空租户上下文，避免旧 Cookie 干扰账号查找。

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/auth/mfa/setup` | 生成 TOTP 密钥与 otpauth URI |
| POST | `/auth/mfa/enable` | 校验 6 位动态码并开启 |
| POST | `/auth/mfa/disable` | 校验密码后关闭 |
| POST | `/auth/mfa/verify` | 登录二次验证（TOTP 或演示短信码） |
| GET | `/auth/sso/providers` | 可用的飞书 / OIDC 登录方式 |
| GET | `/auth/sso/feishu/login?redirect=` | 跳转飞书扫码/授权页 |
| GET | `/auth/sso/feishu/callback` | 飞书回调：换取用户信息、开户、写 Cookie |
| GET | `/auth/sso/oidc/login?redirect=` | 跳转 OIDC 授权页 |
| GET | `/auth/sso/oidc/callback` | OIDC 回调：code 换 token + JWKS 验签 |

SSO 回调成功后重定向到 `/index.html?sso=ok&redirect=pages/...`，前端用现有 Cookie 换取会话并跳转；未配置的 provider 不出现在登录页。

---

## 3. 文档与知识库

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/documents` | 列表（status/type/kb_id/keyword） |
| POST | `/documents` | 上传（multipart） |
| GET | `/documents/{id}` | 详情 + 切片摘要 |
| GET | `/documents/{id}/preview` | 全文预览（最多 2 万字符，超长标记 truncated） |
| POST | `/documents/{id}/reparse` | 重新解析 |
| DELETE | `/documents/{id}` | 删除并清理索引 |
| GET | `/knowledge-bases` | 知识库列表 |
| POST | `/knowledge-bases` | 新建知识库 |
| GET | `/knowledge-bases/{id}/members` | 成员 |
| POST | `/knowledge-bases/{id}/search-test` | 检索测试 |

上传示例：

```bash
curl -X POST /api/v1/documents \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@2026培训计划.pdf" \
  -F "kb_id=1" \
  -F "auto_index=true"
```

检索测试：

```json
{
  "query": "年假有多少天？",
  "top_k": 5
}
```

响应包含 `chunks[]`（doc_name、page、score、snippet）、`retrieval_ms`、`rerank_ms`。

---

## 4. AI 对话

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/conversations` | 会话列表 |
| POST | `/conversations` | 新建会话 |
| GET | `/conversations/{id}/messages` | 消息列表 |
| POST | `/chat/messages` | 发送消息（SSE） |
| POST | `/messages/{id}/feedback` | 有用/无用 |
| GET | `/messages/{id}/citations` | 引用详情 |

### 4.1 SSE 事件

请求：

```json
{
  "conversation_id": 12,
  "content": "帮我分析 Q4 人力成本",
  "model": "deepseek-chat",
  "kb_ids": [1, 2],
  "tool_mode": "auto"
}
```

响应 `text/event-stream`：

```
event: trace
data: {"step":"intent","ms":118}

event: trace
data: {"step":"retrieval","ms":246,"hits":14}

event: delta
data: {"text":"基于 Q4 人力成本台账，"}

event: citation
data: {"doc":"Q4 人力成本台账.xlsx","page":"Sheet1","score":0.86}

event: tool
data: {"name":"excel.write_report","status":"success","ms":860}

event: done
data: {"message_id":88,"tokens":2847,"latency_ms":1800}
```

### 4.2 人工确认

当流程需要确认时：

```
event: confirm
data: {"confirm_id":"cf_001","title":"调休申请待确认","workflow_id":"QX-2026-1207-021"}
```

前端调用：

`POST /chat/confirms/{confirm_id}`

```json
{ "action": "approve" }
```

---

## 5. 流程

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/workflows` | 流程定义列表 |
| GET | `/workflow-instances` | 实例列表（status/type） |
| GET | `/workflow-instances/{id}` | 详情 + 任务链 |
| POST | `/workflow-instances` | 发起流程 |
| POST | `/workflow-instances/{id}/tasks/{taskId}/approve` | 同意 |
| POST | `/workflow-instances/{id}/tasks/{taskId}/reject` | 驳回 |
| POST | `/workflow-instances/{id}/tasks/{taskId}/transfer` | 转交 |

发起示例：

```json
{
  "workflow_code": "reimburse",
  "form_data": {
    "amount": 3860,
    "category": "差旅",
    "description": "华东区客户拜访"
  }
}
```

审批：

```json
{ "comment": "同意，预算内。" }
```

驳回需 `comment` 必填。流程状态不允许时返回 `2003`。

---

## 6. 报告

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/reports` | 列表 |
| POST | `/reports/generate` | 生成（异步任务） |
| GET | `/reports/{id}` | 详情 |
| GET | `/reports/{id}/export?format=pdf` | 导出 |
| POST | `/reports/{id}/confirm` | 人工确认 |

生成请求：

```json
{
  "template": "monthly",
  "period": "2026-12",
  "data_sources": ["hr", "finance", "knowledge"],
  "auto_confirm": false
}
```

返回 `task_id` 与 `status=generating`，前端轮询或 WebSocket 获取进度。

---

## 7. 数据填报

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/form-templates` | 模板列表 |
| GET | `/form-templates/{id}` | 模板结构 |
| POST | `/form-submissions` | 保存草稿 / 提交 |
| POST | `/form-submissions/import` | 批量导入 |
| GET | `/form-submissions/{id}/validate` | 校验结果 |

校验错误示例：

```json
{
  "code": 1001,
  "message": "校验失败",
  "data": {
    "errors": [
      { "row": 3, "field": "current", "message": "在职数不能大于编制数" }
    ]
  }
}
```

---

## 8. 看板与评测

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/analytics/overview?range=7d` | 看板指标 |
| GET | `/analytics/trend` | 趋势 |
| GET | `/analytics/departments` | 部门分布 |
| GET | `/eval/datasets` | 评测集 |
| POST | `/eval/runs` | 发起评测 |
| GET | `/eval/runs/{id}` | 评测进度/结果 |
| GET | `/eval/compare` | 模型对比 |

评测指标响应：

```json
{
  "accuracy": 86.2,
  "recall_at5": 0.81,
  "hallucination": 4.2,
  "avg_latency_ms": 1800,
  "cost_per_query": 0.012,
  "dataset_size": 500,
  "caliber": "offline_demo"
}
```

---

## 9. 中台与后台

> 实际实现运行在 `/api` 前缀下（文档示例的生产网关会再叠加 `/v1`）。后台配置均落库并实时生效，保存后由权限缓存失效 + 前端重新拉取。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/platform/overview` | 模型 / Prompt / 工具 / MCP 汇总 |
| GET | `/platform/prompts` | Prompt 版本列表 |
| PATCH | `/platform/prompts/{name}` | 更新 Prompt 内容并记录版本（发布） |
| GET | `/platform/mcp` | MCP 连接器列表与工具数 |
| PATCH | `/platform/mcp/{name}/status` | 启用 / 停用（connected / disconnected） |
| GET | `/platform/tools` | Agent 工具列表 |
| PATCH | `/platform/tools/{name}/status` | 启用 / 停用工具 |
| POST | `/platform/mcp/{name}/test` | 真实 `list_tools` 测试连接 |
| GET | `/role-permissions` | 角色 × 权限点矩阵（admin / manager / employee） |
| PUT | `/role-permissions` | 覆盖保存权限矩阵，内置角色不可删除 |
| GET | `/settings` | 系统设置键值（企业名称、品牌主题、安全策略、通知文案） |
| PUT | `/settings` | 按 `items[]` 批量更新，校验键白名单 |
| GET | `/eval/datasets` | 评测集 |
| POST | `/eval/runs` | 发起真实检索评测（6 条内置用例），返回 accuracy / recall / latency |
| GET | `/eval/runs/{id}` | 评测进度 / 结果 |
| GET | `/users` | 用户分页列表（page / page_size / keyword） |
| POST | `/users` | 新增用户 |
| GET | `/audit-logs` | 审计分页列表（action / risk / 时间范围） |
| GET | `/audit-logs/verify` | 校验当前租户审计日志哈希链（valid / checked / broken_id） |
| GET | `/deletion-requests` | 注销申请列表 |
| POST | `/deletion-requests/{uid}/approve` | 通过注销并停用账号 |
| POST | `/deletion-requests/{uid}/reject` | 驳回注销申请 |

### 9.1 异步任务

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/reports/generate/async` | 提交异步报告生成，返回 `job_id` |
| GET | `/tasks/{job_id}` | 查询任务状态（queued / running / succeeded / failed）与结果 |

```json
{ "job_id": "job_8f2a...", "status": "queued" }
```

任务在进程内线程池执行，接口与 RQ / Celery 保持一致的 `submit()` 语义，可平滑替换为外部队列。同步接口 `POST /reports/generate` 仍保留，且支持 `Idempotency-Key`。

### 9.2 健康检查与指标

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health/live` | 存活探针，进程可用即 200 |
| GET | `/health/ready` | 就绪探针，检查 DB 与 Redis，返回 `{"status":"ok","db":"ok","redis":"ok\|disabled"}` |
| GET | `/metrics/prometheus` | Prometheus 文本指标（请求数、错误数、P50/P95 延迟、LLM 调用、RAG 命中） |

---

## 10. 安全要求

- 所有写接口校验 CSRF/Origin（浏览器场景）或使用 SameSite Cookie。
- 上传文件校验 MIME、扩展名、大小（≤50 MB）、病毒扫描。
- 文档下载使用预签名 URL，有效期 ≤10 分钟。
- 审计记录 `trace_id`、IP、UA、参数摘要（敏感字段脱敏）。
- 生产禁止返回堆栈；错误信息不泄露内部路径。

---

*文档结束 · v1.0.0*
