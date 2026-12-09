/* =========================================================
   System settings page
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var theme = window.FMTheme;
  var live = !!(window.FMAPI && window.FMAPI.live);

  function saveSettings(items, message) {
    if (!live) {
      ui.toast(message + "（演示模式）", { type: "success" });
      return;
    }
    window.FMAPI.request("/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: items })
    }).then(function () {
      ui.toast(message, { type: "success", desc: "已写入系统设置" });
    }).catch(function (err) {
      ui.toast("保存失败", { type: "error", desc: err.message || "请稍后重试" });
    });
  }

  function parseJson(value, fallback) {
    try {
      var data = JSON.parse(value);
      return Array.isArray(data) ? data : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function loadSettings() {
    if (!live) return;
    window.FMAPI.request("/settings").then(function (res) {
      var values = {};
      (res.items || []).forEach(function (item) { values[item.key] = item.value; });
      if (res.org) {
        document.getElementById("orgName").value = res.org.name || "";
        document.getElementById("orgShort").value = res.org.short || "";
      }
      if (values["security.password_min_length"]) document.getElementById("secPwdMin").value = values["security.password_min_length"];
      if (values["security.login_max_attempts"]) document.getElementById("secLoginMax").value = values["security.login_max_attempts"];
      if (values["security.session_timeout_minutes"]) document.getElementById("secSession").value = values["security.session_timeout_minutes"];
      document.getElementById("secMfa").checked = values["security.mfa_enabled"] === "1";
      if (values["security.ip_whitelist"] !== undefined) document.getElementById("secIpWhitelist").value = values["security.ip_whitelist"];

      var channels = parseJson(values["notice.channels"] || "", ["email", "inbox", "feishu"]);
      document.getElementById("notifyEmailCh").checked = channels.indexOf("email") > -1;
      document.getElementById("notifyInboxCh").checked = channels.indexOf("inbox") > -1;
      document.getElementById("notifyFeishuCh").checked = channels.indexOf("feishu") > -1;
      var events = parseJson(values["notice.events"] || "", ["approval", "timeout", "ai_task", "security"]);
      document.querySelectorAll("[data-notice-event]").forEach(function (input) {
        input.checked = events.indexOf(input.getAttribute("data-notice-event")) > -1;
      });
    }).catch(function () {});
  }

  var els = {
    nav: document.getElementById("settingsNav"),
    themes: document.getElementById("brandThemes"),
    accents: document.getElementById("accentPicker")
  };

  /* ---------------- Panels ---------------- */

  function activate(panel) {
    els.nav.querySelectorAll("[data-settings-panel]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-settings-panel") === panel);
    });
    document.querySelectorAll("[data-panel]").forEach(function (p) {
      if (p.classList.contains("settings-panel")) {
        p.classList.toggle("is-active", p.getAttribute("data-panel") === panel);
      }
    });
  }

  els.nav.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-settings-panel]");
    if (btn) activate(btn.getAttribute("data-settings-panel"));
  });

  /* ---------------- Brand ---------------- */

  var themes = theme.THEMES;
  var accents = theme.ACCENTS.filter(function (a) { return a.id !== "auto"; });

  function renderThemes() {
    var current = theme.current();
    els.themes.innerHTML = themes.map(function (t) {
      return (
        '<button class="brand-theme-card' + (current.theme === t.id ? " is-active" : "") + '" type="button" data-brand-theme="' + t.id + '">' +
        '<span class="brand-theme-swatch">' +
        t.colors.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join("") +
        "</span>" +
        '<span class="brand-theme-name">' + t.name + "</span>" +
        '<span class="brand-theme-desc">' + t.desc + "</span>" +
        "</button>"
      );
    }).join("");
  }

  function renderAccents() {
    var current = theme.current();
    els.accents.innerHTML = accents.map(function (a) {
      return (
        '<button class="accent-choice' + (current.accent === a.id ? " is-active" : "") + '" type="button" data-brand-accent="' + a.id + '" title="' + a.name + '">' +
        '<i style="background:' + a.color + '"></i>' +
        "</button>"
      );
    }).join("");
  }

  els.themes.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-brand-theme]");
    if (!btn) return;
    var id = btn.getAttribute("data-brand-theme");
    theme.setTheme(id);
    renderThemes();
    var t = themes.filter(function (x) { return x.id === id; })[0];
    ui.toast("已预览主题", { type: "info", desc: t ? t.name : id });
  });

  els.accents.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-brand-accent]");
    if (!btn) return;
    theme.setAccent(btn.getAttribute("data-brand-accent"));
    renderAccents();
  });

  document.getElementById("saveBrand").addEventListener("click", function () {
    var s = theme.current();
    saveSettings(
      { "brand.theme": s.theme, "brand.accent": s.accent, "brand.allow_user_theme": "1" },
      "已保存为组织默认外观"
    );
  });

  /* ---------------- Simple saves ---------------- */

  document.getElementById("saveCompany").addEventListener("click", function () {
    var name = document.getElementById("orgName").value.trim();
    if (!name) {
      ui.toast("企业名称不能为空", { type: "info" });
      return;
    }
    saveSettings(
      { "org.name": name, "org.short": document.getElementById("orgShort").value.trim() || name },
      "企业信息已保存"
    );
  });

  document.getElementById("saveNotify").addEventListener("click", function () {
    var channels = [];
    if (document.getElementById("notifyEmailCh").checked) channels.push("email");
    if (document.getElementById("notifyInboxCh").checked) channels.push("inbox");
    if (document.getElementById("notifyFeishuCh").checked) channels.push("feishu");
    var events = [];
    document.querySelectorAll("[data-notice-event]").forEach(function (input) {
      if (input.checked) events.push(input.getAttribute("data-notice-event"));
    });
    saveSettings(
      { "notice.channels": JSON.stringify(channels), "notice.events": JSON.stringify(events) },
      "通知规则已保存"
    );
  });

  document.getElementById("saveSecurity").addEventListener("click", function () {
    var items = {
      "security.password_min_length": document.getElementById("secPwdMin").value || "8",
      "security.login_max_attempts": document.getElementById("secLoginMax").value || "5",
      "security.session_timeout_minutes": document.getElementById("secSession").value || "720",
      "security.mfa_enabled": document.getElementById("secMfa").checked ? "1" : "0",
      "security.ip_whitelist": document.getElementById("secIpWhitelist").value.trim()
    };
    saveSettings(items, "安全策略已保存");
  });

  document.getElementById("uploadLogo").addEventListener("click", function () {
    ui.toast("演示环境暂不支持上传", { type: "info", desc: "当前使用系统默认标识" });
  });

  /* ---------------- Integration ---------------- */

  document.querySelectorAll("[data-copy-key]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var row = btn.closest(".api-key-row");
      ui.copy(row.getAttribute("data-key"));
    });
  });

  document.querySelectorAll("[data-reset-key]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var row = btn.closest(".api-key-row");
      ui.confirm({
        title: "重置 API Key",
        message: "重置后旧密钥将立即失效，正在使用该密钥的集成需要更新配置。",
        okText: "重置密钥",
        danger: true
      }).then(function (ok) {
        if (!ok) return;
        var hex = Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 8);
        var live = row.getAttribute("data-key").indexOf("fm_live") === 0;
        var next = (live ? "fm_live_sk_" : "fm_test_sk_") + hex;
        row.setAttribute("data-key", next);
        row.querySelector("[data-prefix]").textContent = next.slice(0, 15) + "••••••••";
        ui.toast("API Key 已重置", { type: "success", desc: next.slice(0, 15) + "…" });
      });
    });
  });

  document.querySelectorAll("[data-copy-value]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      ui.copy(btn.getAttribute("data-copy-value"));
    });
  });

  /* ---------------- Plan ---------------- */

  ["upgradePlan", "upgradePlan2"].forEach(function (id) {
    var btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener("click", function () {
        var stamp = new Date().toLocaleString("zh-CN", { hour12: false });
        saveSettings({ "plan.upgrade_intent": stamp }, "已提交升级意向");
      });
    }
  });

  document.getElementById("invoiceBtn").addEventListener("click", function () {
    var stamp = new Date().toLocaleString("zh-CN", { hour12: false });
    saveSettings({ "plan.invoice_last_sent": stamp }, "账单已发送");
  });

  /* ---------------- Init ---------------- */

  renderThemes();
  renderAccents();
  loadSettings();
})();
