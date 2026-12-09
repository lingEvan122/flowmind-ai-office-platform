/* =========================================================
   Knowledge spaces page
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;
  var data = window.FMData;

  var DOC_SETS = {
    hr: [
      { name: "2025 薪酬福利管理制度.pdf", type: "pdf", pages: "42 页", chunks: 186, updated: "12-06 14:22", status: "已解析" },
      { name: "员工入职指引 V3.docx", type: "word", pages: "18 页", chunks: 64, updated: "12-05 10:10", status: "已解析" },
      { name: "组织架构与岗位说明.xlsx", type: "excel", pages: "6 Sheet", chunks: 92, updated: "12-03 09:35", status: "已解析" },
      { name: "差旅费用报销标准.pdf", type: "pdf", pages: "12 页", chunks: 41, updated: "今天 10:18", status: "解析中", progress: 86 },
      { name: "2026 校园招聘执行方案.pdf", type: "pdf", pages: "24 页", chunks: 0, updated: "今天 09:52", status: "待解析" }
    ],
    fin: [
      { name: "差旅费用报销标准.pdf", type: "pdf", pages: "12 页", chunks: 41, updated: "今天 10:18", status: "解析中", progress: 86 },
      { name: "Q4 人力成本台账.xlsx", type: "excel", pages: "8 Sheet", chunks: 92, updated: "12-04 09:30", status: "已解析" },
      { name: "预算管理制度（2026 版）.pdf", type: "pdf", pages: "36 页", chunks: 128, updated: "12-02 16:20", status: "已解析" },
      { name: "发票与税务合规指引.docx", type: "word", pages: "22 页", chunks: 54, updated: "11-29 11:05", status: "已解析" },
      { name: "采购付款流程说明.pdf", type: "pdf", pages: "10 页", chunks: 0, updated: "11-26 15:40", status: "待解析" }
    ],
    law: [
      { name: "劳动合同模板（2026 版）.docx", type: "word", pages: "9 页", chunks: 28, updated: "11-28 16:40", status: "已解析" },
      { name: "云服务年度采购合同.pdf", type: "pdf", pages: "18 页", chunks: 116, updated: "今天 09:15", status: "解析中", progress: 64 },
      { name: "合同审查要点清单.docx", type: "word", pages: "14 页", chunks: 45, updated: "12-05 10:10", status: "已解析" },
      { name: "保密协议模板.docx", type: "word", pages: "6 页", chunks: 18, updated: "12-01 14:25", status: "已解析" },
      { name: "法务风险条款库.xlsx", type: "excel", pages: "5 Sheet", chunks: 63, updated: "11-30 09:50", status: "已解析" }
    ],
    all: [
      { name: "员工手册（2026 版）.pdf", type: "pdf", pages: "64 页", chunks: 210, updated: "12-05 14:22", status: "已解析" },
      { name: "公司公告汇编 Q4.docx", type: "word", pages: "20 页", chunks: 56, updated: "12-03 11:30", status: "已解析" },
      { name: "行政办公制度.pdf", type: "pdf", pages: "28 页", chunks: 84, updated: "11-28 09:12", status: "已解析" },
      { name: "员工关怀与福利指南.docx", type: "word", pages: "16 页", chunks: 32, updated: "11-25 16:40", status: "已解析" },
      { name: "办公资产领用流程.pdf", type: "pdf", pages: "8 页", chunks: 0, updated: "11-20 10:05", status: "待解析" }
    ]
  };

  var membersSeed = [
    { name: "林晓", dept: "人力资源部", role: "查看", tone: 1, initials: "林" },
    { name: "陈默", dept: "人力资源部", role: "编辑", tone: 2, initials: "陈" },
    { name: "王璐", dept: "财务部", role: "管理", tone: 3, initials: "王" },
    { name: "郑楠", dept: "法务部", role: "查看", tone: 2, initials: "郑" }
  ];

  var kbList = data.KB_SPACES.map(function (kb) { return Object.assign({}, kb); });
  var extraDocs = {};
  var state = {
    id: kbList[0].id,
    tab: "docs",
    q: "",
    members: {},
    results: {}
  };
  var requestSeq = 0;

  var els = {
    list: document.getElementById("kbList"),
    search: document.getElementById("kbSearch"),
    sideFoot: document.getElementById("kbSideFoot"),
    icon: document.getElementById("kbDetailIcon"),
    title: document.getElementById("kbDetailTitle"),
    desc: document.getElementById("kbDetailDesc"),
    avatars: document.getElementById("kbAvatarGroup"),
    memberText: document.getElementById("kbMemberText"),
    updateText: document.getElementById("kbUpdateText"),
    docCount: document.getElementById("tabDocCount"),
    permCount: document.getElementById("tabPermCount"),
    pane: document.getElementById("kbPane")
  };

  var typeMeta = {
    pdf: { cls: "type-pdf", icon: "file-pdf" },
    word: { cls: "type-word", icon: "file-word" },
    excel: { cls: "type-excel", icon: "file-spreadsheet" }
  };

  function currentKb() {
    return kbList.filter(function (k) { return k.id === state.id; })[0] || kbList[0];
  }

  function docsFor(id) {
    return extraDocs[id] || DOC_SETS[id] || [];
  }

  function mapDoc(d) {
    return { name: d.name, type: d.type, pages: d.pages, chunks: d.chunks, updated: d.updated, status: d.status, progress: d.progress };
  }

  function loadLiveDocs(id) {
    if (!id || !window.FMAPI || !window.FMAPI.live) return;
    window.FMAPI.request("/documents?kb_id=" + encodeURIComponent(id) + "&page_size=200").then(function (res) {
      extraDocs[id] = (res.items || []).map(mapDoc);
      if (state.id === id) {
        renderDetail();
        renderPane();
      }
    }).catch(function () {});
  }

  function membersFor(id) {
    if (!state.members[id]) {
      state.members[id] = membersSeed.map(function (m) { return Object.assign({}, m); });
    }
    return state.members[id];
  }

  function statusBadge(doc) {
    if (doc.status === "已解析") return '<span class="badge badge-success">已解析</span>';
    if (doc.status === "解析中") return '<span class="badge badge-warning">解析中 ' + (doc.progress || 0) + "%</span>";
    return '<span class="badge badge-neutral">待解析</span>';
  }

  /* ---------------- Sidebar ---------------- */

  function renderSide() {
    var q = state.q.toLowerCase();
    var list = kbList.filter(function (kb) {
      if (!q) return true;
      return (kb.name + " " + (kb.desc || "")).toLowerCase().indexOf(q) > -1;
    });

    if (!list.length) {
      els.list.innerHTML = '<div class="kb-empty"><b>没有匹配的知识库</b>试试其他关键词</div>';
    } else {
      els.list.innerHTML = list.map(function (kb) {
        return (
          '<button class="kb-item' + (kb.id === state.id ? " is-active" : "") + '" type="button" data-kb="' + kb.id + '">' +
          '<span class="kb-item-icon tone-' + (kb.tone || "brand") + '">' + icon(kb.icon || "book-open", 17) + "</span>" +
          '<span class="kb-item-body"><span class="kb-item-name">' + ui.esc(kb.name) + "</span>" +
          '<span class="kb-item-meta"><span>' + kb.docs + " 文档</span><span class=\"sep\"></span><span>" +
          Number(kb.members).toLocaleString() + " 成员</span></span></span></button>"
        );
      }).join("");
    }

    var total = 12 + (kbList.length - data.KB_SPACES.length);
    document.getElementById("kbSideCount").textContent = total;
    document.getElementById("kbStatCount").textContent = total;
    els.sideFoot.textContent = "共 " + total + " 个 · 展示 " + kbList.length + " 个主库";
  }

  /* ---------------- Detail ---------------- */

  function renderDetail() {
    var kb = currentKb();
    var members = membersFor(kb.id);
    var docs = docsFor(kb.id);

    els.icon.className = "kb-detail-icon tone-" + (kb.tone || "brand");
    els.icon.innerHTML = icon(kb.icon || "book-open", 22);
    els.title.textContent = kb.name;
    els.desc.textContent = kb.desc || "部门知识沉淀与检索";
    els.memberText.textContent = Number(kb.members).toLocaleString() + " 名成员";
    els.updateText.textContent = "更新于 " + kb.updated;

    var shown = members.slice(0, 4).map(function (m) {
      return '<span class="avatar avatar-sm" data-tone="' + m.tone + '">' + m.initials + "</span>";
    }).join("");
    if (members.length > 4) {
      shown += '<span class="avatar avatar-sm" data-tone="1">+' + (members.length - 4) + "</span>";
    }
    els.avatars.innerHTML = shown;

    els.docCount.textContent = docs.length;
    els.permCount.textContent = members.length;
    document.querySelectorAll("#kbTabs .tab").forEach(function (tab) {
      tab.classList.toggle("is-active", tab.getAttribute("data-tab") === state.tab);
    });
  }

  /* ---------------- Panes ---------------- */

  function docsHtml(kb) {
    var docs = docsFor(kb.id);
    if (!docs.length) {
      return '<div class="kb-empty"><b>还没有文档</b>上传文档并完成解析后，即可用于 AI 检索</div>';
    }
    var rows = docs.map(function (doc) {
      var meta = typeMeta[doc.type] || typeMeta.pdf;
      return (
        '<div class="list-row is-clickable" data-doc="' + ui.esc(doc.name) + '">' +
        '<span class="type-icon ' + meta.cls + '">' + icon(meta.icon, 16) + "</span>" +
        '<div class="list-main"><div class="kb-doc-name">' + ui.esc(doc.name) + "</div>" +
        '<div class="kb-doc-meta"><span>' + doc.type.toUpperCase() + "</span><span class=\"sep\"></span><span>" +
        doc.pages + "</span><span class=\"sep\"></span><span>更新 " + doc.updated + "</span></div></div>" +
        '<div class="row-stat"><b>' + doc.chunks + "</b><span>切片</span></div>" + statusBadge(doc) +
        "</div>"
      );
    }).join("");

    return (
      '<div class="kb-doc-wrap">' + rows + "</div>" +
      '<div class="kb-doc-foot"><span>共 ' + Number(kb.docs).toLocaleString() + " 份文档 · " +
      Number(kb.chunks).toLocaleString() + ' 个切片</span>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-all-docs>查看全部文档</button></div>'
    );
  }

  function permsHtml(kb) {
    var members = membersFor(kb.id);
    if (!members.length) {
      return '<div class="kb-empty"><b>还没有成员</b>添加成员后可分配查看、编辑或管理权限</div>';
    }
    var rows = members.map(function (m, i) {
      return (
        '<tr><td><div class="cell-user"><span class="avatar avatar-sm" data-tone="' + m.tone + '">' + ui.esc(m.initials) + "</span>" +
        '<div><div class="cell-user-name">' + ui.esc(m.name) + '</div><div class="cell-user-sub">知识库成员</div></div></div></td>' +
        "<td>" + ui.esc(m.dept) + "</td>" +
        '<td><select class="select select-sm" style="width:92px" data-member-role="' + i + '">' +
        ["查看", "编辑", "管理"].map(function (r) {
          return '<option' + (r === m.role ? " selected" : "") + ">" + r + "</option>";
        }).join("") + "</select></td>" +
        '<td style="text-align:right"><button class="icon-btn btn-sm" type="button" data-remove-member="' + i + '" aria-label="移除成员">' + icon("trash", 15) + "</button></td></tr>"
      );
    }).join("");

    return (
      '<div class="kb-perm-wrap"><table class="data-table"><thead><tr><th>成员</th><th>部门</th><th>角色权限</th><th style="text-align:right">操作</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<div class="kb-note">' + icon("lock", 13) + "<span>检索结果按文档权限过滤：成员只能看到自己有权访问的文档切片，AI 回答中的引用同样受此限制。</span></div>"
    );
  }

  function idleHtml() {
    return '<div class="kb-loading">' + icon("target", 16) + "输入问题后点击检索，查看混合检索与重排效果</div>";
  }

  function buildHits(kb, question) {
    var docs = docsFor(kb.id);
    var fallbacks = [
      "企业制度汇编.pdf",
      "员工考勤与假期管理办法.docx",
      "员工入职指引 V3.docx"
    ];
    var snippets = [
      { page: "第 12 页", score: 0.92, text: "员工累计工作满 1 年不满 10 年的，年休假 <mark>5 天</mark>；满 10 年不满 20 年的，年休假 <mark>10 天</mark>；满 20 年以上的，年休假 15 天。" },
      { page: "第 4 页", score: 0.89, text: "年休假原则上应在当年度内休完，<mark>未休完可结转至次年第一季度</mark>；调休申请需提前 3 个工作日提交并经直属主管确认。" },
      { page: "第 9 页", score: 0.84, text: "员工入职满 12 个月后开始享受<mark>带薪年休假</mark>，年假天数按累计工作年限确定，由 HR 系统自动核算。" }
    ];
    return snippets.map(function (s, i) {
      var doc = docs[i] || docs[0] || { name: fallbacks[i], type: i === 1 ? "word" : "pdf" };
      return { doc: doc.name, type: doc.type || "pdf", page: s.page, score: s.score, text: s.text, rank: i + 1 };
    });
  }

  function hitsHtml(items) {
    var cards = items.map(function (h) {
      var meta = typeMeta[h.type] || typeMeta.pdf;
      var pct = Math.round(h.score * 100);
      return (
        '<div class="hit-card"><div class="hit-head">' +
        '<span class="type-icon ' + meta.cls + '">' + icon(meta.icon, 14) + "</span>" +
        '<div><div class="hit-doc">' + ui.esc(h.doc) + '</div><div class="hit-page">' + h.page + " · 相似度 " + h.score.toFixed(2) + "</div></div>" +
        '<span class="badge badge-brand hit-rank">Top ' + h.rank + "</span></div>" +
        '<div class="hit-snippet">' + h.text + "</div>" +
        '<div class="hit-sim"><span>相似度</span><div class="progress"><div class="progress-bar" style="width:' + pct + '%"></div></div><b>' + pct + "%</b></div></div>"
      );
    }).join("");

    return (
      '<div class="kb-retrieval-meta"><span class="flex items-center gap-1">' + icon("check-circle", 13) + " 命中 3 条切片</span>" +
      '<span class="mono">混合检索 220ms · 重排 96ms</span></div>' + cards
    );
  }

  function testHtml(kb) {
    var saved = state.results[kb.id];
    return (
      '<div class="kb-retrieval">' +
      '<div class="kb-retrieval-label">' + icon("message-square", 14) + ' 向「' + ui.esc(kb.name) + "」提问</div>" +
      '<div class="kb-query-row"><div class="kb-query">' + icon("search", 15) +
      '<input type="text" id="kbQuery" value="年假有多少天？" autocomplete="off" /></div>' +
      '<button class="btn btn-primary" type="button" id="kbSearchBtn">' + icon("sparkles", 14) + " 检索</button></div>" +
      '<div class="kb-retrieval-hint">混合检索 + 重排，仅返回当前成员有权限访问的切片。</div>' +
      '<div class="kb-results" id="kbResults">' + (saved ? hitsHtml(saved) : idleHtml()) + "</div></div>"
    );
  }

  function renderPane() {
    var kb = currentKb();
    if (state.tab === "docs") els.pane.innerHTML = docsHtml(kb);
    else if (state.tab === "perms") els.pane.innerHTML = permsHtml(kb);
    else els.pane.innerHTML = testHtml(kb);
  }

  function renderAll() {
    renderSide();
    renderDetail();
    renderPane();
  }

  function setTab(tab) {
    state.tab = tab;
    renderDetail();
    renderPane();
  }

  /* ---------------- Retrieval ---------------- */

  function runSearch() {
    var input = document.getElementById("kbQuery");
    var results = document.getElementById("kbResults");
    if (!input || !results) return;
    var q = input.value.trim();
    if (!q) {
      ui.toast("请输入要检索的问题", { type: "info" });
      return;
    }
    var kbId = state.id;
    var seq = ++requestSeq;
    results.innerHTML = '<div class="kb-loading"><span class="spinner"></span> 正在混合检索并重排…</div>';

    setTimeout(function () {
      if (seq !== requestSeq || state.tab !== "test" || state.id !== kbId) return;
      var items = buildHits(currentKb(), q);
      state.results[kbId] = items;
      var target = document.getElementById("kbResults");
      if (target) target.innerHTML = hitsHtml(items);
    }, 800);
  }

  /* ---------------- Upload ---------------- */

  function openUpload() {
    var kb = currentKb();
    var picked = [];
    ui.modal({
      title: "上传文档",
      desc: "文档解析完成后自动进入「" + kb.name + "」的检索范围",
      size: "sm",
      body:
        '<div class="dropzone" id="kbDropzone"><span class="dropzone-icon">' + icon("upload", 20) + "</span>" +
        '<div class="dropzone-title">点击选择文件</div><div class="dropzone-sub">支持 PDF / Word / Excel，单个不超过 50 MB</div></div>' +
        '<div id="kbUploadList" class="mt-3"></div>' +
        '<label class="checkbox mt-3"><input type="checkbox" checked /><span>解析完成后立即加入 AI 检索</span></label>',
      footer:
        '<button class="btn btn-secondary" data-cancel type="button">取消</button>' +
        '<button class="btn btn-primary" data-upload type="button">' + icon("upload", 14) + " 上传</button>",
      onMount: function (el, close) {
        var drop = el.querySelector("#kbDropzone");
        var list = el.querySelector("#kbUploadList");
        var pool = ["2026 年度培训计划.pdf", "招聘渠道效果分析.xlsx", "员工手册补充条款.docx"];

        function paint() {
          list.innerHTML = picked.map(function (name, i) {
            return '<div class="upload-file"><span class="type-icon type-pdf">' + icon("file-text", 15) + "</span>" +
              '<div style="flex:1"><div class="cell-user-name">' + name + '</div><div class="cell-user-sub">待解析</div></div>' +
              '<button class="icon-btn btn-sm" type="button" data-remove="' + i + '">' + icon("x", 14) + "</button></div>";
          }).join("");
          list.querySelectorAll("[data-remove]").forEach(function (btn) {
            btn.addEventListener("click", function () {
              picked.splice(Number(btn.getAttribute("data-remove")), 1);
              paint();
            });
          });
        }

        drop.addEventListener("click", function () {
          if (picked.length >= 3) {
            ui.toast("演示环境最多选择 3 个文件", { type: "info" });
            return;
          }
          picked.push(pool[picked.length % pool.length]);
          paint();
        });

        el.querySelector("[data-upload]").addEventListener("click", function () {
          if (!picked.length) {
            ui.toast("请先选择文件", { type: "info" });
            return;
          }
          extraDocs[kb.id] = docsFor(kb.id).slice();
          picked.forEach(function (name) {
            var ext = name.split(".").pop().toLowerCase();
            var type = ext === "xlsx" ? "excel" : ext === "docx" ? "word" : "pdf";
            extraDocs[kb.id].unshift({
              name: name,
              type: type,
              pages: "待解析",
              chunks: 0,
              updated: "刚刚",
              status: "解析中",
              progress: 6
            });
          });
          kb.docs += picked.length;
          renderAll();
          close();
          ui.toast("文档已上传，正在解析", { type: "success", desc: picked.length + " 个文件已进入解析队列" });
        });

        el.querySelector("[data-cancel]").addEventListener("click", close);
        paint();
      }
    });
  }

  /* ---------------- New knowledge base ---------------- */

  function openNewKb() {
    ui.modal({
      title: "新建知识库",
      desc: "按部门或主题组织文档，创建后可继续配置成员权限",
      size: "sm",
      body:
        '<div class="field"><label class="field-label">知识库名称 <span class="req">*</span></label>' +
        '<input class="input" id="newKbName" placeholder="例如：研发中心技术文档库" autocomplete="off" /></div>' +
        '<div class="field mt-4"><label class="field-label">描述</label>' +
        '<textarea class="textarea" id="newKbDesc" placeholder="简要说明知识库涵盖的内容"></textarea></div>' +
        '<div class="field mt-4"><label class="field-label">可见范围</label>' +
        '<select class="select" id="newKbVisible"><option>全公司可见</option><option>仅本部门可见</option><option>仅成员可见</option></select></div>',
      footer:
        '<button class="btn btn-secondary" data-cancel type="button">取消</button>' +
        '<button class="btn btn-primary" data-create type="button">创建知识库</button>',
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelector("[data-create]").addEventListener("click", function () {
          var name = el.querySelector("#newKbName").value.trim();
          if (!name) {
            ui.toast("请输入知识库名称", { type: "info" });
            el.querySelector("#newKbName").focus();
            return;
          }
          var desc = el.querySelector("#newKbDesc").value.trim();
          var visible = el.querySelector("#newKbVisible").value;
          var kb = {
            id: "kb-" + Date.now(),
            name: name,
            docs: 0,
            chunks: 0,
            members: 1,
            updated: "刚刚",
            desc: desc || "新建知识库",
            tone: "brand",
            icon: "book-open"
          };
          state.members[kb.id] = [Object.assign({}, membersSeed[0], { role: "管理" })];
          kbList.unshift(kb);
          state.id = kb.id;
          state.tab = "docs";
          state.q = "";
          els.search.value = "";
          renderAll();
          close();
          ui.toast("知识库已创建", { type: "success", desc: kb.name + " · " + visible });
        });
        setTimeout(function () {
          var nameInput = el.querySelector("#newKbName");
          if (nameInput) nameInput.focus();
        }, 60);
      }
    });
  }

  /* ---------------- Events ---------------- */

  els.list.addEventListener("click", function (e) {
    var item = e.target.closest("[data-kb]");
    if (!item) return;
    state.id = item.getAttribute("data-kb");
    renderAll();
    loadLiveDocs(state.id);
  });

  els.search.addEventListener("input", function () {
    state.q = els.search.value.trim();
    renderSide();
  });

  document.getElementById("kbTabs").addEventListener("click", function (e) {
    var tab = e.target.closest("[data-tab]");
    if (!tab) return;
    setTab(tab.getAttribute("data-tab"));
  });

  document.getElementById("kbPermBtn").addEventListener("click", function () {
    setTab("perms");
  });

  document.getElementById("kbUploadBtn").addEventListener("click", openUpload);
  document.getElementById("newKbBtn").addEventListener("click", openNewKb);
  document.getElementById("newKbMini").addEventListener("click", openNewKb);

  els.pane.addEventListener("click", function (e) {
    var doc = e.target.closest("[data-doc]");
    if (doc) {
      ui.toast("正在打开文档预览", { type: "info", desc: doc.getAttribute("data-doc") });
      return;
    }
    if (e.target.closest("[data-all-docs]")) {
      ui.toast("完整文档列表请前往文档中心查看", { type: "info" });
      return;
    }
    var remove = e.target.closest("[data-remove-member]");
    if (remove) {
      var kb = currentKb();
      var members = membersFor(kb.id);
      var target = members[Number(remove.getAttribute("data-remove-member"))];
      if (!target) return;
      ui.confirm({
        title: "移除成员",
        message: "移除后 " + target.name + " 将无法检索该知识库的文档，确定继续吗？",
        okText: "移除",
        danger: true
      }).then(function (ok) {
        if (!ok) return;
        var idx = members.indexOf(target);
        if (idx > -1) members.splice(idx, 1);
        renderDetail();
        renderPane();
        ui.toast("成员已移除", { type: "success", desc: target.name });
      });
      return;
    }
    if (e.target.closest("#kbSearchBtn")) runSearch();
  });

  els.pane.addEventListener("change", function (e) {
    var select = e.target.closest("[data-member-role]");
    if (!select) return;
    var kb = currentKb();
    var member = membersFor(kb.id)[Number(select.getAttribute("data-member-role"))];
    if (!member) return;
    member.role = select.value;
    ui.toast("权限已更新", { type: "success", desc: member.name + " · " + member.role });
  });

  els.pane.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.id === "kbQuery") {
      e.preventDefault();
      runSearch();
    }
  });

  renderAll();
  loadLiveDocs(state.id);
})();
