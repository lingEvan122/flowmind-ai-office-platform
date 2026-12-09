/* =========================================================
   AI Assistant page — streaming / RAG trace / tools / citations
   ========================================================= */
(function () {
  "use strict";

  var data = window.FMData;
  var ui = window.FMUI;
  var icon = window.icon;
  var session = window.FMAuth.getSession();
  if (!session) return;

  var user = session.user;

  var els = {
    chatStream: document.getElementById("chatStream"),
    chatScroll: document.getElementById("chatScroll"),
    chatTitle: document.getElementById("chatTitle"),
    sessionList: document.getElementById("sessionList"),
    sessionSearch: document.getElementById("sessionSearch"),
    input: document.getElementById("chatInput"),
    sendBtn: document.getElementById("sendBtn"),
    attachments: document.getElementById("attachments"),
    sourcesPanel: document.getElementById("sourcesPanel"),
    toolsPanel: document.getElementById("toolsPanel"),
    sessionPanel: document.getElementById("sessionPanel"),
    srcCount: document.getElementById("srcCount")
  };

  var state = {
    streaming: false,
    activeSession: "s1",
    activeKey: "cost",
    model: (localStorage.getItem("flowmind_default_model") || "auto"),
    kb: "人力资源知识库",
    toolMode: "自动选择",
    attachments: [],
    stats: { tokens: 2847, latency: "1.8s", rounds: 3 },
    conversationId: null
  };

  var attachPool = [
    { name: "2026 组织架构与编制表.xlsx", size: "1.4 MB" },
    { name: "员工花名册（脱敏）.xlsx", size: "820 KB" },
    { name: "人力资源周例会录音.mp3", size: "12.6 MB" }
  ];

  var MODEL_LABELS = { auto: "自动选择", deepseek: "DeepSeek-Flash", qwen: "本地 Qwen" };

  function modelLabel() {
    return MODEL_LABELS[state.model] || "自动选择";
  }

  /* ---------------- Utils ---------------- */

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function esc(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function nowTime() {
    var d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function scrollBottom() {
    els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
  }

  function findSource(id) {
    return data.KNOWLEDGE_SOURCES.filter(function (s) { return s.id === id; })[0];
  }

  function pickScript(q) {
    if (/年假|调休|假期|请假/.test(q)) return "leave";
    if (/合同|条款|续约|审查/.test(q)) return "contract";
    if (/成本|月报|周报|报表|报告|预算/.test(q)) return "cost";
    return "fallback";
  }

  function toneOf(tone) {
    var map = { success: "tone-success", info: "tone-info", brand: "tone-brand", violet: "tone-violet", warning: "tone-warning", neutral: "tone-neutral" };
    return map[tone] || "tone-neutral";
  }

  function fileIcon(type) {
    return type === "excel" ? "file-spreadsheet" : type === "pdf" ? "file-pdf" : "file-word";
  }

  /* ---------------- Sessions ---------------- */

  function sessionItemHtml(s) {
    return (
      '<button class="chat-session' + (s.id === state.activeSession ? " is-active" : "") + '" type="button" data-session="' + s.id + '">' +
      '<div class="chat-session-title">' + esc(s.title) + "</div>" +
      '<div class="chat-session-meta"><span>' + s.time + '</span><span class="chat-session-tag">' + s.tag + "</span></div>" +
      "</button>"
    );
  }

  function renderSessions(filter) {
    var list = data.CHAT_SESSIONS.filter(function (s) {
      return !filter || s.title.toLowerCase().indexOf(filter.toLowerCase()) > -1;
    });
    if (!list.length) {
      els.sessionList.innerHTML = '<div class="empty" style="padding:28px 0"><div class="empty-title">没有匹配的对话</div></div>';
      return;
    }
    var today = list.filter(function (s) { return s.id === "s1"; });
    var earlier = list.filter(function (s) { return s.id !== "s1"; });
    var html = "";
    if (today.length) {
      html += '<div class="chat-group-label">今天</div>' + today.map(sessionItemHtml).join("");
    }
    if (earlier.length) {
      html += '<div class="chat-group-label">更早</div>' + earlier.map(sessionItemHtml).join("");
    }
    els.sessionList.innerHTML = html;
  }

  function updateActiveSession(id) {
    state.activeSession = id;
    els.sessionList.querySelectorAll("[data-session]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-session") === id);
    });
  }

  var sessionQuestions = {
    s1: "帮我分析 Q4 人力成本变化，并生成本月人力成本月报",
    s2: "查一下我今年还有几天年假，并帮我发起下周三的调休申请",
    s3: "帮我优化校招 JD 的措辞，突出成长空间与团队氛围",
    s4: "差旅费用报销标准是多少？哪些费用可以报销？",
    s5: "把昨天的人力资源周例会整理成结构化纪要和待办"
  };

  function openSession(id) {
    if (state.streaming) {
      ui.toast("AI 正在生成回答，请稍候", { type: "info" });
      return;
    }
    var s = data.CHAT_SESSIONS.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    updateActiveSession(id);
    els.chatStream.innerHTML = "";
    els.chatTitle.textContent = s.title;
    var key = id === "s1" ? "cost" : id === "s2" ? "leave" : "fallback";
    send(sessionQuestions[id] || s.title, { script: key, keepSession: true });
  }

  /* ---------------- Welcome ---------------- */

  var welcomeCards = [
    { key: "cost", q: data.SCRIPTS.cost.question, icon: "bar-chart", tone: "brand", title: "分析 Q4 人力成本", desc: "汇总台账并生成月报" },
    { key: "leave", q: data.SCRIPTS.leave.question, icon: "calendar", tone: "success", title: "查询年假并调休", desc: "调用飞书人事与审批" },
    { key: "contract", q: data.SCRIPTS.contract.question, icon: "shield-check", tone: "warning", title: "审查合同条款", desc: "识别付款与续约风险" },
    { key: "meeting", q: "把昨天的人力资源周例会整理成结构化纪要和待办", icon: "message-square", tone: "violet", title: "整理会议纪要", desc: "提取结论、待办与责任人" }
  ];

  function showWelcome() {
    state.activeKey = null;
    state.activeSession = null;
    updateActiveSession(null);
    els.chatTitle.textContent = "新对话";
    els.chatStream.innerHTML =
      '<div class="chat-welcome">' +
      '<div class="welcome-mark">' + icon("sparkles", 25) + "</div>" +
      "<h2>今天想先处理哪件事？</h2>" +
      "<p>我可以检索企业知识库、读取 Excel / Word / PDF，调用已连接的企业系统，并在关键节点请你确认。</p>" +
      '<div class="welcome-grid">' +
      welcomeCards.map(function (c) {
        return (
          '<button class="welcome-card" type="button" data-welcome="' + c.key + '" data-q="' + esc(c.q) + '">' +
          '<span class="welcome-card-icon ' + toneOf(c.tone) + '">' + icon(c.icon, 15) + "</span>" +
          "<span><b>" + c.title + "</b><span>" + c.desc + "</span></span>" +
          "</button>"
        );
      }).join("") +
      "</div>" +
      '<div class="welcome-note">' + icon("shield-check", 12) + " 回答附带引用来源 · 支持 Excel / Word / PDF 解析</div>" +
      "</div>";
    scrollBottom();
  }

  /* ---------------- Messages ---------------- */

  function appendUser(text) {
    var attachments = state.attachments.slice();
    var el = document.createElement("div");
    el.className = "msg msg-user";
    el.innerHTML =
      '<div class="msg-avatar user">' + user.initials + "</div>" +
      '<div class="msg-body"><div class="user-bubble">' + esc(text).replace(/\n/g, "<br>") +
      attachments.map(function (a) {
        return '<div class="user-attach">' + icon("paperclip", 11) + " " + esc(a.name) + "</div>";
      }).join("") +
      '</div><div class="msg-meta">' + nowTime() + "</div></div>";
    els.chatStream.appendChild(el);
    state.attachments = [];
    renderAttachments();
    scrollBottom();
  }

  function appendTyping() {
    var el = document.createElement("div");
    el.className = "msg msg-ai";
    el.innerHTML =
      '<div class="msg-avatar ai">' + icon("sparkles", 15) + "</div>" +
      '<div class="msg-body"><div class="typing"><i></i><i></i><i></i></div></div>';
    els.chatStream.appendChild(el);
    scrollBottom();
    return el;
  }

  function appendAssistantShell(key, question) {
    var el = document.createElement("div");
    el.className = "msg msg-ai";
    el.setAttribute("data-script", key);
    el.setAttribute("data-question", question || "");
    el.innerHTML =
      '<div class="msg-avatar ai">' + icon("sparkles", 15) + "</div>" +
      '<div class="msg-body">' +
      '<div class="ai-name">FlowMind Copilot <span class="badge badge-brand">RAG</span><span class="badge badge-neutral">LangGraph</span><time>' + nowTime() + "</time></div>" +
      '<div class="rag-trace"><button class="rag-head" type="button"><span class="rag-head-icon">' + icon("search", 13) + "</span>" +
      '<span class="grow">检索与推理过程</span><span class="ms"></span><span class="chev">' + icon("chevron-down", 13) + "</span></button>" +
      '<div class="rag-steps"></div></div>' +
      '<div class="ai-answer"></div>' +
      '<div class="tool-slot"></div>' +
      '<div class="confirm-slot"></div>' +
      '<div class="citations" style="display:none"></div>' +
      '<div class="msg-actions"></div>' +
      '<div class="followups"></div>' +
      "</div>";
    els.chatStream.appendChild(el);
    scrollBottom();
    return {
      root: el,
      trace: el.querySelector(".rag-trace"),
      steps: el.querySelector(".rag-steps"),
      headMs: el.querySelector(".rag-head .ms"),
      answer: el.querySelector(".ai-answer"),
      tool: el.querySelector(".tool-slot"),
      confirm: el.querySelector(".confirm-slot"),
      citations: el.querySelector(".citations"),
      actions: el.querySelector(".msg-actions"),
      followups: el.querySelector(".followups")
    };
  }

  async function animateTrace(container, steps) {
    if (!steps || !steps.length) {
      container.trace.style.display = "none";
      return;
    }
    var total = steps.reduce(function (sum, s) { return sum + (s.ms || 0); }, 0);
    container.headMs.textContent = (total / 1000).toFixed(1) + "s · " + steps.length + " 步";
    for (var i = 0; i < steps.length; i++) {
      var step = steps[i];
      var row = document.createElement("div");
      row.className = "rag-step";
      row.innerHTML =
        '<span class="rag-step-icon">' + icon("check", 10) + "</span>" +
        '<div style="flex:1;min-width:0"><div class="rag-step-label">' + step.label + "<em>" + step.ms + "ms</em></div>" +
        '<div class="rag-step-detail">' + step.detail + "</div></div>";
      container.steps.appendChild(row);
      scrollBottom();
      await sleep(150);
    }
  }

  function parseBlocks(html) {
    var doc = new DOMParser().parseFromString("<div>" + html + "</div>", "text/html");
    var wrapper = doc.body.firstElementChild;
    return wrapper ? Array.prototype.slice.call(wrapper.children) : [];
  }

  async function appendBlocks(container, html) {
    var blocks = parseBlocks(html);
    for (var i = 0; i < blocks.length; i++) {
      var node = blocks[i].cloneNode(true);
      node.classList.add("stream-block");
      container.appendChild(node);
      scrollBottom();
      var tag = node.tagName.toLowerCase();
      await sleep(tag === "table" ? 300 : tag === "h3" ? 130 : 170);
    }
  }

  function renderCitations(container, ids) {
    if (!ids || !ids.length) {
      container.style.display = "none";
      return;
    }
    container.style.display = "flex";
    container.innerHTML =
      '<div class="citations-label">' + icon("link", 11) + " 引用来源 · " + ids.length + " 篇文档</div>" +
      ids.map(function (id, i) {
        var s = findSource(id);
        if (!s) return "";
        return (
          '<button class="citation" type="button" data-cite="' + id + '">' +
          '<span class="cite-index">' + (i + 1) + "</span>" +
          '<span class="cite-doc">' + esc(s.doc) + "</span>" +
          '<span class="cite-page">' + s.page + "</span>" +
          '<span class="cite-score">' + s.score.toFixed(2) + "</span>" +
          "</button>"
        );
      }).join("");
  }

  function toolCallsFor(key) {
    var calls = {
      cost: [
        { name: "kb.search", channel: "Agent Tool", detail: "混合检索 14 条，重排保留 Top5", ms: 354, result: "命中 2025 薪酬制度、Q4 成本台账" },
        { name: "excel.write_report", channel: "Agent Tool", detail: "生成《2026年11月人力成本月报.xlsx》· 3 个工作表", ms: 860, result: "文件已生成，保存至「报告中心 / 月报」" }
      ],
      leave: [
        { name: "hr.get_leave_balance", channel: "MCP · 飞书人事", detail: "查询员工 林晓 的 2026 年度年假余额", ms: 320, result: "剩余 5 天（其中 1 天 12-31 失效）" },
        { name: "workflow.create_instance", channel: "Agent Tool", detail: "创建年假调休申请草稿 · 2026-12-10", ms: 540, result: "草稿已创建 · 等待人工确认" }
      ],
      contract: [
        { name: "kb.search", channel: "Agent Tool", detail: "检索合同模板与法务规则库 42 条", ms: 286, result: "命中 6 条相关条款" },
        { name: "mcp.feishu.send_message", channel: "MCP · 企业微信", detail: "将风险摘要推送给法务负责人 郑楠", ms: 420, result: "消息已送达 · 回执成功" }
      ],
      fallback: []
    };
    return calls[key] || [];
  }

  function renderToolTrace(container, key) {
    var calls = toolCallsFor(key);
    if (!calls.length) return;
    container.innerHTML =
      '<div class="tool-trace"><div class="tool-trace-head">' + icon("wrench", 13) + " Agent 工具调用" +
      '<span class="badge badge-success">全部成功</span></div>' +
      calls.map(function (c) {
        return (
          '<div class="tool-call"><span class="tool-call-icon">' + icon("zap", 12) + "</span>" +
          '<div style="flex:1;min-width:0"><div class="tool-call-name">' + c.name + "<em>" + c.channel + "</em></div>" +
          '<div class="tool-call-detail">' + c.detail + " · " + c.ms + "ms</div>" +
          '<div class="tool-call-result">' + icon("check-circle", 10) + " " + c.result + "</div></div></div>"
        );
      }).join("") + "</div>";
  }

  function renderConfirm(container, card) {
    var wid = card.workflowId ? " · 单号 " + card.workflowId : "";
    container.innerHTML =
      '<div class="confirm-card" data-confirm-id="' + esc(card.confirmId || "") + '">' +
      '<div class="confirm-title">' + icon("user-check", 14) + " " + esc(card.title) + "</div>" +
      '<div class="confirm-meta">' + esc(card.meta) + wid + "</div>" +
      '<div class="confirm-actions"><button class="btn btn-primary" type="button" data-confirm="ok">确认并提交</button>' +
      '<button class="btn btn-secondary" type="button" data-confirm="cancel">暂不提交</button></div></div>';
  }

  function renderActions(container, key, question, totalMs) {
    container.innerHTML =
      '<button class="msg-action" type="button" data-action="copy" title="复制回答">' + icon("copy", 14) + "</button>" +
      '<button class="msg-action" type="button" data-action="like" title="有帮助">' + icon("thumbs-up", 14) + "</button>" +
      '<button class="msg-action" type="button" data-action="dislike" title="需改进">' + icon("thumbs-down", 14) + "</button>" +
      '<span class="msg-action-sep"></span>' +
      '<button class="msg-action" type="button" data-action="regenerate" title="重新生成">' + icon("rotate", 14) + "</button>" +
      '<span class="msg-action-text">本次用时 ' + (totalMs / 1000).toFixed(1) + "s</span>";
  }

  function renderFollowups(container, list) {
    if (!list || !list.length) return;
    container.innerHTML = list.map(function (t) {
      return '<button class="followup" type="button" data-followup="' + esc(t) + '">' + esc(t) + "</button>";
    }).join("");
  }

  /* ---------------- Context panel ---------------- */

  function renderSources(ids) {
    var list = (ids || []).map(findSource).filter(Boolean);
    els.srcCount.textContent = list.length;
    els.sourcesPanel.innerHTML =
      '<div class="ctx-section-title">本次引用</div>' +
      (list.length
        ? list.map(function (s, i) {
            return (
              '<div class="source-card" data-cite="' + s.id + '">' +
              '<div class="source-top"><span class="source-icon">' + icon(fileIcon(s.type), 13) + "</span>" +
              '<div style="min-width:0;flex:1"><div class="source-name">' + esc(s.doc) + "</div>" +
              '<div class="source-meta"><span>' + s.page + "</span><span>相似度 " + s.score.toFixed(2) + "</span></div></div></div>" +
              '<div class="source-snippet">' + esc(s.snippet) + "</div>" +
              '<div class="score-bar"><i style="width:' + Math.round(s.score * 100) + '%"></i></div></div>'
            );
          }).join("")
        : '<div class="text-xs muted-2" style="padding:6px 0">发起提问后，这里会显示检索命中的知识片段。</div>') +
      '<div class="ctx-section-title">检索配置</div>' +
      '<div class="config-row"><span>检索策略</span><b>向量 + BM25</b></div>' +
      '<div class="config-row"><span>重排模型</span><b>bge-reranker-v2</b></div>' +
      '<div class="config-row"><span>TopK</span><b>5</b></div>';
  }

  function renderTools(key) {
    var used = toolCallsFor(key);
    els.toolsPanel.innerHTML =
      '<div class="ctx-section-title">本次调用 · ' + used.length + "</div>" +
      (used.length
        ? used.map(function (c) {
            return (
              '<div class="connector"><span class="connector-icon tone-brand">' + icon("zap", 13) + "</span>" +
              '<div style="min-width:0"><div class="connector-name mono" style="font-size:10px">' + c.name + "</div>" +
              '<div class="connector-desc">' + esc(c.result) + "</div></div>" +
              '<span class="connector-state">' + c.ms + "ms</span></div>"
            );
          }).join("")
        : '<div class="text-xs muted-2" style="padding:6px 0">本轮未调用外部工具。</div>') +
      '<div class="ctx-section-title">MCP 连接器</div>' +
      data.MCP_CONNECTORS.map(function (c) {
        return (
          '<div class="connector"><span class="connector-icon ' + (c.tone === "success" ? "tone-success" : "tone-neutral") + '">' + icon(c.icon, 13) + "</span>" +
          '<div style="min-width:0"><div class="connector-name">' + c.name + "</div>" +
          '<div class="connector-desc">' + c.desc + "</div></div>" +
          '<span class="connector-state">' + (c.status === "已连接" ? '<span class="c-success">已连接</span><br>' + c.latency : "未连接") + "</span></div>"
        );
      }).join("") +
      '<div class="ctx-section-title">运行质量</div>' +
      '<div class="config-row"><span>工具成功率</span><b class="c-success">98.4%</b></div>' +
      '<div class="config-row"><span>平均耗时</span><b>412ms</b></div>' +
      '<div class="config-row"><span>失败重试</span><b>2 次</b></div>';
  }

  function renderSessionPanel(key) {
    var byKey = {
      cost: { tokens: 2847, latency: "1.8s", rounds: 3, prompt: "v2.4.1", trace: "tr_9f2c81" },
      leave: { tokens: 1264, latency: "1.2s", rounds: 2, prompt: "v2.4.1", trace: "tr_7a1e45" },
      contract: { tokens: 3412, latency: "2.4s", rounds: 4, prompt: "v2.3.9", trace: "tr_c81d02" },
      fallback: { tokens: 986, latency: "1.1s", rounds: 2, prompt: "v2.4.1", trace: "tr_31be7d" }
    };
    var s = byKey[key] || byKey.cost;
    els.sessionPanel.innerHTML =
      '<div class="ctx-section-title">运行指标</div>' +
      '<div class="session-stat-grid">' +
      '<div class="session-stat"><span>Token 消耗</span><strong>' + s.tokens.toLocaleString() + "</strong></div>" +
      '<div class="session-stat"><span>端到端耗时</span><strong>' + s.latency + "</strong></div>" +
      '<div class="session-stat"><span>检索轮次</span><strong>' + s.rounds + "</strong></div>" +
      '<div class="session-stat"><span>引用文档</span><strong>3</strong></div>' +
      "</div>" +
      '<div class="ctx-section-title">模型与编排</div>' +
      '<div class="config-row"><span>模型</span><b>' + modelLabel() + "</b></div>" +
      '<div class="config-row"><span>编排框架</span><b>LangGraph</b></div>' +
      '<div class="config-row"><span>Prompt 版本</span><b>' + s.prompt + "</b></div>" +
      '<div class="config-row"><span>温度 / 上限</span><b>0.2 / 4K</b></div>' +
      '<div class="ctx-section-title">上下文</div>' +
      '<div class="config-row"><span>知识库</span><b>' + state.kb + "</b></div>" +
      '<div class="config-row"><span>工具权限</span><b>' + state.toolMode + "</b></div>" +
      '<div class="config-row"><span>追踪 ID</span><b class="mono" style="font-size:9.5px">' + s.trace + "</b></div>";
  }

  /* ---------------- Live API mode ---------------- */

  function mdInline(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`(.+?)`/g, "<code>$1</code>");
  }

  function liveMd(text) {
    var lines = String(text || "").split(/\r?\n/);
    var out = [];
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (!line.trim()) { i++; continue; }
      var h = /^(#{1,4})\s+(.*)$/.exec(line);
      if (h) {
        out.push("<h3>" + mdInline(h[2]) + "</h3>");
        i++;
        continue;
      }
      if (line.trim().indexOf("|") === 0) {
        var rows = [];
        while (i < lines.length && lines[i].trim().indexOf("|") === 0) {
          rows.push(lines[i]);
          i++;
        }
        var cells = rows
          .map(function (r) { return r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (c) { return c.trim(); }); })
          .filter(function (r) { return !r.every(function (c) { return /^-+$/.test(c); }); });
        if (cells.length) {
          out.push("<table><thead><tr>" + cells[0].map(function (c) { return "<th>" + mdInline(c) + "</th>"; }).join("") + "</tr></thead><tbody>");
          cells.slice(1).forEach(function (r) {
            out.push("<tr>" + r.map(function (c) { return "<td>" + mdInline(c) + "</td>"; }).join("") + "</tr>");
          });
          out.push("</tbody></table>");
        }
        continue;
      }
      if (/^\s*[-*]\s+/.test(line)) {
        var lis = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          lis.push("<li>" + mdInline(lines[i].replace(/^\s*[-*]\s+/, "")) + "</li>");
          i++;
        }
        out.push("<ul>" + lis.join("") + "</ul>");
        continue;
      }
      if (/^\s*\d+\.\s+/.test(line)) {
        var ols = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          ols.push("<li>" + mdInline(lines[i].replace(/^\s*\d+\.\s+/, "")) + "</li>");
          i++;
        }
        out.push("<ol>" + ols.join("") + "</ol>");
        continue;
      }
      var para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,4})\s+/.test(lines[i]) && lines[i].trim().indexOf("|") !== 0 && !/^\s*[-*]\s+/.test(lines[i]) && !/^\s*\d+\.\s+/.test(lines[i])) {
        para.push(mdInline(lines[i]));
        i++;
      }
      out.push("<p>" + para.join(" ") + "</p>");
    }
    return out.join("");
  }

  function liveCiteIds(citations) {
    var ids = [];
    citations.forEach(function (c, i) {
      var id = "live-" + Date.now() + "-" + i;
      FMData.KNOWLEDGE_SOURCES.push({
        id: id,
        doc: c.doc,
        page: c.page,
        score: c.score,
        snippet: c.content,
        type: /xlsx|excel/i.test(c.doc) ? "excel" : /docx|word/i.test(c.doc) ? "word" : "pdf"
      });
      ids.push(id);
    });
    return ids;
  }

  function renderLiveTools(container, tools) {
    if (!tools.length) return;
    container.innerHTML =
      '<div class="tool-trace"><div class="tool-trace-head">' + icon("wrench", 13) + " Agent 工具调用" +
      '<span class="badge badge-success">全部成功</span></div>' +
      tools.map(function (c) {
        return (
          '<div class="tool-call"><span class="tool-call-icon">' + icon("zap", 12) + "</span>" +
          '<div style="flex:1;min-width:0"><div class="tool-call-name">' + esc(c.name) + "<em>" + esc(c.channel || "Agent Tool") + "</em></div>" +
          '<div class="tool-call-detail">' + esc(c.detail || "") + " · " + (c.ms || 0) + "ms</div>" +
          '<div class="tool-call-result">' + icon("check-circle", 10) + " " + esc(c.result || "成功") + "</div></div></div>"
        );
      }).join("") + "</div>";
  }

  async function sendLive(text, options) {
    options = options || {};
    if (!options.skipUser) appendUser(text);
    els.chatTitle.textContent = text.length > 24 ? text.slice(0, 24) + "…" : text;
    state.streaming = true;
    setComposerState();

    var typing = appendTyping();
    var shell = null;
    var answer = "";
    var citations = [];
    var tools = [];
    var totalMs = 0;

    function ensureShell() {
      if (shell) return;
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      shell = appendAssistantShell("live", text);
    }

    try {
      await new Promise(function (resolve, reject) {
        var timer = setTimeout(function () { reject(new Error("AI 响应超时")); }, 60000);
        function finish(d) {
          clearTimeout(timer);
          resolve(d);
        }
        window.FMAPI.streamChat(
          {
            message: text,
            conversation_id: state.conversationId,
            model: state.model,
            style: localStorage.getItem("flowmind_answer_style") || "concise",
            kb_ids: (function () {
              var k = localStorage.getItem("flowmind_default_kb");
              return k ? [Number(k)] : undefined;
            })()
          },
          {
            meta: function (d) { state.conversationId = d.conversation_id; },
            trace: function (d) {
              ensureShell();
              totalMs += d.ms || 0;
              shell.headMs.textContent = (totalMs / 1000).toFixed(1) + "s · " + shell.steps.children.length + " 步";
              var row = document.createElement("div");
              row.className = "rag-step";
              row.innerHTML =
                '<span class="rag-step-icon">' + icon("check", 10) + "</span>" +
                '<div style="flex:1;min-width:0"><div class="rag-step-label">' + esc(d.step) + "<em>" + (d.ms || 0) + "ms</em></div>" +
                '<div class="rag-step-detail">' + esc(d.detail || "") + "</div></div>";
              shell.steps.appendChild(row);
              shell.headMs.textContent = (totalMs / 1000).toFixed(1) + "s · " + shell.steps.children.length + " 步";
              scrollBottom();
            },
            citation: function (d) { citations.push(d); },
            tool: function (d) { tools.push(d); ensureShell(); renderLiveTools(shell.tool, tools); },
            confirm: function (d) {
              ensureShell();
              renderConfirm(shell.confirm, {
                title: d.title || "操作待确认",
                meta: "年假调休 · 审批人 陈默",
                workflowId: d.workflow_id || "",
                confirmId: d.confirm_id || ""
              });
            },
            delta: function (d) {
              ensureShell();
              answer += d.text || "";
              shell.answer.innerHTML = '<div class="rich-text">' + liveMd(answer) + "</div>";
              scrollBottom();
            },
            done: finish
          }
        ).catch(reject);
      });

      ensureShell();
      if (citations.length) {
        var ids = liveCiteIds(citations);
        renderCitations(shell.citations, ids);
        renderSources(ids);
      }
      if (tools.length) renderLiveTools(shell.tool, tools);
      renderActions(shell.actions, "live", text, totalMs);
      renderFollowups(shell.followups, ["查看引用来源", "重新生成", "发起相关审批"]);
      state.streaming = false;
      setComposerState();
      scrollBottom();
    } catch (e) {
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      state.streaming = false;
      setComposerState();
      if (shell) {
        shell.root.setAttribute("data-question", text);
        shell.answer.innerHTML =
          '<div class="ai-error"><span>' + icon("alert-circle", 16) + "</span>" +
          "<div><b>AI 服务暂不可用</b><br>" + esc(e.message || "模型超时或网络异常") +
          '<br><button class="btn btn-secondary btn-sm" type="button" data-retry-live>重试本次提问</button></div></div>';
      }
      ui.toast("AI 服务暂不可用", { type: "error", desc: e.message || "请稍后重试" });
    }
  }

  /* ---------------- Send pipeline ---------------- */

  async function send(text, options) {
    options = options || {};
    text = String(text || "").trim();
    if (!text || state.streaming) return;

    if (window.FMAPI && window.FMAPI.live) {
      return sendLive(text, options);
    }

    var key = options.script || pickScript(text);
    var script = data.SCRIPTS[key] || data.SCRIPTS.fallback;

    if (!options.skipUser) appendUser(text);
    els.chatTitle.textContent = scriptTitle(key, text);
    if (!options.keepSession) {
      state.activeSession = null;
      updateActiveSession(null);
    }

    state.streaming = true;
    setComposerState();
    var typing = appendTyping();

    await sleep(520);
    typing.parentNode && typing.parentNode.removeChild(typing);

    var shell = appendAssistantShell(key, text);
    await animateTrace(shell, script.retrieval || []);

    await appendBlocks(shell.answer, script.answer);

    if (script.toolCall || toolCallsFor(key).length) {
      renderToolTrace(shell.tool, key);
    }
    if (script.confirmCard) {
      renderConfirm(shell.confirm, script.confirmCard);
    }

    renderCitations(shell.citations, script.citations);
    var total = (script.retrieval || []).reduce(function (a, b) { return a + b.ms; }, 0);
    renderActions(shell.actions, key, text, total);
    renderFollowups(shell.followups, script.followups);

    renderSources(script.citations);
    renderTools(key);
    renderSessionPanel(key);
    state.activeKey = key;
    state.stats.tokens = { cost: 2847, leave: 1264, contract: 3412, fallback: 986 }[key] || 986;

    state.streaming = false;
    setComposerState();
    scrollBottom();
  }

  function scriptTitle(key, text) {
    if (key === "cost") return "Q4 人力成本分析与月报";
    if (key === "leave") return "年假余额与调休申请";
    if (key === "contract") return "云服务合同条款审查";
    return text.length > 22 ? text.slice(0, 22) + "…" : text;
  }

  /* ---------------- Composer ---------------- */

  function autoGrow() {
    els.input.style.height = "auto";
    els.input.style.height = Math.min(els.input.scrollHeight, 120) + "px";
  }

  function setComposerState() {
    els.sendBtn.disabled = state.streaming || (!els.input.value.trim() && !state.attachments.length);
    els.input.placeholder = state.streaming ? "AI 正在生成回答…" : "输入问题，或粘贴文档内容…";
  }

  function renderAttachments() {
    els.attachments.innerHTML = state.attachments.map(function (a, i) {
      return (
        '<span class="attach-chip">' + icon("paperclip", 11) + esc(a.name) +
        '<button type="button" data-remove-attach="' + i + '" aria-label="移除">' + icon("x", 11) + "</button></span>"
      );
    }).join("");
    setComposerState();
  }

  els.input.addEventListener("input", function () {
    autoGrow();
    setComposerState();
  });

  els.input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!els.sendBtn.disabled) doSend();
    }
  });

  els.sendBtn.addEventListener("click", doSend);

  function doSend() {
    var text = els.input.value.trim();
    if (!text && !state.attachments.length) return;
    var payload = text || "请帮我解析附件内容并给出结论";
    els.input.value = "";
    autoGrow();
    setComposerState();
    send(payload);
  }

  els.attachments.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-remove-attach]");
    if (!btn) return;
    state.attachments.splice(Number(btn.getAttribute("data-remove-attach")), 1);
    renderAttachments();
  });

  document.getElementById("attachBtn").addEventListener("click", function () {
    if (state.attachments.length >= 3) {
      ui.toast("最多添加 3 个附件", { type: "info" });
      return;
    }
    var next = attachPool[state.attachments.length % attachPool.length];
    state.attachments.push({ name: next.name, size: next.size });
    renderAttachments();
    ui.toast("附件已添加并开始解析", { type: "success", desc: next.name });
  });

  /* ---------------- Menus ---------------- */

  var kbList = [
    { name: "人力资源知识库", count: 186 },
    { name: "财务制度与报销库", count: 92 },
    { name: "法务合同模板库", count: 48 },
    { name: "全员公告与制度库", count: 64 }
  ];

  document.getElementById("kbChip").addEventListener("click", function () {
    var btn = this;
    ui.menu(btn, kbList.map(function (k) {
      return {
        label: k.name,
        icon: state.kb === k.name ? "check" : "book-open",
        hint: k.count + " 篇",
        onClick: function () {
          state.kb = k.name;
          btn.querySelector(".chip-label").textContent = "知识库：" + k.name.replace("知识库", "");
          renderSessionPanel(state.activeKey || "cost");
          ui.toast("已切换知识库", { type: "success", desc: k.name });
        }
      };
    }), { width: 250 });
  });

  document.getElementById("toolChip").addEventListener("click", function () {
    var btn = this;
    var modes = ["自动选择", "仅知识库", "允许调用企业系统"];
    ui.menu(btn, modes.map(function (m) {
      return {
        label: m,
        icon: state.toolMode === m ? "check" : m === "仅知识库" ? "book-open" : m === "允许调用企业系统" ? "plug" : "sparkles",
        onClick: function () {
          state.toolMode = m;
          btn.querySelector(".chip-label").textContent = "工具：" + m;
          renderSessionPanel(state.activeKey || "cost");
          ui.toast("工具权限已更新", { type: "success", desc: m });
        }
      };
    }), { width: 240 });
  });

  document.getElementById("modelBtn").addEventListener("click", function () {
    var btn = this;
    var models = [
      { id: "auto", name: "自动选择", desc: "DeepSeek 优先 · Qwen 兜底", rec: true },
      { id: "deepseek", name: "DeepSeek-Flash", desc: "质量优先 · 适合分析" },
      { id: "qwen", name: "本地 Qwen2.5-7B", desc: "隐私优先 · 断网可用" }
    ];
    ui.menu(btn, models.map(function (m) {
      return {
        label: m.name,
        icon: state.model === m.id ? "check" : "cpu",
        hint: m.rec ? "推荐" : m.desc,
        onClick: function () {
          state.model = m.id;
          try { localStorage.setItem("flowmind_default_model", m.id); } catch (e) {}
          btn.querySelector(".model-text").textContent = m.name;
          if (window.FMAPI && window.FMAPI.live) {
            window.FMAPI.request("/preferences", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ default_model: m.id, answer_style: "concise", default_kb_id: null })
            }).catch(function () {});
          }
          renderSessionPanel(state.activeKey || "cost");
          ui.toast("已切换模型", { type: "success", desc: m.name + " · " + m.desc });
        }
      };
    }), { width: 260 });
  });

  document.getElementById("chatMore").addEventListener("click", function () {
    var btn = this;
    ui.menu(btn, [
      { label: "导出本次对话", icon: "download", onClick: function () { ui.toast("对话已导出为 Markdown", { type: "success", desc: "flowmind-chat-2026-12-07.md" }); } },
      { label: "复制分享链接", icon: "link", onClick: function () { ui.copy(location.origin + location.pathname + "?session=" + (state.activeSession || "new")); } },
      { label: "查看 Prompt 版本", icon: "code", onClick: function () { ui.toast("当前 Prompt：hr-copilot v2.4.1", { type: "info" }); } },
      { sep: true },
      { label: "清空当前对话", icon: "trash", danger: true, onClick: function () {
        ui.confirm({ title: "清空当前对话", message: "清空后当前页面内的消息将不可恢复，确定继续吗？", okText: "清空", danger: true }).then(function (ok) {
          if (ok) showWelcome();
        });
      } }
    ], { width: 230 });
  });

  document.getElementById("newChatBtn").addEventListener("click", function () {
    if (state.streaming) {
      ui.toast("AI 正在生成回答，请稍候", { type: "info" });
      return;
    }
    els.chatStream.innerHTML = "";
    showWelcome();
  });

  document.getElementById("manageKb").addEventListener("click", function () {
    location.href = "knowledge.html";
  });

  els.sessionSearch.addEventListener("input", function () {
    renderSessions(els.sessionSearch.value.trim());
  });

  els.sessionList.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-session]");
    if (btn) openSession(btn.getAttribute("data-session"));
  });

  document.querySelector("[data-history]").addEventListener("click", function () {
    var d = ui.drawer({
      title: "历史对话",
      desc: "最近 5 条演示会话",
      body: '<div class="chat-sessions" style="padding:0">' + data.CHAT_SESSIONS.map(sessionItemHtml).join("") + "</div>",
      onMount: function (el, close) {
        el.addEventListener("click", function (e) {
          var btn = e.target.closest("[data-session]");
          if (!btn) return;
          close();
          openSession(btn.getAttribute("data-session"));
        });
      }
    });
  });

  /* ---------------- Stream interaction ---------------- */

  els.chatStream.addEventListener("click", function (e) {
    var welcome = e.target.closest("[data-welcome]");
    if (welcome) {
      var q = welcome.getAttribute("data-q");
      send(q, { script: welcome.getAttribute("data-welcome") === "meeting" ? "fallback" : welcome.getAttribute("data-welcome") });
      return;
    }

    var retryLive = e.target.closest("[data-retry-live]");
    if (retryLive) {
      var rmsg = retryLive.closest(".msg");
      var rq = rmsg ? rmsg.getAttribute("data-question") : "";
      if (rq) send(rq, { skipUser: true });
      return;
    }

    var cite = e.target.closest("[data-cite]");
    if (cite) {
      openSource(cite.getAttribute("data-cite"));
      return;
    }

    var follow = e.target.closest("[data-followup]");
    if (follow) {
      send(follow.getAttribute("data-followup"));
      return;
    }

    var ragHead = e.target.closest(".rag-head");
    if (ragHead) {
      ragHead.closest(".rag-trace").classList.toggle("is-collapsed");
      return;
    }

    var confirmBtn = e.target.closest("[data-confirm]");
    if (confirmBtn) {
      var card = confirmBtn.closest(".confirm-card");
      var ok = confirmBtn.getAttribute("data-confirm") === "ok";
      card.classList.add("is-done");
      card.querySelector(".confirm-actions").innerHTML = ok
        ? '<span class="badge badge-success">' + icon("check", 10) + " 已提交</span><span class=\"text-xs muted\">流转至 陈默 审批</span>"
        : '<span class="badge badge-neutral">已取消</span><span class="text-xs muted">草稿已保存</span>';
      function done(okFlag, wid) {
        card.classList.add("is-done");
        card.querySelector(".confirm-actions").innerHTML = okFlag
          ? '<span class="badge badge-success">已提交</span><span class="text-xs muted">' + (wid ? "单号 " + esc(wid) + " · 审批人 陈默" : "流转至 陈默 审批") + "</span>"
          : '<span class="badge badge-neutral">已取消</span><span class="text-xs muted">未创建审批单</span>';
        ui.toast(okFlag ? "流程已提交" : "已取消提交", {
          type: okFlag ? "success" : "info",
          desc: okFlag ? ((wid ? wid + " · " : "") + "审批人 陈默") : "未创建审批单"
        });
      }
      var confirmId = card.getAttribute("data-confirm-id") || "";
      if (window.FMAPI && window.FMAPI.live && confirmId) {
        window.FMAPI.request("/chat/confirms/" + confirmId, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: ok ? "ok" : "cancel" })
        }).then(function (res) {
          done(ok, ok ? (res.workflow_id || "") : "");
        }).catch(function (err) {
          ui.toast("提交失败", { type: "error", desc: err.message || "请稍后重试" });
        });
      } else {
        done(ok, "");
      }
      return;
    }

    var action = e.target.closest("[data-action]");
    if (action) {
      var act = action.getAttribute("data-action");
      var msg = action.closest(".msg");
      if (act === "copy") {
        var answer = msg.querySelector(".ai-answer");
        ui.copy(answer ? answer.textContent.trim() : "");
      } else if (act === "like" || act === "dislike") {
        var group = action.parentNode.querySelectorAll('[data-action="like"], [data-action="dislike"]');
        group.forEach(function (b) { b.classList.remove("is-active"); });
        action.classList.add("is-active");
        ui.toast(act === "like" ? "感谢反馈，已记录为高质量回答" : "已记录问题，将进入 bad case 回流", { type: "success" });
      } else if (act === "regenerate") {
        if (state.streaming) return;
        var key = msg.getAttribute("data-script");
        var question = msg.getAttribute("data-question") || "请重新回答";
        msg.remove();
        send(question, { script: key, skipUser: true });
      }
    }
  });

  function openSource(id) {
    var s = findSource(id);
    if (!s) return;
    ui.drawer({
      title: s.doc,
      desc: s.page + " · 相似度 " + s.score.toFixed(2) + " · " + (s.type === "pdf" ? "PDF" : s.type === "excel" ? "Excel" : "Word"),
      body:
        '<div class="flex items-center gap-2 mb-4"><span class="badge badge-brand">' + (s.type === "excel" ? "表格切片" : "文档切片") + "</span>" +
        '<span class="badge badge-success">命中 ' + s.score.toFixed(2) + "</span></div>" +
        '<blockquote class="rich-text" style="border-left:3px solid var(--brand-300);background:var(--surface-subtle);padding:12px 14px;border-radius:0 8px 8px 0;font-size:12.5px;line-height:1.9;color:var(--text-secondary)">' + esc(s.snippet) + "</blockquote>" +
        '<div class="ctx-section-title" style="margin-top:18px">元数据</div>' +
        '<div class="config-row"><span>文档 ID</span><b class="mono">' + s.id + "_" + s.type + "_2026</b></div>" +
        '<div class="config-row"><span>切片位置</span><b>' + s.page + " · chunk 3/186</b></div>" +
        '<div class="config-row"><span>更新人</span><b>人力资源部 · 林晓</b></div>' +
        '<div class="config-row"><span>索引状态</span><b class="c-success">已向量化</b></div>' +
        '<div class="flex gap-2 mt-6"><button class="btn btn-primary" data-open-origin type="button">' + icon("external-link", 14) + " 打开原文</button>" +
        '<button class="btn btn-secondary" data-copy-cite type="button">' + icon("copy", 14) + " 复制引用</button></div>",
      onMount: function (el, close) {
        el.querySelector("[data-open-origin]").addEventListener("click", function () {
          ui.toast("演示环境暂不提供原始文件预览", { type: "info" });
        });
        el.querySelector("[data-copy-cite]").addEventListener("click", function () {
          ui.copy(s.doc + "，" + s.page + "，相似度 " + s.score.toFixed(2));
        });
      }
    });
  }

  /* ---------------- Context tabs ---------------- */

  document.getElementById("contextTabs").addEventListener("click", function (e) {
    var tab = e.target.closest("[data-ctx]");
    if (!tab) return;
    var id = tab.getAttribute("data-ctx");
    this.querySelectorAll(".context-tab").forEach(function (t) {
      t.classList.toggle("is-active", t === tab);
    });
    document.querySelectorAll("[data-ctx-panel]").forEach(function (p) {
      p.classList.toggle("hidden", p.getAttribute("data-ctx-panel") !== id);
    });
  });

  els.sourcesPanel.addEventListener("click", function (e) {
    var card = e.target.closest("[data-cite]");
    if (card) openSource(card.getAttribute("data-cite"));
  });

  /* ---------------- Init ---------------- */

  renderSessions("");
  renderSources(["k1", "k3", "k4"]);
  renderTools("cost");
  renderSessionPanel("cost");
  setComposerState();
  var modelTextEl = document.querySelector(".model-text");
  if (modelTextEl) modelTextEl.textContent = modelLabel();

  var q = new URLSearchParams(location.search).get("q");
  if (q) {
    var key = pickScript(q);
    state.activeSession = key === "cost" ? "s1" : key === "leave" ? "s2" : null;
    renderSessions("");
    setTimeout(function () {
      send(q, { script: key, keepSession: true });
    }, 420);
  } else {
    showWelcome();
  }
})();
