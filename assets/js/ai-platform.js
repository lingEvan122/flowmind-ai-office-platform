/* =========================================================
   AI platform page
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;
  var data = window.FMData;

  var models = data.MODELS.slice();
  var prompts = data.PROMPTS.slice();
  var tools = data.AGENT_TOOLS.slice().map(function (t) {
    return Object.assign({ enabled: true }, t);
  });
  var connectors = data.MCP_CONNECTORS.slice();
  var pipeline = data.RAG_PIPELINE;
  var totalToolCount = 42;

  var promptExamples = {
    "hr-copilot": "你是晨宇科技集团的人力资源问答助手。\n请基于企业知识库的检索结果回答员工问题，并遵循以下要求：\n1. 优先引用制度原文，标注文档名称与页码；\n2. 涉及金额、期限、比例等关键信息时必须给出出处；\n3. 检索结果不足时明确说明，不要编造；\n4. 回答使用简体中文，结构清晰，必要时使用列表。",
    "report-writer": "你是企业报告撰写助手。\n根据提供的业务数据与知识库内容，生成结构化的周报 / 月报：\n1. 先给出 3 条核心结论；\n2. 用表格呈现关键指标及环比变化；\n3. 分析变化原因，并给出可执行建议；\n4. 数据口径不明确时标注「待人工确认」。",
    "contract-review": "你是企业法务合同审查助手。\n请逐条审查合同文本，识别付款、续约、违约责任、数据合规等风险：\n1. 输出条款编号、风险等级（高 / 中 / 低）、问题描述与修改建议；\n2. 高风险条款单独列出并说明依据；\n3. 不替代律师出具正式法律意见。",
    "meeting-minutes": "你是会议纪要整理助手。\n将会议录音转写整理为结构化纪要：\n1. 会议主题、时间、参会人；\n2. 讨论要点与结论；\n3. 待办事项（责任人 / 截止时间）；\n4. 存在分歧的事项单独标注。"
  };

  var els = {
    modelGrid: document.getElementById("modelGrid"),
    promptRows: document.getElementById("promptRows"),
    toolRows: document.getElementById("toolRows"),
    mcpGrid: document.getElementById("mcpGrid"),
    ragFlow: document.getElementById("ragFlow"),
    onlineModels: document.getElementById("onlineModels"),
    mcpCount: document.getElementById("mcpCount"),
    toolCount: document.getElementById("toolCount"),
    tabs: document.getElementById("platformTabs")
  };

  /* ---------------- Models ---------------- */

  function renderModels() {
    els.modelGrid.innerHTML = models.map(function (m, i) {
      var enabled = m.status === "启用";
      return (
        '<article class="model-card' + (enabled ? "" : " is-off") + '">' +
        '<div class="model-head">' +
        '<span class="model-icon">' + icon("cpu", 19) + "</span>" +
        '<div style="min-width:0"><div class="model-title">' + m.name +
        '<span class="badge ' + (enabled ? "badge-success" : "badge-neutral") + '">' + m.status + "</span></div>" +
        '<div class="model-sub">' + m.provider + " · " + m.type + "</div></div>" +
        '<div class="model-switch"><span>' + (enabled ? "已启用" : "已停用") + "</span>" +
        '<label class="switch"><input type="checkbox" data-model="' + i + '"' + (enabled ? " checked" : "") + ' aria-label="启用模型"><span class="track"></span></label></div>' +
        "</div>" +
        '<div class="model-metrics">' +
        '<div class="model-metric"><span>平均延迟</span><b>' + m.latency + "</b></div>" +
        '<div class="model-metric"><span>单价</span><b>' + m.cost + "</b></div>" +
        '<div class="model-metric"><span>QPS 上限</span><b>' + m.qps + "</b></div>" +
        "</div>" +
        '<div class="model-share"><div class="model-share-head"><span>当前流量占比</span><b>' + m.share + "%</b></div>" +
        '<div class="progress"><div class="progress-bar' + (enabled ? "" : " is-warning") + '" style="width:' + m.share + '%"></div></div></div>' +
        "</article>"
      );
    }).join("");

    var online = models.filter(function (m) { return m.status === "启用"; }).length;
    els.onlineModels.innerHTML = online + "<small>个</small>";
  }

  els.modelGrid.addEventListener("change", function (e) {
    var cb = e.target.closest("[data-model]");
    if (!cb) return;
    var m = models[Number(cb.getAttribute("data-model"))];
    if (!m) return;
    var prevStatus = m.status;
    var prevQps = m.qps;
    if (cb.checked) {
      m.status = "启用";
      if (m.qps === "0") m.qps = "16";
    } else {
      m.status = "停用";
    }
    renderModels();

    function toast() {
      ui.toast(m.status === "启用" ? "模型已启用" : "模型已停用", {
        type: m.status === "启用" ? "success" : "info",
        desc: m.name
      });
    }

    if (window.FMAPI && window.FMAPI.live) {
      window.FMAPI.request("/platform/models/" + encodeURIComponent(m.name) + "/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: m.status })
      }).then(toast).catch(function (err) {
        m.status = prevStatus;
        m.qps = prevQps;
        renderModels();
        ui.toast("状态同步失败", { type: "error", desc: (err && err.message) || "请稍后重试" });
      });
      return;
    }
    toast();
  });

  /* ---------------- Prompts ---------------- */

  function promptStatusBadge(status) {
    var cls = status === "已发布" ? "success" : status === "灰度中" ? "warning" : "neutral";
    return '<span class="badge badge-' + cls + '">' + status + "</span>";
  }

  function renderPrompts() {
    els.promptRows.innerHTML = prompts.map(function (p, i) {
      return (
        "<tr>" +
        '<td><span class="prompt-name">' + p.name + "</span></td>" +
        "<td>" + p.desc + "</td>" +
        '<td><span class="prompt-version">' + p.version + "</span></td>" +
        "<td>" + promptStatusBadge(p.status) + "</td>" +
        "<td>" + p.owner + "</td>" +
        "<td>" + p.updated + "</td>" +
        '<td><div class="cell-actions"><button class="btn btn-ghost btn-sm" type="button" data-edit-prompt="' + i + '">编辑</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-publish-prompt="' + i + '">发布</button></div></td>' +
        "</tr>"
      );
    }).join("");
  }

  function bumpVersion(version) {
    var m = /^v(\d+)\.(\d+)\.(\d+)$/.exec(version || "");
    if (!m) return "v1.0.1";
    return "v" + m[1] + "." + m[2] + "." + (Number(m[3]) + 1);
  }

  function openPrompt(index) {
    var p = prompts[index];
    if (!p) return;
    var example = promptExamples[p.name] || p.content || "你是一名企业 AI 助手，请基于检索结果准确回答用户问题。";

    ui.modal({
      title: "编辑 Prompt",
      desc: p.name + " · " + p.version + " · " + p.owner,
      size: "lg",
      body:
        '<div class="field"><label class="field-label">提示词内容</label>' +
        '<textarea class="textarea prompt-editor" id="promptText">' + ui.esc(example) + "</textarea></div>" +
        '<div class="field-hint mt-2">保存后版本号自动 +0.0.1，发布操作需二次确认。</div>',
      footer:
        '<button class="btn btn-secondary" type="button" data-cancel>取消</button>' +
        '<button class="btn btn-primary" type="button" data-save>保存新版本</button>',
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelector("[data-save]").addEventListener("click", function () {
          var oldVersion = p.version;
          var nextVersion = bumpVersion(p.version);
          var content = el.querySelector("#promptText").value;

          function done() {
            p.version = nextVersion;
            p.updated = "刚刚";
            promptExamples[p.name] = content;
            renderPrompts();
            close();
            ui.toast("Prompt 已保存", { type: "success", desc: oldVersion + " → " + p.version });
          }

          if (window.FMAPI && window.FMAPI.live) {
            window.FMAPI.request("/platform/prompts/" + encodeURIComponent(p.name), {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ content: content, version: nextVersion })
            }).then(done).catch(function (err) {
              ui.toast("保存失败", { type: "error", desc: err.message || "请稍后重试" });
            });
            return;
          }
          done();
        });
      }
    });
  }

  function openPublishVersion() {
    var options = prompts.map(function (p) {
      return '<option value="' + p.name + '">' + p.name + " · " + p.version + " · " + p.status + "</option>";
    }).join("");

    ui.modal({
      title: "发布新版本",
      desc: "选择提示词、修改内容并发布到生产环境，版本号自动递增",
      size: "lg",
      body:
        '<div class="field"><label class="field-label">提示词</label><select class="select" id="pubName">' + options + "</select></div>" +
        '<div class="field mt-3"><label class="field-label">提示词内容</label>' +
        '<textarea class="textarea prompt-editor" id="pubContent"></textarea></div>' +
        '<div class="field-hint mt-2">保存后版本号自动 +0.0.1，状态置为「已发布」，立即影响线上对话。</div>',
      footer:
        '<button class="btn btn-secondary" type="button" data-cancel>取消</button>' +
        '<button class="btn btn-primary" type="button" data-publish-ok>保存并发布</button>',
      onMount: function (el, close) {
        var nameEl = el.querySelector("#pubName");
        var contentEl = el.querySelector("#pubContent");

        function fill() {
          var p = prompts.filter(function (x) { return x.name === nameEl.value; })[0];
          contentEl.value = (p && (promptExamples[p.name] || p.content)) || "";
        }
        nameEl.addEventListener("change", fill);
        fill();

        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelector("[data-publish-ok]").addEventListener("click", function () {
          var p = prompts.filter(function (x) { return x.name === nameEl.value; })[0];
          if (!p) return;
          var content = contentEl.value;
          if (!content.trim()) {
            ui.toast("提示词内容不能为空", { type: "info" });
            return;
          }
          var oldVersion = p.version;
          var nextVersion = bumpVersion(p.version);

          function done() {
            p.version = nextVersion;
            p.status = "已发布";
            p.updated = "刚刚";
            promptExamples[p.name] = content;
            renderPrompts();
            close();
            ui.toast("已发布新版本", { type: "success", desc: p.name + " " + oldVersion + " → " + nextVersion });
          }

          if (window.FMAPI && window.FMAPI.live) {
            window.FMAPI.request("/platform/prompts/" + encodeURIComponent(p.name), {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ content: content, version: nextVersion, status: "已发布" })
            }).then(done).catch(function (err) {
              ui.toast("发布失败", { type: "error", desc: err.message || "请稍后重试" });
            });
            return;
          }
          done();
        });
      }
    });
  }

  els.promptRows.addEventListener("click", function (e) {
    var edit = e.target.closest("[data-edit-prompt]");
    if (edit) {
      openPrompt(Number(edit.getAttribute("data-edit-prompt")));
      return;
    }
    var pub = e.target.closest("[data-publish-prompt]");
    if (pub) {
      var p = prompts[Number(pub.getAttribute("data-publish-prompt"))];
      if (!p) return;
      ui.confirm({
        title: "发布 Prompt",
        message: "确认将 " + p.name + " " + p.version + " 发布到生产环境吗？发布后将影响线上对话效果。",
        okText: "确认发布"
      }).then(function (ok) {
        if (!ok) return;
        function done() {
          p.status = "已发布";
          p.updated = "刚刚";
          renderPrompts();
          ui.toast("Prompt 已发布", { type: "success", desc: p.name + " " + p.version });
        }
        if (window.FMAPI && window.FMAPI.live) {
          window.FMAPI.request("/platform/prompts/" + encodeURIComponent(p.name), {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "已发布" })
          }).then(done).catch(function (err) {
            ui.toast("发布失败", { type: "error", desc: err.message || "请稍后重试" });
          });
          return;
        }
        done();
      });
    }
  });

  /* ---------------- Agent tools ---------------- */

  function renderTools() {
    els.toolRows.innerHTML = tools.map(function (t, i) {
      return (
        '<tr data-tool-row="' + i + '">' +
        '<td><span class="tool-name">' + t.name + "</span></td>" +
        "<td>" + t.desc + "</td>" +
        "<td>" + t.calls + "</td>" +
        '<td><div class="success-cell"><div class="progress"><div class="progress-bar is-success" style="width:' + t.success + '%"></div></div><span>' + t.success.toFixed(1) + "%</span></div></td>" +
        '<td style="text-align:right"><label class="switch" data-stop-row="1"><input type="checkbox" data-tool="' + i + '"' + (t.enabled ? " checked" : "") + ' aria-label="启用工具"><span class="track"></span></label></td>' +
        "</tr>"
      );
    }).join("");
    els.toolCount.innerHTML = totalToolCount + "<small>个</small>";
  }

  els.toolRows.addEventListener("change", function (e) {
    var cb = e.target.closest("[data-tool]");
    if (!cb) return;
    var t = tools[Number(cb.getAttribute("data-tool"))];
    t.enabled = cb.checked;
    if (window.FMAPI && window.FMAPI.live) {
      window.FMAPI.request("/platform/tools/" + encodeURIComponent(t.name) + "/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: t.enabled })
      }).catch(function (err) {
        ui.toast("更新失败", { type: "error", desc: err.message || "请稍后重试" });
      });
    }
    ui.toast(t.enabled ? "工具已启用" : "工具已停用", {
      type: t.enabled ? "success" : "info",
      desc: t.name
    });
  });

  els.toolRows.addEventListener("click", function (e) {
    if (e.target.closest("[data-stop-row]")) return;
    var row = e.target.closest("[data-tool-row]");
    if (!row) return;
    openTool(tools[Number(row.getAttribute("data-tool-row"))]);
  });

  function openTool(t) {
    var schema = {
      name: t.name,
      description: t.desc,
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "自然语言查询或业务关键词" },
          user_id: { type: "string", description: "发起调用的用户 ID" },
          top_k: { type: "integer", default: 5, minimum: 1, maximum: 20 }
        },
        required: ["query", "user_id"]
      }
    };

    var logRows = [
      { time: "10:28:42", status: "成功", ms: 186 },
      { time: "10:24:10", status: "成功", ms: 214 },
      { time: "10:19:55", status: "成功", ms: 172 },
      { time: "10:11:08", status: "失败", ms: 3020 }
    ].map(function (l) {
      return '<div class="tool-log"><span class="mono">' + l.time + "</span>" +
        '<span class="mono">' + l.ms + " ms</span>" +
        (l.status === "成功" ? '<span class="badge badge-success">成功</span>' : '<span class="badge badge-danger">失败</span>') +
        "</div>";
    }).join("");

    ui.drawer({
      title: t.name,
      desc: t.desc,
      body:
        '<div class="flex items-center gap-2 mb-4"><span class="badge badge-brand mono">Agent Tool</span>' +
        '<span class="badge badge-success">成功率 ' + t.success.toFixed(1) + "%</span>" +
        '<span class="badge badge-neutral">调用 ' + t.calls + " 次</span></div>" +
        '<div class="audit-section-title">JSON Schema 入参示例</div>' +
        '<pre class="code-block">' + ui.esc(JSON.stringify(schema, null, 2)) + "</pre>" +
        '<div class="audit-section-title">最近调用日志</div>' +
        '<div class="tool-log-list">' + logRows + "</div>" +
        '<div class="flex gap-2 mt-4"><button class="btn btn-secondary btn-sm" type="button" data-copy-tool>' + icon("copy", 14) + " 复制工具名</button></div>",
      onMount: function (el) {
        el.querySelector("[data-copy-tool]").addEventListener("click", function () {
          ui.copy(t.name);
        });
      }
    });
  }

  function openNewTool() {
    var defaultSchema =
      '{\n  "type": "object",\n  "properties": {\n    "query": { "type": "string", "description": "查询内容" }\n  },\n  "required": ["query"]\n}';

    ui.modal({
      title: "新建 Agent 工具",
      desc: "工具将注册到 Agent 编排层，供 AI 助手调用",
      size: "lg",
      body:
        '<div class="eval-form-grid">' +
        '<div class="field"><label class="field-label">工具名 <span class="req">*</span></label><input class="input mono" id="toolName" placeholder="例如：hr.get_attendance"></div>' +
        '<div class="field"><label class="field-label">权限范围</label><select class="select" id="toolScope"><option>只读查询</option><option>业务写入</option><option>管理操作</option></select></div>' +
        '<div class="field field-full"><label class="field-label">描述</label><input class="input" id="toolDesc" placeholder="一句话说明工具能力"></div>' +
        '<div class="field field-full"><label class="field-label">入参 JSON Schema</label><textarea class="textarea mono" id="toolSchema" style="min-height:150px">' + ui.esc(defaultSchema) + "</textarea></div>" +
        "</div>",
      footer:
        '<button class="btn btn-secondary" type="button" data-cancel>取消</button>' +
        '<button class="btn btn-primary" type="button" data-create>创建工具</button>',
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelector("[data-create]").addEventListener("click", function () {
          var name = el.querySelector("#toolName").value.trim();
          if (!name) {
            ui.toast("请填写工具名", { type: "info" });
            return;
          }
          if (!/^[a-z][a-z0-9_.]*$/i.test(name)) {
            ui.toast("工具名仅支持字母、数字、下划线与点", { type: "error" });
            return;
          }
          var schema;
          try {
            schema = JSON.parse(el.querySelector("#toolSchema").value);
          } catch (err) {
            ui.toast("入参 JSON 格式有误", { type: "error" });
            return;
          }
          var desc = el.querySelector("#toolDesc").value.trim() || "自定义 Agent 工具";

          function done() {
            tools.unshift({ name: name, desc: desc, calls: 0, success: 100, enabled: true });
            totalToolCount += 1;
            renderTools();
            close();
            ui.toast("Agent 工具已创建", { type: "success", desc: name });
          }

          if (window.FMAPI && window.FMAPI.live) {
            window.FMAPI.request("/platform/tools", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: name, desc: desc, params_schema: schema })
            }).then(done).catch(function (err) {
              ui.toast("创建失败", { type: "error", desc: (err && err.message) || "请稍后重试" });
            });
            return;
          }
          done();
        });
      }
    });
  }

  /* ---------------- MCP ---------------- */

  function renderMcp() {
    els.mcpGrid.innerHTML = connectors.map(function (c, i) {
      var connected = c.status === "已连接";
      return (
        '<article class="mcp-card' + (connected ? " is-connected" : "") + '">' +
        '<div class="mcp-head"><span class="mcp-icon">' + icon(c.icon, 17) + "</span>" +
        '<div style="flex:1;min-width:0"><div class="mcp-name">' + c.name + "</div>" +
        '<div class="mcp-desc">' + c.desc + "</div></div>" +
        '<span class="badge ' + (connected ? "badge-success" : "badge-neutral") + '">' + c.status + "</span></div>" +
        '<div class="mcp-meta"><div><span>延迟</span><b>' + c.latency + "</b></div>" +
        "<div><span>工具数</span><b>" + c.tools + "</b></div></div>" +
        '<div class="mcp-actions">' +
        (connected
          ? '<button class="btn btn-secondary btn-sm" type="button" data-test-mcp="' + i + '">测试连接</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-disconnect-mcp="' + i + '">断开</button>'
          : '<button class="btn btn-primary btn-sm" type="button" data-connect-mcp="' + i + '">' + icon("plug", 13) + " 连接</button>") +
        "</div></article>"
      );
    }).join("");

    var connectedCount = connectors.filter(function (c) { return c.status === "已连接"; }).length;
    els.mcpCount.innerHTML = connectedCount + "<small>/" + connectors.length + "</small>";
  }

  els.mcpGrid.addEventListener("click", function (e) {
    var test = e.target.closest("[data-test-mcp]");
    if (test) {
      var c = connectors[Number(test.getAttribute("data-test-mcp"))];
      test.disabled = true;
      test.innerHTML = '<span class="spinner" style="width:13px;height:13px"></span> 测试中';

      function finish(latency, tools, real) {
        c.status = "已连接";
        c.latency = latency;
        c.tools = tools;
        renderMcp();
        ui.toast("连接正常", {
          type: "success",
          desc: c.name + " · 延迟 " + latency + (real ? " · 发现 " + tools + " 个真实工具" : "")
        });
      }

      if (window.FMAPI && window.FMAPI.live) {
        window.FMAPI.request("/platform/mcp/" + encodeURIComponent(c.name) + "/test", { method: "POST" })
          .then(function (res) {
            if (res && res.ok === false) {
              throw new Error(res.error || "MCP Server 未响应");
            }
            finish(res.latency, res.tools, res.real);
          })
          .catch(function (err) {
            test.disabled = false;
            test.innerHTML = "测试连接";
            ui.toast("连接失败", { type: "error", desc: (err && err.message) || "MCP Server 未响应" });
          });
        return;
      }

      setTimeout(function () {
        test.disabled = false;
        test.innerHTML = "测试连接";
        ui.toast("连接正常", { type: "success", desc: c.name + " · 延迟 " + c.latency });
      }, 800);
      return;
    }
    var dis = e.target.closest("[data-disconnect-mcp]");
    if (dis) {
      var d = connectors[Number(dis.getAttribute("data-disconnect-mcp"))];
      d.status = "未连接";
      d.latency = "—";
      d.tools = 0;
      d.tone = "neutral";
      renderMcp();
      if (window.FMAPI && window.FMAPI.live) {
        window.FMAPI.request("/platform/mcp/" + encodeURIComponent(d.name) + "/status", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "未连接" })
        }).catch(function () {});
      }
      ui.toast("已断开连接", { type: "info", desc: d.name });
      return;
    }
    var con = e.target.closest("[data-connect-mcp]");
    if (con) {
      var n = connectors[Number(con.getAttribute("data-connect-mcp"))];
      con.disabled = true;
      con.innerHTML = '<span class="spinner" style="width:13px;height:13px"></span> 连接中';

      function connected(latency, tools, real) {
        n.status = "已连接";
        n.latency = latency;
        n.tools = tools;
        n.tone = "success";
        renderMcp();
        ui.toast("连接成功", {
          type: "success",
          desc: n.name + " · 延迟 " + latency + " · 发现 " + tools + " 个工具" + (real ? "（真实探测）" : "")
        });
      }

      if (window.FMAPI && window.FMAPI.live) {
        window.FMAPI.request("/platform/mcp/" + encodeURIComponent(n.name) + "/test", { method: "POST" })
          .then(function (res) {
            if (res && res.ok === false) {
              throw new Error(res.error || "MCP Server 未响应");
            }
            connected(res.latency, res.tools, res.real);
          })
          .catch(function (err) {
            con.disabled = false;
            con.innerHTML = icon("plug", 13) + " 连接";
            ui.toast("连接失败", { type: "error", desc: (err && err.message) || "MCP Server 未响应" });
          });
        return;
      }
      setTimeout(function () { connected("96 ms", 10, false); }, 700);
    }
  });

  /* ---------------- RAG ---------------- */

  function renderRag() {
    els.ragFlow.innerHTML = pipeline.map(function (s, i) {
      return (
        '<div class="rag-step">' +
        '<span class="rag-step-index">' + (i + 1) + "</span>" +
        '<div class="rag-step-name">' + s.name + "</div>" +
        '<div class="rag-step-tech">' + s.tech + "</div>" +
        '<div class="rag-step-value">' + s.value + "</div>" +
        '<div class="rag-step-state"><span class="dot dot-success dot-pulse"></span>' + s.state + "</div>" +
        "</div>" +
        (i < pipeline.length - 1 ? '<span class="rag-arrow">' + icon("chevron-right", 14) + "</span>" : "")
      );
    }).join("");
  }

  document.getElementById("rebuildIndex").addEventListener("click", function () {
    var btn = this;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner" style="width:13px;height:13px"></span> 重建中';
    ui.toast("已开始重建索引", { type: "info", desc: "正在重算切片向量并校验文档" });

    function done(res) {
      btn.disabled = false;
      btn.innerHTML = icon("refresh", 14) + " 重建索引";
      var note;
      if (res && res.seconds !== undefined) {
        note = res.chunks + " chunks · " + res.docs + " 份文档 · 耗时 " + res.seconds + " 秒";
        if (!res.embedding_enabled) note += " · 向量服务未启用，仅校验索引";
      } else {
        note = "128,640 chunks 已更新 · 耗时 3.2 秒";
      }
      ui.toast("索引重建完成", { type: "success", desc: note });
    }

    if (window.FMAPI && window.FMAPI.live) {
      window.FMAPI.request("/platform/rag/rebuild", { method: "POST" })
        .then(done)
        .catch(function (err) {
          btn.disabled = false;
          btn.innerHTML = icon("refresh", 14) + " 重建索引";
          ui.toast("重建失败", { type: "error", desc: (err && err.message) || "请稍后重试" });
        });
      return;
    }
    setTimeout(function () { done(null); }, 1800);
  });

  /* ---------------- Tabs ---------------- */

  function activate(panel) {
    els.tabs.querySelectorAll(".tab").forEach(function (t) {
      t.classList.toggle("is-active", t.getAttribute("data-panel") === panel);
    });
    document.querySelectorAll("[data-tab-panel]").forEach(function (p) {
      p.classList.toggle("is-active", p.getAttribute("data-tab-panel") === panel);
    });
  }

  els.tabs.addEventListener("click", function (e) {
    var tab = e.target.closest("[data-panel]");
    if (tab) activate(tab.getAttribute("data-panel"));
  });

  /* ---------------- Header actions ---------------- */

  document.getElementById("testConnBtn").addEventListener("click", function () {
    var btn = this;
    btn.disabled = true;

    if (window.FMAPI && window.FMAPI.live) {
      window.FMAPI.request("/platform/summary").then(function (res) {
        btn.disabled = false;
        var online = (res.models || []).filter(function (m) { return m.status === "启用"; }).length;
        var mcpOk = (res.mcp || []).filter(function (c) { return c.status === "已连接"; }).length;
        var toolsOn = (res.tools || []).filter(function (t) { return t.enabled; }).length;
        ui.toast("模型网关连接正常", {
          type: "success",
          desc: online + " 个模型在线 · " + mcpOk + " 个 MCP 已连接 · " + toolsOn + " 个工具启用"
        });
      }).catch(function (err) {
        btn.disabled = false;
        ui.toast("网关连接失败", { type: "error", desc: (err && err.message) || "服务未响应" });
      });
      return;
    }

    btn.disabled = false;
    var online = models.filter(function (m) { return m.status === "启用"; }).length;
    ui.toast("模型网关连接正常", { type: "success", desc: online + " 个模型可用 · 平均延迟 96 ms" });
  });

  document.getElementById("newToolBtn").addEventListener("click", openNewTool);
  var publishVersionBtn = document.getElementById("publishVersionBtn");
  if (publishVersionBtn) publishVersionBtn.addEventListener("click", openPublishVersion);

  var publishTop = document.getElementById("publishVersionTop");
  if (publishTop) {
    publishTop.addEventListener("click", function () {
      var tab = document.querySelector("#platformTabs [data-panel='prompts']");
      if (tab) tab.click();
      setTimeout(function () { if (publishVersionBtn) publishVersionBtn.click(); }, 60);
    });
  }

  /* ---------------- Init ---------------- */

  renderModels();
  renderPrompts();
  renderTools();
  renderMcp();
  renderRag();
})();
