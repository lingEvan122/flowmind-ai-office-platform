/* =========================================================
   Reports page
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;
  var data = window.FMData;

  var reports = data.REPORTS.map(function (r) {
    var summaryMap = {
      "月报": "本月人力成本环比上升 5.2%，研发中心扩编是主要驱动因素；招聘完成率 92%，离职率控制在 2.4%。",
      "周报": "本周完成校招终面 12 人、发放 offer 4 份；入职办理 3 人；合同审批平均时长下降至 2.4 小时。",
      "会议纪要": "经营分析会确认 Q4 人力成本管控目标，要求研发中心 Q1 暂缓非核心岗位扩编，并完善年终奖计提口径。",
      "分析报告": "基于 10-12 月台账与编制数据，预测 Q4 人力成本为 900.4 万元，同比上升 8.6%，在预算范围内。"
    };
    return Object.assign({}, r, { summary: summaryMap[r.type] || "AI 已汇总相关业务数据并生成初稿。" });
  });

  var state = { filter: "all", q: "" };
  var els = {
    grid: document.getElementById("reportGrid"),
    search: document.getElementById("reportSearch"),
    count: document.getElementById("reportCount")
  };

  var icons = { "月报": "bar-chart", "周报": "file-text", "会议纪要": "message-square", "分析报告": "line-chart" };

  function filtered() {
    return reports.filter(function (r) {
      if (state.filter !== "all" && r.type !== state.filter) return false;
      if (state.q && r.name.toLowerCase().indexOf(state.q.toLowerCase()) === -1) return false;
      return true;
    });
  }

  function render() {
    var list = filtered();
    els.count.textContent = "共 " + list.length + " 份";
    if (!list.length) {
      els.grid.innerHTML = '<div class="card" style="grid-column:1/-1"><div class="empty"><div class="empty-icon">' + icon("bar-chart", 22) + '</div><div class="empty-title">没有符合条件的报告</div><div class="text-xs">试试切换分类或生成一份新报告</div></div></div>';
      return;
    }
    els.grid.innerHTML = list.map(function (r) {
      var statusClass = r.status === "已完成" ? "success" : r.status === "生成中" ? "brand" : r.status === "草稿" ? "neutral" : "neutral";
      return (
        '<article class="report-card" data-id="' + r.id + '">' +
        '<div class="report-card-top"><span class="type-icon type-generic">' + icon(icons[r.type] || "file-text", 17) + "</span>" +
        '<div style="flex:1;min-width:0"><div class="report-card-title">' + ui.esc(r.name) + "</div>" +
        '<div class="report-card-sub">' + ui.esc(r.type) + " · " + ui.esc(r.time) + " · " + ui.esc(r.by) + "</div></div>" +
        '<span class="badge badge-' + statusClass + '">' + ui.esc(r.status) + "</span></div>" +
        '<div class="report-card-summary">' + ui.esc(r.summary) + "</div>" +
        (r.progress ? '<div class="progress mt-3"><div class="progress-bar" style="width:' + r.progress + '%"></div></div>' : "") +
        '<div class="report-card-foot"><span class="badge badge-neutral">' + ui.esc(r.pages) + " 页</span>" +
        '<span class="text-xs muted-2">' + ui.esc(r.by) + "</span><div class=\"spacer\"></div>" +
        '<button class="btn btn-ghost btn-sm" type="button" data-preview="' + r.id + '">预览</button>' +
        '<button class="icon-btn btn-sm" type="button" data-more="' + r.id + '">' + icon("more-horizontal", 15) + "</button></div>" +
        "</article>"
      );
    }).join("");
  }

  function downloadText(name, text) {
    var blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportReport(r, kind) {
    var isWord = kind === "word";
    var suffix = isWord ? ".docx" : ".md";
    if (window.FMAPI && window.FMAPI.live) {
      window.FMAPI.download("/reports/" + r.id + "/export?format=" + (isWord ? "docx" : "md"), r.name + suffix)
        .then(function () {
          ui.toast("已导出" + (isWord ? " Word" : " Markdown"), { type: "success", desc: r.name + suffix });
        })
        .catch(function (err) {
          ui.toast("导出失败", { type: "error", desc: err.message || "请稍后重试" });
        });
      return;
    }
    downloadText(r.name + ".md", r.name + "\n\n" + r.summary);
    ui.toast("已导出 Markdown", { type: "success", desc: r.name + ".md" });
  }

  function deleteReport(id) {
    function localDone() {
      reports = reports.filter(function (x) { return String(x.id) !== String(id); });
      render();
      ui.toast("报告已删除", { type: "success" });
    }
    if (!(window.FMAPI && window.FMAPI.live)) {
      localDone();
      return;
    }
    window.FMAPI.request("/reports/" + id, { method: "DELETE" }).then(localDone).catch(function (err) {
      ui.toast("删除失败", { type: "error", desc: err.message || "请稍后重试" });
    });
  }

  function preview(r) {
    var rows =
      '<tr><td>人力成本</td><td>¥301.2 万</td><td class="c-danger">+5.2%</td><td>预算内</td></tr>' +
      '<tr><td>招聘完成率</td><td>92%</td><td class="c-success">+4.0pt</td><td>达标</td></tr>' +
      '<tr><td>离职率</td><td>2.4%</td><td class="c-success">-0.3pt</td><td>优于目标</td></tr>' +
      '<tr><td>人均产出</td><td>¥18.6 万</td><td class="c-success">+6.8%</td><td>健康</td></tr>';

    ui.drawer({
      title: r.name,
      desc: r.type + " · " + r.time + " · " + r.by,
      body:
        '<div class="flex items-center gap-2 mb-4"><span class="badge badge-brand">' + ui.esc(r.type) + '</span><span class="badge badge-success">' + ui.esc(r.status) + "</span><span class=\"badge badge-neutral\">" + ui.esc(r.pages) + " 页</span></div>" +
        '<div class="rich-text">' +
        "<h3>一、核心结论</h3><p>" + ui.esc(r.summary) + "</p>" +
        "<h3>二、关键数据</h3>" +
        '<table><thead><tr><th>指标</th><th>本期</th><th>变化</th><th>评价</th></tr></thead><tbody>' + rows + "</tbody></table>" +
        "<h3>三、原因分析</h3><p>研发中心扩编带来固定薪酬增长约 18.6 万元；校招提前批入职 9 人，使招聘费用一次性增加 4.2 万元。行政与运营部门成本基本持平。</p>" +
        "<h3>四、下一步建议</h3><ul><li>Q1 暂缓研发中心非核心岗位扩编，优先内部转岗。</li><li>将年终奖计提口径统一到集团财务规则，避免部门口径差异。</li><li>对招聘渠道做 ROI 复盘，压缩低效渠道预算。</li></ul>" +
        '<blockquote>本报告由 AI 基于演示数据生成，指标口径为离线评测 / 演示环境，正式发布前需人工确认。</blockquote>' +
        "</div>" +
        '<div class="flex gap-2 mt-6"><button class="btn btn-primary" data-export-md type="button">' + icon("download", 14) + ' 导出 Markdown</button>' +
        '<button class="btn btn-secondary" data-export-word type="button">' + icon("download", 14) + " 导出 Word</button>" +
        '<button class="btn btn-ghost" data-copy type="button">' + icon("copy", 14) + " 复制内容</button></div>",
      onMount: function (el, close) {
        el.querySelector("[data-export-md]").addEventListener("click", function () {
          exportReport(r, "md");
        });
        el.querySelector("[data-export-word]").addEventListener("click", function () {
          exportReport(r, "word");
        });
        el.querySelector("[data-copy]").addEventListener("click", function () {
          ui.copy(r.name + "\n\n" + r.summary);
        });
      }
    });
  }

  function openGenerate(preset) {
    var step = 1;
    var template = preset || null;
    var sources = ["HR 系统", "财务台账"];
    var progressTimer = null;

    var templates = [
      { id: "周报", name: "部门周报", desc: "汇总本周进展、风险与下周计划", icon: "file-text" },
      { id: "月报", name: "人力资源月报", desc: "人力成本、招聘、离职与组织数据", icon: "bar-chart" },
      { id: "会议纪要", name: "会议纪要", desc: "提取结论、待办、责任人与截止时间", icon: "message-square" },
      { id: "分析报告", name: "专项分析报告", desc: "基于台账与知识库的深度分析", icon: "line-chart" }
    ];

    var modal = ui.modal({
      title: "生成报告",
      desc: "AI 将查询业务系统、检索知识库并自动排版",
      size: "lg",
      body: '<div id="wizardBody"></div>',
      footer: '<button class="btn btn-secondary" data-prev type="button">上一步</button><button class="btn btn-primary" data-next type="button">下一步</button>',
      onMount: function (el, close) {
        var body = el.querySelector("#wizardBody");
        var prev = el.querySelector("[data-prev]");
        var next = el.querySelector("[data-next]");

        function stepsHtml() {
          return '<div class="flex items-center gap-2 mb-4">' + [1, 2, 3].map(function (n) {
            var active = n === step ? "is-active" : n < step ? "is-done" : "";
            return '<div class="wizard-step ' + active + '"><span>' + (n < step ? "✓" : n) + "</span>" + ["选择模板", "选择数据源", "生成与确认"][n - 1] + "</div>";
          }).join('<span class="wizard-line"></span>') + "</div>";
        }

        function paint() {
          prev.style.visibility = step === 1 ? "hidden" : "visible";
          next.innerHTML = step === 3 ? icon("sparkles", 14) + " 开始生成" : "下一步";
          next.classList.toggle("btn-primary", true);

          if (step === 1) {
            body.innerHTML = stepsHtml() + '<div class="template-grid">' + templates.map(function (t) {
              return '<button class="template-card' + (template === t.id ? " is-active" : "") + '" type="button" data-template="' + t.id + '">' +
                '<span class="type-icon type-generic">' + icon(t.icon, 16) + "</span>" +
                '<span><b>' + t.name + "</b><span>" + t.desc + "</span></span></button>";
            }).join("") + "</div>";
            body.querySelectorAll("[data-template]").forEach(function (btn) {
              btn.addEventListener("click", function () {
                template = btn.getAttribute("data-template");
                paint();
              });
            });
          } else if (step === 2) {
            var opts = [
              { name: "HR 系统", desc: "组织、花名册、考勤与假期", icon: "users" },
              { name: "财务台账", desc: "人力成本、费用与预算", icon: "database" },
              { name: "知识库", desc: "制度、合同与历史报告", icon: "book-open" },
              { name: "会议录音", desc: "飞书妙记 · 2 段录音", icon: "mic" }
            ];
            body.innerHTML = stepsHtml() +
              '<div class="field mb-4"><label class="field-label">报告周期</label><select class="select"><option>2026 年 12 月（本月）</option><option>2026 年第 49 周</option><option>2026 年 Q4</option></select></div>' +
              '<div class="source-option-grid">' + opts.map(function (o) {
                var checked = sources.indexOf(o.name) > -1;
                return '<label class="source-option' + (checked ? " is-checked" : "") + '"><input type="checkbox" value="' + o.name + '"' + (checked ? " checked" : "") + '>' +
                  '<span class="type-icon type-generic">' + icon(o.icon, 15) + "</span>" +
                  "<span><b>" + o.name + "</b><span>" + o.desc + "</span></span></label>";
              }).join("") + "</div>" +
              '<label class="checkbox mt-4"><input type="checkbox" checked><span>生成后自动发起人工确认</span></label>';
            body.querySelectorAll(".source-option input").forEach(function (cb) {
              cb.addEventListener("change", function () {
                var row = cb.closest(".source-option");
                row.classList.toggle("is-checked", cb.checked);
              });
            });
          } else {
            body.innerHTML = stepsHtml() +
              '<div class="card" style="box-shadow:none"><div class="card-body">' +
              '<div class="kv-row"><span>报告模板</span><b>' + template + "</b></div>" +
              '<div class="kv-row"><span>数据源</span><b>' + sources.join("、") + "</b></div>" +
              '<div class="kv-row"><span>预计耗时</span><b>约 40 秒</b></div>' +
              '<div class="kv-row"><span>输出格式</span><b>可在线编辑 · 支持 PDF / Word</b></div></div></div>' +
              '<div id="genProgress" class="mt-4"></div>';
          }
        }

        prev.addEventListener("click", function () {
          if (step > 1) { step--; paint(); }
        });

        next.addEventListener("click", function () {
          if (step === 1) {
            if (!template) { ui.toast("请先选择报告模板", { type: "info" }); return; }
            step = 2; paint(); return;
          }
          if (step === 2) {
            sources = Array.prototype.slice.call(body.querySelectorAll(".source-option input:checked")).map(function (cb) { return cb.value; });
            if (!sources.length) { ui.toast("请至少选择一个数据源", { type: "info" }); return; }
            step = 3; paint(); return;
          }

          // step 3 generate
          next.disabled = true;
          next.innerHTML = '<span class="spinner" style="border-color:rgba(255,255,255,.35);border-top-color:#fff"></span> 正在生成';
          var progressEl = body.querySelector("#genProgress");
          var pct = 0;
          progressEl.innerHTML = '<div class="text-xs muted mb-2" id="genLabel">正在连接数据源…</div><div class="progress" style="height:8px"><div class="progress-bar" id="genBar" style="width:0%"></div></div>';
          var labels = ["正在查询 HR 系统…", "正在汇总财务台账…", "正在检索知识库…", "正在生成内容与图表…", "正在排版与校验…"];
          progressTimer = setInterval(function () {
            pct = Math.min(100, pct + 7);
            var bar = progressEl.querySelector("#genBar");
            var label = progressEl.querySelector("#genLabel");
            if (bar) bar.style.width = pct + "%";
            if (label) label.textContent = labels[Math.min(labels.length - 1, Math.floor(pct / 22))] + " " + pct + "%";
            if (pct >= 100) {
              clearInterval(progressTimer);
              if (window.FMAPI && window.FMAPI.live) {
                window.FMAPI.generateReport({
                  template: template,
                  period: "2026-12",
                  data_sources: sources
                }).then(function (res) {
                  reports.unshift(res);
                  render();
                  close();
                  ui.toast("报告生成完成", { type: "success", desc: res.name });
                  setTimeout(function () { preview(res); }, 320);
                }).catch(function (err) {
                  ui.toast("报告生成失败", { type: "error", desc: err.message || "请稍后重试" });
                });
                return;
              }
              var report = {
                id: "new-" + Date.now(),
                name: "2026 年 12 月" + (template === "周报" ? "第 50 周" : template === "月报" ? "人力资源月报" : template),
                type: template,
                status: "已完成",
                time: "刚刚",
                pages: 6,
                by: "AI + 林晓",
                summary: "AI 已汇总 " + sources.join("、") + " 的数据，生成初稿并标注 3 处待人工确认的数据口径。"
              };
              reports.unshift(report);
              render();
              close();
              ui.toast("报告生成完成", { type: "success", desc: report.name });
              setTimeout(function () { preview(report); }, 320);
            }
          }, 220);
        });

        paint();
        if (el.querySelector("[data-modal-close]")) {
          el.querySelector("[data-modal-close]").addEventListener("click", function () {
            if (progressTimer) clearInterval(progressTimer);
          });
        }
      }
    });
    return modal;
  }

  /* ---------------- Events ---------------- */

  els.grid.addEventListener("click", function (e) {
    var more = e.target.closest("[data-more]");
    if (more) {
      var id = more.getAttribute("data-more");
      ui.menu(more, [
        { label: "预览报告", icon: "eye", onClick: function () { var r = reports.filter(function (x) { return x.id === id; })[0]; if (r) preview(r); } },
        { label: "导出 Word", icon: "download", onClick: function () { var r = reports.filter(function (x) { return String(x.id) === String(id); })[0]; if (r) exportReport(r, "word"); } },
        { label: "重新生成", icon: "refresh", onClick: function () { openGenerate(); } },
        { sep: true },
        { label: "删除报告", icon: "trash", danger: true, onClick: function () {
          ui.confirm({ title: "删除报告", message: "删除后不可恢复，确定删除这份报告吗？", okText: "删除", danger: true }).then(function (ok) {
            if (ok) deleteReport(id);
          });
        } }
      ]);
      return;
    }
    var pv = e.target.closest("[data-preview]");
    if (pv) {
      var r = reports.filter(function (x) { return x.id === pv.getAttribute("data-preview"); })[0];
      if (r) preview(r);
      return;
    }
    var card = e.target.closest(".report-card");
    if (card) {
      var rr = reports.filter(function (x) { return x.id === card.getAttribute("data-id"); })[0];
      if (rr) preview(rr);
    }
  });

  els.search.addEventListener("input", function () {
    state.q = els.search.value.trim();
    render();
  });

  document.getElementById("reportTabs").addEventListener("click", function (e) {
    var tab = e.target.closest("[data-filter]");
    if (!tab) return;
    this.querySelectorAll(".tab").forEach(function (t) { t.classList.remove("is-active"); });
    tab.classList.add("is-active");
    state.filter = tab.getAttribute("data-filter");
    render();
  });

  document.getElementById("generateBtn").addEventListener("click", function () { openGenerate(); });

  document.getElementById("templateBtn").addEventListener("click", function () {
    ui.modal({
      title: "报告模板",
      desc: "选择模板可跳转到生成向导",
      size: "lg",
      body: '<div class="template-grid">' +
        ["部门周报|汇总本周进展与风险|file-text", "人力资源月报|成本、招聘与组织数据|bar-chart", "会议纪要|结论、待办与责任人|message-square", "专项分析报告|深度数据洞察|line-chart"].map(function (s) {
          var p = s.split("|");
          return '<button class="template-card" type="button" data-t="' + p[0] + '"><span class="type-icon type-generic">' + icon(p[2], 16) + "</span><span><b>" + p[0] + "</b><span>" + p[1] + "</span></span></button>";
        }).join("") + "</div>",
      footer: '<button class="btn btn-secondary" data-cancel type="button">关闭</button>',
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelectorAll("[data-t]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            close();
            var t = btn.getAttribute("data-t");
            openGenerate(t === "部门周报" ? "周报" : t === "人力资源月报" ? "月报" : t === "会议纪要" ? "会议纪要" : "分析报告");
          });
        });
      }
    });
  });

  render();
})();
