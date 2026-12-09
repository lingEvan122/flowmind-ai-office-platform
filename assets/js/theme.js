/* =========================================================
   FlowMind Theme — presets / dark mode / accent color
   ========================================================= */
(function (global) {
  "use strict";

  var DEFAULTS = { theme: "ocean", mode: "light", accent: "auto" };
  var THEMES = [
    { id: "ocean", name: "深海蓝", desc: "冷静、专业", colors: ["#1d4ed8", "#6090fa", "#eef4ff"] },
    { id: "teal", name: "青碧", desc: "清新、轻盈", colors: ["#0f766e", "#2fbea3", "#e9f9f5"] },
    { id: "violet", name: "紫罗兰", desc: "创意、现代", colors: ["#6d28d9", "#9d74fb", "#f3eeff"] },
    { id: "graphite", name: "石墨灰", desc: "克制、中性", colors: ["#475569", "#8593a8", "#eef2f7"] }
  ];
  var ACCENTS = [
    { id: "auto", name: "跟随风格", color: "conic-gradient(#1d4ed8, #0f766e, #6d28d9, #b45309, #be123c, #1d4ed8)" },
    { id: "blue", name: "深海蓝", color: "#1d4ed8" },
    { id: "indigo", name: "靛青", color: "#4f46e5" },
    { id: "teal", name: "青碧", color: "#0f766e" },
    { id: "violet", name: "紫罗兰", color: "#6d28d9" },
    { id: "cyan", name: "天青", color: "#0891b2" },
    { id: "amber", name: "琥珀", color: "#b45309" },
    { id: "rose", name: "绯红", color: "#be123c" },
    { id: "slate", name: "石墨", color: "#334155" }
  ];

  function get(key, fallback) {
    try {
      return localStorage.getItem("flowmind_" + key) || fallback;
    } catch (e) {
      return fallback;
    }
  }

  function set(key, value) {
    try {
      localStorage.setItem("flowmind_" + key, value);
    } catch (e) {}
  }

  function current() {
    return {
      theme: get("theme", DEFAULTS.theme),
      mode: get("mode", DEFAULTS.mode),
      accent: get("accent", DEFAULTS.accent)
    };
  }

  function apply() {
    var s = current();
    var root = document.documentElement;
    root.setAttribute("data-theme", s.theme);
    root.setAttribute("data-mode", s.mode);
    if (s.accent && s.accent !== "auto") {
      root.setAttribute("data-accent", s.accent);
    } else {
      root.removeAttribute("data-accent");
    }
    try {
      global.dispatchEvent(new CustomEvent("flowmind:theme", { detail: s }));
    } catch (e) {}
    return s;
  }

  function setTheme(id) {
    set("theme", id);
    apply();
  }

  function setMode(mode) {
    set("mode", mode === "dark" ? "dark" : "light");
    apply();
  }

  function toggleMode() {
    setMode(current().mode === "dark" ? "light" : "dark");
  }

  function setAccent(id) {
    set("accent", id || "auto");
    apply();
  }

  function reset() {
    set("theme", DEFAULTS.theme);
    set("mode", DEFAULTS.mode);
    set("accent", DEFAULTS.accent);
    apply();
  }

  /* ---------------- Theme panel ---------------- */

  var panelEl = null;
  var triggerEl = null;

  function closePanel() {
    if (panelEl && panelEl.parentNode) panelEl.parentNode.removeChild(panelEl);
    panelEl = null;
    if (triggerEl) triggerEl.classList.remove("is-active");
    triggerEl = null;
    document.removeEventListener("click", onDocClick, true);
    document.removeEventListener("keydown", onKey, true);
  }

  function onDocClick(e) {
    if (!panelEl) return;
    if (panelEl.contains(e.target)) return;
    if (triggerEl && triggerEl.contains(e.target)) return;
    closePanel();
  }

  function onKey(e) {
    if (e.key === "Escape") closePanel();
  }

  function panelHtml(state) {
    var themes = THEMES.map(function (t) {
      return (
        '<button class="theme-card' +
        (state.theme === t.id ? " is-active" : "") +
        '" data-theme-id="' +
        t.id +
        '" type="button">' +
        '<span class="theme-swatch">' +
        t.colors
          .map(function (c) {
            return '<i style="background:' + c + '"></i>';
          })
          .join("") +
        "</span>" +
        '<span class="theme-card-name">' + t.name + "</span>" +
        '<span class="theme-card-desc">' + t.desc + "</span>" +
        "</button>"
      );
    }).join("");

    var accents = ACCENTS.map(function (a) {
      return (
        '<button class="accent-dot' +
        (state.accent === a.id ? " is-active" : "") +
        '" data-accent-id="' +
        a.id +
        '" title="' +
        a.name +
        '" type="button"><i style="background:' +
        a.color +
        '"></i></button>'
      );
    }).join("");

    return (
      '<div class="theme-panel-head">' +
      "<div><div class=\"theme-panel-title\">外观偏好</div><div class=\"theme-panel-sub\">设置将保存在当前浏览器</div></div>" +
      '<button class="icon-btn btn-sm" data-close-panel type="button">' +
      global.icon("x", 16) +
      "</button>" +
      "</div>" +
      '<div class="theme-panel-body">' +
      '<div class="theme-section-label">风格预设</div>' +
      '<div class="theme-grid">' +
      themes +
      "</div>" +
      '<div class="theme-section-label">显示模式</div>' +
      '<div class="mode-switch">' +
      '<button type="button" data-mode-id="light" class="' +
      (state.mode === "light" ? "is-active" : "") +
      '">' +
      global.icon("sun", 15) +
      "浅色</button>" +
      '<button type="button" data-mode-id="dark" class="' +
      (state.mode === "dark" ? "is-active" : "") +
      '">' +
      global.icon("moon", 15) +
      "深色</button>" +
      "</div>" +
      '<div class="theme-section-label">强调色</div>' +
      '<div class="accent-row">' +
      accents +
      "</div>" +
      '<button class="theme-reset" type="button" data-reset-theme>恢复默认外观</button>' +
      "</div>"
    );
  }

  function bindPanel() {
    if (!panelEl) return;
    panelEl.querySelectorAll("[data-theme-id]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setTheme(btn.getAttribute("data-theme-id"));
        refreshPanel();
      });
    });
    panelEl.querySelectorAll("[data-accent-id]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setAccent(btn.getAttribute("data-accent-id"));
        refreshPanel();
      });
    });
    panelEl.querySelectorAll("[data-mode-id]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setMode(btn.getAttribute("data-mode-id"));
        refreshPanel();
      });
    });
    var closeBtn = panelEl.querySelector("[data-close-panel]");
    if (closeBtn) closeBtn.addEventListener("click", closePanel);
    var resetBtn = panelEl.querySelector("[data-reset-theme]");
    if (resetBtn)
      resetBtn.addEventListener("click", function () {
        reset();
        refreshPanel();
      });
  }

  function refreshPanel() {
    if (!panelEl) return;
    panelEl.innerHTML = panelHtml(current());
    bindPanel();
  }

  function openPanel(trigger) {
    if (panelEl) {
      closePanel();
      return;
    }
    triggerEl = trigger;
    var state = current();
    panelEl = document.createElement("div");
    panelEl.className = "popover theme-panel";
    panelEl.innerHTML = panelHtml(state);
    document.body.appendChild(panelEl);

    var rect = trigger.getBoundingClientRect();
    var width = 316;
    var left = Math.min(Math.max(12, rect.right - width), window.innerWidth - width - 12);
    panelEl.style.position = "fixed";
    panelEl.style.top = Math.max(12, rect.bottom + 10) + "px";
    panelEl.style.left = left + "px";
    panelEl.style.width = width + "px";

    trigger.classList.add("is-active");
    bindPanel();
    setTimeout(function () {
      document.addEventListener("click", onDocClick, true);
      document.addEventListener("keydown", onKey, true);
    }, 0);
  }

  global.FMTheme = {
    THEMES: THEMES,
    ACCENTS: ACCENTS,
    current: current,
    apply: apply,
    setTheme: setTheme,
    setMode: setMode,
    toggleMode: toggleMode,
    setAccent: setAccent,
    reset: reset,
    openPanel: openPanel,
    closePanel: closePanel
  };
})(window);
