/* =========================================================
   AI evaluation page
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;
  var data = window.FMData;

  var runs = data.EVAL_RUNS.slice();
  var datasets = data.EVAL_DATASETS.slice();
  var compareMounted = false;

  var els = {
    recent: document.getElementById("recentRunsBody"),
    tasks: document.getElementById("taskRows"),
    datasets: document.getElementById("datasetRows"),
    tabs: document.getElementById("evalTabs")
  };

  var modelPresets = {
    "deepseek-flash": { acc: 86.2, recall: 0.81, hall: 4.2, cost: "¥0.012", latency: "1.8s" },
    "qwen2.5:7b": { acc: 79.4, recall: 0.74, hall: 5.8, cost: "本地免费", latency: "9.3s" }
  };

  function statusBadge(status) {
    var cls = status === "已完成" ? "success" : status === "运行中" ? "brand" : status === "已回滚" ? "warning" : "neutral";
    return '<span class="badge badge-' + cls + '">' + status + "</span>";
  }

  function runRow(r) {
    var judge = r.judge == null ? "" :
      '<span class="badge badge-violet" title="LLM-as-judge 忠实度/相关性均分">LLM ' + Number(r.judge).toFixed(1) + "</span>";
    return (
      "<tr>" +
      '<td class="strong">' + r.name + (judge ? ' <span style="margin-left:6px">' + judge + "</span>" : "") + "</td>" +
      "<td>" + r.dataset + "</td>" +
      '<td><span class="metric">' + r.acc.toFixed(1) + "%</span></td>" +
      '<td><span class="metric">' + Number(r.recall).toFixed(2) + "</span></td>" +
      '<td><span class="metric">' + r.hall.toFixed(1) + "%</span></td>" +
      "<td>" + r.cost + "</td>" +
      "<td>" + r.latency + "</td>" +
      "<td>" + statusBadge(r.status) + "</td>" +
      "</tr>"
    );
  }

  function renderRuns() {
    els.recent.innerHTML = runs.slice(0, 4).map(runRow).join("");
    els.tasks.innerHTML = runs.map(runRow).join("");
  }

  function qualityBadge(q) {
    var cls = q === "已校验" ? "success" : q === "抽检中" ? "warning" : "neutral";
    return '<span class="badge badge-' + cls + '">' + q + "</span>";
  }

  function renderDatasets() {
    els.datasets.innerHTML = datasets.map(function (d, i) {
      return (
        "<tr>" +
        '<td class="strong">' + ui.esc(d.name) + "</td>" +
        '<td><span class="badge badge-neutral">' + ui.esc(d.type) + "</span></td>" +
        "<td>" + Number(d.items).toLocaleString() + "</td>" +
        "<td>" + ui.esc(d.owner) + "</td>" +
        "<td>" + d.updated + "</td>" +
        "<td>" + qualityBadge(d.quality) + "</td>" +
        '<td><div class="cell-actions"><button class="btn btn-ghost btn-sm" type="button" data-edit-dataset="' + i + '">编辑</button></div></td>' +
        "</tr>"
      );
    }).join("");
  }

  /* ---------------- Charts ---------------- */

  function mountCharts() {
    if (!window.FMCharts || !window.echarts) return;
    window.FMCharts.lineArea(document.getElementById("evalTrendChart"), {
      days: ["v2.2.0", "v2.3.0", "v2.3.2", "v2.4.0", "v2.4.1"],
      series: [
        { name: "回答准确率 %", data: [81.4, 82.6, 83.9, 84.8, 86.2] },
        { name: "幻觉率 %", data: [6.8, 6.1, 5.4, 4.8, 4.2] }
      ]
    });
    window.FMCharts.donut(document.getElementById("evalErrorChart"), {
      data: [
        { name: "检索未命中", value: 38 },
        { name: "引用不忠实", value: 26 },
        { name: "答非所问", value: 22 },
        { name: "其他", value: 14 }
      ]
    });
  }

  function mountCompareChart() {
    if (compareMounted || !window.FMCharts || !window.echarts) return;
    var panel = document.querySelector('[data-tab-panel="compare"]');
    if (panel && !panel.classList.contains("is-active")) return;
    var el = document.getElementById("compareChart");
    if (!el) return;
    window.FMCharts.bars(el, {
      categories: ["deepseek-flash", "qwen2.5:7b"],
      series: [{ name: "回答准确率 %", data: [86.2, 79.4] }]
    });
    compareMounted = true;
  }

  /* ---------------- Tabs ---------------- */

  function activate(panel) {
    els.tabs.querySelectorAll(".tab").forEach(function (t) {
      t.classList.toggle("is-active", t.getAttribute("data-panel") === panel);
    });
    document.querySelectorAll("[data-tab-panel]").forEach(function (p) {
      p.classList.toggle("is-active", p.getAttribute("data-tab-panel") === panel);
    });
    if (panel === "compare") {
      setTimeout(mountCompareChart, 40);
    }
  }

  els.tabs.addEventListener("click", function (e) {
    var tab = e.target.closest("[data-panel]");
    if (tab) activate(tab.getAttribute("data-panel"));
  });

  document.querySelectorAll("[data-goto]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      activate(btn.getAttribute("data-goto"));
    });
  });

  /* ---------------- Dataset modal ---------------- */

  function openDataset(editIndex) {
    var editing = typeof editIndex === "number";
    var d = editing ? datasets[editIndex] : { name: "", type: "RAG", items: 200, owner: "", quality: "待校验" };

    ui.modal({
      title: editing ? "编辑评测集" : "新建评测集",
      desc: "评测集用于离线回归，建议保持版本稳定并定期抽检",
      body:
        '<div class="eval-form-grid">' +
        '<div class="field field-full"><label class="field-label">评测集名称 <span class="req">*</span></label><input class="input" id="dsName" placeholder="例如：HR 制度问答集 v4" value="' + ui.esc(d.name) + '"></div>' +
        '<div class="field"><label class="field-label">类型</label><select class="select" id="dsType">' +
        ["RAG", "Agent", "Prompt"].map(function (t) {
          return '<option value="' + t + '"' + (d.type === t ? " selected" : "") + ">" + t + "</option>";
        }).join("") +
        "</select></div>" +
        '<div class="field"><label class="field-label">样本数</label><input class="input" id="dsItems" type="number" min="10" value="' + d.items + '"></div>' +
        '<div class="field field-full"><label class="field-label">负责人</label><input class="input" id="dsOwner" placeholder="例如：林晓" value="' + ui.esc(d.owner) + '"></div>' +
        "</div>",
      footer:
        '<button class="btn btn-secondary" type="button" data-cancel>取消</button>' +
        '<button class="btn btn-primary" type="button" data-save>' + (editing ? "保存" : "创建评测集") + "</button>",
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelector("[data-save]").addEventListener("click", function () {
          var name = el.querySelector("#dsName").value.trim();
          if (!name) {
            ui.toast("请填写评测集名称", { type: "info" });
            return;
          }
          var payload = {
            name: name,
            type: el.querySelector("#dsType").value,
            items: Number(el.querySelector("#dsItems").value) || 0,
            owner: el.querySelector("#dsOwner").value.trim() || "未指定",
            updated: "刚刚",
            quality: editing ? d.quality : "待校验"
          };
          if (editing) datasets[editIndex] = payload;
          else datasets.unshift(payload);
          renderDatasets();
          close();
          ui.toast(editing ? "评测集已更新" : "评测集已创建", { type: "success", desc: payload.name });
        });
      }
    });
  }

  document.getElementById("newDatasetBtn").addEventListener("click", function () { openDataset(); });
  els.datasets.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-edit-dataset]");
    if (btn) openDataset(Number(btn.getAttribute("data-edit-dataset")));
  });

  /* ---------------- Run modal ---------------- */

  function openRun() {
    var datasetNames = datasets.map(function (d) { return d.name; });
    var models = Object.keys(modelPresets);

    var m = ui.modal({
      title: "新建评测",
      desc: "选择数据集与模型，系统将在离线环境执行评测",
      body:
        '<div class="eval-form-grid">' +
        '<div class="field field-full"><label class="field-label">评测数据集</label><select class="select" id="runDataset">' +
        datasetNames.map(function (n) { return "<option>" + n + "</option>"; }).join("") +
        "</select></div>" +
        '<div class="field field-full"><label class="field-label">评测模型</label><select class="select" id="runModel">' +
        models.map(function (n) { return "<option>" + n + "</option>"; }).join("") +
        "</select></div>" +
        '<div class="field field-full"><label class="field-label">评测指标</label><div class="eval-metrics">' +
        ["回答准确率", "Recall@5", "幻觉率", "单次成本"].map(function (t, i) {
          return '<label class="checkbox"><input type="checkbox"' + (i < 3 ? " checked" : "") + "><span>" + t + "</span></label>";
        }).join("") +
        "</div></div>" +
        "</div>" +
        '<div id="runProgress" class="mt-4"></div>',
      footer:
        '<button class="btn btn-secondary" type="button" data-cancel>取消</button>' +
        '<button class="btn btn-primary" type="button" data-start>' + icon("play", 14) + " 开始评测</button>",
      onMount: function (el, close) {
        var start = el.querySelector("[data-start]");
        var progress = el.querySelector("#runProgress");
        var timer = null;

        el.querySelector("[data-cancel]").addEventListener("click", function () {
          if (timer) clearInterval(timer);
          close();
        });

        start.addEventListener("click", function () {
          if (start.getAttribute("data-done") === "1") {
            close();
            return;
          }
          var dataset = el.querySelector("#runDataset").value;
          var model = el.querySelector("#runModel").value;
          var preset = modelPresets[model];

          start.disabled = true;
          start.innerHTML = '<span class="spinner" style="border-color:rgba(255,255,255,.35);border-top-color:#fff"></span> 评测中';
          el.querySelector("#runDataset").disabled = true;
          el.querySelector("#runModel").disabled = true;

          var stages = ["加载评测集与 golden answer", "执行推理与工具调用", "自动打分与 bad case 标注", "汇总报告与成本核算"];
          progress.innerHTML =
            '<div class="eval-progress-head"><span id="runLabel">' + stages[0] + "</span><b id=\"runPct\">0%</b></div>" +
            '<div class="progress" style="height:8px"><div class="progress-bar" id="runBar" style="width:0%"></div></div>' +
            '<div class="eval-stage" id="runStages">' +
            stages.map(function (s, i) {
              return '<div class="eval-stage-item' + (i === 0 ? " is-current" : "") + '" data-stage="' + i + '"><span class="dot' + (i === 0 ? " dot-brand" : "") + '"></span>' + s + "</div>";
            }).join("") +
            "</div>";

          var pct = 0;
          timer = setInterval(function () {
            pct = Math.min(100, pct + 6);
            var bar = progress.querySelector("#runBar");
            var label = progress.querySelector("#runLabel");
            var pctEl = progress.querySelector("#runPct");
            if (bar) bar.style.width = pct + "%";
            if (pctEl) pctEl.textContent = pct + "%";
            var stage = Math.min(3, Math.floor(pct / 25));
            if (label) label.textContent = stages[stage];
            progress.querySelectorAll("[data-stage]").forEach(function (item, i) {
              item.classList.toggle("is-done", i < stage || pct >= 100);
              item.classList.toggle("is-current", i === stage && pct < 100);
            });
            if (pct >= 100) {
              clearInterval(timer);
              timer = null;
              finishRun();

              function finishRun(acc, recall, hall, latency, judge) {
                acc = acc == null ? preset.acc + (Math.random() * 0.6 - 0.2) : acc;
                recall = recall == null ? preset.recall : recall;
                hall = hall == null ? Math.max(1, preset.hall + (Math.random() * 0.4 - 0.2)) : hall;
                latency = latency || preset.latency;
                var run = {
                  name: model + " 回归评测",
                  dataset: dataset,
                  acc: acc,
                  recall: recall,
                  hall: hall,
                  judge: judge == null ? null : judge,
                  cost: preset.cost,
                  latency: latency,
                  time: "刚刚",
                  status: "已完成"
                };
                runs.unshift(run);
                renderRuns();
                progress.insertAdjacentHTML("beforeend",
                  '<div class="eval-summary">' +
                  '<div class="kv-row"><span>回答准确率</span><b>' + acc.toFixed(1) + "%</b></div>" +
                  '<div class="kv-row"><span>Recall@5</span><b>' + recall.toFixed(2) + "</b></div>" +
                  '<div class="kv-row"><span>幻觉率</span><b>' + hall.toFixed(1) + "%</b></div>" +
                  '<div class="kv-row"><span>单次成本</span><b>' + preset.cost + "</b></div>" +
                  (judge == null ? "" : '<div class="kv-row"><span>LLM 评审分</span><b>' + Number(judge).toFixed(1) + " / 10</b></div>") +
                  "</div>");
                start.disabled = false;
                start.setAttribute("data-done", "1");
                start.className = "btn btn-primary";
                start.innerHTML = icon("check", 14) + " 完成";
                ui.toast("评测完成", {
                  type: "success",
                  desc: model + " · 准确率 " + acc.toFixed(1) + "%" + (judge == null ? "" : " · LLM 评审 " + Number(judge).toFixed(1) + "/10")
                });
              }

              if (window.FMAPI && window.FMAPI.live) {
                window.FMAPI.request("/eval/runs", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: model + " 回归评测", dataset: dataset, judge: true })
                }).then(function (res) {
                  finishRun(res.accuracy, res.recall, res.hallucination, res.latency, res.judge_score);
                }).catch(function () {
                  finishRun();
                });
              } else {
                finishRun();
              }
            }
          }, 180);
        });
      }
    });
    return m;
  }

  document.getElementById("newEvalBtn").addEventListener("click", openRun);
  document.getElementById("newRunBtn").addEventListener("click", openRun);

  /* ---------------- Init ---------------- */

  renderRuns();
  renderDatasets();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      setTimeout(mountCharts, 30);
    });
  } else {
    mountCharts();
  }
})();
