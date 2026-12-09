/* =========================================================
   Dashboard page
   ========================================================= */
(function () {
  "use strict";

  var data = window.FMData;
  var ui = window.FMUI;
  var session = window.FMAuth.getSession();
  if (!session) return;

  var user = session.user;

  /* ---------------- Greeting ---------------- */

  var hour = new Date().getHours();
  var greet = hour < 6 ? "凌晨好" : hour < 12 ? "早上好" : hour < 14 ? "中午好" : hour < 18 ? "下午好" : "晚上好";
  var greetingEl = document.getElementById("greeting");
  greetingEl.textContent = greet + "，" + user.name;

  var subtitle = document.getElementById("pageSubtitle");
  if (user.role === "manager") {
    subtitle.textContent = "团队今天有 6 项待办，2 条流程即将超时，建议优先处理合同审查。";
  } else if (user.role === "admin") {
    subtitle.textContent = "平台运行正常，3 个 MCP 连接在线；今日 AI 调用 1,284 次，无异常告警。";
  } else {
    subtitle.textContent = "今天有 6 项待办需要处理，AI 已为你准备好 3 份材料。";
  }

  /* ---------------- KPI ---------------- */

  var sparkData = {
    todo: [3, 4, 4, 5, 6, 5, 6],
    running: [5, 4, 4, 3, 3, 4, 3],
    chat: [12, 18, 22, 26, 31, 38, 42],
    hit: [78, 80, 82, 81, 84, 85.2, 86.4]
  };

  var sparkColor = {
    brand: "#1d4ed8",
    info: "#0b72e7",
    violet: "#7c5cfc",
    success: "#0e9f6e"
  };

  function sparkline(values, color) {
    var w = 76;
    var h = 24;
    var pad = 3;
    var min = Math.min.apply(null, values);
    var max = Math.max.apply(null, values);
    var span = max - min || 1;
    var pts = values.map(function (v, i) {
      var x = pad + (i * (w - pad * 2)) / (values.length - 1);
      var y = h - pad - ((v - min) / span) * (h - pad * 2);
      return x.toFixed(1) + "," + y.toFixed(1);
    });
    var area = pad + "," + (h - pad) + " " + pts.join(" ") + " " + (w - pad) + "," + (h - pad);
    return (
      '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '" fill="none">' +
      '<polygon points="' + area + '" fill="' + color + '" opacity="0.08"/>' +
      '<polyline points="' + pts.join(" ") + '" stroke="' + color + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      "</svg>"
    );
  }

  var kpiGrid = document.getElementById("kpiGrid");
  kpiGrid.innerHTML = data.KPI.map(function (k) {
    return (
      '<article class="card kpi-card">' +
      '<div class="kpi-top">' +
      '<span class="kpi-icon tone-' + k.tone + '">' + window.icon(k.icon, 16) + "</span>" +
      '<span class="kpi-label">' + k.label + "</span>" +
      '<span class="kpi-trend ' + k.trendDir + '">' +
      (k.trendDir === "up" ? "↑" : "↓") + " " + k.trend.replace("+", "").replace("-", "") +
      "</span></div>" +
      '<div class="kpi-value">' + k.value + "<span>" + k.unit + "</span></div>" +
      '<div class="kpi-foot">' + k.hint + "</div>" +
      '<div class="kpi-spark">' + sparkline(sparkData[k.key], sparkColor[k.tone] || "#1d4ed8") + "</div>" +
      "</article>"
    );
  }).join("");

  /* ---------------- Todos ---------------- */

  var mine = [
    { id: "RZ-2026-1207-003", type: "入职办理", tone: "brand", title: "王思远 · 研发中心高级工程师", meta: "入职日期 12-09 · 材料核验 4/5", node: "人工确认", time: "今天 10:05", avatar: "王", tone2: 4, urgent: false },
    { id: "FX-2026-1206-032", type: "费用报销", tone: "info", title: "团队建设活动费用", meta: "¥1,280.00 · 已通过", node: "已完成", time: "昨天 17:20", avatar: "陈", tone2: 2, urgent: false },
    { id: "ZP-2026-1207-002", type: "校招申请", tone: "neutral", title: "2026 校园招聘执行方案", meta: "预算 ¥86,000 · 待部门会签", node: "会签", time: "等待 1 天", avatar: "林", tone2: 1, urgent: false }
  ];

  var done = [
    { id: "LZ-2026-1204-002", type: "离职办理", tone: "neutral", title: "李萌 · 运营管理部离职交接", meta: "交接完成 · 账号已回收", node: "已归档", time: "12-04 15:10", avatar: "李", tone2: 3 },
    { id: "CG-2026-1206-008", type: "采购申请", tone: "success", title: "研发测试设备采购", meta: "¥126,000.00 · 已通过", node: "已完成", time: "12-06 11:20", avatar: "研", tone2: 2 },
    { id: "CT-2026-1203-014", type: "合同审批", tone: "success", title: "办公场地续租合同", meta: "¥480,000.00 · 已签署", node: "已归档", time: "12-03 16:40", avatar: "行", tone2: 5 },
    { id: "FX-2026-1202-026", type: "费用报销", tone: "success", title: "校招差旅费用报销", meta: "¥2,640.00 · 已打款", node: "已完成", time: "12-02 09:30", avatar: "林", tone2: 1 },
    { id: "QX-2026-1201-009", type: "权限申请", tone: "neutral", title: "招聘系统管理员权限", meta: "已开通 · 有效期 90 天", node: "已完成", time: "12-01 14:12", avatar: "周", tone2: 4 }
  ];

  var todoList = document.getElementById("todoList");

  function renderTodos(tab) {
    var list = tab === "pending" ? data.TODOS : tab === "mine" ? mine : done;
    if (!list.length) {
      todoList.innerHTML = '<div class="empty"><div class="empty-icon">' + window.icon("check-circle", 22) + '</div><div class="empty-title">暂无待办，保持高效</div></div>';
      return;
    }
    todoList.innerHTML = list.map(function (item) {
      return (
        '<div class="todo-item' + (item.urgent ? " is-urgent" : "") + '" data-id="' + (item.id || "") + '" role="button" tabindex="0">' +
        '<span class="avatar avatar-sm" data-tone="' + (item.tone2 || 1) + '">' + ui.esc(item.avatar) + "</span>" +
        '<div class="todo-main">' +
        '<div class="todo-title-row"><span class="badge badge-' + item.tone + '">' + ui.esc(item.type) + "</span>" +
        '<span class="todo-title">' + ui.esc(item.title) + "</span></div>" +
        '<div class="todo-meta">' + ui.esc(item.meta) + "</div></div>" +
        '<span class="badge badge-outline todo-node">' + ui.esc(item.node) + "</span>" +
        '<div class="todo-right"><span class="todo-time' + (item.urgent ? " warn" : "") + '">' + item.time + "</span>" +
        '<span class="todo-go">去处理 →</span></div>' +
        "</div>"
      );
    }).join("");
  }

  renderTodos("pending");

  document.getElementById("todoTabs").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-tab]");
    if (!btn) return;
    document.querySelectorAll("#todoTabs .tab").forEach(function (t) {
      t.classList.remove("is-active");
    });
    btn.classList.add("is-active");
    renderTodos(btn.getAttribute("data-tab"));
  });

  todoList.addEventListener("click", function (e) {
    var item = e.target.closest(".todo-item");
    if (!item) return;
    location.href = "workflows.html?id=" + encodeURIComponent(item.getAttribute("data-id"));
  });
  todoList.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var item = e.target.closest(".todo-item");
    if (!item) return;
    e.preventDefault();
    location.href = "workflows.html?id=" + encodeURIComponent(item.getAttribute("data-id"));
  });

  /* ---------------- Reports ---------------- */

  var reportIcons = {
    "月报": "bar-chart",
    "周报": "file-text",
    "会议纪要": "message-square",
    "分析报告": "line-chart"
  };

  var reportList = document.getElementById("reportList");
  reportList.innerHTML = data.REPORTS.map(function (r) {
    var statusClass = r.status === "已完成" ? "success" : r.status === "生成中" ? "brand" : "neutral";
    return (
      '<div class="report-item" data-report="' + r.id + '">' +
      '<span class="report-icon">' + window.icon(reportIcons[r.type] || "file-text", 16) + "</span>" +
      '<div class="report-main"><div class="report-name">' + r.name + "</div>" +
      '<div class="report-meta"><span class="badge badge-' + statusClass + '">' + r.status + "</span><span>" + r.time + "</span></div>" +
      (r.progress ? '<div class="progress report-progress"><div class="progress-bar" style="width:' + r.progress + '%"></div></div>' : "") +
      "</div></div>"
    );
  }).join("");

  reportList.addEventListener("click", function (e) {
    if (e.target.closest(".report-item")) location.href = "reports.html";
  });

  /* ---------------- Schedule ---------------- */

  document.getElementById("scheduleList").innerHTML = data.SCHEDULES.map(function (s) {
    return (
      '<div class="schedule-item">' +
      '<span class="schedule-time">' + s.time + "</span>" +
      '<span class="schedule-bar' + (s.now ? " now" : "") + '"></span>' +
      '<div class="schedule-main"><div class="schedule-title">' + s.title +
      (s.now ? '<span class="now-tag">进行中</span>' : "") + "</div>" +
      '<div class="schedule-meta">' + s.meta + "</div></div></div>"
    );
  }).join("");

  /* ---------------- Feed ---------------- */

  function toneClass(tone) {
    var map = { success: "tone-success", info: "tone-info", brand: "tone-brand", violet: "tone-violet", neutral: "tone-neutral", warning: "tone-warning" };
    return map[tone] || "tone-neutral";
  }

  document.getElementById("feedList").innerHTML = data.TEAM_FEED.map(function (f) {
    return (
      '<div class="feed-item">' +
      '<span class="feed-icon ' + toneClass(f.tone) + '">' + window.icon(f.icon, 13) + "</span>" +
      '<div class="feed-text"><b>' + f.who + "</b> " + f.action + " " + f.target +
      '<div class="feed-time">' + f.time + "</div></div></div>"
    );
  }).join("");

  /* ---------------- Insights ---------------- */

  document.getElementById("insightList").innerHTML = data.AI_INSIGHTS.map(function (i) {
    return (
      '<div class="insight-item">' +
      '<span class="insight-icon ' + toneClass(i.tone) + '">' + window.icon(i.icon, 14) + "</span>" +
      '<div><div class="insight-title">' + i.title + '</div><div class="insight-text">' + i.text + "</div></div></div>"
    );
  }).join("");

  /* ---------------- Chart ---------------- */

  if (window.FMCharts) {
    window.FMCharts.lineArea(document.getElementById("flowChart"), {
      days: data.FLOW_TREND.days,
      series: [
        { name: "发起流程", data: data.FLOW_TREND.started },
        { name: "完成流程", data: data.FLOW_TREND.completed }
      ]
    });
  }

  /* ---------------- Actions ---------------- */

  document.getElementById("aiQuickForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var q = document.getElementById("aiQuickInput").value.trim();
    location.href = "assistant.html" + (q ? "?q=" + encodeURIComponent(q) : "");
  });

  document.querySelectorAll("[data-q]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      location.href = "assistant.html?q=" + encodeURIComponent(btn.getAttribute("data-q"));
    });
  });

  document.querySelector("[data-upload]").addEventListener("click", function () {
    location.href = "documents.html?upload=1";
  });

  document.querySelector("[data-new-flow]").addEventListener("click", function () {
    var types = [
      { id: "reimburse", name: "费用报销", desc: "差旅 / 招待 / 团建等费用报销", icon: "file-text", tone: "info" },
      { id: "contract", name: "合同审批", desc: "采购 / 服务 / 租赁合同会签", icon: "shield-check", tone: "warning" },
      { id: "purchase", name: "采购申请", desc: "设备 / 物料 / 服务采购", icon: "briefcase", tone: "success" },
      { id: "onboard", name: "入职办理", desc: "新员工材料核验与账号开通", icon: "user-check", tone: "brand" }
    ];
    var modal = ui.modal({
      title: "发起流程",
      desc: "选择流程类型，AI 会自动带出表单与审批路径",
      size: "lg",
      body:
        '<div class="flow-type-grid">' + types.map(function (t) {
          return (
            '<button class="flow-type" type="button" data-flow="' + t.id + '">' +
            '<span class="flow-type-icon ' + toneClass(t.tone) + '">' + window.icon(t.icon, 18) + "</span>" +
            '<span class="flow-type-name">' + t.name + "</span>" +
            '<span class="flow-type-desc">' + t.desc + "</span>" +
            '<span class="flow-type-arrow">' + window.icon("arrow-right", 14) + "</span>" +
            "</button>"
          );
        }).join("") + "</div>",
      footer: '<button class="btn btn-secondary" data-cancel type="button">取消</button>',
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelectorAll("[data-flow]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            location.href = "workflows.html?new=" + btn.getAttribute("data-flow");
          });
        });
      }
    });
  });

  document.querySelector("[data-calendar]").addEventListener("click", function () {
    ui.toast("日程已从飞书日历同步", { type: "success", desc: "最近同步时间：刚刚" });
  });

  document.querySelector("[data-feed-more]").addEventListener("click", function () {
    ui.toast("演示环境仅展示最近 5 条动态", { type: "info" });
  });
})();
