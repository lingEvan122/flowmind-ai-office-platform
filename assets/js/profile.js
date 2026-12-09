/* =========================================================
   Personal settings — profile / AI / notify / appearance / security
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;
  var data = window.FMData;
  var session = window.FMAuth.getSession();
  if (!session) return;
  var user = session.user;
  var live = !!(window.FMAPI && window.FMAPI.live);

  var state = {
    models: [],
    selectedModel: "auto",
    answerStyle: "concise",
    defaultKb: "",
    prefs: {
      notify_email: true,
      notify_inapp: true,
      notify_ai_task: true,
      language: "zh-CN",
      timezone: "Asia/Shanghai",
      date_format: "24h"
    },
    summary: null,
    dirty: false,
    currentTab: "basic"
  };

  var els = {
    name: document.getElementById("profileName"),
    role: document.getElementById("profileRole"),
    avatar: document.getElementById("profileAvatar"),
    account: document.getElementById("profileAccount"),
    email: document.getElementById("profileEmail"),
    dept: document.getElementById("profileDept"),
    roleText: document.getElementById("profileRoleText"),
    model: document.getElementById("profileModel"),
    lastLogin: document.getElementById("profileLastLogin"),
    saved: document.getElementById("savedState"),
    statSessions: document.getElementById("statSessions"),
    statTodos: document.getElementById("statTodos"),
    statKb: document.getElementById("statKb"),
    modelList: document.getElementById("modelList"),
    answerStyle: document.getElementById("answerStyle"),
    defaultKb: document.getElementById("defaultKb"),
    themeGrid: document.getElementById("themeGrid"),
    modeSeg: document.getElementById("modeSeg"),
    accentRow: document.getElementById("accentRow"),
    language: document.getElementById("language"),
    timezone: document.getElementById("timezone"),
    dateFormat: document.getElementById("dateFormat"),
    mfaBadge: document.getElementById("mfaBadge"),
    deleteBtn: document.getElementById("deleteAccount"),
    deleteHint: document.getElementById("deleteHint")
  };

  var MODEL_ICON = { auto: "sparkles", deepseek: "cpu", qwen: "server" };
  var FALLBACK_MODELS = [
    { id: "auto", name: "自动选择", desc: "DeepSeek 优先，异常时自动切本地 Qwen", latency: "约 3–10s", badge: "推荐", enabled: true },
    { id: "deepseek", name: "DeepSeek-Flash", desc: "质量优先，适合分析、报告与复杂问答", latency: "约 3.5s", badge: "质量优先", enabled: true },
    { id: "qwen", name: "本地 Qwen2.5-7B", desc: "数据不出内网，断网可用", latency: "约 10s", badge: "本地", enabled: true }
  ];

  /* ---------------- 通用 ---------------- */

  function modelName(id) {
    var m = state.models.filter(function (x) { return x.id === id; })[0];
    return m ? m.name : "自动选择";
  }

  function lt(text) {
    return window.FMI18N ? window.FMI18N.t(text) : text;
  }

  function setDirty(value) {
    state.dirty = !!value;
    if (!els.saved) return;
    els.saved.textContent = value ? "未保存" : "已同步";
    els.saved.className = "badge " + (value ? "badge-warning" : "badge-success");
  }

  function fmtDate(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    var locale = (window.FMI18N && window.FMI18N.getLang() === "en-US") ? "en-US" : "zh-CN";
    try {
      return new Intl.DateTimeFormat(locale, {
        timeZone: state.prefs.timezone || "Asia/Shanghai",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: state.prefs.date_format === "12h"
      }).format(d);
    } catch (e) {
      return d.toLocaleString();
    }
  }

  function persistUser(patch) {
    Object.assign(user, patch);
    user.initials = (user.name || "?").slice(0, 1);
    try {
      var s = JSON.parse(localStorage.getItem("flowmind_session") || "{}");
      s.user = Object.assign({}, s.user, patch, { initials: user.initials });
      localStorage.setItem("flowmind_session", JSON.stringify(s));
      var u = JSON.parse(localStorage.getItem("flowmind_user") || "{}");
      localStorage.setItem("flowmind_user", JSON.stringify(Object.assign({}, u, patch, { initials: user.initials })));
    } catch (e) {}
  }

  function syncTopbar() {
    var chip = document.querySelector(".topbar .user-chip");
    if (!chip) return;
    var av = chip.querySelector(".avatar");
    if (av) {
      if (user.avatar) av.innerHTML = '<img src="' + user.avatar + '" alt="" />';
      else av.textContent = user.initials;
    }
    var nameEl = chip.querySelector(".user-name");
    if (nameEl) nameEl.textContent = user.name;
    var roleEl = chip.querySelector(".user-role");
    if (roleEl) roleEl.textContent = lt(user.dept) + " · " + lt(user.roleLabel || user.role);
  }

  /* ---------------- 档案 ---------------- */

  function renderAvatar() {
    if (user.avatar) els.avatar.innerHTML = '<img src="' + user.avatar + '" alt="" />';
    else els.avatar.textContent = user.initials || (user.name || "?").slice(0, 1);
  }

  var ROLE_CN = { employee: "员工", manager: "部门主管", admin: "系统管理员", executive: "高管" };
  var deptCatalog = [];
  var DEPT_FALLBACK = [
    { name: "人力资源部", positions: ["人力资源部主管", "招聘专员"] },
    { name: "财务部", positions: ["财务主管", "财务专员", "会计"] },
    { name: "采购部", positions: ["采购经理", "采购专员"] },
    { name: "行政部", positions: ["行政专员"] },
    { name: "法务部", positions: ["法务主管"] },
    { name: "信息技术部", positions: ["平台管理员", "运维工程师"] },
    { name: "研发中心", positions: ["高级工程师", "研发工程师"] },
    { name: "运营管理部", positions: ["运营专员"] },
    { name: "销售部", positions: ["销售代表"] }
  ];

  function fillTitleOptions() {
    var dsel = document.getElementById("basicDept");
    var tsel = document.getElementById("basicTitle");
    if (!dsel || !tsel) return;
    var item = deptCatalog.filter(function (d) { return d.name === dsel.value; })[0];
    var keepOwn = dsel.value === user.dept && !!user.title;
    var titles = item ? item.positions.slice() : [];
    // 仅在本部门时保留当前岗位，切换部门后只展示目标部门岗位，避免跨部门错配
    if (keepOwn && titles.indexOf(user.title) === -1) titles.push(user.title);
    if (!titles.length) titles = [user.title || "员工"];
    tsel.innerHTML = titles.map(function (t) {
      return '<option value="' + ui.esc(t) + '">' + ui.esc(t) + "</option>";
    }).join("");
    if (keepOwn && titles.indexOf(user.title) > -1) tsel.value = user.title;
  }

  function fillDeptOptions(items) {
    var list = items && items.length ? items : DEPT_FALLBACK;
    var fb = {};
    DEPT_FALLBACK.forEach(function (d) { fb[d.name] = d.positions; });
    deptCatalog = list.map(function (d) {
      var positions = (d.positions || []).slice();
      (fb[d.name] || []).forEach(function (p) {
        if (positions.indexOf(p) === -1) positions.push(p);
      });
      return { name: d.name, positions: positions };
    });
    if (user.dept && !deptCatalog.some(function (d) { return d.name === user.dept; })) {
      deptCatalog.push({ name: user.dept, positions: user.title ? [user.title] : [] });
    }
    var sel = document.getElementById("basicDept");
    if (!sel) return;
    sel.innerHTML = deptCatalog.map(function (d) {
      return '<option value="' + ui.esc(d.name) + '">' + ui.esc(d.name) + "</option>";
    }).join("");
    if (user.dept && deptCatalog.some(function (d) { return d.name === user.dept; })) sel.value = user.dept;
    fillTitleOptions();
  }

  function loadDepartments() {
    if (!window.FMAPI || !window.FMAPI.live) {
      fillDeptOptions(DEPT_FALLBACK);
      return;
    }
    window.FMAPI.request("/profile/departments")
      .then(function (res) { fillDeptOptions((res && res.items) || DEPT_FALLBACK); })
      .catch(function () { fillDeptOptions(DEPT_FALLBACK); });
  }

  function renderProfile() {
    els.name.textContent = user.name;
    els.role.textContent = lt(user.dept) + " · " + lt(user.title);
    renderAvatar();
    els.avatar.setAttribute("data-tone", user.tone || 1);
    els.account.textContent = user.account;
    els.email.textContent = user.email || user.account + "@chenyu-tech.com";
    els.dept.textContent = lt(user.dept);
    els.roleText.textContent = lt(user.roleLabel || ROLE_CN[user.role] || user.role);
    els.model.textContent = lt(modelName(state.selectedModel));
    if (els.lastLogin) els.lastLogin.textContent = state.summary ? fmtDate(state.summary.last_login_at) : "—";

    document.getElementById("basicName").value = user.name;
    document.getElementById("basicEmail").value = user.email || "";
    document.getElementById("basicTitle").value = user.title || "";
    document.getElementById("basicDept").value = user.dept || "";
    fillTitleOptions();
  }

  function renderSummary() {
    var s = state.summary;
    els.statSessions.textContent = s ? s.ai_sessions_week : "—";
    els.statTodos.textContent = s ? s.pending_tasks : "—";
    els.statKb.textContent = s ? s.kb_count : "—";
    if (els.lastLogin) els.lastLogin.textContent = s ? fmtDate(s.last_login_at) : "—";
    renderDeletion();
  }

  function loadSummary() {
    if (!live) {
      renderSummary();
      return;
    }
    window.FMAPI.request("/profile/summary")
      .then(function (res) {
        state.summary = res;
        renderSummary();
      })
      .catch(function () {});
  }

  /* ---------------- 模型 ---------------- */

  function renderModels() {
    els.modelList.innerHTML = state.models.map(function (m) {
      var disabled = m.enabled === false;
      return (
        '<button class="model-card' + (state.selectedModel === m.id ? " is-active" : "") + (disabled ? " is-disabled" : "") + '" type="button" data-model="' + m.id + '"' + (disabled ? " disabled" : "") + ">" +
        '<div class="model-card-top"><span class="model-icon">' + icon(MODEL_ICON[m.id] || "cpu", 15) + "</span>" +
        '<span class="badge ' + (m.badge === "推荐" ? "badge-brand" : m.badge === "本地" ? "badge-neutral" : "badge-info") + '">' + (disabled ? "未配置" : m.badge || "") + "</span></div>" +
        '<div class="model-name">' + m.name + "</div>" +
        '<div class="model-desc">' + m.desc + "</div>" +
        '<div class="model-meta"><span>' + m.latency + '</span><span class="model-radio"></span></div></button>'
      );
    }).join("");

    els.modelList.querySelectorAll("[data-model]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.disabled) return;
        state.selectedModel = btn.getAttribute("data-model");
        els.model.textContent = lt(modelName(state.selectedModel));
        renderModels();
        setDirty(true);
      });
    });
    els.model.textContent = lt(modelName(state.selectedModel));
  }

  function loadModels() {
    if (live) {
      window.FMAPI.request("/models")
        .then(function (res) {
          state.models = res.items && res.items.length ? res.items : FALLBACK_MODELS;
          renderModels();
        })
        .catch(function () {
          state.models = FALLBACK_MODELS;
          renderModels();
        });
    } else {
      state.models = FALLBACK_MODELS;
      renderModels();
    }
  }

  /* ---------------- 偏好 ---------------- */

  function renderKbOptions() {
    var spaces = (data && data.KB_SPACES) || [];
    els.defaultKb.innerHTML = '<option value="">全部可用知识库</option>' + spaces.map(function (kb) {
      return '<option value="' + kb.id + '">' + kb.name + "</option>";
    }).join("");
    els.defaultKb.value = state.defaultKb;
  }

  function renderNotify() {
    document.getElementById("notifyEmail").checked = !!state.prefs.notify_email;
    document.getElementById("notifyInapp").checked = !!state.prefs.notify_inapp;
    document.getElementById("notifyAiTask").checked = !!state.prefs.notify_ai_task;
    els.language.value = state.prefs.language === "en-US" ? "en-US" : "zh-CN";
    els.timezone.value = state.prefs.timezone || "Asia/Shanghai";
    els.dateFormat.value = state.prefs.date_format || "24h";
  }

  function applyPrefs(p) {
    state.selectedModel = p.default_model || "auto";
    state.answerStyle = p.answer_style || "concise";
    state.defaultKb = p.default_kb_id ? String(p.default_kb_id) : "";
    state.prefs.notify_email = p.notify_email !== false;
    state.prefs.notify_inapp = p.notify_inapp !== false;
    state.prefs.notify_ai_task = p.notify_ai_task !== false;
    state.prefs.timezone = p.timezone || "Asia/Shanghai";
    state.prefs.date_format = p.date_format || "24h";
    state.prefs.language = p.language || "zh-CN";
  }

  function loadPreferences() {
    state.selectedModel = localStorage.getItem("flowmind_default_model") || "auto";
    state.answerStyle = localStorage.getItem("flowmind_answer_style") || "concise";
    state.defaultKb = localStorage.getItem("flowmind_default_kb") || "";

    function paint() {
      els.answerStyle.value = state.answerStyle;
      renderKbOptions();
      renderNotify();
      renderModels();
      renderProfile();
    }

    if (!live) {
      paint();
      return;
    }
    window.FMAPI.request("/preferences")
      .then(function (p) {
        applyPrefs(p);
        paint();
        if (els.mfaBadge && p.features && p.features.sms_mfa_enabled && user.role === "admin") {
          els.mfaBadge.textContent = "已启用";
          els.mfaBadge.className = "badge badge-success";
        }
      })
      .catch(paint);
  }

  function savePreferences() {
    state.answerStyle = els.answerStyle.value;
    state.defaultKb = els.defaultKb.value;
    localStorage.setItem("flowmind_default_model", state.selectedModel);
    localStorage.setItem("flowmind_answer_style", state.answerStyle);
    localStorage.setItem("flowmind_default_kb", state.defaultKb);

    function done() {
      setDirty(false);
      ui.toast("AI 偏好已保存", { type: "success", desc: "默认模型：" + modelName(state.selectedModel) });
    }

    if (!live) {
      done();
      return;
    }
    window.FMAPI.request("/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        default_model: state.selectedModel,
        answer_style: state.answerStyle,
        default_kb_id: state.defaultKb ? Number(state.defaultKb) : null
      })
    }).then(done).catch(function (err) {
      ui.toast("保存失败", { type: "error", desc: err.message || "请检查后端服务" });
    });
  }

  function saveNotify() {
    state.prefs.notify_email = document.getElementById("notifyEmail").checked;
    state.prefs.notify_inapp = document.getElementById("notifyInapp").checked;
    state.prefs.notify_ai_task = document.getElementById("notifyAiTask").checked;

    function done() {
      setDirty(false);
      ui.toast("通知偏好已保存", { type: "success" });
    }

    if (!live) {
      done();
      return;
    }
    window.FMAPI.request("/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        notify_email: state.prefs.notify_email,
        notify_inapp: state.prefs.notify_inapp,
        notify_ai_task: state.prefs.notify_ai_task
      })
    }).then(done).catch(function (err) {
      ui.toast("保存失败", { type: "error", desc: err.message || "请检查后端服务" });
    });
  }

  function saveRegion() {
    var previousLang = state.prefs.language || "zh-CN";
    state.prefs.timezone = els.timezone.value;
    state.prefs.date_format = els.dateFormat.value;
    state.prefs.language = els.language.value === "en-US" ? "en-US" : "zh-CN";

    function done() {
      setDirty(false);
      renderSummary();
      if (state.prefs.language !== previousLang && window.FMI18N) {
        window.FMI18N.setLang(state.prefs.language);
        return;
      }
      ui.toast("区域设置已保存", { type: "success", desc: "时区：" + state.prefs.timezone });
    }

    if (!live) {
      done();
      return;
    }
    window.FMAPI.request("/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timezone: state.prefs.timezone,
        date_format: state.prefs.date_format,
        language: state.prefs.language
      })
    }).then(done).catch(function (err) {
      ui.toast("保存失败", { type: "error", desc: err.message || "请检查后端服务" });
    });
  }

  /* ---------------- 外观 ---------------- */

  function renderAppearance() {
    var cur = window.FMTheme.current();
    els.themeGrid.innerHTML = window.FMTheme.THEMES.map(function (t) {
      return '<button class="profile-theme-card' + (cur.theme === t.id ? " is-active" : "") + '" type="button" data-theme="' + t.id + '">' +
        '<span class="profile-theme-swatch">' + t.colors.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join("") + "</span>" +
        "<b>" + t.name + "</b><span>" + t.desc + "</span></button>";
    }).join("");
    els.themeGrid.querySelectorAll("[data-theme]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        window.FMTheme.setTheme(btn.getAttribute("data-theme"));
        renderAppearance();
      });
    });

    els.modeSeg.querySelectorAll("[data-mode]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-mode") === cur.mode);
      btn.onclick = function () {
        window.FMTheme.setMode(btn.getAttribute("data-mode"));
        renderAppearance();
      };
    });

    els.accentRow.innerHTML = window.FMTheme.ACCENTS.map(function (a) {
      return '<button class="accent-dot' + (cur.accent === a.id ? " is-active" : "") + '" type="button" data-accent="' + a.id + '" title="' + a.name + '"><i style="background:' + a.color + '"></i></button>';
    }).join("");
    els.accentRow.querySelectorAll("[data-accent]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        window.FMTheme.setAccent(btn.getAttribute("data-accent"));
        renderAppearance();
      });
    });
  }

  /* ---------------- 资料保存 / 头像 ---------------- */

  function saveBasic() {
    var name = (document.getElementById("basicName").value || "").trim();
    var email = (document.getElementById("basicEmail").value || "").trim();
    var title = (document.getElementById("basicTitle").value || "").trim();
    var department = (document.getElementById("basicDept").value || "").trim();
    if (!name) return ui.toast("请填写姓名", { type: "warning" });
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return ui.toast("邮箱格式不正确", { type: "warning" });
    }

    function done(res) {
      persistUser({
        name: res.name,
        email: res.email,
        title: res.title,
        dept: res.dept || user.dept,
        avatar: res.avatar || user.avatar || ""
      });
      renderProfile();
      syncTopbar();
      setDirty(false);
      ui.toast("资料已保存", { type: "success", desc: "姓名与岗位已同步" });
    }

    if (!live) {
      done({ name: name, email: email, title: title, dept: department, avatar: user.avatar || "" });
      return;
    }
    window.FMAPI.request("/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name, email: email, title: title, department: department })
    }).then(done).catch(function (err) {
      ui.toast("保存失败", { type: "error", desc: err.message || "请检查后端服务" });
    });
  }

  function handleAvatar(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) return ui.toast("请选择图片文件", { type: "warning" });
    if (file.size > 5 * 1024 * 1024) return ui.toast("图片需小于 5MB", { type: "warning" });

    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var size = 160;
        var canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        var ctx = canvas.getContext("2d");
        var side = Math.min(img.width, img.height);
        var sx = (img.width - side) / 2;
        var sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        var dataUrl = canvas.toDataURL("image/jpeg", 0.85);

        function done(avatar) {
          persistUser({ avatar: avatar });
          renderAvatar();
          syncTopbar();
          ui.toast("头像已更新", { type: "success" });
        }

        if (!live) {
          done(dataUrl);
          return;
        }
        window.FMAPI.request("/profile/avatar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data_url: dataUrl })
        }).then(function (res) { done(res.avatar); }).catch(function (err) {
          ui.toast("头像上传失败", { type: "error", desc: err.message || "请稍后重试" });
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---------------- 安全 ---------------- */

  function savePassword() {
    var oldPwd = document.getElementById("oldPassword").value;
    var newPwd = document.getElementById("newPassword").value;
    var confirmPwd = document.getElementById("confirmPassword").value;
    if (!oldPwd) return ui.toast("请输入当前密码", { type: "warning" });
    if (newPwd.length < 8) return ui.toast("新密码至少 8 位", { type: "warning" });
    if (newPwd !== confirmPwd) return ui.toast("两次输入的新密码不一致", { type: "warning" });
    if (!live) return ui.toast("演示环境未连接后端，无法修改密码", { type: "info" });

    window.FMAPI.request("/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ old_password: oldPwd, new_password: newPwd })
    }).then(function (res) {
      window.FMAPI.setToken(res.access_token);
      ["oldPassword", "newPassword", "confirmPassword"].forEach(function (id) {
        document.getElementById(id).value = "";
      });
      ui.toast("密码已更新", { type: "success", desc: "其他设备需重新登录" });
    }).catch(function (err) {
      ui.toast("修改失败", { type: "error", desc: err.message || "请检查当前密码" });
    });
  }

  var mfaEnabled = false;

  function loadMfaStatus() {
    if (!live) return;
    window.FMAPI.request("/auth/me")
      .then(function (me) {
        mfaEnabled = !!me.mfa_enabled;
        if (els.mfaBadge) {
          els.mfaBadge.textContent = mfaEnabled ? "已启用" : "未启用";
          els.mfaBadge.className = "badge " + (mfaEnabled ? "badge-success" : "badge-neutral");
        }
        var btn = document.getElementById("mfaToggle");
        if (btn) btn.textContent = mfaEnabled ? "关闭" : "开启";
      })
      .catch(function () {});
  }

  function openMfaEnable() {
    window.FMAPI.request("/auth/mfa/setup", { method: "POST" })
      .then(function (res) {
        ui.modal({
          title: "开启两步验证",
          desc: "在验证器 App 中添加以下密钥，然后输入 6 位动态码完成绑定",
          size: "sm",
          body:
            '<div class="field"><label class="field-label">密钥</label>' +
            '<input class="input mono" readonly value="' + ui.esc(res.secret) + '" /></div>' +
            '<div class="field-hint mt-2">otpauth：<span class="mono text-xs">' + ui.esc(res.otpauth_uri) + "</span></div>" +
            '<div class="field mt-3"><label class="field-label">动态验证码</label>' +
            '<input class="input" id="mfaCode" maxlength="6" inputmode="numeric" placeholder="6 位数字" /></div>',
          footer:
            '<button class="btn btn-secondary" type="button" data-cancel>取消</button>' +
            '<button class="btn btn-primary" type="button" data-ok>启用</button>',
          onMount: function (el, close) {
            el.querySelector("[data-cancel]").addEventListener("click", close);
            el.querySelector("[data-ok]").addEventListener("click", function () {
              var code = (el.querySelector("#mfaCode").value || "").trim();
              if (code.length !== 6) return ui.toast("请输入 6 位动态码", { type: "warning" });
              window.FMAPI.request("/auth/mfa/enable", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ code: code })
              })
                .then(function () {
                  close();
                  loadMfaStatus();
                  ui.toast("两步验证已开启", { type: "success", desc: "下次登录需要输入动态码" });
                })
                .catch(function (err) {
                  ui.toast("开启失败", { type: "error", desc: err.message || "验证码不正确" });
                });
            });
          }
        });
      })
      .catch(function (err) {
        ui.toast("无法生成密钥", { type: "error", desc: err.message || "请稍后重试" });
      });
  }

  function openMfaDisable() {
    ui.modal({
      title: "关闭两步验证",
      desc: "关闭后登录只需密码 + 图形验证码",
      size: "sm",
      body:
        '<div class="field"><label class="field-label">当前密码</label>' +
        '<input class="input" type="password" id="mfaPassword" autocomplete="current-password" /></div>',
      footer:
        '<button class="btn btn-secondary" type="button" data-cancel>取消</button>' +
        '<button class="btn btn-primary" type="button" data-ok>确认关闭</button>',
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelector("[data-ok]").addEventListener("click", function () {
          window.FMAPI.request("/auth/mfa/disable", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password: el.querySelector("#mfaPassword").value })
          })
            .then(function () {
              close();
              loadMfaStatus();
              ui.toast("两步验证已关闭", { type: "info" });
            })
            .catch(function (err) {
              ui.toast("关闭失败", { type: "error", desc: err.message || "密码不正确" });
            });
        });
      }
    });
  }

  function revokeSessions() {
    if (!live) return ui.toast("演示环境未连接后端", { type: "info" });
    ui.confirm({
      title: "退出其他会话",
      message: "其他浏览器与设备上的登录会立即失效，当前会话会刷新。确定继续吗？",
      okText: "退出其他会话"
    }).then(function (ok) {
      if (!ok) return;
      window.FMAPI.request("/auth/sessions/revoke-others", { method: "POST" })
        .then(function (res) {
          window.FMAPI.setToken(res.access_token);
          loadSessions();
          ui.toast("已退出其他会话", { type: "success" });
        })
        .catch(function (err) {
          ui.toast("操作失败", { type: "error", desc: err.message || "请稍后重试" });
        });
    });
  }

  function loadSessions() {
    var box = document.getElementById("sessionList");
    if (!box) return;
    if (!live) {
      box.innerHTML = '<div class="session-empty">演示模式未连接后端</div>';
      return;
    }
    window.FMAPI.request("/auth/sessions").then(function (res) {
      var items = res.items || [];
      if (!items.length) {
        box.innerHTML = '<div class="session-empty">暂无有效会话</div>';
        return;
      }
      box.innerHTML = items.map(function (s) {
        return '<div class="session-row"><div><b>' + s.device + "</b>" +
          '<span class="session-meta">' + s.ip + " · 最近活跃 " + fmtDate(s.last_seen_at) + "</span></div>" +
          (s.current
            ? '<span class="badge badge-success">当前设备</span>'
            : '<button class="btn btn-ghost btn-sm" type="button" data-revoke-session="' + s.id + '">退出</button>') +
          "</div>";
      }).join("");
      box.querySelectorAll("[data-revoke-session]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var id = Number(btn.getAttribute("data-revoke-session"));
          window.FMAPI.request("/auth/sessions/" + id + "/revoke", { method: "POST" })
            .then(function (res) {
              if (res.current) {
                ui.toast("当前设备已退出，请重新登录", { type: "info" });
                setTimeout(function () { window.FMAuth.logout(); }, 900);
                return;
              }
              loadSessions();
              ui.toast("该设备已退出", { type: "success" });
            })
            .catch(function (err) {
              ui.toast("操作失败", { type: "error", desc: err.message || "请稍后重试" });
            });
        });
      });
    }).catch(function () {
      box.innerHTML = '<div class="session-empty">设备列表加载失败</div>';
    });
  }

  /* ---------------- 数据与隐私 ---------------- */

  function renderDeletion() {
    var pending = state.summary && state.summary.deletion_requested_at;
    if (pending) {
      els.deleteBtn.textContent = "撤销注销申请";
      els.deleteBtn.className = "btn btn-secondary btn-sm";
      els.deleteHint.textContent = "注销申请已提交（" + fmtDate(pending) + "），撤销后账号恢复正常";
    } else {
      els.deleteBtn.textContent = "提交注销申请";
      els.deleteBtn.className = "btn btn-outline-danger btn-sm";
      els.deleteHint.textContent = "提交申请后可在本页撤销，不会立即停用账号";
    }
  }

  function exportData() {
    if (!live) return ui.toast("演示环境未连接后端，无法导出", { type: "info" });
    window.FMAPI.download("/profile/export", "flowmind-" + user.account + "-export.json")
      .then(function () { ui.toast("数据已开始下载", { type: "success" }); })
      .catch(function (err) { ui.toast("导出失败", { type: "error", desc: err.message || "请稍后重试" }); });
  }

  function toggleDeletion() {
    if (!live) return ui.toast("演示环境未连接后端", { type: "info" });
    var pending = state.summary && state.summary.deletion_requested_at;
    if (pending) {
      window.FMAPI.request("/profile/delete-cancel", { method: "POST" })
        .then(function () {
          state.summary.deletion_requested_at = null;
          renderDeletion();
          ui.toast("已撤销注销申请", { type: "success" });
        })
        .catch(function (err) { ui.toast("操作失败", { type: "error", desc: err.message }); });
      return;
    }
    ui.confirm({
      title: "提交注销申请",
      message: "提交后管理员会联系你确认，期间可随时在本页撤销。确定提交吗？",
      okText: "提交申请",
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      window.FMAPI.request("/profile/delete-request", { method: "POST" })
        .then(function (res) {
          state.summary = state.summary || {};
          state.summary.deletion_requested_at = res.deletion_requested_at;
          renderDeletion();
          ui.toast("注销申请已提交", { type: "success", desc: "可在本页撤销" });
        })
        .catch(function (err) { ui.toast("提交失败", { type: "error", desc: err.message }); });
    });
  }

  /* ---------------- Tabs ---------------- */

  function setTab(id) {
    state.currentTab = id;
    document.querySelectorAll("#profileTabs .tab").forEach(function (t) {
      t.classList.toggle("is-active", t.getAttribute("data-tab") === id);
    });
    document.querySelectorAll(".profile-panel").forEach(function (p) {
      p.classList.toggle("is-active", p.getAttribute("data-panel") === id);
    });
    try {
      history.replaceState(null, "", location.pathname + location.search + "#" + id);
    } catch (e) {}
  }

  function switchTab(id) {
    if (state.dirty && id !== state.currentTab) {
      ui.confirm({
        title: "有未保存的修改",
        message: "切换后当前修改会丢失，确定离开吗？",
        okText: "放弃修改"
      }).then(function (ok) {
        if (!ok) return;
        setDirty(false);
        setTab(id);
      });
      return;
    }
    setTab(id);
  }

  document.getElementById("profileTabs").addEventListener("click", function (e) {
    var tab = e.target.closest("[data-tab]");
    if (tab) switchTab(tab.getAttribute("data-tab"));
  });

  /* ---------------- 事件绑定 ---------------- */

  document.getElementById("saveAi").addEventListener("click", savePreferences);
  document.getElementById("testModel").addEventListener("click", function () {
    localStorage.setItem("flowmind_default_model", state.selectedModel);
    location.href = "assistant.html";
  });
  document.getElementById("saveBasic").addEventListener("click", saveBasic);
  var deptSelect = document.getElementById("basicDept");
  if (deptSelect) deptSelect.addEventListener("change", function () {
    fillTitleOptions();
    setDirty(true);
  });
  var titleSelect = document.getElementById("basicTitle");
  if (titleSelect) titleSelect.addEventListener("change", function () { setDirty(true); });
  document.getElementById("resetBasic").addEventListener("click", function () {
    renderProfile();
    setDirty(false);
  });
  document.getElementById("saveNotify").addEventListener("click", saveNotify);
  document.getElementById("saveRegion").addEventListener("click", saveRegion);
  document.getElementById("savePassword").addEventListener("click", savePassword);
  var mfaToggleBtn = document.getElementById("mfaToggle");
  if (mfaToggleBtn) {
    mfaToggleBtn.addEventListener("click", function () {
      if (mfaEnabled) openMfaDisable();
      else openMfaEnable();
    });
  }
  loadMfaStatus();
  document.getElementById("revokeSession").addEventListener("click", revokeSessions);
  document.getElementById("refreshSessions").addEventListener("click", loadSessions);
  document.getElementById("exportData").addEventListener("click", exportData);
  els.deleteBtn.addEventListener("click", toggleDeletion);
  document.getElementById("avatarBtn").addEventListener("click", function () {
    document.getElementById("avatarInput").click();
  });
  document.getElementById("avatarInput").addEventListener("change", function (e) {
    handleAvatar(e.target.files && e.target.files[0]);
    e.target.value = "";
  });

  ["basicName", "basicEmail", "basicTitle"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", function () { setDirty(true); });
  });
  els.answerStyle.addEventListener("change", function () { setDirty(true); });
  els.defaultKb.addEventListener("change", function () { setDirty(true); });
  ["notifyEmail", "notifyInapp", "notifyAiTask"].forEach(function (id) {
    document.getElementById(id).addEventListener("change", function () { setDirty(true); });
  });
  els.timezone.addEventListener("change", function () { setDirty(true); });
  els.dateFormat.addEventListener("change", function () { setDirty(true); });
  els.language.addEventListener("change", function () { setDirty(true); });

  window.addEventListener("beforeunload", function (e) {
    if (!state.dirty) return;
    e.preventDefault();
    e.returnValue = "";
  });

  /* ---------------- 初始化 ---------------- */

  var params = new URLSearchParams(location.search);
  var initialTab = (location.hash || "").replace("#", "") || params.get("tab") || "basic";
  if (!document.querySelector('[data-panel="' + initialTab + '"]')) initialTab = "basic";

  renderProfile();
  loadDepartments();
  loadModels();
  loadPreferences();
  renderAppearance();
  loadSummary();
  loadSessions();
  setTab(initialTab);
})();
