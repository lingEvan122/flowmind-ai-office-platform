/* =========================================================
   FlowMind UI — toast / modal / drawer / menu / helpers
   ========================================================= */
(function (global) {
  "use strict";

  var icon = function (name, size, cls) {
    return global.icon ? global.icon(name, size, cls) : "";
  };

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ---------------- Toast ---------------- */

  function stack() {
    var el = document.querySelector(".toast-stack");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast-stack";
      document.body.appendChild(el);
    }
    return el;
  }

  function toast(title, options) {
    options = options || {};
    var type = options.type || "success";
    var desc = options.desc || "";
    var iconName = type === "error" ? "alert-circle" : type === "info" ? "info" : "check";
    var el = document.createElement("div");
    el.className = "toast " + type;
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
    el.innerHTML =
      '<span class="toast-icon">' +
      icon(iconName, 13) +
      "</span>" +
      "<div><strong>" +
      esc(title) +
      "</strong>" +
      (desc ? '<span class="text-xs muted">' + esc(desc) + "</span>" : "") +
      "</div>";
    stack().appendChild(el);
    setTimeout(function () {
      el.classList.add("is-leaving");
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 220);
    }, options.duration || 3000);
    return el;
  }

  /* ---------------- Modal ---------------- */

  function modal(options) {
    options = options || {};
    var backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    var sizeClass = options.size ? " modal-" + options.size : "";
    backdrop.innerHTML =
      '<div class="modal' +
      sizeClass +
      '" role="dialog" aria-modal="true">' +
      '<div class="modal-header"><div><div class="modal-title">' +
      esc(options.title || "") +
      "</div>" +
      (options.desc ? '<div class="modal-desc">' + esc(options.desc) + "</div>" : "") +
      "</div>" +
      '<button class="icon-btn" data-modal-close type="button" aria-label="关闭">' +
      icon("x", 18) +
      "</button></div>" +
      '<div class="modal-body">' +
      (options.body || "") +
      "</div>" +
      (options.footer ? '<div class="modal-footer">' + options.footer + "</div>" : "") +
      "</div>";

    document.body.appendChild(backdrop);
    document.documentElement.style.overflow = "hidden";

    var lastFocus = document.activeElement;
    function focusables() {
      return Array.prototype.slice.call(
        backdrop.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
      ).filter(function (el) { return el.offsetParent !== null && !el.disabled; });
    }
    function trap(e) {
      if (e.key !== "Tab") return;
      var list = focusables();
      if (!list.length) return;
      var first = list[0];
      var last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    setTimeout(function () {
      var list = focusables();
      if (list.length) list[0].focus();
    }, 40);
    document.addEventListener("keydown", trap);

    function close() {
      if (!backdrop.parentNode) return;
      backdrop.parentNode.removeChild(backdrop);
      document.documentElement.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("keydown", trap);
      if (lastFocus && lastFocus.focus) lastFocus.focus();
      if (options.onClose) options.onClose();
    }

    function onKey(e) {
      if (e.key === "Escape") close();
    }

    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop) close();
    });
    backdrop.querySelector("[data-modal-close]").addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    hydrateIcons(backdrop);
    if (options.onMount) options.onMount(backdrop, close);
    return { el: backdrop, close: close };
  }

  function confirm(options) {
    options = options || {};
    return new Promise(function (resolve) {
      var m = modal({
        title: options.title || "确认操作",
        desc: options.desc || "",
        size: "sm",
        body:
          '<p class="text-sm muted" style="line-height:1.8">' +
          esc(options.message || "确定要执行此操作吗？") +
          "</p>",
        footer:
          '<button class="btn btn-secondary" data-cancel type="button">' +
          esc(options.cancelText || "取消") +
          "</button>" +
          '<button class="btn ' +
          (options.danger ? "btn-danger" : "btn-primary") +
          '" data-ok type="button">' +
          esc(options.okText || "确认") +
          "</button>",
        onClose: function () {
          resolve(false);
        }
      });
      m.el.querySelector("[data-cancel]").addEventListener("click", function () {
        m.close();
      });
      m.el.querySelector("[data-ok]").addEventListener("click", function () {
        resolve(true);
        m.close();
      });
    });
  }

  /* ---------------- Drawer ---------------- */

  function drawer(options) {
    options = options || {};
    var backdrop = document.createElement("div");
    backdrop.className = "drawer-backdrop";
    var el = document.createElement("aside");
    el.className = "drawer";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.innerHTML =
      '<div class="drawer-header"><div><div class="modal-title">' +
      esc(options.title || "") +
      "</div>" +
      (options.desc ? '<div class="modal-desc">' + esc(options.desc) + "</div>" : "") +
      "</div>" +
      '<button class="icon-btn" data-drawer-close type="button" aria-label="关闭">' +
      icon("x", 18) +
      "</button></div>" +
      '<div class="drawer-body">' +
      (options.body || "") +
      "</div>";

    document.body.appendChild(backdrop);
    document.body.appendChild(el);
    document.documentElement.style.overflow = "hidden";

    var lastFocus = document.activeElement;
    function trap(e) {
      if (e.key !== "Tab") return;
      var list = Array.prototype.slice.call(
        el.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
      ).filter(function (x) { return x.offsetParent !== null && !x.disabled; });
      if (!list.length) return;
      var first = list[0];
      var last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", trap);
    setTimeout(function () {
      var closeBtn = el.querySelector("[data-drawer-close]");
      if (closeBtn) closeBtn.focus();
    }, 40);

    function close() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      if (el.parentNode) el.parentNode.removeChild(el);
      document.documentElement.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("keydown", trap);
      if (lastFocus && lastFocus.focus) lastFocus.focus();
      if (options.onClose) options.onClose();
    }

    function onKey(e) {
      if (e.key === "Escape") close();
    }

    backdrop.addEventListener("click", close);
    el.querySelector("[data-drawer-close]").addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    hydrateIcons(el);
    if (options.onMount) options.onMount(el, close);
    return { el: el, close: close };
  }

  /* ---------------- Menu ---------------- */

  var activeMenu = null;

  function closeMenu() {
    if (activeMenu && activeMenu.parentNode) activeMenu.parentNode.removeChild(activeMenu);
    activeMenu = null;
    document.removeEventListener("click", onDocMenu, true);
    window.removeEventListener("resize", closeMenu);
    window.removeEventListener("scroll", closeMenu, true);
  }

  function onDocMenu(e) {
    if (activeMenu && !activeMenu.contains(e.target)) closeMenu();
  }

  function menu(anchor, items, options) {
    options = options || {};
    closeMenu();
    var el = document.createElement("div");
    el.className = "menu";
    el.style.position = "fixed";
    var html = items
      .map(function (item, index) {
        if (item.sep) return '<div class="menu-sep"></div>';
        if (item.html) return '<div class="menu-html">' + item.html + "</div>";
        if (item.label && !item.onClick) return '<div class="menu-label">' + esc(item.label) + "</div>";
        return (
          '<button class="menu-item ' +
          (item.danger ? "danger" : "") +
          '" data-index="' +
          index +
          '" type="button">' +
          (item.icon ? icon(item.icon, 16) : "") +
          "<span>" +
          esc(item.label) +
          "</span>" +
          (item.hint ? '<span class="text-xs muted" style="margin-left:auto">' + esc(item.hint) + "</span>" : "") +
          "</button>"
        );
      })
      .join("");
    el.innerHTML = html;
    document.body.appendChild(el);

    var rect = anchor.getBoundingClientRect();
    var width = options.width || 210;
    el.style.minWidth = width + "px";
    var left = Math.min(rect.right - width, window.innerWidth - width - 12);
    left = Math.max(12, left);
    var top = rect.bottom + 8;
    if (top + el.offsetHeight > window.innerHeight - 12) {
      top = Math.max(12, rect.top - el.offsetHeight - 8);
    }
    el.style.left = left + "px";
    el.style.top = top + "px";

    el.querySelectorAll(".menu-item").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var item = items[Number(btn.getAttribute("data-index"))];
        closeMenu();
        if (item && item.onClick) item.onClick();
      });
    });

    activeMenu = el;
    setTimeout(function () {
      document.addEventListener("click", onDocMenu, true);
      window.addEventListener("resize", closeMenu);
      window.addEventListener("scroll", closeMenu, true);
    }, 0);
    return { el: el, close: closeMenu };
  }

  /* ---------------- Helpers ---------------- */

  function copy(text) {
    var done = function () {
      toast("已复制到剪贴板", { type: "success" });
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
      toast("已复制到剪贴板", { type: "success" });
    } catch (e) {
      toast("复制失败，请手动选择", { type: "error" });
    }
    document.body.removeChild(area);
  }

  function hydrateIcons(root) {
    (root || document).querySelectorAll("[data-icon]").forEach(function (el) {
      var name = el.getAttribute("data-icon");
      var size = Number(el.getAttribute("data-icon-size") || 18);
      el.innerHTML = icon(name, size);
      el.removeAttribute("data-icon");
    });
  }

  function initials(name) {
    return String(name || "?").slice(0, 1);
  }

  function timeAgo(ts) {
    if (global.FMI18N && typeof global.FMI18N.formatRelative === "function") {
      return global.FMI18N.formatRelative(ts);
    }
    var diff = Date.now() - ts;
    var min = Math.floor(diff / 60000);
    if (min < 1) return "刚刚";
    if (min < 60) return min + " 分钟前";
    var hour = Math.floor(min / 60);
    if (hour < 24) return hour + " 小时前";
    return Math.floor(hour / 24) + " 天前";
  }

  global.FMUI = {
    esc: esc,
    toast: toast,
    modal: modal,
    confirm: confirm,
    drawer: drawer,
    menu: menu,
    closeMenu: closeMenu,
    copy: copy,
    hydrateIcons: hydrateIcons,
    initials: initials,
    timeAgo: timeAgo
  };
})(window);
