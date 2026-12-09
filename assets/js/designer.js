/* =========================================================
   Process Designer — 流程设计器
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;

  var NODE_W = 176;
  var NODE_H = 80;

  var TYPES = {
    start: { label: "开始", icon: "play", cls: "nd-start" },
    end: { label: "结束", icon: "check-circle", cls: "nd-end" },
    ai: { label: "AI 节点", icon: "sparkles", cls: "nd-ai" },
    approval: { label: "审批", icon: "user-check", cls: "nd-approval" },
    condition: { label: "条件", icon: "git-branch", cls: "nd-condition" },
    human: { label: "人工确认", icon: "shield-check", cls: "nd-human" }
  };

  var ASSIGNEE_OPTIONS = ["发起人", "AI 助手", "直属主管", "财务专员", "人力资源部", "法务专员", "系统自动", "指定成员"];
  var TIMEOUT_OPTIONS = ["不限制", "30 分钟", "2 小时自动提醒", "24 小时自动提醒", "48 小时升级"];
  var MODEL_OPTIONS = ["deepseek-flash", "qwen2.5:7b"];

  function makeNode(id, type, title, x, y, extra) {
    return Object.assign({
      id: id,
      type: type,
      title: title,
      x: x,
      y: y,
      assignee: type === "ai" ? "AI 助手" : type === "condition" ? "系统自动" : type === "end" ? "系统" : "直属主管",
      timeout: "24 小时自动提醒",
      prompt: "校验单据金额、抬头与预算科目是否匹配，并输出风险点。",
      model: "deepseek-flash",
      allowTransfer: true,
      remind: true
    }, extra || {});
  }

  var STATE = {
    nodes: [
      makeNode("n1", "start", "发起申请", 70, 34, { assignee: "发起人", timeout: "不限制" }),
      makeNode("n2", "ai", "AI 单据预审", 70, 130),
      makeNode("n3", "condition", "条件分支（金额 > ¥5,000）", 70, 226, { assignee: "系统自动", timeout: "不限制", prompt: "判断报销金额是否大于 ¥5,000，走对应审批分支。" }),
      makeNode("n4", "approval", "部门主管审批", 70, 346, { assignee: "直属主管" }),
      makeNode("n5", "approval", "财务复核", 330, 346, { assignee: "财务专员" }),
      makeNode("n6", "human", "人工确认", 200, 462, { assignee: "人力资源部" }),
      makeNode("n7", "end", "完成", 200, 558, { assignee: "系统", timeout: "不限制" })
    ],
    links: [
      { from: "n1", to: "n2" },
      { from: "n2", to: "n3" },
      { from: "n3", to: "n4", label: "≤ ¥5,000" },
      { from: "n3", to: "n5", label: "> ¥5,000" },
      { from: "n4", to: "n6" },
      { from: "n5", to: "n6" },
      { from: "n6", to: "n7" }
    ],
    selected: null,
    zoom: 1,
    uid: 7,
    addIndex: 0,
    testing: false
  };

  var ADD_POS = [[430, 34], [430, 140], [430, 246], [430, 458], [430, 564], [620, 34]];

  var els = {
    canvas: document.getElementById("ndCanvas"),
    stage: document.getElementById("ndStage"),
    links: document.getElementById("ndLinks"),
    nodes: document.getElementById("ndNodes"),
    props: document.getElementById("ndProps"),
    propNodeId: document.getElementById("propNodeId"),
    saveProp: document.getElementById("savePropBtn"),
    zoomLevel: document.getElementById("zoomLevel"),
    version: document.getElementById("versionBadge")
  };

  function selectedNode() {
    return STATE.nodes.filter(function (n) { return n.id === STATE.selected; })[0] || null;
  }

  /* ---------------- 渲染 ---------------- */

  function nodeHtml(n) {
    var t = TYPES[n.type] || TYPES.human;
    return '<div class="nd-node ' + t.cls + (STATE.selected === n.id ? " is-selected" : "") + '" data-node="' + n.id + '" style="left:' + n.x + "px;top:" + n.y + 'px">' +
      '<div class="nd-node-top"><span class="nd-node-ico">' + icon(t.icon, 13) + "</span>" +
      '<span class="nd-node-type">' + t.label + "</span></div>" +
      '<div class="nd-node-title">' + ui.esc(n.title) + "</div>" +
      '<div class="nd-node-sub">' + ui.esc(n.assignee) + " · " + ui.esc(n.timeout) + "</div></div>";
  }

  function edgePath(a, b) {
    var ax = a.x + NODE_W / 2;
    var ay = a.y + NODE_H;
    var bx = b.x + NODE_W / 2;
    var by = b.y;
    var midY = (ay + by) / 2;
    return "M" + ax + " " + ay + " C" + ax + " " + midY + " " + bx + " " + midY + " " + bx + " " + by;
  }

  function linksHtml() {
    var html = '<defs><marker id="ndArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
      '<path d="M0 0 L10 5 L0 10 z" fill="var(--border-strong)"></path></marker></defs>';

    STATE.links.forEach(function (link) {
      var a = STATE.nodes.filter(function (n) { return n.id === link.from; })[0];
      var b = STATE.nodes.filter(function (n) { return n.id === link.to; })[0];
      if (!a || !b) return;
      html += '<path class="nd-link" d="' + edgePath(a, b) + '" marker-end="url(#ndArrow)"></path>';
      if (link.label) {
        var lx = (a.x + b.x) / 2 + NODE_W / 2;
        var ly = (a.y + NODE_H + b.y) / 2;
        var w = link.label.length * 7 + 16;
        html += '<g class="nd-link-label"><rect x="' + (lx - w / 2) + '" y="' + (ly - 9) + '" width="' + w + '" height="18" rx="9"></rect>' +
          '<text x="' + lx + '" y="' + (ly + 3.5) + '" text-anchor="middle">' + ui.esc(link.label) + "</text></g>";
      }
    });
    return html;
  }

  function render() {
    els.links.innerHTML = linksHtml();
    els.nodes.innerHTML = STATE.nodes.map(nodeHtml).join("");
  }

  function renderProps() {
    var n = selectedNode();
    els.saveProp.disabled = !n;
    els.propNodeId.textContent = n ? n.id : "未选择节点";

    if (!n) {
      els.props.innerHTML = '<div class="nd-empty"><div class="empty-icon">' + icon("sliders", 20) +
        "</div>点击画布中的节点<br>查看并编辑节点配置</div>";
      return;
    }

    var t = TYPES[n.type] || TYPES.human;
    var showAi = n.type === "ai" || n.type === "condition";

    function option(value, current) {
      return '<option value="' + ui.esc(value) + '"' + (value === current ? " selected" : "") + ">" + ui.esc(value) + "</option>";
    }

    var assigneeList = ASSIGNEE_OPTIONS.slice();
    if (assigneeList.indexOf(n.assignee) === -1) assigneeList.push(n.assignee);

    els.props.innerHTML =
      '<div class="nd-prop-node-head"><span class="nd-node-ico">' + icon(t.icon, 15) + "</span>" +
      '<div><div class="nd-prop-node-title">' + ui.esc(n.title) + "</div>" +
      '<div class="nd-prop-node-sub">' + n.id + " · " + t.label + "</div></div></div>" +

      '<div class="nd-prop-group"><label class="field-label">节点名称</label>' +
      '<input class="input" id="npName" value="' + ui.esc(n.title) + '" /></div>' +

      '<div class="nd-prop-group"><label class="field-label">节点类型</label>' +
      '<select class="select" id="npType">' +
      Object.keys(TYPES).map(function (key) { return option(TYPES[key].label, t.label); }).join("") +
      "</select></div>" +

      '<div class="nd-prop-group"><label class="field-label">处理人</label>' +
      '<select class="select" id="npAssignee">' +
      assigneeList.map(function (v) { return option(v, n.assignee); }).join("") +
      "</select></div>" +

      '<div class="nd-prop-group"><label class="field-label">超时策略</label>' +
      '<select class="select" id="npTimeout">' +
      TIMEOUT_OPTIONS.map(function (v) { return option(v, n.timeout); }).join("") +
      "</select></div>" +

      (showAi
        ? '<div class="nd-prop-group"><label class="field-label">AI 模型</label>' +
          '<select class="select" id="npModel">' +
          MODEL_OPTIONS.map(function (v) { return option(v, n.model); }).join("") +
          "</select></div>" +
          '<div class="nd-prop-group"><label class="field-label">AI 提示词</label>' +
          '<textarea class="textarea" id="npPrompt">' + ui.esc(n.prompt) + "</textarea></div>"
        : "") +

      '<div class="nd-prop-group"><div class="nd-switch-row"><span>允许转交</span>' +
      '<label class="switch"><input type="checkbox" id="npTransfer"' + (n.allowTransfer ? " checked" : "") + ' /><span class="track"></span></label></div>' +
      '<div class="nd-switch-row"><span>超时自动提醒</span>' +
      '<label class="switch"><input type="checkbox" id="npRemind"' + (n.remind ? " checked" : "") + ' /><span class="track"></span></label></div></div>' +

      '<div class="nd-prop-hint">节点配置将参与流程编译，保存后可在测试运行中验证实际走向。</div>';
  }

  /* ---------------- 操作 ---------------- */

  function selectNode(id) {
    STATE.selected = id;
    render();
    renderProps();
  }

  function addNode(type) {
    var t = TYPES[type];
    if (!t) return;
    var pos = ADD_POS[STATE.addIndex % ADD_POS.length];
    STATE.addIndex += 1;

    var titleMap = {
      start: "发起申请",
      end: "完成",
      ai: "AI 节点",
      approval: "审批节点",
      condition: "条件分支",
      human: "人工确认"
    };

    var node = makeNode("n" + (++STATE.uid), type, titleMap[type], pos[0], pos[1], type === "start" ? { assignee: "发起人", timeout: "不限制" } : null);
    STATE.nodes.push(node);
    selectNode(node.id);
    ui.toast("已添加「" + t.label + "」节点", { type: "info", desc: "该节点位于画布右侧，可直接配置" });
  }

  function saveProps() {
    var n = selectedNode();
    if (!n) return;

    var nameInput = document.getElementById("npName");
    var typeSelect = document.getElementById("npType");
    var assigneeSelect = document.getElementById("npAssignee");
    var timeoutSelect = document.getElementById("npTimeout");
    var modelSelect = document.getElementById("npModel");
    var promptInput = document.getElementById("npPrompt");
    var transferInput = document.getElementById("npTransfer");
    var remindInput = document.getElementById("npRemind");

    var typeLabel = typeSelect.value;
    var typeKey = Object.keys(TYPES).filter(function (key) { return TYPES[key].label === typeLabel; })[0] || n.type;

    n.title = (nameInput.value || "").trim() || n.title;
    n.type = typeKey;
    n.assignee = assigneeSelect.value;
    n.timeout = timeoutSelect.value;
    if (modelSelect) n.model = modelSelect.value;
    if (promptInput) n.prompt = promptInput.value;
    n.allowTransfer = transferInput.checked;
    n.remind = remindInput.checked;

    render();
    renderProps();
    ui.toast("节点配置已保存", { type: "success", desc: n.title + " · " + TYPES[n.type].label });
  }

  function applyZoom() {
    els.stage.style.transform = "scale(" + STATE.zoom + ")";
    els.zoomLevel.textContent = Math.round(STATE.zoom * 100) + "%";
  }

  function setZoom(next) {
    STATE.zoom = Math.min(1.6, Math.max(0.5, next));
    applyZoom();
  }

  function fitCanvas() {
    var scale = Math.min((els.canvas.clientWidth - 48) / 900, (els.canvas.clientHeight - 48) / 660);
    setZoom(Math.round(Math.min(1.2, Math.max(0.5, scale)) * 100) / 100);
    els.canvas.scrollTop = 0;
    els.canvas.scrollLeft = 0;
  }

  function testRun() {
    if (STATE.testing) return;
    STATE.testing = true;
    var nodeEls = Array.prototype.slice.call(els.nodes.querySelectorAll(".nd-node"));
    nodeEls.forEach(function (el) { el.classList.remove("is-running", "is-done"); });

    var i = 0;
    function step() {
      if (i > 0) {
        nodeEls[i - 1].classList.remove("is-running");
        nodeEls[i - 1].classList.add("is-done");
      }
      if (i >= nodeEls.length) {
        STATE.testing = false;
        ui.toast("流程试运行完成，用时 3.2s", { type: "success", desc: "共执行 " + nodeEls.length + " 个节点，全部通过" });
        return;
      }
      nodeEls[i].classList.add("is-running");
      i += 1;
      setTimeout(step, 400);
    }
    step();
  }

  function publish() {
    ui.confirm({
      title: "发布流程",
      message: "发布后将生成新版本并对所有成员生效，确认发布吗？",
      okText: "发布"
    }).then(function (ok) {
      if (!ok) return;
      els.version.textContent = "已发布 · v1.0.0";
      els.version.style.color = "var(--success)";
      ui.toast("版本 v1.0.0 已发布", { type: "success", desc: "流程已生效，可在流程中心发起" });
    });
  }

  /* ---------------- 事件 ---------------- */

  els.nodes.addEventListener("click", function (e) {
    var nodeEl = e.target.closest("[data-node]");
    if (!nodeEl) return;
    selectNode(nodeEl.getAttribute("data-node"));
  });

  els.canvas.addEventListener("click", function (e) {
    if (e.target.closest(".nd-node") || e.target.closest(".nd-toolbar")) return;
    if (STATE.selected) selectNode(null);
  });

  document.querySelectorAll("[data-add]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      addNode(btn.getAttribute("data-add"));
    });
  });

  document.querySelectorAll("[data-zoom]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var action = btn.getAttribute("data-zoom");
      if (action === "in") setZoom(STATE.zoom + 0.1);
      else if (action === "out") setZoom(STATE.zoom - 0.1);
      else fitCanvas();
    });
  });

  els.saveProp.addEventListener("click", saveProps);
  document.getElementById("testBtn").addEventListener("click", testRun);
  document.getElementById("saveBtn").addEventListener("click", function () {
    ui.toast("流程草稿已保存", { type: "success", desc: "版本 v0.9.4 · 未发布" });
  });
  document.getElementById("publishBtn").addEventListener("click", publish);

  /* ---------------- 初始化 ---------------- */

  render();
  renderProps();
  applyZoom();
})();
