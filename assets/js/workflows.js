/* =========================================================
   Workflows page — 流程中心
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;
  var data = window.FMData;

  function currentUser() {
    return window.FMAuth && window.FMAuth.getUser ? window.FMAuth.getUser() : null;
  }

  function canAct(w) {
    if (!window.FMAPI || !window.FMAPI.live) return true;
    var u = currentUser();
    if (!u) return false;
    if (u.role === "admin") return true;
    if (w.assigneeId != null) return u.id === w.assigneeId;
    return !!w.assignee && u.name === w.assignee;
  }

  function canWithdraw(w) {
    if (!window.FMAPI || !window.FMAPI.live) return false;
    if (isDone(w)) return false;
    var u = currentUser();
    if (!u) return false;
    if (w.initiatorId != null) return u.id === w.initiatorId;
    return w.initiator === u.name;
  }

  /* ---------------- 数据 ---------------- */

  var SUPPLEMENT = [
    { id: "FX-2026-1207-021", type: "费用报销", title: "年度体检费用报销", initiator: "林晓", dept: "人力资源部", amount: "¥2,400.00", node: "部门主管", status: "审批中", statusTone: "warning", time: "今天 09:58", progress: 35 },
    { id: "CG-2026-1207-015", type: "采购申请", title: "研发服务器扩容采购", initiator: "刘博", dept: "研发中心", amount: "¥186,000.00", node: "财务复核", status: "审批中", statusTone: "warning", time: "今天 10:20", progress: 55 },
    { id: "CT-2026-1206-028", type: "合同审批", title: "年度法律顾问服务合同", initiator: "郑楠", dept: "法务部", amount: "¥96,000.00", node: "已完成", status: "已通过", statusTone: "success", time: "昨天 16:35", progress: 100 }
  ];

  var base = data.WORKFLOWS.map(function (w) { return Object.assign({}, w); });
  var workflows = base.concat(SUPPLEMENT);

  var TYPE_META = {
    "费用报销": { icon: "file-text", tone: "tone-info" },
    "合同审批": { icon: "shield-check", tone: "tone-warning" },
    "采购申请": { icon: "briefcase", tone: "tone-success" },
    "入职办理": { icon: "user-check", tone: "tone-brand" },
    "离职办理": { icon: "logout", tone: "tone-neutral" }
  };

  var PENDING_STATUS = ["审批中", "AI 风险提示", "待人工确认"];
  var DONE_STATUS = ["已通过", "已归档", "已驳回", "已撤回", "已取消"];

  var STATE = { filter: "pending", q: "", type: "" };

  var els = {
    rows: document.getElementById("wfRows"),
    search: document.getElementById("wfSearch"),
    type: document.getElementById("wfType"),
    count: document.getElementById("wfCount"),
    statTodo: document.getElementById("statTodo")
  };

  /* ---------------- 判定 ---------------- */

  function isPending(w) { return PENDING_STATUS.indexOf(w.status) > -1; }
  function isDone(w) { return DONE_STATUS.indexOf(w.status) > -1; }
  function isInitiated(w) {
    var u = currentUser();
    if (!u) return w.initiator === "林晓";
    if (w.initiatorId != null) return u.id === w.initiatorId;
    return w.initiator === u.name;
  }

  function statusClass(w) {
    var map = { warning: "badge-warning", danger: "badge-danger", brand: "badge-brand", success: "badge-success", neutral: "badge-neutral" };
    return map[w.statusTone] || "badge-neutral";
  }

  function matches(w, filter) {
    if (filter === "pending") return isPending(w);
    if (filter === "initiated") return isInitiated(w);
    if (filter === "done") return isDone(w);
    return true;
  }

  function filtered() {
    return workflows.filter(function (w) {
      if (!matches(w, STATE.filter)) return false;
      if (STATE.type && w.type !== STATE.type) return false;
      if (STATE.q) {
        var q = STATE.q.toLowerCase();
        if ((w.id + " " + w.title + " " + w.initiator).toLowerCase().indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  /* ---------------- 渲染 ---------------- */

  function render() {
    var list = filtered();
    var pendingCount = workflows.filter(isPending).length;
    var mineCount = workflows.filter(isInitiated).length;
    var doneCount = workflows.filter(isDone).length;

    document.querySelectorAll("[data-count]").forEach(function (el) {
      var key = el.getAttribute("data-count");
      el.textContent = key === "pending" ? pendingCount : key === "initiated" ? mineCount : key === "done" ? doneCount : workflows.length;
    });
    els.statTodo.innerHTML = pendingCount + "<small>项</small>";
    els.count.textContent = "共 " + list.length + " 条";

    if (!list.length) {
      els.rows.innerHTML = '<tr><td colspan="9"><div class="empty-block">没有符合条件的流程，试试切换分类或调整筛选</div></td></tr>';
      return;
    }

    els.rows.innerHTML = list.map(function (w) {
      var meta = TYPE_META[w.type] || { icon: "workflow", tone: "tone-neutral" };
      var statusHint = w.status === "AI 风险提示" ? "需人工复核" : w.node === "已完成" ? "流程结束" : "等待处理";
      return (
        '<tr class="wf-row" data-id="' + w.id + '">' +
        '<td><span class="wf-id">' + w.id + "</span></td>" +
        '<td><span class="wf-type"><span class="wf-type-ico ' + meta.tone + '">' + icon(meta.icon, 14) + "</span>" + w.type + "</span></td>" +
        '<td><div class="wf-title">' + ui.esc(w.title) + '</div><div class="wf-title-sub">' + ui.esc(w.dept) + " · " + statusHint + "</div></td>" +
        '<td><span class="cell-user-name">' + ui.esc(w.initiator) + "</span></td>" +
        '<td><span class="wf-amount">' + w.amount + "</span></td>" +
        '<td><span class="wf-node"><span class="dot ' + (w.statusTone === "danger" ? "dot-danger" : w.node === "已完成" ? "" : "dot-brand") + '"></span>' + w.node + "</span></td>" +
        '<td><span class="badge ' + statusClass(w) + '">' + w.status + "</span></td>" +
        '<td><span class="wf-time">' + w.time + "</span></td>" +
        '<td><div class="cell-actions"><button class="btn btn-ghost btn-sm" type="button" data-handle="' + w.id + '">' + (isDone(w) || !canAct(w) ? "查看" : "处理") + "</button></div></td>" +
        "</tr>"
      );
    }).join("");
  }

  /* ---------------- 审批链路 ---------------- */

  function currentStep(w) {
    if (isDone(w)) return 6;
    if (w.node === "财务复核") return 3;
    if (w.node === "材料核验" || w.node === "人工确认") return 4;
    return 2;
  }

  function timelineHtml(w) {
    if (w.status === "已撤回") {
      return '<div class="wf-done-note"><span class="dot"></span>该流程已被发起人撤回，待办已作废，已审批记录保留</div>';
    }
    var steps = [
      { title: "提交申请", meta: "发起人 " + ui.esc(w.initiator) + " · " + w.time },
      { title: "AI 单据预审", meta: precheckMeta(codeOfType(w.type)) },
      { title: "主管审批", meta: "处理人：陈默 · 人力资源部主管" },
      { title: "财务复核", meta: "处理人：王璐 · 财务部" },
      { title: "人工确认", meta: "处理人：林晓 · 人力资源部" },
      { title: "完成", meta: "归档并同步至业务台账" }
    ];
    var cur = currentStep(w);
    var doneAll = isDone(w);

    return '<div class="timeline">' + steps.map(function (s, i) {
      var cls = "";
      if (doneAll || i < cur) cls = "is-done";
      else if (i === cur) cls = "is-current";
      if (i === 1 && w.status === "AI 风险提示" && !doneAll) cls = "is-warn";

      var warnBadge = i === 1 && w.status === "AI 风险提示" && !doneAll
        ? '<span class="badge badge-danger" style="height:18px;font-size:10px">需关注</span>' : "";

      var desc = i === 1 && w.status === "AI 风险提示" && !doneAll
        ? '<div class="timeline-desc">识别到 1 项条款风险：自动续约条款缺少提前 30 天书面通知约定。</div>' : "";

      return '<div class="timeline-item ' + cls + '">' +
        '<div class="timeline-title">' + s.title + warnBadge + "</div>" +
        '<div class="timeline-meta">' + s.meta + "</div>" + desc +
        "</div>";
    }).join("") + "</div>";
  }

  function riskHtml(w) {
    if (w.status === "AI 风险提示") {
      return '<div class="wf-risk is-warn"><span class="wf-risk-ico">' + icon("alert-triangle", 16) + "</span>" +
        "<div><b>AI 风险提示</b>合同第 8.2 条自动续约条款缺少提前 30 天书面通知约定，付款预付比例高于集团标准，建议法务复核后再提交总经理审批。</div></div>";
    }
    return '<div class="wf-risk is-ok"><span class="wf-risk-ico">' + icon("shield-check", 16) + "</span>" +
      "<div><b>AI 预审通过</b>票据抬头、金额与预算科目均匹配，未发现重复报销与超标准费用，可进入人工审批。</div></div>";
  }

  /* ---------------- 抽屉 ---------------- */

  function codeOfType(type) {
    if (String(type).indexOf("报销") > -1) return "reimburse";
    if (String(type).indexOf("合同") > -1) return "contract";
    if (String(type).indexOf("采购") > -1) return "purchase";
    if (String(type).indexOf("入职") > -1) return "onboard";
    if (String(type).indexOf("离职") > -1) return "offboard";
    if (String(type).indexOf("用印") > -1) return "seal";
    if (String(type).indexOf("请假") > -1) return "leave";
    return "reimburse";
  }

  function precheckMeta(code) {
    return ({
      reimburse: "发票与报销单识别 · 金额与预算校验",
      contract: "合同条款抽取与风险校验",
      purchase: "申请单与报价单核对 · 预算校验",
      onboard: "入职申请表与材料清单核验",
      offboard: "离职申请表与交接材料核验",
      seal: "用印申请单与文件版本核验",
      leave: "请假单与工作交接校验"
    })[code] || "票据识别与字段校验";
  }

  function checkBadge(result) {
    var map = { pass: ["success", "通过"], warn: ["warning", "需关注"], fail: ["danger", "缺失"] };
    var m = map[result] || ["neutral", result || "—"];
    return '<span class="badge badge-' + m[0] + '">' + m[1] + "</span>";
  }

  function precheckHtml(p) {
    if (!p) return "";
    var mats = (p.materials || []).map(function (m) {
      var cls = "badge badge-" + (m.ok ? "success" : "danger");
      var label = ui.esc(m.kind) + " · " + ui.esc(m.name);
      if (m.doc_id) {
        return '<button class="' + cls + '" type="button" data-doc-id="' + m.doc_id + '" style="cursor:pointer" title="点击预览原文">' +
          label + " ↗</button>";
      }
      return '<span class="' + cls + '">' + label + "</span>";
    }).join(" ");
    var fields = (p.fields || []).map(function (f) {
      return '<div class="kv-row"><span>' + ui.esc(f.label) + "</span><b>" + ui.esc(f.value) + "</b></div>";
    }).join("");
    var nameToDoc = {};
    (p.materials || []).forEach(function (m) { if (m.doc_id) nameToDoc[m.name] = m.doc_id; });
    var checks = (p.checks || []).map(function (c) {
      var refHtml = "";
      if (c.ref) {
        var rid = nameToDoc[c.ref];
        if (rid) {
          refHtml = ' <button class="badge badge-neutral" type="button" data-doc-id="' + rid + '" style="cursor:pointer;margin-left:6px" title="查看依据：' + ui.esc(c.ref) + '">依据</button>';
        }
      }
      return '<div class="kv-row"><span>' + ui.esc(c.label) +
        (c.note ? ' <span class="text-xs muted-2">' + ui.esc(c.note) + "</span>" : "") +
        refHtml + "</span>" + checkBadge(c.result) + "</div>";
    }).join("");
    var passCnt = (p.checks || []).filter(function (c) { return c.result === "pass"; }).length;
    var total = (p.checks || []).length;
    return '<div class="wf-section">' +
      '<div class="wf-section-head"><span class="wf-section-title">AI 单据预审</span>' +
      '<span class="text-xs muted-2">材料 ' + (p.materials || []).length + " 份 · 校验 " + passCnt + "/" + total + " 通过</span></div>" +
      '<div class="flex gap-2 mb-4" style="flex-wrap:wrap">' + mats + "</div>" +
      '<div class="mb-4">' + fields + "</div>" +
      "<div>" + checks + "</div>" +
      (p.summary ? '<div class="text-xs muted-2 mt-3">' + ui.esc(p.summary) + "</div>" : "") +
      "</div>";
  }

  function fallbackPrecheck(w) {
    var code = codeOfType(w.type);
    return {
      flow: code,
      materials: [
        { name: "申请材料.pdf", kind: "材料", status: "已识别", ok: true },
        { name: "附件清单.pdf", kind: "附件", status: "已识别", ok: true }
      ],
      fields: [
        { label: "流程类型", value: w.type },
        { label: "发起人", value: w.initiator },
        { label: "金额", value: w.amount || "—" }
      ],
      checks: [
        { label: "材料完整", result: "pass", note: "必需材料已识别" },
        { label: "字段一致性", result: "pass", note: "关键字段一致" }
      ],
      summary: "演示模式：连接后端后可查看完整材料清单、字段抽取与校验结果。"
    };
  }

  var lastPrecheck = null;
  var lastNodeLogs = [];

  function openDocPreview(id) {
    if (!window.FMAPI || !window.FMAPI.live) return;
    window.FMAPI.request("/documents/" + id + "/preview").then(function (d) {
      var isPdf = d.file_type === "pdf";
      var fields = (lastPrecheck && lastPrecheck.fields) || [];
      var fieldsHtml = fields.map(function (f) {
        return '<div class="kv-row"><span>' + ui.esc(f.label) + "</span><b>" + ui.esc(f.value) + "</b></div>";
      }).join("") || '<div class="text-xs muted-2">未提取到结构化字段</div>';
      var tabs = '<div class="flex gap-2 mb-4" id="__pvTabs">' +
        (isPdf ? '<button class="btn btn-secondary btn-sm" type="button" data-pvt="img">原件影像</button>' : "") +
        '<button class="btn ' + (isPdf ? "btn-ghost" : "btn-secondary") + ' btn-sm" type="button" data-pvt="fields">识别字段</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-pvt="text">原文</button></div>';
      var panes =
        (isPdf ? '<div data-pvp="img"><img src="' + window.FMAPI.base + "/documents/" + id + '/render?page=1" alt="原件影像" style="width:100%;border:1px solid var(--border);border-radius:8px;background:#fff" /></div>' : "") +
        '<div data-pvp="fields"' + (isPdf ? " hidden" : "") + ">" + fieldsHtml + "</div>" +
        '<div data-pvp="text" hidden><pre class="code-block" style="white-space:pre-wrap;max-height:50vh;overflow:auto;line-height:1.7">' + ui.esc(d.text || "") + "</pre></div>";
      ui.modal({
        title: d.name,
        desc: (d.file_type || "") + " · " + (d.pages || 1) + " 页",
        size: "lg",
        body: tabs + panes,
        onMount: function (el) {
          var tabBar = el.querySelector("#__pvTabs");
          if (!tabBar) return;
          tabBar.addEventListener("click", function (e) {
            var btn = e.target.closest("[data-pvt]");
            if (!btn) return;
            var key = btn.getAttribute("data-pvt");
            tabBar.querySelectorAll("[data-pvt]").forEach(function (x) {
              x.className = "btn " + (x === btn ? "btn-secondary" : "btn-ghost") + " btn-sm";
            });
            el.querySelectorAll("[data-pvp]").forEach(function (pane) {
              pane.hidden = pane.getAttribute("data-pvp") !== key;
            });
          });
          var img = el.querySelector("[data-pvp='img'] img");
          if (img) {
            img.addEventListener("error", function () {
              var pane = el.querySelector("[data-pvp='img']");
              if (pane) pane.innerHTML = '<div class="text-xs muted-2" style="padding:16px">该文件暂无可视化影像，请查看识别字段或原文。</div>';
            });
          }
        }
      });
    }).catch(function (err) {
      ui.toast("预览失败", { type: "error", desc: err.message || "请稍后重试" });
    });
  }

  function actionBadge(action) {
    var map = {
      "通过": "success", "同意": "success", "归档": "success",
      "风险提示": "warning", "待处理": "neutral",
      "驳回": "danger", "转交": "brand", "提交": "brand"
    };
    var tone = map[action] || "neutral";
    return '<span class="badge badge-' + tone + '">' + ui.esc(action || "—") + "</span>";
  }

  function nodeLogsHtml(items) {
    if (!items || !items.length) return "";
    var rows = items.map(function (n, i) {
      return '<button class="list-row is-clickable" type="button" data-node-idx="' + i + '" style="width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--border);padding:10px 0;cursor:pointer">' +
        '<span class="list-main" style="flex:1"><span class="kb-doc-name">' + ui.esc(n.node) + "</span>" +
        '<span class="kb-doc-meta"><span>' + ui.esc(n.actor || "—") + '</span><span class="sep"></span><span>' + ui.esc(n.time || "—") + "</span></span></span>" +
        actionBadge(n.action) + ' <span class="text-xs muted-2" style="margin-left:8px">查看 ›</span></button>';
    }).join("");
    return '<div class="wf-section"><div class="wf-section-head"><span class="wf-section-title">执行轨迹（可点击查看依据）</span>' +
      '<span class="text-xs muted-2">' + items.length + " 个节点</span></div>" + rows + "</div>";
  }

  function openNodeDetail(idx) {
    var n = lastNodeLogs[idx];
    if (!n) return;
    var p = n.payload || {};
    var mats = (p.materials || []).map(function (m) {
      return '<span class="badge badge-' + (m.ok ? "success" : "danger") + '">' + ui.esc(m.kind) + " · " + ui.esc(m.name) + "</span>";
    }).join(" ");
    var fields = (p.fields || []).map(function (f) {
      return '<div class="kv-row"><span>' + ui.esc(f.label) + "</span><b>" + ui.esc(f.value) + "</b></div>";
    }).join("");
    var checks = (p.checks || []).map(function (c) {
      return '<div class="kv-row"><span>' + ui.esc(c.label) +
        (c.note ? ' <span class="text-xs muted-2">' + ui.esc(c.note) + "</span>" : "") +
        "</span>" + checkBadge(c.result) + "</div>";
    }).join("");
    var body =
      '<div class="kv-row"><span>节点</span><b>' + ui.esc(n.node) + "</b></div>" +
      '<div class="kv-row"><span>处理人</span><b>' + ui.esc(n.actor || "—") + "</b></div>" +
      '<div class="kv-row"><span>动作</span><b>' + ui.esc(n.action || "—") + "</b></div>" +
      '<div class="kv-row"><span>时间</span><b>' + ui.esc(n.time || "—") + "</b></div>" +
      (n.comment ? '<div class="mb-4 mt-3"><div class="text-xs muted-2 mb-2">意见 / 结论</div><div>' + ui.esc(n.comment) + "</div></div>" : "") +
      (p.suggestion ? '<div class="mb-4 mt-3"><div class="text-xs muted-2 mb-2">AI 建议</div><div>' + ui.esc(p.suggestion) + "</div></div>" : "") +
      (mats ? '<div class="mb-4 mt-3"><div class="text-xs muted-2 mb-2">依据材料</div><div class="flex gap-2" style="flex-wrap:wrap">' + mats + "</div></div>" : "") +
      (fields ? '<div class="mb-4 mt-3"><div class="text-xs muted-2 mb-2">识别字段</div>' + fields + "</div>" : "") +
      (checks ? '<div class="mb-4 mt-3"><div class="text-xs muted-2 mb-2">校验项</div>' + checks + "</div>" : "") +
      ((n.model || n.latency_ms) ? '<div class="kv-row"><span>模型 / 耗时</span><b>' + ui.esc(n.model || "—") + " · " + (n.latency_ms || 0) + " ms</b></div>" : "");
    ui.modal({ title: n.node, desc: n.node_key || "", size: "lg", body: body });
  }

  function mountWorkflowDetail(el, w) {
    var boxP = el.querySelector("#wfPrecheck");
    var boxN = el.querySelector("#wfNodeLogs");
    if (!window.FMAPI || !window.FMAPI.live) {
      lastPrecheck = fallbackPrecheck(w);
      if (boxP) boxP.innerHTML = precheckHtml(lastPrecheck);
      return;
    }
    window.FMAPI.workflowDetail(w.id).then(function (d) {
      lastPrecheck = d && d.precheck ? d.precheck : fallbackPrecheck(w);
      if (boxP) boxP.innerHTML = precheckHtml(lastPrecheck);
      lastNodeLogs = (d && d.node_logs) || [];
      if (boxN) boxN.innerHTML = nodeLogsHtml(lastNodeLogs);
    }).catch(function () {
      if (boxP) boxP.innerHTML = precheckHtml(fallbackPrecheck(w));
    });
  }

  function openDetail(id) {
    var w = workflows.filter(function (x) { return x.id === id; })[0];
    if (!w) return;
    var done = isDone(w);

    ui.drawer({
      title: w.id,
      desc: w.type + " · " + w.title,
      body:
        '<div class="flex items-center gap-2 mb-4">' +
        '<span class="badge ' + statusClass(w) + '">' + w.status + "</span>" +
        '<span class="badge badge-neutral">' + w.type + "</span>" +
        '<span class="text-xs muted-2">' + w.time + "</span></div>" +
        '<div class="kv-row"><span>发起人</span><b>' + ui.esc(w.initiator) + " · " + ui.esc(w.dept) + "</b></div>" +
        '<div class="kv-row"><span>金额</span><b>' + w.amount + "</b></div>" +
        '<div class="kv-row"><span>发起时间</span><b>' + w.time + "</b></div>" +
        '<div class="kv-row"><span>当前节点</span><b>' + w.node + "</b></div>" +
        '<div class="wf-section"><div class="wf-section-head"><span class="wf-section-title">LangGraph 审批链路</span>' +
        '<span class="text-xs muted-2">' + Math.min(100, w.progress || 0) + "% 已完成</span></div>" +
        timelineHtml(w) + "</div>" +
        '<div id="wfPrecheck"></div>' +
        '<div id="wfNodeLogs"></div>' +
        riskHtml(w) +
        (done
          ? '<div class="wf-done-note"><span class="dot"></span>该流程已完成，无需继续处理</div>'
          : (canAct(w)
            ? '<div class="wf-actions">' +
              '<button class="btn btn-primary" type="button" data-act="approve">' + icon("check", 14) + " 同意</button>" +
              '<button class="btn btn-outline-danger" type="button" data-act="reject">' + icon("x", 14) + " 驳回</button>" +
              '<button class="btn btn-secondary" type="button" data-act="transfer">' + icon("send", 14) + " 转交</button>" +
              "</div>"
            : '<div class="wf-risk is-warn"><span class="wf-risk-ico">' + icon("alert-triangle", 16) + "</span>" +
              "<div><b>等待处理</b>该流程当前由 <b>" + ui.esc(w.assignee || "处理人") + "</b> 处理，你无权审批，请等待处理结果。</div></div>")) +
        (canWithdraw(w)
          ? '<div class="wf-actions" style="margin-top:12px"><button class="btn btn-outline-danger" type="button" data-act="withdraw">' + icon("x", 14) + " 撤回流程</button></div>"
          : ""),
      onMount: function (el, close) {
        mountWorkflowDetail(el, w);
        el.addEventListener("click", function (e) {
          var chip = e.target.closest("[data-doc-id]");
          if (chip) {
            openDocPreview(chip.getAttribute("data-doc-id"));
            return;
          }
          var node = e.target.closest("[data-node-idx]");
          if (node) openNodeDetail(Number(node.getAttribute("data-node-idx")));
        });
        var wdBtn = el.querySelector('[data-act="withdraw"]');
        if (wdBtn) {
          wdBtn.addEventListener("click", function () {
            ui.confirm({
              title: "撤回流程",
              message: "撤回后流程终止、待办作废，已审批记录保留。确认撤回「" + w.title + "」？",
              okText: "确认撤回",
              danger: true
            }).then(function (ok) {
              if (!ok) return;
              if (window.FMAPI && window.FMAPI.live) {
                window.FMAPI.request("/workflows/" + w.id + "/withdraw", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ comment: "发起人撤回" })
                }).then(function (res) {
                  w.status = res.status;
                  w.statusTone = res.statusTone;
                  w.node = res.node;
                  w.progress = res.progress;
                  close();
                  render();
                  ui.toast("已撤回流程", { type: "success", desc: w.id });
                }).catch(function (err) {
                  ui.toast("撤回失败", { type: "error", desc: err.message || "请稍后重试" });
                });
              }
            });
          });
        }
        if (done || !canAct(w)) return;

        el.querySelector('[data-act="approve"]').addEventListener("click", function () {
          ui.confirm({
            title: "同意流程",
            message: "确认同意「" + w.title + "」？同意后将流转至下一审批节点。",
            okText: "同意"
          }).then(function (ok) {
            if (!ok) return;
            if (window.FMAPI && window.FMAPI.live) {
              window.FMAPI.approveWorkflow(w.id, "同意").then(function (res) {
                w.status = res.status;
                w.statusTone = res.statusTone;
                w.node = res.node;
                w.progress = res.progress;
                close();
                render();
                ui.toast("已同意该流程", { type: "success", desc: w.id + " 已流转至下一节点" });
              }).catch(function (err) {
                ui.toast("审批失败", { type: "error", desc: err.message || "请检查当前账号权限" });
              });
              return;
            }
            w.status = "已通过";
            w.statusTone = "success";
            w.node = "已完成";
            w.progress = 100;
            close();
            render();
            ui.toast("已同意该流程", { type: "success", desc: w.id + " 已流转至下一节点" });
          });
        });

        el.querySelector('[data-act="reject"]').addEventListener("click", function () {
          ui.confirm({
            title: "驳回流程",
            message: "驳回后流程将退回发起人「" + w.initiator + "」，确认驳回吗？",
            okText: "确认驳回",
            danger: true
          }).then(function (ok) {
            if (!ok) return;
            w.status = "已驳回";
            w.statusTone = "danger";
            w.node = "已退回";
            close();
            render();
            ui.toast("流程已驳回", { type: "error", desc: w.id + " 已退回发起人" });
          });
        });

        el.querySelector('[data-act="transfer"]').addEventListener("click", function () {
          var modal = ui.modal({
            title: "转交流程",
            desc: "转交后由新处理人继续审批",
            size: "sm",
            body:
              '<div class="field mb-3"><label class="field-label">接收人</label>' +
              '<select class="select" id="wfTransferee">' +
              '<option>陈默 · 人力资源部主管</option>' +
              '<option>王璐 · 财务部主管</option>' +
              '<option>赵敏 · 行政专员</option>' +
              '<option>周远 · 平台管理员</option></select></div>' +
              '<div class="field"><label class="field-label">转交说明</label>' +
              '<textarea class="textarea" placeholder="补充转交原因，便于对方接手">该流程涉及跨部门费用，请你协助确认。</textarea></div>',
            footer: '<button class="btn btn-secondary" data-cancel type="button">取消</button>' +
              '<button class="btn btn-primary" data-ok type="button">确认转交</button>',
            onMount: function (modalEl, closeModal) {
              modalEl.querySelector("[data-cancel]").addEventListener("click", closeModal);
              modalEl.querySelector("[data-ok]").addEventListener("click", function () {
                var name = modalEl.querySelector("#wfTransferee").value.split(" · ")[0];
                closeModal();
                w.status = "已转交";
                w.statusTone = "neutral";
                w.node = "转交给 " + name;
                close();
                render();
                ui.toast("已转交给 " + name, { type: "success", desc: w.id + " 已通知新处理人" });
              });
            }
          });
          return modal;
        });
      }
    });
  }

  /* ---------------- 发起流程 ---------------- */

  var FLOW_TYPES = [
    { key: "reimburse", name: "费用报销", desc: "差旅、招待、办公费用报销，AI 自动核对票据与标准", icon: "file-text", tone: "tone-info" },
    { key: "contract", name: "合同审批", desc: "采购合同、服务协议的法务与财务联合审查", icon: "shield-check", tone: "tone-warning" },
    { key: "purchase", name: "采购申请", desc: "设备、物料与供应商采购，自动匹配预算", icon: "briefcase", tone: "tone-success" },
    { key: "onboard", name: "入职办理", desc: "新员工材料核验、账号开通与工位安排", icon: "user-check", tone: "tone-brand" }
  ];

  function openCreateForm(t) {
    var needAmount = t.key === "reimburse";
    ui.modal({
      title: "发起" + t.name,
      desc: needAmount ? "报销流程由真实 LangGraph 编排：AI 预审 → 部门主管 → 财务复核" : "填写事由后提交审批",
      size: "sm",
      body:
        '<div class="field mb-3"><label class="field-label">申请事由</label>' +
        '<input class="input" id="wfCreateTitle" placeholder="例如：华东区客户拜访差旅报销" value="' + t.name + ' · 演示申请"></div>' +
        (needAmount
          ? '<div class="field"><label class="field-label">报销金额（元）</label>' +
            '<input class="input" id="wfCreateAmount" type="number" min="0" step="1" value="1280"></div>' +
            '<div class="text-xs muted-2 mt-3">金额低于 1000 元走快速通道，主管审批后自动归档。</div>'
          : ""),
      footer: '<button class="btn btn-secondary" data-cancel type="button">取消</button>' +
        '<button class="btn btn-primary" data-ok type="button">提交审批</button>',
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelector("[data-ok]").addEventListener("click", function () {
          var title = (el.querySelector("#wfCreateTitle").value || "").trim();
          if (!title) {
            ui.toast("请填写申请事由", { type: "warning" });
            return;
          }
          var amountEl = el.querySelector("#wfCreateAmount");
          var payload = { workflow_code: t.key, title: title, amount: amountEl ? Number(amountEl.value) || 0 : 0 };
          close();
          window.FMAPI.createWorkflow(payload).then(function (res) {
            workflows.unshift(res);
            render();
            ui.toast("已发起「" + t.name + "」", { type: "success", desc: res.id + " · 当前节点 " + res.node });
          }).catch(function (err) {
            ui.toast("发起失败", { type: "error", desc: err.message || "请检查后端服务" });
          });
        });
      }
    });
  }

  function openCreate(preset) {
    ui.modal({
      title: "发起流程",
      desc: "选择流程类型，系统将按模板生成流程草稿",
      size: "lg",
      body:
        '<div class="template-grid" id="flowTypeGrid">' +
        FLOW_TYPES.map(function (t) {
          return '<button class="template-card' + (preset === t.key ? " is-active" : "") + '" type="button" data-flow="' + t.key + '">' +
            '<span class="wf-type-ico ' + t.tone + '" style="width:32px;height:32px;border-radius:8px">' + icon(t.icon, 16) + "</span>" +
            "<span><b>" + t.name + "</b><span>" + t.desc + "</span></span></button>";
        }).join("") + "</div>" +
        '<div class="text-xs muted-2 mt-3">流程模板由流程设计器统一维护，发布后自动生效。</div>',
      footer: '<button class="btn btn-secondary" data-cancel type="button">取消</button>',
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelectorAll("[data-flow]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var t = FLOW_TYPES.filter(function (x) { return x.key === btn.getAttribute("data-flow"); })[0];
            if (!t) return;
            close();
            if (window.FMAPI && window.FMAPI.live) {
              openCreateForm(t);
              return;
            }
            ui.toast("已创建「" + t.name + "」草稿", { type: "success", desc: "可在草稿箱继续完善并提交审批" });
          });
        });
      }
    });
  }

  /* ---------------- 事件 ---------------- */

  els.search.addEventListener("input", function () {
    STATE.q = els.search.value.trim();
    render();
  });

  els.type.addEventListener("change", function () {
    STATE.type = els.type.value;
    render();
  });

  document.getElementById("wfTabs").addEventListener("click", function (e) {
    var tab = e.target.closest("[data-filter]");
    if (!tab) return;
    this.querySelectorAll(".tab").forEach(function (t) { t.classList.remove("is-active"); });
    tab.classList.add("is-active");
    STATE.filter = tab.getAttribute("data-filter");
    render();
  });

  els.rows.addEventListener("click", function (e) {
    var handle = e.target.closest("[data-handle]");
    if (handle) {
      openDetail(handle.getAttribute("data-handle"));
      return;
    }
    var row = e.target.closest(".wf-row");
    if (row) openDetail(row.getAttribute("data-id"));
  });

  document.getElementById("newFlowBtn").addEventListener("click", function () { openCreate(); });

  /* ---------------- 初始化 ---------------- */

  render();

  var params = new URLSearchParams(location.search);
  var openId = params.get("id");
  if (openId) setTimeout(function () { openDetail(openId); }, 160);
  if (params.get("new")) setTimeout(function () { openCreate(params.get("new")); }, 260);
})();
