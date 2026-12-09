/* =========================================================
   FlowMind Mock Data — 智流 FlowMind / 晨宇科技集团
   所有人物、组织、数据均为演示用虚构数据
   ========================================================= */
(function (global) {
  "use strict";

  var USERS = {
    linxiao: {
      id: "linxiao",
      account: "linxiao",
      password: "123456",
      name: "林晓",
      role: "employee",
      roleLabel: "员工",
      title: "招聘专员",
      dept: "人力资源部",
      email: "linxiao@chenyu-tech.com",
      tone: 1,
      initials: "林"
    },
    chenmo: {
      id: "chenmo",
      account: "chenmo",
      password: "123456",
      name: "陈默",
      role: "manager",
      roleLabel: "部门主管",
      title: "人力资源部主管",
      dept: "人力资源部",
      email: "chenmo@chenyu-tech.com",
      tone: 2,
      initials: "陈"
    },
    zhouyuan: {
      id: "zhouyuan",
      account: "zhouyuan",
      password: "123456",
      name: "周远",
      role: "admin",
      roleLabel: "系统管理员",
      title: "平台管理员",
      dept: "信息技术部",
      email: "zhouyuan@chenyu-tech.com",
      tone: 4,
      initials: "周"
    }
  };

  var ORG = {
    name: "晨宇科技集团",
    short: "晨宇科技",
    industry: "智能制造 · 企业服务",
    headcount: 1286,
    plan: "集团版",
    departments: 9,
    knowledgeBases: 12,
    environment: "演示环境"
  };

  var KPI = [
    { key: "todo", label: "待我处理", value: "6", unit: "项", trend: "+2", trendDir: "up", hint: "较昨日新增 2 项", icon: "clipboard", tone: "brand" },
    { key: "running", label: "进行中流程", value: "3", unit: "条", trend: "-1", trendDir: "down", hint: "平均处理时长 2.4h", icon: "workflow", tone: "info" },
    { key: "chat", label: "本周 AI 会话", value: "42", unit: "次", trend: "+18%", trendDir: "up", hint: "较上周提升 18%", icon: "sparkles", tone: "violet" },
    { key: "hit", label: "知识命中率", value: "86.4", unit: "%", trend: "+3.2pt", trendDir: "up", hint: "近 7 天离线评测口径", icon: "target", tone: "success" }
  ];

  var TODOS = [
    {
      id: "todo-1",
      type: "报销审批",
      typeTone: "info",
      title: "差旅费用报销 · 张一凡",
      meta: "¥3,860.00 · 华东区客户拜访",
      node: "财务复核",
      time: "等待 2 小时",
      urgent: true,
      avatar: "张",
      tone: 3
    },
    {
      id: "todo-2",
      type: "合同审批",
      typeTone: "warning",
      title: "云服务年度采购合同",
      meta: "¥286,000.00 · 供应商：星云计算",
      node: "法务审查",
      time: "AI 风险提示 1 项",
      urgent: true,
      avatar: "采",
      tone: 5
    },
    {
      id: "todo-3",
      type: "入职办理",
      typeTone: "brand",
      title: "王思远 · 研发中心高级工程师",
      meta: "入职日期 12-09 · 材料核验 4/5",
      node: "人工确认",
      time: "今天 17:00 前",
      urgent: false,
      avatar: "王",
      tone: 4
    },
    {
      id: "todo-4",
      type: "采购申请",
      typeTone: "success",
      title: "行政办公设备补充采购",
      meta: "¥42,500.00 · 显示器 / 人体工学椅",
      node: "部门主管",
      time: "等待 5 小时",
      urgent: false,
      avatar: "行",
      tone: 2
    },
    {
      id: "todo-5",
      type: "报表确认",
      typeTone: "neutral",
      title: "11 月人力成本月报",
      meta: "AI 已生成初稿 · 待你确认 3 处数据",
      node: "人工确认",
      time: "今天 18:00 前",
      urgent: false,
      avatar: "AI",
      tone: 1
    },
    {
      id: "todo-6",
      type: "权限申请",
      typeTone: "danger",
      title: "生产数据库只读权限",
      meta: "申请人：刘博 · 研发中心",
      node: "安全审批",
      time: "等待 26 分钟",
      urgent: false,
      avatar: "刘",
      tone: 5
    }
  ];

  var REPORTS = [
    { id: "r1", name: "2026 年 11 月人力资源月报", type: "月报", status: "已完成", time: "今天 09:24", pages: 12, by: "AI + 林晓" },
    { id: "r2", name: "第 49 周人力资源部周报", type: "周报", status: "草稿", time: "昨天 18:40", pages: 4, by: "AI" },
    { id: "r3", name: "11 月经营分析会 · 会议纪要", type: "会议纪要", status: "已归档", time: "12-04 16:20", pages: 3, by: "AI + 陈默" },
    { id: "r4", name: "Q4 人力成本预测报告", type: "分析报告", status: "生成中", time: "今天 10:02", pages: 8, by: "AI", progress: 68 }
  ];

  var DOCUMENTS = [
    { id: "d1", name: "2025 薪酬福利管理制度.pdf", type: "pdf", size: "3.2 MB", pages: "42 页", status: "已解析", chunks: 186, updated: "12-06 14:22", owner: "人力资源部" },
    { id: "d2", name: "员工入职指引 V3.docx", type: "word", size: "860 KB", pages: "18 页", status: "已解析", chunks: 64, updated: "12-05 10:10", owner: "人力资源部" },
    { id: "d3", name: "组织架构与岗位说明.xlsx", type: "excel", size: "1.4 MB", pages: "6 Sheet", status: "已解析", chunks: 92, updated: "12-03 09:35", owner: "人力资源部" },
    { id: "d4", name: "差旅费用报销标准.pdf", type: "pdf", size: "1.1 MB", pages: "12 页", status: "解析中", chunks: 41, updated: "今天 10:18", owner: "财务部", progress: 86 },
    { id: "d5", name: "劳动合同模板（2026 版）.docx", type: "word", size: "420 KB", pages: "9 页", status: "已解析", chunks: 28, updated: "11-28 16:40", owner: "法务部" },
    { id: "d6", name: "2026 校园招聘执行方案.pdf", type: "pdf", size: "2.6 MB", pages: "24 页", status: "待解析", chunks: 0, updated: "今天 09:52", owner: "人力资源部" }
  ];

  var WORKFLOWS = [
    { id: "FX-2026-1207-018", type: "费用报销", title: "华东区客户拜访差旅报销", initiator: "张一凡", dept: "销售部", amount: "¥3,860.00", node: "财务复核", status: "审批中", statusTone: "warning", time: "今天 08:42", progress: 60 },
    { id: "CT-2026-1207-006", type: "合同审批", title: "云服务年度采购合同", initiator: "孙倩", dept: "采购部", amount: "¥286,000.00", node: "法务审查", status: "AI 风险提示", statusTone: "danger", time: "今天 09:15", progress: 45 },
    { id: "CG-2026-1207-011", type: "采购申请", title: "行政办公设备补充采购", initiator: "赵敏", dept: "行政部", amount: "¥42,500.00", node: "部门主管", status: "审批中", statusTone: "warning", time: "今天 09:40", progress: 30 },
    { id: "RZ-2026-1207-003", type: "入职办理", title: "王思远 · 研发中心入职", initiator: "林晓", dept: "人力资源部", amount: "—", node: "材料核验", status: "待人工确认", statusTone: "brand", time: "今天 10:05", progress: 75 },
    { id: "FX-2026-1206-032", type: "费用报销", title: "团队建设活动费用", initiator: "陈默", dept: "人力资源部", amount: "¥1,280.00", node: "已完成", status: "已通过", statusTone: "success", time: "昨天 17:20", progress: 100 },
    { id: "LZ-2026-1204-002", type: "离职办理", title: "李萌 · 运营管理部离职交接", initiator: "林晓", dept: "人力资源部", amount: "—", node: "已完成", status: "已归档", statusTone: "neutral", time: "12-04 15:10", progress: 100 }
  ];

  var TEAM_FEED = [
    { who: "陈默", action: "审批通过", target: "采购申请 CG-2026-1206-008", time: "12 分钟前", icon: "check-circle", tone: "success" },
    { who: "王璐", action: "在合同审批中添加了评论", target: "CT-2026-1207-006", time: "38 分钟前", icon: "message-square", tone: "info" },
    { who: "AI 助手", action: "生成了", target: "2026 年 11 月人力资源月报", time: "1 小时前", icon: "sparkles", tone: "brand" },
    { who: "周远", action: "更新了 MCP 连接器", target: "用友 U8 · v2.4.1", time: "2 小时前", icon: "plug", tone: "violet" },
    { who: "林晓", action: "上传并解析了", target: "2025 薪酬福利管理制度.pdf", time: "昨天 14:22", icon: "upload", tone: "neutral" }
  ];

  var SCHEDULES = [
    { time: "10:00", title: "人力资源周例会", meta: "线上会议 · 8 人", tone: "brand", now: false },
    { time: "14:00", title: "校招面试 · 研发中心", meta: "3 位候选人 · 会议室 A3", tone: "info", now: true },
    { time: "16:30", title: "与法务确认合同条款", meta: "线下 · 2 人", tone: "violet", now: false }
  ];

  var AI_INSIGHTS = [
    { icon: "alert-triangle", tone: "warning", title: "合同条款风险", text: "《云服务年度采购合同》第 8.2 条自动续约条款缺少提前 30 天书面通知约定，建议补充。" },
    { icon: "trending-up", tone: "success", title: "流程效率提升", text: "费用报销平均处理时长由 3.6h 降至 2.4h，AI 单据预审减少了 41% 的人工核对。" }
  ];

  var FLOW_TREND = {
    days: ["12-01", "12-02", "12-03", "12-04", "12-05", "12-06", "12-07"],
    started: [18, 24, 21, 28, 26, 14, 19],
    completed: [15, 21, 19, 25, 24, 13, 16]
  };

  var KNOWLEDGE_SOURCES = [
    { id: "k1", doc: "2025 薪酬福利管理制度.pdf", page: "第 12 页", score: 0.92, snippet: "员工累计工作满 1 年不满 10 年的，年休假 5 天；满 10 年不满 20 年的，年休假 10 天……", type: "pdf" },
    { id: "k2", doc: "员工考勤与假期管理办法.docx", page: "第 4 页", score: 0.89, snippet: "调休申请需提前 3 个工作日提交，经直属主管与人力资源部双重确认后生效。", type: "word" },
    { id: "k3", doc: "Q4 人力成本台账.xlsx", page: "Sheet「月度汇总」", score: 0.86, snippet: "10-12 月人力成本分别为 286.4 万、301.2 万、预计 312.8 万，环比增长 3.8%。", type: "excel" },
    { id: "k4", doc: "2025 组织架构调整通知.docx", page: "第 2 页", score: 0.81, snippet: "研发中心下设平台组、应用组与数据组，新增编制 12 人，于 11 月 1 日起生效。", type: "word" },
    { id: "k5", doc: "劳动合同模板（2026 版）.docx", page: "第 7 页", score: 0.77, snippet: "试用期工资不低于本单位相同岗位最低档工资的 80%，且不低于当地最低工资标准。", type: "word" }
  ];

  var MCP_CONNECTORS = [
    { name: "飞书人事", desc: "组织架构 / 假期余额 / 花名册", status: "已连接", latency: "86 ms", tools: 12, icon: "users", tone: "success" },
    { name: "企业微信", desc: "消息通知 / 审批同步", status: "已连接", latency: "98 ms", tools: 8, icon: "message-circle", tone: "success" },
    { name: "用友 U8", desc: "财务凭证 / 费用单据", status: "已连接", latency: "142 ms", tools: 16, icon: "database", tone: "success" },
    { name: "SAP S/4HANA", desc: "供应链与主数据", status: "未连接", latency: "—", tools: 0, icon: "server", tone: "neutral" },
    { name: "钉钉", desc: "考勤与待办同步", status: "未连接", latency: "—", tools: 0, icon: "zap", tone: "neutral" }
  ];

  var AGENT_TOOLS = [
    { name: "hr.get_leave_balance", desc: "查询员工年假 / 调休余额", calls: 128, success: 98.4 },
    { name: "finance.query_expense", desc: "查询报销单与付款状态", calls: 86, success: 97.1 },
    { name: "kb.search", desc: "企业知识库混合检索", calls: 642, success: 99.2 },
    { name: "workflow.create_instance", desc: "发起审批 / 流程实例", calls: 54, success: 96.3 },
    { name: "excel.write_report", desc: "生成并写入 Excel 报表", calls: 39, success: 94.8 },
    { name: "mcp.feishu.send_message", desc: "通过飞书发送通知", calls: 72, success: 99.6 }
  ];

  var CHAT_SESSIONS = [
    { id: "s1", title: "Q4 人力成本分析与月报", time: "10:02", active: true, tag: "RAG + Agent" },
    { id: "s2", title: "年假余额与调休申请", time: "昨天", active: false, tag: "MCP" },
    { id: "s3", title: "校招 JD 优化建议", time: "昨天", active: false, tag: "Prompt" },
    { id: "s4", title: "差旅报销标准解读", time: "12-05", active: false, tag: "RAG" },
    { id: "s5", title: "会议纪要结构化", time: "12-04", active: false, tag: "Agent" }
  ];

  var SCRIPTS = {
    cost: {
      question: "帮我分析 Q4 人力成本变化，并生成本月人力成本月报",
      retrieval: [
        { label: "意图识别", detail: "数据分析 · 报告生成", ms: 118, icon: "brain" },
        { label: "查询改写", detail: "Q4 人力成本 环比 同比 部门拆解", ms: 92, icon: "edit" },
        { label: "混合检索", detail: "向量召回 12 条 · BM25 召回 8 条 → 合并 14 条", ms: 246, icon: "search" },
        { label: "重排", detail: "bge-reranker-v2 · Top5 保留", ms: 108, icon: "layers" },
        { label: "生成", detail: "deepseek-flash · 1,842 tokens", ms: 1240, icon: "sparkles" }
      ],
      answer:
        '<h3>Q4 人力成本分析结论</h3>' +
        "<p>基于 <strong>Q4 人力成本台账</strong> 与 <strong>组织架构调整通知</strong>，10–12 月人力成本呈温和上升趋势，主要由研发中心扩编与年终奖计提驱动。</p>" +
        '<table><thead><tr><th>月份</th><th>人力成本</th><th>环比</th><th>主要变动</th></tr></thead><tbody>' +
        "<tr><td>10 月</td><td>¥286.4 万</td><td>+2.1%</td><td>研发中心新增 6 人</td></tr>" +
        "<tr><td>11 月</td><td>¥301.2 万</td><td>+5.2%</td><td>校招提前批入职 9 人</td></tr>" +
        "<tr><td>12 月（预计）</td><td>¥312.8 万</td><td>+3.8%</td><td>年终奖计提约 18.6 万</td></tr>" +
        "</tbody></table>" +
        '<h3>三点建议</h3>' +
        "<ul><li><strong>编制控制：</strong>研发中心编制使用率已达 94%，建议 Q1 暂缓非核心岗位扩编。</li>" +
        "<li><strong>成本结构：</strong>固定薪酬占比 78.4%，高于集团 75% 的管控线，可适度提高绩效浮动比例。</li>" +
        "<li><strong>人效指标：</strong>人均产出环比提升 6.8%，高于成本增速，整体投入产出健康。</li></ul>" +
        '<blockquote>本结论来自离线评测口径的演示数据，正式报告请在「报告中心」确认后导出。</blockquote>',
      citations: ["k1", "k3", "k4"],
      followups: ["把结论整理成月报 PPT 大纲", "按部门拆分 12 月人力成本", "对比去年同期数据"],
      toolCall: {
        name: "excel.write_report",
        channel: "Agent Tool",
        detail: "生成《2026年11月人力成本月报.xlsx》· 3 个工作表",
        ms: 860,
        result: "文件已生成，保存在「报告中心 / 月报」"
      }
    },
    leave: {
      question: "查一下我今年还有几天年假，并帮我发起下周三的调休申请",
      retrieval: [
        { label: "意图识别", detail: "信息查询 · 流程发起", ms: 96, icon: "brain" },
        { label: "工具规划", detail: "hr.get_leave_balance → workflow.create_instance", ms: 74, icon: "git-branch" },
        { label: "知识检索", detail: "假期管理办法 · Top3", ms: 132, icon: "book-open" }
      ],
      answer:
        "<p>已为你查询年假余额：<strong>剩余 5 天</strong>（2026 年度，将于 12 月 31 日失效 1 天）。</p>" +
        "<p>已根据《员工考勤与假期管理办法》为你准备调休申请草稿：</p>" +
        '<table><thead><tr><th>项目</th><th>内容</th></tr></thead><tbody>' +
        "<tr><td>申请类型</td><td>年假调休</td></tr>" +
        "<tr><td>时间</td><td>12 月 10 日（周三）09:00 – 18:00，共 1 天</td></tr>" +
        "<tr><td>审批路径</td><td>直属主管 陈默 → 人力资源部备案</td></tr>" +
        "<tr><td>工作交接</td><td>校招面试安排已转交 王思远</td></tr>" +
        "</tbody></table>" +
        "<p>该操作会创建正式审批单，请确认后提交。</p>",
      citations: ["k2", "k1"],
      followups: ["查看我的全部假期余额", "改成请半天", "帮我写交接邮件"],
      confirmCard: { title: "调休申请待确认", meta: "年假 1 天 · 12-10 · 审批人 陈默", workflowId: "QX-2026-1207-021" }
    },
    contract: {
      question: "帮我审查这份云服务年度合同的付款与续约条款",
      retrieval: [
        { label: "意图识别", detail: "合同审查 · 风险提取", ms: 104, icon: "brain" },
        { label: "文档解析", detail: "云服务年度采购合同.pdf · 18 页", ms: 320, icon: "file-pdf" },
        { label: "条款检索", detail: "付款 / 续约 / 违约责任 · Top6", ms: 168, icon: "search" },
        { label: "风险研判", detail: "对照合同法务规则库 42 条", ms: 286, icon: "shield-check" }
      ],
      answer:
        "<p>已完成条款审查，共识别 <strong>3 处风险</strong>，其中 1 处为高风险。</p>" +
        '<table><thead><tr><th>条款</th><th>风险等级</th><th>问题</th><th>建议</th></tr></thead><tbody>' +
        "<tr><td>8.2 自动续约</td><td><strong>高</strong></td><td>未约定提前 30 天书面通知</td><td>补充通知义务与终止方式</td></tr>" +
        "<tr><td>5.1 付款方式</td><td>中</td><td>预付 70%，高于集团 50% 标准</td><td>调整为 5:4:1 分期</td></tr>" +
        "<tr><td>11.3 违约责任</td><td>低</td><td>未明确数据泄露赔偿上限</td><td>增加责任上限条款</td></tr>" +
        "</tbody></table>" +
        "<p>建议由法务出具修订意见后，再提交总经理审批。</p>",
      citations: ["k5"],
      followups: ["生成修订建议函", "对比去年合同条款", "把风险点发给法务"],
      toolCall: {
        name: "mcp.feishu.send_message",
        channel: "MCP · 企业微信",
        detail: "将风险摘要推送给法务负责人 郑楠",
        ms: 420,
        result: "消息已送达 · 回执成功"
      }
    },
    fallback: {
      answer:
        "<p>我在企业知识库中检索到以下相关信息，并结合当前可用的企业系统工具进行了整理：</p>" +
        "<ul><li>该问题涉及<strong>人力资源制度</strong>与<strong>流程规范</strong>两类资料，已优先引用制度原文。</li>" +
        "<li>如需发起审批或查询个人数据，我可以直接调用已连接的 MCP 工具完成。</li>" +
        "<li>你也可以上传新的文档，我会在解析完成后纳入检索范围。</li></ul>" +
        "<p>如果希望得到更精确的答案，可以补充具体部门、时间范围或单据编号。</p>",
      citations: ["k1", "k2", "k5"],
      followups: ["换一个问法重新检索", "查看知识库文档列表", "发起相关审批"],
      retrieval: [
        { label: "意图识别", detail: "通用问答", ms: 88, icon: "brain" },
        { label: "混合检索", detail: "向量召回 9 条 · BM25 召回 5 条", ms: 214, icon: "search" },
        { label: "重排", detail: "Top3 保留", ms: 96, icon: "layers" }
      ]
    }
  };

  var USERS_LIST = [
    { name: "顾承宇", account: "guchengyu", dept: "集团管理层", title: "总经理", role: "高管", status: "启用", last: "今天 08:40", tone: 4, initials: "顾" },
    { name: "陈默", account: "chenmo", dept: "人力资源部", title: "部门主管", role: "部门主管", status: "启用", last: "今天 10:26", tone: 2, initials: "陈" },
    { name: "林晓", account: "linxiao", dept: "人力资源部", title: "招聘专员", role: "员工", status: "启用", last: "今天 10:12", tone: 1, initials: "林" },
    { name: "王璐", account: "wanglu", dept: "财务部", title: "财务主管", role: "部门主管", status: "启用", last: "今天 09:58", tone: 3, initials: "王" },
    { name: "孙倩", account: "sunqian", dept: "采购部", title: "采购专员", role: "员工", status: "启用", last: "今天 09:41", tone: 5, initials: "孙" },
    { name: "赵敏", account: "zhaomin", dept: "行政部", title: "行政专员", role: "员工", status: "启用", last: "昨天 18:22", tone: 4, initials: "赵" },
    { name: "郑楠", account: "zhengnan", dept: "法务部", title: "法务主管", role: "部门主管", status: "启用", last: "昨天 17:10", tone: 2, initials: "郑" },
    { name: "周远", account: "zhouyuan", dept: "信息技术部", title: "平台管理员", role: "系统管理员", status: "启用", last: "今天 10:30", tone: 4, initials: "周" },
    { name: "刘博", account: "liubo", dept: "研发中心", title: "高级工程师", role: "员工", status: "启用", last: "今天 08:55", tone: 5, initials: "刘" },
    { name: "李萌", account: "limeng", dept: "运营管理部", title: "运营专员", role: "员工", status: "已停用", last: "12-04 15:10", tone: 3, initials: "李" }
  ];

  var DEPT_TREE = [
    { name: "晨宇科技集团", count: 1286, open: true, children: [
      { name: "集团管理层", count: 8 },
      { name: "人力资源部", count: 26, active: true },
      { name: "财务部", count: 42 },
      { name: "行政部", count: 35 },
      { name: "采购部", count: 28 },
      { name: "法务部", count: 14 },
      { name: "研发中心", count: 486 },
      { name: "运营管理部", count: 168 },
      { name: "销售部", count: 312 }
    ] }
  ];

  var AUDIT_LOGS = [
    { time: "10:30:12", date: "2026-12-07", user: "周远", role: "系统管理员", action: "修改 MCP 连接器配置", object: "用友 U8 · v2.4.1", ip: "10.20.8.12", result: "成功", risk: "正常" },
    { time: "10:18:05", date: "2026-12-07", user: "林晓", role: "员工", action: "上传知识库文档", object: "差旅费用报销标准.pdf", ip: "10.20.31.86", result: "成功", risk: "正常" },
    { time: "10:12:44", date: "2026-12-07", user: "林晓", role: "员工", action: "登录控制台", object: "Web 控制台", ip: "10.20.31.86", result: "成功", risk: "正常" },
    { time: "10:05:31", date: "2026-12-07", user: "林晓", role: "员工", action: "发起流程", object: "RZ-2026-1207-003 入职办理", ip: "10.20.31.86", result: "成功", risk: "正常" },
    { time: "09:52:10", date: "2026-12-07", user: "刘博", role: "员工", action: "申请敏感权限", object: "生产数据库只读权限", ip: "10.20.44.19", result: "待审批", risk: "高风险" },
    { time: "09:30:27", date: "2026-12-07", user: "系统", role: "AI 服务", action: "执行离线评测任务", object: "RAG 混合检索 v2.4.1", ip: "10.20.2.5", result: "成功", risk: "正常" },
    { time: "09:15:02", date: "2026-12-07", user: "孙倩", role: "员工", action: "提交合同审批", object: "CT-2026-1207-006", ip: "10.20.18.73", result: "成功", risk: "正常" },
    { time: "08:58:41", date: "2026-12-07", user: "王璐", role: "部门主管", action: "导出财务数据", object: "11 月人力成本台账", ip: "10.20.12.30", result: "成功", risk: "需关注" },
    { time: "08:47:19", date: "2026-12-07", user: "未知账号", role: "—", action: "登录失败", object: "Web 控制台", ip: "203.0.113.42", result: "失败", risk: "高风险" },
    { time: "08:40:06", date: "2026-12-07", user: "顾承宇", role: "高管", action: "查看经营看板", object: "集团经营驾驶舱", ip: "10.20.5.8", result: "成功", risk: "正常" },
    { time: "昨天 18:22", date: "2026-12-06", user: "赵敏", role: "员工", action: "批量导入表格", object: "办公资产盘点表.xlsx", ip: "10.20.22.16", result: "成功", risk: "正常" },
    { time: "昨天 17:10", date: "2026-12-06", user: "郑楠", role: "部门主管", action: "审批合同", object: "CT-2026-1206-021", ip: "10.20.9.55", result: "成功", risk: "正常" }
  ];

  var KB_SPACES = [
    { id: "hr", name: "人力资源知识库", docs: 186, chunks: 2840, members: 26, updated: "今天 10:18", desc: "制度、招聘、入离职、薪酬绩效", tone: "brand", icon: "users" },
    { id: "fin", name: "财务制度与报销库", docs: 92, chunks: 1420, members: 42, updated: "今天 09:35", desc: "报销标准、预算、税务与发票", tone: "success", icon: "bar-chart" },
    { id: "law", name: "法务合同模板库", docs: 48, chunks: 860, members: 14, updated: "昨天 17:10", desc: "合同模板、风险条款与法务意见", tone: "warning", icon: "shield-check" },
    { id: "all", name: "全员公告与制度库", docs: 64, chunks: 980, members: 1286, updated: "12-05 14:22", desc: "公司公告、员工手册与行政制度", tone: "violet", icon: "book-open" }
  ];

  var EVAL_DATASETS = [
    { name: "HR 制度问答集 v3", items: 500, type: "RAG", updated: "12-05", owner: "林晓", quality: "已校验" },
    { name: "流程工具调用集", items: 220, type: "Agent", updated: "12-03", owner: "周远", quality: "已校验" },
    { name: "合同条款抽取集", items: 180, type: "RAG", updated: "11-28", owner: "郑楠", quality: "已校验" },
    { name: "通用办公指令集", items: 300, type: "Prompt", updated: "11-20", owner: "陈默", quality: "抽检中" }
  ];

  var EVAL_RUNS = [
    { name: "RAG 混合检索 + 重排 v2.4.1", dataset: "HR 制度问答集 v3", acc: 86.2, recall: 0.81, hall: 4.2, cost: "¥0.012", latency: "1.8s", time: "今天 09:30", status: "已完成" },
    { name: "Agent 工具编排 v1.9.2", dataset: "流程工具调用集", acc: 92.4, recall: 0.88, hall: 1.6, cost: "¥0.021", latency: "2.4s", time: "12-06 16:20", status: "已完成" },
    { name: "合同条款抽取 v1.2.0", dataset: "合同条款抽取集", acc: 88.6, recall: 0.84, hall: 3.1, cost: "¥0.018", latency: "2.1s", time: "12-05 11:05", status: "已完成" },
    { name: "查询改写 HyDE 实验", dataset: "HR 制度问答集 v3", acc: 84.1, recall: 0.79, hall: 5.4, cost: "¥0.014", latency: "1.9s", time: "12-04 15:40", status: "已回滚" }
  ];

  var MODELS = [
    { name: "deepseek-flash", provider: "DeepSeek 官方接口", type: "主模型", status: "启用", latency: "1.8s", cost: "¥0.012 / 千 token", qps: "42", share: 62 },
    { name: "qwen2.5:7b", provider: "本地 Ollama", type: "备用模型", status: "启用", latency: "9.3s", cost: "本地免费", qps: "8", share: 24 },
    { name: "bge-m3", provider: "本地 Ollama", type: "向量模型", status: "启用", latency: "120ms", cost: "本地免费", qps: "180", share: 14 }
  ];

  var PROMPTS = [
    { name: "hr-copilot", desc: "人力资源问答主提示词", version: "v2.4.1", status: "已发布", updated: "今天 09:12", owner: "林晓" },
    { name: "report-writer", desc: "周报 / 月报生成提示词", version: "v1.8.0", status: "已发布", updated: "12-05 14:20", owner: "陈默" },
    { name: "contract-review", desc: "合同风险条款审查提示词", version: "v1.2.3", status: "灰度中", updated: "12-06 10:05", owner: "郑楠" },
    { name: "meeting-minutes", desc: "会议纪要结构化提示词", version: "v1.4.2", status: "草稿", updated: "12-04 16:40", owner: "林晓" }
  ];

  var RAG_PIPELINE = [
    { name: "文档解析", tech: "PyMuPDF / python-docx / openpyxl", value: "支持 PDF / Word / Excel", state: "运行中" },
    { name: "清洗与去重", tech: "Pandas + 规则引擎", value: "脏数据拦截率 98.2%", state: "运行中" },
    { name: "分块", tech: "语义分块 + 表格结构化", value: "平均 420 tokens / chunk", state: "运行中" },
    { name: "向量化", tech: "bge-m3 · 1024 维", value: "增量更新 < 2 分钟", state: "运行中" },
    { name: "混合检索", tech: "Milvus + BM25", value: "TopK 5 · 召回 14 条", state: "运行中" },
    { name: "重排", tech: "bge-reranker-v2", value: "Recall@5 0.81", state: "运行中" }
  ];

  var FORM_TEMPLATES = [
    { name: "2027 年人力编制填报", dept: "人力资源部", due: "12-12", fields: 6, filled: 3, status: "待填报", tone: "warning" },
    { name: "11 月办公资产盘点", dept: "行政部", due: "12-10", fields: 5, filled: 5, status: "已提交", tone: "success" },
    { name: "Q4 部门预算调整", dept: "财务部", due: "12-15", fields: 8, filled: 2, status: "草稿", tone: "neutral" },
    { name: "年度培训需求调研", dept: "人力资源部", due: "12-20", fields: 4, filled: 0, status: "未开始", tone: "neutral" }
  ];

  var FORM_ROWS = [
    { dept: "人力资源部", plan: 26, current: 24, add: 2, budget: "312.0", note: "校招提前批转正" },
    { dept: "研发中心", plan: 486, current: 462, add: 18, budget: "4860.0", note: "平台组扩编" },
    { dept: "销售部", plan: 312, current: 305, add: 7, budget: "2184.0", note: "华东区补编" },
    { dept: "运营管理部", plan: 168, current: 165, add: 3, budget: "1008.0", note: "" },
    { dept: "行政部", plan: 35, current: 35, add: 0, budget: "245.0", note: "编制冻结" }
  ];

  var AI_TREND = {
    days: ["12-01", "12-02", "12-03", "12-04", "12-05", "12-06", "12-07"],
    calls: [1240, 1680, 1520, 1920, 2100, 1680, 2240],
    hit: [81.2, 82.6, 83.1, 84.4, 85.2, 85.8, 86.4]
  };

  var DEPT_USAGE = [
    { name: "人力资源部", value: 32 },
    { name: "研发中心", value: 26 },
    { name: "销售部", value: 18 },
    { name: "财务部", value: 12 },
    { name: "其他部门", value: 12 }
  ];

  var PROCESS_TYPES = [
    { name: "费用报销", hours: 1.8 },
    { name: "合同审批", hours: 4.6 },
    { name: "采购申请", hours: 3.2 },
    { name: "入职办理", hours: 2.1 },
    { name: "用印申请", hours: 0.9 }
  ];

  var TOP_USERS = [
    { name: "林晓", dept: "人力资源部", sessions: 128, saved: "12.4h", tone: 1 },
    { name: "陈默", dept: "人力资源部", sessions: 96, saved: "8.8h", tone: 2 },
    { name: "王璐", dept: "财务部", sessions: 74, saved: "6.2h", tone: 3 },
    { name: "孙倩", dept: "采购部", sessions: 61, saved: "5.1h", tone: 5 }
  ];

  global.FMData = {
    USERS: USERS,
    ORG: ORG,
    KPI: KPI,
    TODOS: TODOS,
    REPORTS: REPORTS,
    DOCUMENTS: DOCUMENTS,
    WORKFLOWS: WORKFLOWS,
    TEAM_FEED: TEAM_FEED,
    SCHEDULES: SCHEDULES,
    AI_INSIGHTS: AI_INSIGHTS,
    FLOW_TREND: FLOW_TREND,
    KNOWLEDGE_SOURCES: KNOWLEDGE_SOURCES,
    MCP_CONNECTORS: MCP_CONNECTORS,
    AGENT_TOOLS: AGENT_TOOLS,
    CHAT_SESSIONS: CHAT_SESSIONS,
    SCRIPTS: SCRIPTS,
    USERS_LIST: USERS_LIST,
    DEPT_TREE: DEPT_TREE,
    AUDIT_LOGS: AUDIT_LOGS,
    KB_SPACES: KB_SPACES,
    EVAL_DATASETS: EVAL_DATASETS,
    EVAL_RUNS: EVAL_RUNS,
    MODELS: MODELS,
    PROMPTS: PROMPTS,
    RAG_PIPELINE: RAG_PIPELINE,
    FORM_TEMPLATES: FORM_TEMPLATES,
    FORM_ROWS: FORM_ROWS,
    AI_TREND: AI_TREND,
    DEPT_USAGE: DEPT_USAGE,
    PROCESS_TYPES: PROCESS_TYPES,
    TOP_USERS: TOP_USERS
  };
})(window);
