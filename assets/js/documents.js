/* =========================================================
   Documents page
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;
  var data = window.FMData;
  var docs = data.DOCUMENTS.slice();

  var state = { filter: "all", q: "", type: "", kb: "" };

  var els = {
    rows: document.getElementById("docRows"),
    search: document.getElementById("docSearch"),
    type: document.getElementById("docType"),
    kb: document.getElementById("docKb"),
    count: document.getElementById("docCount"),
    countAll: document.getElementById("countAll")
  };

  var kbNames = {};
  (data.KB_SPACES || []).forEach(function (k) { kbNames[String(k.id)] = k.name; });
  var KB_OWNER = {
    "人力资源知识库": "人力资源部",
    "财务制度与报销库": "财务部",
    "法务合同模板库": "法务部",
    "全员公告与制度库": "行政部"
  };
  if (els.kb) {
    els.kb.innerHTML = '<option value="">全部知识库</option>' + (data.KB_SPACES || []).map(function (k) {
      return '<option value="' + k.id + '">' + ui.esc(k.name) + "</option>";
    }).join("");
  }

  function statusKey(status) {
    if (status === "已解析") return "parsed";
    if (status === "解析中") return "parsing";
    return "pending";
  }

  function statusBadge(doc) {
    var key = statusKey(doc.status);
    if (key === "parsed") return '<span class="badge badge-success">已解析</span>';
    if (key === "pending") return '<span class="badge badge-neutral">待解析</span>';
    return '<span class="badge badge-warning">解析中 ' + (doc.progress || 0) + '%</span>';
  }

  function filtered() {
    return docs.filter(function (d) {
      if (state.filter !== "all" && statusKey(d.status) !== state.filter) return false;
      if (state.type && d.type !== state.type) return false;
      if (state.kb && d.kb_id && String(d.kb_id) !== state.kb) return false;
      if (state.q && d.name.toLowerCase().indexOf(state.q.toLowerCase()) === -1) return false;
      return true;
    });
  }

  function render() {
    var list = filtered();
    els.count.textContent = "共 " + list.length + " 份";
    els.countAll.textContent = docs.length;

    if (!list.length) {
      els.rows.innerHTML = '<tr><td colspan="8"><div class="empty-block">没有符合筛选条件的文档</div></td></tr>';
      return;
    }

    els.rows.innerHTML = list.map(function (d) {
      var typeClass = d.type === "pdf" ? "type-pdf" : d.type === "excel" ? "type-excel" : "type-word";
      var typeIcon = d.type === "pdf" ? "file-pdf" : d.type === "excel" ? "file-spreadsheet" : "file-word";
      return (
        '<tr data-id="' + d.id + '">' +
        '<td><input type="checkbox" class="row-check" aria-label="选择" /></td>' +
        '<td><div class="cell-user"><span class="type-icon ' + typeClass + '">' + icon(typeIcon, 17) + "</span>" +
        '<div><div class="cell-user-name">' + ui.esc(d.name) + "</div>" +
        '<div class="cell-user-sub">' + ui.esc(d.owner) + " · " + d.type.toUpperCase() + "</div></div></div></td>" +
        "<td>" + ui.esc(kbNames[String(d.kb_id)] || (d.owner === "人力资源部" ? "人力资源知识库" : d.owner + "知识库")) + "</td>" +
        "<td>" + d.size + " / " + d.pages + "</td>" +
        "<td>" + (d.chunks || 0) + "</td>" +
        "<td>" + d.updated + "</td>" +
        "<td>" + statusBadge(d) +
        (statusKey(d.status) === "parsing" ? '<div class="progress" style="width:70px;margin-top:5px"><div class="progress-bar" style="width:' + (d.progress || 0) + '%"></div></div>' : "") +
        "</td>" +
        '<td><div class="cell-actions"><button class="btn btn-ghost btn-sm" type="button" data-open="' + d.id + '">预览</button>' +
        '<button class="icon-btn btn-sm" type="button" data-more="' + d.id + '">' + icon("more-horizontal", 15) + "</button></div></td></tr>"
      );
    }).join("");
  }

  function openDoc(id) {
    var d = docs.filter(function (x) { return x.id === id; })[0];
    if (!d) return;
    ui.drawer({
      title: d.name,
      desc: d.size + " · " + d.pages + " · " + d.status,
      body:
        '<div class="flex items-center gap-2 mb-4"><span class="badge badge-brand">' + d.type.toUpperCase() + "</span>" +
        '<span class="badge badge-success">' + d.chunks + " chunks</span>" +
        '<span class="badge badge-neutral">' + ui.esc(d.owner) + "</span></div>" +
        '<div class="ctx-section-title">解析摘要</div>' +
        '<p class="text-sm muted" style="line-height:1.9">' + ui.esc(d.name) + " 已完成版面分析与结构化抽取，正文、表格与页眉页脚分别建立切片。当前文档已纳入 RAG 检索，使用混合检索与重排后进入回答上下文。</p>" +
        '<div class="ctx-section-title" style="margin-top:16px">元数据</div>' +
        '<div class="kv-row"><span>文档 ID</span><b class="mono">doc_' + ui.esc(d.id) + "_2026</b></div>" +
        '<div class="kv-row"><span>所属知识库</span><b>' + ui.esc(kbNames[String(d.kb_id)] || (d.owner === "人力资源部" ? "人力资源知识库" : d.owner + "知识库")) + "</b></div>" +
        '<div class="kv-row"><span>解析引擎</span><b>PyMuPDF + 语义分块</b></div>' +
        '<div class="kv-row"><span>最后更新</span><b>' + d.updated + "</b></div>" +
        '<div class="ctx-section-title" style="margin-top:16px">全文预览</div>' +
        '<div id="fullPreview" class="text-sm muted">加载中…</div>' +
        '<div class="ctx-section-title" style="margin-top:16px">切片预览</div>' +
        '<div class="timeline">' +
        '<div class="timeline-item is-done"><div class="timeline-title">chunk #1 · 第 1 页</div><div class="timeline-desc">第一章 总则：本制度适用于集团及各子公司全体正式员工……</div></div>' +
        '<div class="timeline-item is-done"><div class="timeline-title">chunk #2 · 第 1 页</div><div class="timeline-desc">员工享有依法参加社会保险、住房公积金及公司补充福利的权利……</div></div>' +
        "</div>" +
        '<div class="flex gap-2 mt-6"><button class="btn btn-primary" data-reparse type="button">' + icon("refresh", 14) + " 重新解析</button>" +
        '<button class="btn btn-secondary" data-download type="button">' + icon("download", 14) + " 下载原文</button></div>",
      onMount: function (el, close) {
        var previewBox = el.querySelector("#fullPreview");
        if (previewBox && window.FMAPI && window.FMAPI.live) {
          window.FMAPI.request("/documents/" + d.id + "/preview")
            .then(function (res) {
              previewBox.innerHTML =
                '<pre class="code-block" style="white-space:pre-wrap;max-height:320px;overflow:auto">' +
                ui.esc(res.text || "（该文档暂无可预览文本）") +
                "</pre>" +
                (res.truncated ? '<div class="text-xs muted mt-2">内容过长，已截断展示</div>' : "");
            })
            .catch(function () {
              previewBox.textContent = "预览加载失败";
            });
        } else if (previewBox) {
          previewBox.textContent = "演示模式暂不提供全文预览";
        }
        el.querySelector("[data-reparse]").addEventListener("click", function () {
          close();
          reparseDoc(d.id);
        });
        el.querySelector("[data-download]").addEventListener("click", function () {
          downloadDoc(d.id);
        });
      }
    });
  }

  function simulateParse(id) {
    var d = docs.filter(function (x) { return x.id === id; })[0];
    if (!d) return;
    d.status = "解析中";
    d.progress = 8;
    render();
    ui.toast("已开始重新解析", { type: "info", desc: d.name });
    var timer = setInterval(function () {
      if (!docs.filter(function (x) { return x.id === id; })[0]) {
        clearInterval(timer);
        return;
      }
      d.progress = Math.min(100, d.progress + 18);
      if (d.progress >= 100) {
        clearInterval(timer);
        d.status = "已解析";
        d.chunks = d.chunks || 48;
        ui.toast("解析完成", { type: "success", desc: d.name + " 已纳入知识库" });
      }
      render();
    }, 460);
  }

  function findDoc(id) {
    return docs.filter(function (x) { return String(x.id) === String(id); })[0];
  }

  function isLive() {
    return !!(window.FMAPI && window.FMAPI.live);
  }

  function refreshLive() {
    return window.FMAPI.documents().then(function (res) {
      docs = res.items;
      render();
    });
  }

  function reparseDoc(id) {
    if (!isLive()) {
      simulateParse(id);
      return;
    }
    window.FMAPI.request("/documents/" + id + "/reparse", { method: "POST" })
      .then(function () { return refreshLive(); })
      .then(function () { ui.toast("解析完成", { type: "success" }); })
      .catch(function (err) {
        ui.toast("重新解析失败", { type: "error", desc: err.message || "请稍后重试" });
      });
  }

  function downloadDoc(id) {
    var d = findDoc(id);
    if (!d) return;
    if (isLive() && window.FMAPI.download) {
      window.FMAPI.download("/documents/" + id + "/download", d.name)
        .then(function () { ui.toast("已开始下载", { type: "success", desc: d.name }); })
        .catch(function (err) {
          ui.toast("下载失败", { type: "error", desc: err.message || "原件不可用" });
        });
      return;
    }
    ui.toast("已开始下载", { type: "success", desc: d.name });
  }

  function deleteDoc(id) {
    function localDone() {
      docs = docs.filter(function (d) { return String(d.id) !== String(id); });
      render();
      ui.toast("文档已删除", { type: "success" });
    }
    if (!isLive()) {
      localDone();
      return;
    }
    window.FMAPI.deleteDocument(id).then(localDone).catch(function (err) {
      ui.toast("删除失败", { type: "error", desc: err.message || "请稍后重试" });
    });
  }

  function moveDoc(id) {
    var d = findDoc(id);
    if (!d) return;
    var options = (data.KB_SPACES || []).map(function (k) {
      return '<option value="' + k.id + '"' + (String(k.id) === String(d.kb_id) ? " selected" : "") + ">" + ui.esc(k.name) + "</option>";
    }).join("");
    ui.modal({
      title: "移动到知识库",
      desc: "移动后文档切片与检索权限随目标知识库生效",
      size: "sm",
      body: '<div class="field"><label class="field-label">目标知识库</label><select class="select" id="moveKb">' + options + "</select></div>",
      footer: '<button class="btn btn-secondary" data-cancel type="button">取消</button><button class="btn btn-primary" data-ok type="button">移动</button>',
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelector("[data-ok]").addEventListener("click", function () {
          var kbId = el.querySelector("#moveKb").value;
          if (!isLive()) {
            d.kb_id = String(kbId);
            render();
            close();
            ui.toast("已移动文档", { type: "success", desc: kbNames[String(kbId)] || "" });
            return;
          }
          window.FMAPI.request("/documents/" + id, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kb_id: Number(kbId) })
          }).then(function () { return refreshLive(); }).then(function () {
            close();
            ui.toast("已移动文档", { type: "success", desc: kbNames[String(kbId)] || "" });
          }).catch(function (err) {
            ui.toast("移动失败", { type: "error", desc: err.message || "请稍后重试" });
          });
        });
      }
    });
  }

  function openUpload() {
    var files = [];
    var modal = ui.modal({
      title: "上传文档",
      desc: "支持 PDF / Word / Excel / TXT，单个文件不超过 50 MB",
      size: "lg",
      body:
        '<div class="dropzone" id="dropzone">' +
        '<span class="dropzone-icon">' + icon("upload", 20) + "</span>" +
        '<div class="dropzone-title">点击选择文件，或拖拽到这里</div>' +
        '<div class="dropzone-sub">AI 将自动完成版面分析、表格抽取与向量化</div></div>' +
        '<div id="uploadList" class="mt-3"></div>' +
        '<div class="field mt-4"><label class="field-label">归属知识库</label>' +
        '<select class="select" id="uploadKb">' + (data.KB_SPACES || []).map(function (k) {
          return '<option value="' + k.id + '"' + (state.kb && String(k.id) === state.kb ? " selected" : "") + ">" + ui.esc(k.name) + "</option>";
        }).join("") + "</select></div>" +
        '<label class="checkbox mt-3"><input type="checkbox" checked /><span>解析完成后立即加入 AI 检索</span></label>',
      footer:
        '<button class="btn btn-secondary" data-cancel type="button">取消</button>' +
        '<button class="btn btn-primary" data-start type="button" disabled>' + icon("sparkles", 14) + " 开始解析</button>",
      onMount: function (el, close) {
        var startBtn = el.querySelector("[data-start]");
        var listEl = el.querySelector("#uploadList");
        var drop = el.querySelector("#dropzone");
        var pool = [
          { name: "2026 年度培训计划.pdf", size: "2.1 MB", type: "pdf" },
          { name: "招聘渠道效果分析.xlsx", size: "860 KB", type: "excel" },
          { name: "员工手册补充条款.docx", size: "420 KB", type: "word" }
        ];

        function paint() {
          listEl.innerHTML = files.map(function (f, i) {
            return '<div class="upload-file"><span class="type-icon type-' + f.type + '">' + icon(f.type === "pdf" ? "file-pdf" : f.type === "excel" ? "file-spreadsheet" : "file-word", 15) + "</span>" +
              '<div style="flex:1"><div class="cell-user-name">' + f.name + "</div><div class=\"cell-user-sub\">" + f.size + " · 待解析</div></div>" +
              '<button class="icon-btn btn-sm" type="button" data-remove="' + i + '">' + icon("x", 14) + "</button></div>";
          }).join("");
          startBtn.disabled = !files.length;
          listEl.querySelectorAll("[data-remove]").forEach(function (btn) {
            btn.addEventListener("click", function () {
              files.splice(Number(btn.getAttribute("data-remove")), 1);
              paint();
            });
          });
        }

        drop.addEventListener("click", function () {
          if (files.length >= 3) {
            ui.toast("演示环境最多选择 3 个文件", { type: "info" });
            return;
          }
          files.push(pool[files.length % pool.length]);
          paint();
        });

        startBtn.addEventListener("click", function () {
          if (!files.length) return;
          var kbSelect = el.querySelector("#uploadKb");
          var picked = kbSelect
            ? (data.KB_SPACES || []).filter(function (k) { return String(k.id) === String(kbSelect.value); })[0]
            : null;
          var kbId = picked ? Number(picked.id) : 1;
          var owner = picked ? (KB_OWNER[picked.name] || picked.name.replace(/知识库$/, "")) : "人力资源部";
          if (window.FMAPI && window.FMAPI.live) {
            close();
            var jobs = files.map(function (f) {
              var blob = new File(["演示上传：" + f.name + "\n本文件用于验证真实上传与解析链路。"], f.name, { type: "text/plain" });
              return window.FMAPI.uploadDocument(blob, kbId, owner);
            });
            Promise.all(jobs)
              .then(function () { return window.FMAPI.documents(); })
              .then(function (res) {
                docs = res.items;
                render();
                ui.toast("文件已上传并解析", { type: "success", desc: files.length + " 个文件已进入知识库" });
              })
              .catch(function (err) {
                ui.toast("上传失败", { type: "error", desc: err.message || "请检查后端服务" });
              });
            return;
          }
          close();
          files.forEach(function (f, i) {
            var id = "new-" + Date.now() + "-" + i;
            docs.unshift({
              id: id,
              name: f.name,
              type: f.type,
              size: f.size,
              pages: f.type === "excel" ? "4 Sheet" : "16 页",
              status: "解析中",
              chunks: 0,
              updated: "刚刚",
              owner: owner,
              kb_id: String(kbId),
              progress: 6
            });
          });
          render();
          ui.toast("文件已上传，正在解析", { type: "success", desc: files.length + " 个文件已进入解析队列" });
          // 对新增条目模拟解析进度
          docs.filter(function (d) { return d.id.indexOf("new-") === 0 && d.status === "解析中"; }).forEach(function (d) {
            var timer = setInterval(function () {
              d.progress = Math.min(100, d.progress + 20);
              if (d.progress >= 100) {
                clearInterval(timer);
                d.status = "已解析";
                d.chunks = 36;
                ui.toast("解析完成", { type: "success", desc: d.name });
              }
              render();
            }, 520);
          });
        });
        paint();
      }
    });
    return modal;
  }

  /* ---------------- Events ---------------- */

  els.search.addEventListener("input", function () {
    state.q = els.search.value.trim();
    render();
  });

  els.type.addEventListener("change", function () {
    state.type = els.type.value;
    render();
  });

  if (els.kb) {
    els.kb.addEventListener("change", function () {
      state.kb = els.kb.value;
      render();
    });
  }

  document.getElementById("docTabs").addEventListener("click", function (e) {
    var tab = e.target.closest("[data-filter]");
    if (!tab) return;
    this.querySelectorAll(".tab").forEach(function (t) { t.classList.remove("is-active"); });
    tab.classList.add("is-active");
    state.filter = tab.getAttribute("data-filter");
    render();
  });

  els.rows.addEventListener("click", function (e) {
    var more = e.target.closest("[data-more]");
    if (more) {
      var id = more.getAttribute("data-more");
      ui.menu(more, [
        { label: "查看详情", icon: "eye", onClick: function () { openDoc(id); } },
        { label: "重新解析", icon: "refresh", onClick: function () { reparseDoc(id); } },
        { label: "移动到知识库", icon: "folder", onClick: function () { moveDoc(id); } },
        { label: "下载原文", icon: "download", onClick: function () { downloadDoc(id); } },
        { sep: true },
        { label: "删除文档", icon: "trash", danger: true, onClick: function () {
          ui.confirm({ title: "删除文档", message: "删除后该文档的所有切片将从知识库索引中移除，确定继续吗？", okText: "删除", danger: true }).then(function (ok) {
            if (ok) deleteDoc(id);
          });
        } }
      ]);
      return;
    }
    var open = e.target.closest("[data-open]");
    if (open) openDoc(open.getAttribute("data-open"));
  });

  document.getElementById("uploadBtn").addEventListener("click", openUpload);
  document.getElementById("newFolderBtn").addEventListener("click", function () {
    ui.modal({
      title: "新建文件夹",
      desc: "用于在知识库内组织文档",
      size: "sm",
      body: '<div class="field"><label class="field-label">文件夹名称</label><input class="input" placeholder="例如：2027 校招资料" /></div>',
      footer: '<button class="btn btn-secondary" data-cancel type="button">取消</button><button class="btn btn-primary" data-ok type="button">创建</button>',
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelector("[data-ok]").addEventListener("click", function () {
          close();
          ui.toast("文件夹已创建", { type: "success" });
        });
      }
    });
  });

  document.getElementById("checkAll").addEventListener("change", function () {
    var checked = this.checked;
    els.rows.querySelectorAll(".row-check").forEach(function (c) { c.checked = checked; });
  });

  var params = new URLSearchParams(location.search);
  render();
  if (params.get("upload") === "1") setTimeout(openUpload, 300);
})();
