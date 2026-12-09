/* =========================================================
   Forms page — 数据填报
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;
  var data = window.FMData;

  var rows = data.FORM_ROWS.map(function (r) {
    return {
      dept: r.dept,
      plan: String(r.plan),
      current: String(r.current),
      add: String(r.add),
      budget: r.budget,
      note: r.note
    };
  });

  var state = { view: "fill", submitted: false };

  var els = {
    body: document.getElementById("formRowsBody"),
    fillView: document.getElementById("fillView"),
    templateView: document.getElementById("templateView"),
    templateGrid: document.getElementById("templateGrid"),
    formCount: document.getElementById("formCount"),
    fillCount: document.getElementById("fillCount")
  };

  var NUMERIC_FIELDS = ["plan", "current", "add", "budget"];

  function num(value) {
    var n = parseFloat(value);
    return isNaN(n) ? 0 : n;
  }

  function fmtInt(value) {
    return Number(value).toLocaleString("zh-CN");
  }

  /* ---------------- 表格 ---------------- */

  function rowHtml(r, i) {
    var tone = (i % 5) + 1;
    var initial = (r.dept || "新").slice(0, 1);
    return '<tr data-row="' + i + '">' +
      '<td><div class="fm-cell-dept"><span class="avatar" data-tone="' + tone + '">' + ui.esc(initial) + "</span>" +
      '<input class="cell-input text" type="text" data-row="' + i + '" data-field="dept" value="' + ui.esc(r.dept) + '" aria-label="部门" /></div></td>' +
      '<td><input class="cell-input num" type="number" min="0" step="1" data-row="' + i + '" data-field="plan" value="' + ui.esc(r.plan) + '" aria-label="编制数" /></td>' +
      '<td><input class="cell-input num" type="number" min="0" step="1" data-row="' + i + '" data-field="current" value="' + ui.esc(r.current) + '" aria-label="在职数" /></td>' +
      '<td><input class="cell-input num" type="number" min="0" step="1" data-row="' + i + '" data-field="add" value="' + ui.esc(r.add) + '" aria-label="新增编制" /></td>' +
      '<td><input class="cell-input num" type="number" min="0" step="0.1" data-row="' + i + '" data-field="budget" value="' + ui.esc(r.budget) + '" aria-label="预算" /></td>' +
      '<td><input class="cell-input text" type="text" data-row="' + i + '" data-field="note" value="' + ui.esc(r.note) + '" placeholder="补充说明" aria-label="备注" /></td>' +
      "</tr>";
  }

  function renderRows() {
    els.body.innerHTML = rows.map(rowHtml).join("");
    els.fillCount.textContent = rows.length;
    els.formCount.textContent = "共 " + rows.length + " 个部门";
    updateSummary();
  }

  function updateSummary() {
    var plan = 0;
    var budget = 0;
    rows.forEach(function (r) {
      plan += num(r.plan);
      budget += num(r.budget);
    });
    var planText = fmtInt(plan);
    var budgetText = budget.toLocaleString("zh-CN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    document.getElementById("sumPlan").textContent = planText;
    document.getElementById("sumPlan2").textContent = planText;
    document.getElementById("sumBudget").textContent = budgetText;
    document.getElementById("sumBudget2").textContent = budgetText;
  }

  /* ---------------- 校验 ---------------- */

  function validate() {
    document.querySelectorAll(".cell-input.is-invalid").forEach(function (el) {
      el.classList.remove("is-invalid");
    });

    var firstBad = null;
    rows.forEach(function (r, i) {
      NUMERIC_FIELDS.forEach(function (field) {
        var value = r[field];
        var bad = value === "" || value === null || isNaN(parseFloat(value)) || parseFloat(value) < 0;
        if (!bad) return;
        var input = els.body.querySelector('[data-row="' + i + '"][data-field="' + field + '"]');
        if (input) {
          input.classList.add("is-invalid");
          if (!firstBad) firstBad = input;
        }
      });
    });

    if (firstBad) {
      firstBad.focus();
      firstBad.scrollIntoView({ block: "center", behavior: "smooth" });
      ui.toast("校验未通过", { type: "error", desc: "请检查标红的数字单元格，需非空且不小于 0" });
      return false;
    }
    return true;
  }

  /* ---------------- 提交 ---------------- */

  function setSubmitted() {
    state.submitted = true;

    var status = document.getElementById("taskStatus");
    status.textContent = "已提交";
    status.className = "badge badge-success";

    document.getElementById("taskMeta").innerHTML =
      '<span><span data-icon="calendar" data-icon-size="13"></span>截止 12-12 18:00</span>' +
      '<span><span data-icon="users" data-icon-size="13"></span>4/5 部门已提交</span>' +
      '<span><span data-icon="check-circle" data-icon-size="13"></span>自动校验已通过</span>';
    ui.hydrateIcons(document.getElementById("taskMeta"));

    document.getElementById("taskProgress").style.width = "80%";
    document.getElementById("taskProgressText").textContent = "80%";

    var todo = document.getElementById("statTodo");
    todo.innerHTML = "2<small>项</small>";
    var week = document.getElementById("statWeek");
    week.innerHTML = "29<small>份</small>";

    ["submitTopBtn", "submitBottomBtn"].forEach(function (id) {
      var btn = document.getElementById(id);
      btn.disabled = true;
      btn.innerHTML = icon("check", 14) + " 已提交";
    });
  }

  function submitForm() {
    if (state.submitted) {
      ui.toast("该填报已提交", { type: "info", desc: "可在流程中心查看汇总审核进度" });
      return;
    }
    ui.confirm({
      title: "提交填报",
      message: "确认提交「2027 年人力编制填报」？提交后将进入人力资源部汇总审核。",
      okText: "提交填报"
    }).then(function (ok) {
      if (!ok) return;
      if (!validate()) return;
      setSubmitted();
      ui.toast("填报已提交", { type: "success", desc: "已同步至人力资源部，待汇总审核" });
    });
  }

  /* ---------------- 模板库 ---------------- */

  function toneClass(tone) {
    if (tone === "warning") return "badge-warning";
    if (tone === "success") return "badge-success";
    return "badge-neutral";
  }

  function renderTemplates() {
    els.templateGrid.innerHTML = data.FORM_TEMPLATES.map(function (t, i) {
      var pct = t.fields ? Math.round((t.filled / t.fields) * 100) : 0;
      return '<article class="fm-tpl-card">' +
        '<div class="fm-tpl-top"><span class="fm-tpl-ico">' + icon("table", 18) + "</span>" +
        '<span class="badge ' + toneClass(t.tone) + '">' + t.status + "</span></div>" +
        '<h3 class="fm-tpl-title">' + t.name + "</h3>" +
        '<div class="fm-tpl-meta">' + t.dept + " · 截止 " + t.due + " · " + t.fields + " 个字段</div>" +
        '<div class="fm-tpl-progress"><div class="fm-tpl-progress-label"><span>填报进度</span><span>' + t.filled + "/" + t.fields + "</span></div>" +
        '<div class="progress"><div class="progress-bar' + (pct === 100 ? " is-success" : "") + '" style="width:' + pct + '%"></div></div></div>' +
        '<div class="fm-tpl-foot"><span class="text-xs muted-2">' + t.dept + "</span>" +
        '<button class="btn btn-secondary btn-sm" type="button" data-use="' + i + '">' + icon("arrow-up-right", 13) + " 使用</button></div>" +
        "</article>";
    }).join("");
  }

  function switchView(view) {
    state.view = view;
    document.querySelectorAll("#formTabs [data-view]").forEach(function (tab) {
      tab.classList.toggle("is-active", tab.getAttribute("data-view") === view);
    });
    var isFill = view === "fill";
    els.fillView.classList.toggle("hidden", !isFill);
    els.templateView.classList.toggle("hidden", isFill);
    els.formCount.textContent = isFill ? "共 " + rows.length + " 个部门" : "共 " + data.FORM_TEMPLATES.length + " 个模板";
  }

  /* ---------------- 批量导入 ---------------- */

  var IMPORT_ROWS = [
    { dept: "财务部", plan: 42, current: 40, add: 2, budget: "504.0", note: "财务共享中心", error: false },
    { dept: "法务部", plan: 14, current: 13, add: 1, budget: "196.0", note: "合同专员补编", error: false },
    { dept: "采购部", plan: 28, current: 28, add: 0, budget: "336.0", note: "", error: false },
    { dept: "信息技术部", plan: 36, current: 31, add: 5, budget: "432.0", note: "数据平台建设", error: false },
    { dept: "研发中心", plan: 486, current: 512, add: 0, budget: "4860.0", note: "平台组扩编", error: true, errorText: "在职数不能大于编制数" }
  ];

  function openImport() {
    ui.modal({
      title: "批量导入",
      desc: "支持 .xlsx / .xls，导入后自动执行字段校验",
      size: "lg",
      body:
        '<div class="dropzone" id="importDrop">' +
        '<span class="dropzone-icon">' + icon("upload", 20) + "</span>" +
        '<div class="dropzone-title">点击模拟选择一个 Excel 文件</div>' +
        '<div class="dropzone-sub">演示环境将载入 2027 年人力编制填报示例数据</div></div>' +
        '<div id="importResult" class="mt-4"></div>',
      footer:
        '<button class="btn btn-secondary" data-cancel type="button">取消</button>' +
        '<button class="btn btn-primary" data-import type="button" disabled>忽略并导入</button>',
      onMount: function (el, close) {
        var drop = el.querySelector("#importDrop");
        var result = el.querySelector("#importResult");
        var importBtn = el.querySelector("[data-import]");
        var parsed = false;

        drop.addEventListener("click", function () {
          if (parsed) return;
          parsed = true;
          drop.classList.add("has-file");
          drop.innerHTML =
            '<div class="fm-import-file" style="width:100%;border:0;background:transparent;padding:0;justify-content:flex-start">' +
            '<span class="type-icon type-excel">' + icon("file-spreadsheet", 16) + "</span>" +
            '<div style="flex:1;text-align:left"><div class="cell-user-name">2027年人力编制填报.xlsx</div>' +
            '<div class="cell-user-sub">8.6 KB · Sheet1 · 5 行有效数据</div></div>' +
            '<span class="badge badge-success">已选择</span></div>';

          var rowsHtml = IMPORT_ROWS.map(function (r) {
            return '<tr class="' + (r.error ? "is-error" : "") + '">' +
              "<td>" + r.dept + "</td><td>" + r.plan + "</td><td>" + r.current + "</td><td>" + r.add + "</td><td>" + r.budget + "</td>" +
              "<td>" + (r.error ? r.errorText : '<span class="badge badge-success">通过</span>') + "</td></tr>";
          }).join("");

          result.innerHTML =
            '<div class="fm-import-banner">' + icon("alert-triangle", 15) +
            '<span>已解析 <b>5</b> 行数据，发现 <b>1 行</b>校验异常，其余 4 行可正常导入。</span></div>' +
            '<div class="table-wrap mt-3"><table class="data-table fm-import-table">' +
            "<thead><tr><th>部门</th><th>编制数</th><th>在职数</th><th>新增编制</th><th>预算（万元）</th><th>校验结果</th></tr></thead>" +
            "<tbody>" + rowsHtml + "</tbody></table></div>" +
            '<div class="fm-import-tip">修正提示：第 5 行「研发中心」在职数 512 大于编制数 486，请调整后重新导入；也可点击「忽略并导入」跳过该行继续。</div>';

          importBtn.disabled = false;
        });

        el.querySelector("[data-cancel]").addEventListener("click", close);

        importBtn.addEventListener("click", function () {
          if (!parsed) return;
          var valid = IMPORT_ROWS.filter(function (r) { return !r.error; });
          valid.forEach(function (r) {
            rows.push({
              dept: r.dept,
              plan: String(r.plan),
              current: String(r.current),
              add: String(r.add),
              budget: r.budget,
              note: r.note
            });
          });
          renderRows();
          switchView("fill");
          close();
          ui.toast("已导入 " + valid.length + " 行有效数据", { type: "success", desc: "1 行异常数据已按提示忽略" });
        });
      }
    });
  }

  /* ---------------- 事件 ---------------- */

  els.body.addEventListener("input", function (e) {
    var input = e.target.closest("[data-field]");
    if (!input) return;
    var i = Number(input.getAttribute("data-row"));
    var field = input.getAttribute("data-field");
    if (!rows[i]) return;
    rows[i][field] = input.value;
    input.classList.remove("is-invalid");
    updateSummary();
  });

  document.getElementById("addRowBtn").addEventListener("click", function () {
    rows.push({ dept: "新增部门", plan: "", current: "", add: "", budget: "", note: "" });
    renderRows();
    var last = els.body.querySelector('[data-row="' + (rows.length - 1) + '"]');
    var input = last ? last.querySelector('[data-field="dept"]') : null;
    if (input) {
      input.focus();
      input.select();
      input.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    ui.toast("已新增一行", { type: "info", desc: "请填写部门与编制数据" });
  });

  document.getElementById("submitTopBtn").addEventListener("click", submitForm);
  document.getElementById("submitBottomBtn").addEventListener("click", submitForm);
  document.getElementById("importBtn").addEventListener("click", openImport);

  document.getElementById("formTabs").addEventListener("click", function (e) {
    var tab = e.target.closest("[data-view]");
    if (!tab) return;
    switchView(tab.getAttribute("data-view"));
  });

  els.templateGrid.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-use]");
    if (!btn) return;
    var t = data.FORM_TEMPLATES[Number(btn.getAttribute("data-use"))];
    if (!t) return;
    switchView("fill");
    ui.toast("已载入模板：" + t.name, { type: "success", desc: "可在「我的填报」继续编辑" });
  });

  /* ---------------- 初始化 ---------------- */

  renderRows();
  renderTemplates();
  switchView("fill");
})();
