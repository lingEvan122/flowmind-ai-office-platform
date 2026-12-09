/* =========================================================
   Audit logs page
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;
  var data = window.FMData;

  var logs = data.AUDIT_LOGS.map(function (log, index) {
    var dateKey = String(log.date || "").replace(/-/g, "");
    return Object.assign({}, log, {
      id: "EVT-" + dateKey + "-" + String(index + 1).padStart(3, "0"),
      type: eventType(log.action),
      handled: false
    });
  });

  var state = { start: "2026-12-01", end: "2026-12-07", type: "", risk: "", q: "" };

  var els = {
    rows: document.getElementById("auditRows"),
    start: document.getElementById("auditStart"),
    end: document.getElementById("auditEnd"),
    type: document.getElementById("auditType"),
    risk: document.getElementById("auditRisk"),
    search: document.getElementById("auditUser"),
    reset: document.getElementById("auditReset"),
    count: document.getElementById("auditCount")
  };

  function eventType(action) {
    var a = String(action || "");
    if (a.indexOf("登录") > -1) return "登录";
    if (a.indexOf("权限") > -1) return "权限";
    if (a.indexOf("导出") > -1 || a.indexOf("导入") > -1) return "数据";
    if (a.indexOf("配置") > -1 || a.indexOf("修改") > -1) return "配置";
    if (a.indexOf("评测") > -1) return "AI";
    return "业务";
  }

  function roleTone(role) {
    if (role === "系统管理员") return 4;
    if (role === "部门主管") return 3;
    if (role === "高管") return 2;
    if (role === "AI 服务") return 1;
    if (role === "—") return 5;
    return 1;
  }

  function resultBadge(result) {
    var cls = result === "成功" ? "success" : result === "失败" ? "danger" : "warning";
    return '<span class="badge badge-' + cls + '">' + result + "</span>";
  }

  function riskBadge(risk) {
    var cls = risk === "高风险" ? "danger" : risk === "需关注" ? "warning" : "success";
    return '<span class="badge badge-' + cls + '">' + risk + "</span>";
  }

  function filtered() {
    return logs.filter(function (log) {
      if (state.start && log.date < state.start) return false;
      if (state.end && log.date > state.end) return false;
      if (state.type && log.type !== state.type) return false;
      if (state.risk && log.risk !== state.risk) return false;
      if (state.q) {
        var hay = (log.user + " " + log.role + " " + log.action + " " + log.object + " " + log.ip).toLowerCase();
        if (hay.indexOf(state.q.toLowerCase()) === -1) return false;
      }
      return true;
    });
  }

  function render() {
    var list = filtered();
    els.count.textContent = "共 " + list.length + " 条";

    if (!list.length) {
      els.rows.innerHTML = '<tr><td colspan="8"><div class="empty-block">没有符合筛选条件的审计事件</div></td></tr>';
      return;
    }

    els.rows.innerHTML = list.map(function (log) {
      var initial = log.user === "未知账号" ? "?" : log.user === "系统" ? "系" : ui.initials(log.user);
      var rowClass = "is-" + (log.risk === "高风险" ? "high-risk" : "normal") + (log.handled ? " is-handled" : "");
      return (
        '<tr data-id="' + log.id + '" class="' + rowClass + '">' +
        '<td><span class="audit-time">' + ui.esc(log.time) + '</span><span class="audit-date-sub">' + ui.esc(log.date) + "</span></td>" +
        '<td><div class="cell-user"><span class="avatar avatar-sm" data-tone="' + roleTone(log.role) + '">' + initial + "</span>" +
        '<div><div class="cell-user-name">' + ui.esc(log.user) + '</div><div class="cell-user-sub">' + ui.esc(log.role) + "</div></div></div></td>" +
        '<td class="strong">' + ui.esc(log.action) + (log.handled ? ' <span class="badge badge-neutral">已处理</span>' : "") + "</td>" +
        '<td><span class="audit-object" title="' + ui.esc(log.object) + '">' + ui.esc(log.object) + "</span></td>" +
        '<td><span class="audit-ip">' + ui.esc(log.ip) + "</span></td>" +
        "<td>" + resultBadge(log.result) + "</td>" +
        "<td>" + riskBadge(log.risk) + "</td>" +
        '<td style="text-align:right"><button class="btn btn-ghost btn-sm" type="button" data-detail="' + log.id + '">详情</button></td>' +
        "</tr>"
      );
    }).join("");
  }

  function openDetail(id) {
    var log = logs.filter(function (x) { return x.id === id; })[0];
    if (!log) return;

    var meta = {
      method: log.action.indexOf("登录") > -1 ? "POST" : "PUT",
      path: log.action.indexOf("登录") > -1 ? "/api/v1/auth/login" : "/api/v1/audit/events",
      query: { tenant: "chenyu-tech", source: "web-console" },
      user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0",
      request_id: "req_" + log.id.toLowerCase().replace(/-/g, ""),
      elapsed_ms: 42 + Math.floor(Math.random() * 60)
    };
    var traceId = "trace-" + log.date.replace(/-/g, "") + "-" + log.id.slice(-3);

    var riskNote = log.risk === "高风险"
      ? "该事件命中安全策略规则「敏感资源访问」，来源 IP 未在常用登录地范围内，已通知安全管理员复核。"
      : log.risk === "需关注"
      ? "该操作涉及财务数据导出，建议核对导出范围是否符合最小权限原则，并在 7 天内完成复核。"
      : "未命中风险规则，操作在授权范围内完成，无需额外处理。";

    ui.drawer({
      title: log.action,
      desc: log.date + " " + log.time + " · " + log.user,
      body:
        '<div class="flex items-center gap-2 mb-4">' +
        resultBadge(log.result) + riskBadge(log.risk) +
        '<span class="badge badge-neutral">' + log.type + "事件</span>" +
        (log.handled ? '<span class="badge badge-brand">已处理</span>' : "") +
        "</div>" +
        '<div class="audit-section-title">事件基本信息</div>' +
        '<div class="kv-row"><span>事件 ID</span><b class="mono">' + log.id + "</b></div>" +
        '<div class="kv-row"><span>用户</span><b>' + ui.esc(log.user) + " · " + ui.esc(log.role) + "</b></div>" +
        '<div class="kv-row"><span>操作对象</span><b>' + ui.esc(log.object) + "</b></div>" +
        '<div class="kv-row"><span>源 IP</span><b class="mono">' + log.ip + "</b></div>" +
        '<div class="kv-row"><span>客户端</span><b>Web 控制台 · Chrome 122</b></div>' +
        '<div class="kv-row"><span>会话 ID</span><b class="mono">sess_' + log.id.slice(-3) + "a7f2</b></div>" +
        '<div class="audit-section-title">请求元数据</div>' +
        '<pre class="audit-code">' + ui.esc(JSON.stringify(meta, null, 2)) + "</pre>" +
        '<div class="audit-section-title">关联 Trace ID</div>' +
        '<div class="audit-trace"><span data-trace-icon></span><span>' + traceId + '</span><span class="spacer"></span>' +
        '<button class="icon-btn btn-sm" type="button" data-copy-trace aria-label="复制 Trace ID">' + icon("copy", 14) + "</button></div>" +
        '<div class="audit-section-title">风险说明</div>' +
        '<div class="audit-risk-note' + (log.risk === "高风险" ? " is-danger" : "") + '">' + riskNote + "</div>" +
        '<div class="audit-drawer-actions">' +
        '<button class="btn btn-secondary" type="button" data-copy-id>' + icon("copy", 14) + " 复制事件 ID</button>" +
        (log.handled
          ? '<button class="btn btn-ghost" type="button" disabled>' + icon("check", 14) + " 已处理</button>"
          : '<button class="btn btn-primary" type="button" data-mark>' + icon("check", 14) + " 标记已处理</button>") +
        "</div>",
      onMount: function (el, close) {
        el.querySelector("[data-trace-icon]").innerHTML = icon("link", 14);
        el.querySelector("[data-copy-trace]").addEventListener("click", function () {
          ui.copy(traceId);
        });
        el.querySelector("[data-copy-id]").addEventListener("click", function () {
          ui.copy(log.id);
        });
        var mark = el.querySelector("[data-mark]");
        if (mark) {
          mark.addEventListener("click", function () {
            log.handled = true;
            render();
            close();
            ui.toast("事件已标记为已处理", { type: "success", desc: log.id });
          });
        }
      }
    });
  }

  /* ---------------- Events ---------------- */

  els.rows.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-detail]");
    if (btn) openDetail(btn.getAttribute("data-detail"));
  });

  els.start.addEventListener("change", function () {
    state.start = els.start.value;
    render();
  });
  els.end.addEventListener("change", function () {
    state.end = els.end.value;
    render();
  });
  els.type.addEventListener("change", function () {
    state.type = els.type.value;
    render();
  });
  els.risk.addEventListener("change", function () {
    state.risk = els.risk.value;
    render();
  });
  els.search.addEventListener("input", function () {
    state.q = els.search.value.trim();
    render();
  });
  els.reset.addEventListener("click", function () {
    state = { start: "2026-12-01", end: "2026-12-07", type: "", risk: "", q: "" };
    els.start.value = "2026-12-01";
    els.end.value = "2026-12-07";
    els.type.value = "";
    els.risk.value = "";
    els.search.value = "";
    render();
    ui.toast("筛选条件已重置", { type: "info" });
  });

  function csvCell(value) {
    return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
  }

  document.getElementById("exportAudit").addEventListener("click", function () {
    var list = filtered();
    var header = ["时间", "日期", "用户", "角色", "操作", "对象", "IP", "结果", "风险"];
    var lines = [header.map(csvCell).join(",")];
    list.forEach(function (log) {
      lines.push([log.time, log.date, log.user, log.role, log.action, log.object, log.ip, log.result, log.risk].map(csvCell).join(","));
    });
    var blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "audit-" + state.start + "_" + state.end + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    ui.toast("已导出审计日志", { type: "success", desc: "audit-" + state.start + "_" + state.end + " · " + list.length + " 条 CSV" });
  });

  render();
})();
