/* =========================================================
   Analytics dashboard page
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;
  var data = window.FMData;

  var RANGES = {
    "7": {
      label: "近 7 天",
      calls: "12,846",
      saved: "386",
      flows: "1,284",
      resp: "1.6",
      footCalls: '较上周期 <span class="trend up">+12.4%</span>',
      footSaved: '较上周期 <span class="trend up">+9.2%</span> · 约 48 个工作日',
      footFlows: '完成率 96.2% <span class="trend up">+1.8pt</span>',
      footResp: '较上周期 <span class="trend up">-0.2s</span> · P95 2.8s',
      chart: { days: data.AI_TREND.days, calls: data.AI_TREND.calls, hit: data.AI_TREND.hit },
      dept: data.DEPT_USAGE,
      procFactor: 1
    },
    "30": {
      label: "近 30 天",
      calls: "48,620",
      saved: "1,420",
      flows: "5,126",
      resp: "1.7",
      footCalls: '较上周期 <span class="trend up">+18.6%</span>',
      footSaved: '较上周期 <span class="trend up">+14.8%</span> · 约 178 个工作日',
      footFlows: '完成率 95.4% <span class="trend up">+1.2pt</span>',
      footResp: '较上周期 <span class="trend up">-0.3s</span> · P95 3.1s',
      chart: {
        days: ["第 1 周", "第 2 周", "第 3 周", "第 4 周", "本周"],
        calls: [8240, 9180, 10460, 9980, 10760],
        hit: [82.4, 83.6, 84.5, 85.2, 86.4]
      },
      dept: [
        { name: "人力资源部", value: 30 },
        { name: "研发中心", value: 27 },
        { name: "销售部", value: 19 },
        { name: "财务部", value: 12 },
        { name: "其他部门", value: 12 }
      ],
      procFactor: 1.08
    },
    "90": {
      label: "近 90 天",
      calls: "138,642",
      saved: "3,980",
      flows: "14,860",
      resp: "1.8",
      footCalls: '较上周期 <span class="trend up">+24.1%</span>',
      footSaved: '较上周期 <span class="trend up">+21.3%</span> · 约 498 个工作日',
      footFlows: '完成率 94.8% <span class="trend up">+0.9pt</span>',
      footResp: '较上周期 <span class="trend up">-0.4s</span> · P95 3.4s',
      chart: {
        days: ["10 月", "11 月", "12 月"],
        calls: [42860, 46980, 48802],
        hit: [80.8, 83.4, 86.4]
      },
      dept: [
        { name: "人力资源部", value: 29 },
        { name: "研发中心", value: 28 },
        { name: "销售部", value: 19 },
        { name: "财务部", value: 12 },
        { name: "其他部门", value: 12 }
      ],
      procFactor: 1.16
    }
  };

  var state = { range: "7" };
  var els = {
    segments: document.getElementById("rangeSeg"),
    statCalls: document.getElementById("statCalls"),
    statSaved: document.getElementById("statSaved"),
    statFlows: document.getElementById("statFlows"),
    statResp: document.getElementById("statResp"),
    footCalls: document.getElementById("footCalls"),
    footSaved: document.getElementById("footSaved"),
    footFlows: document.getElementById("footFlows"),
    footResp: document.getElementById("footResp"),
    trendSub: document.getElementById("trendSub"),
    trendHit: document.getElementById("trendHitBadge"),
    procBadge: document.getElementById("procBadge"),
    insightSub: document.getElementById("insightSub"),
    topUsers: document.getElementById("topUsers"),
    insights: document.getElementById("insightList")
  };

  function current() {
    return RANGES[state.range];
  }

  function processHours(cfg) {
    return data.PROCESS_TYPES.map(function (p) {
      return {
        name: p.name,
        hours: Math.round(p.hours * cfg.procFactor * 10) / 10
      };
    });
  }

  /* ---------------- Stats ---------------- */

  function renderStats() {
    var cfg = current();
    els.statCalls.textContent = cfg.calls;
    els.statSaved.textContent = cfg.saved;
    els.statFlows.textContent = cfg.flows;
    els.statResp.textContent = cfg.resp;
    els.footCalls.innerHTML = cfg.footCalls;
    els.footSaved.innerHTML = cfg.footSaved;
    els.footFlows.innerHTML = cfg.footFlows;
    els.footResp.innerHTML = cfg.footResp;
    els.trendSub.textContent = cfg.label;

    var lastHit = cfg.chart.hit[cfg.chart.hit.length - 1];
    els.trendHit.textContent = "命中率 " + lastHit.toFixed(1) + "%";

    var hours = processHours(cfg);
    var avg = hours.reduce(function (sum, p) { return sum + p.hours; }, 0) / hours.length;
    els.procBadge.textContent = "平均 " + avg.toFixed(1) + "h";
    els.insightSub.textContent = "最近 " + state.range + " 天异常与优化建议";
  }

  /* ---------------- Charts ---------------- */

  function renderCharts() {
    if (!window.FMCharts) return;
    var cfg = current();

    var hits = cfg.chart.calls.map(function (calls, i) {
      return Math.round(calls * cfg.chart.hit[i] / 100);
    });

    window.FMCharts.lineArea(document.getElementById("aiTrendChart"), {
      days: cfg.chart.days,
      series: [
        { name: "AI 调用", data: cfg.chart.calls },
        { name: "知识命中", data: hits }
      ]
    });

    window.FMCharts.donut(document.getElementById("deptChart"), {
      data: cfg.dept.map(function (d) { return { name: d.name, value: d.value }; })
    });

    var hours = processHours(cfg);
    window.FMCharts.bars(document.getElementById("procChart"), {
      categories: hours.map(function (p) { return p.name; }),
      series: [{ name: "平均耗时（小时）", data: hours.map(function (p) { return p.hours; }) }]
    });
  }

  /* ---------------- Rankings ---------------- */

  function renderTopUsers() {
    els.topUsers.innerHTML = data.TOP_USERS.map(function (u, i) {
      return (
        '<div class="an-rank-item"><span class="an-rank-no">' + (i + 1) + "</span>" +
        '<span class="avatar avatar-sm" data-tone="' + u.tone + '">' + ui.esc(u.name.charAt(0)) + "</span>" +
        '<div class="an-rank-main"><div class="an-rank-name">' + ui.esc(u.name) + '</div><div class="an-rank-dept">' + ui.esc(u.dept) + "</div></div>" +
        '<div class="an-rank-stat"><b>' + u.sessions + " 次</b><span>节省 " + u.saved + "</span></div></div>"
      );
    }).join("");
  }

  /* ---------------- Insights ---------------- */

  function renderInsights() {
    var label = "近 " + state.range + " 天";
    var items = [
      {
        tone: "warning",
        icon: "alert-triangle",
        title: "合同审批耗时高于目标",
        text: label + "合同审批平均耗时 4.6h，高于 3.5h 的目标值 31%，法务审查节点累计积压 6 单。",
        meta: "异常 · 今日 09:30"
      },
      {
        tone: "success",
        icon: "trending-up",
        title: "AI 预审持续降低人工核对",
        text: "费用报销 AI 单据预审覆盖 82% 的字段校验，人工核对时长下降 41%，建议将规则复用到采购申请。",
        meta: "优化建议"
      },
      {
        tone: "brand",
        icon: "target",
        title: "低活跃部门存在增长空间",
        text: "行政部与采购部 AI 会话占比合计 12%，低于集团均值 18%，可安排一次 AI 助手场景培训。",
        meta: "增长机会"
      }
    ];

    els.insights.innerHTML = items.map(function (it) {
      return (
        '<div class="an-insight"><span class="an-insight-icon an-tone-' + it.tone + '">' + icon(it.icon, 16) + "</span>" +
        '<div class="an-insight-body"><div class="an-insight-title">' + it.title + "</div>" +
        '<div class="an-insight-text">' + it.text + "</div></div>" +
        '<div class="an-insight-meta"><span class="tag">AI 洞察</span><span>' + it.meta + "</span></div></div>"
      );
    }).join("");
  }

  /* ---------------- Render ---------------- */

  function render() {
    renderStats();
    renderCharts();
  }

  els.segments.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-range]");
    if (!btn) return;
    var range = btn.getAttribute("data-range");
    if (range === state.range) return;
    state.range = range;
    this.querySelectorAll("button").forEach(function (b) {
      b.classList.toggle("is-active", b === btn);
    });
    render();
    ui.toast("已切换时间范围", { type: "info", desc: current().label });
  });

  document.getElementById("exportBtn").addEventListener("click", function () {
    ui.toast("报表已导出", { type: "success", desc: "数据看板_" + current().label + ".xlsx" });
  });

  document.getElementById("refreshInsights").addEventListener("click", function () {
    var btn = this;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner" style="width:13px;height:13px"></span> 分析中';
    setTimeout(function () {
      btn.disabled = false;
      btn.innerHTML = icon("refresh", 14) + " 重新分析";
      renderInsights();
      ui.toast("AI 洞察已更新", { type: "success", desc: "已重新分析 " + current().label + " 的使用与流程数据" });
    }, 700);
  });

  renderTopUsers();
  renderInsights();
  render();
})();
