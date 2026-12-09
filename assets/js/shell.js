/* =========================================================
   FlowMind Shell — sidebar / topbar / command palette
   ========================================================= */
(function (global) {
  "use strict";

  var icon = global.icon;
  var ALL = ["employee", "manager", "admin"];

  function avatarMarkup(u, extraClass) {
    var cls = "avatar" + (extraClass ? " " + extraClass : "");
    var esc = global.FMUI ? global.FMUI.esc : String;
    if (u.avatar) return '<span class="' + cls + '" data-tone="' + u.tone + '"><img src="' + esc(u.avatar) + '" alt="" /></span>';
    return '<span class="' + cls + '" data-tone="' + u.tone + '">' + esc(u.initials) + "</span>";
  }

  function lt(text) {
    return global.FMI18N ? global.FMI18N.t(text) : text;
  }

  var NAV = [
    {
      label: "员工工作层",
      items: [
        { id: "dashboard", name: "工作台", icon: "dashboard", href: "dashboard.html", roles: ALL },
        { id: "assistant", name: "AI 助手", icon: "sparkles", href: "assistant.html", roles: ALL, badge: "AI" },
        { id: "documents", name: "文档中心", icon: "file-text", href: "documents.html", roles: ALL },
        { id: "reports", name: "报告中心", icon: "bar-chart", href: "reports.html", roles: ALL }
      ]
    },
    {
      label: "部门协同层",
      items: [
        { id: "workflows", name: "流程中心", icon: "workflow", href: "workflows.html", roles: ALL, badge: "6" },
        { id: "designer", name: "流程设计器", icon: "git-branch", href: "designer.html", roles: ["manager", "admin"] },
        { id: "forms", name: "数据填报", icon: "table", href: "forms.html", roles: ALL },
        { id: "knowledge", name: "知识空间", icon: "book-open", href: "knowledge.html", roles: ALL }
      ]
    },
    {
      label: "企业治理层",
      items: [
        { id: "analytics", name: "数据看板", icon: "line-chart", href: "analytics.html", roles: ALL },
        { id: "users", name: "用户与权限", icon: "users", href: "users.html", roles: ["admin"] },
        { id: "audit", name: "审计日志", icon: "shield", href: "audit.html", roles: ["admin"] },
        { id: "evaluation", name: "AI 评测中心", icon: "flask", href: "evaluation.html", roles: ["admin"] }
      ]
    },
    {
      label: "AI 能力中台",
      items: [{ id: "ai-platform", name: "能力中台", icon: "cpu", href: "ai-platform.html", roles: ["admin"] }]
    },
    {
      label: "系统",
      items: [{ id: "settings", name: "系统设置", icon: "settings", href: "settings.html", roles: ["admin"] }]
    }
  ];

  var PAGE_META = {
    dashboard: { layer: "员工工作层", title: "工作台" },
    assistant: { layer: "员工工作层", title: "AI 助手" },
    documents: { layer: "员工工作层", title: "文档中心" },
    reports: { layer: "员工工作层", title: "报告中心" },
    workflows: { layer: "部门协同层", title: "流程中心" },
    designer: { layer: "部门协同层", title: "流程设计器" },
    forms: { layer: "部门协同层", title: "数据填报" },
    knowledge: { layer: "部门协同层", title: "知识空间" },
    analytics: { layer: "企业治理层", title: "数据看板" },
    users: { layer: "企业治理层", title: "用户与权限" },
    audit: { layer: "企业治理层", title: "审计日志" },
    evaluation: { layer: "企业治理层", title: "AI 评测中心" },
    "ai-platform": { layer: "AI 能力中台", title: "能力中台" },
    settings: { layer: "系统", title: "系统设置" },
    profile: { layer: "个人", title: "个人设置" }
  };

  function allowed(item, role) {
    if (role === "admin") return true;
    return (item.roles || ALL).indexOf(role) > -1;
  }

  function navItems(role) {
    var out = [];
    NAV.forEach(function (group) {
      var items = group.items.filter(function (item) {
        return allowed(item, role);
      });
      if (items.length) out.push({ group: group.label, items: items });
    });
    return out;
  }

  function brandHtml() {
    return (
      '<div class="sidebar-brand">' +
      '<div class="brand-mark">' + icon("logo", 20) + "</div>" +
      '<div class="brand-text">' +
      '<div class="brand-name">智流 FlowMind</div>' +
      '<div class="brand-sub">AI Office · Flow</div>' +
      "</div></div>"
    );
  }

  function sidebarHtml(session, activePage) {
    var role = session.user.role;
    var org = (global.FMData && global.FMData.ORG) || {};
    var groups = navItems(role).map(function (group) {
      var items = group.items.map(function (item) {
        var active = item.id === activePage;
        return (
          '<a class="nav-item' + (active ? " is-active" : "") + '" href="' + item.href + '" data-nav="' + item.id + '">' +
          icon(item.icon, 17) +
          "<span>" + item.name + "</span>" +
          (item.badge === "AI"
            ? '<span class="nav-badge" style="background:var(--brand-soft);color:var(--brand-text)">AI</span>'
            : item.badge
            ? '<span class="nav-badge">' + item.badge + "</span>"
            : "") +
          "</a>"
        );
      }).join("");
      return (
        '<div class="nav-group">' +
        '<div class="nav-label">' + group.group + "</div>" +
        items +
        "</div>"
      );
    }).join("");

    return (
      '<aside class="sidebar" id="sidebar">' +
      brandHtml() +
      '<button class="sidebar-org" type="button" data-org-switch>' +
      '<span class="org-icon">' + icon("building", 15) + "</span>" +
      '<span class="org-text"><span class="org-name">' + org.name + "</span><br>" +
      '<span class="org-meta">' + org.plan + " · " + Number(org.headcount).toLocaleString() + " 人</span></span>" +
      icon("chevrons-up-down", 13) +
      "</button>" +
      '<nav class="sidebar-nav">' + groups + "</nav>" +
      '<div class="sidebar-footer">' +
      '<div class="usage-card sidebar-usage">' +
      '<div class="usage-head"><span>本月 AI 用量</span><span class="usage-num">64%</span></div>' +
      '<div class="progress"><div class="progress-bar" style="width:64%"></div></div>' +
      '<div class="usage-num mt-1">3.2M / 5.0M tokens</div>' +
      "</div>" +
      '<a class="sidebar-help" href="#" data-help-link>' + icon("help-circle", 16) + "<span>帮助与支持</span></a>" +
      "</div></aside>" +
      '<div class="sidebar-backdrop" data-sidebar-backdrop></div>'
    );
  }

  function topbarHtml(session) {
    var user = session.user;
    var meta = PAGE_META[document.body.dataset.page] || { layer: "智流 FlowMind", title: "" };
    return (
      '<header class="topbar">' +
      '<div class="topbar-left">' +
      '<button class="icon-btn sidebar-toggle" type="button" data-sidebar-toggle aria-label="收起侧边栏">' + icon("panel-left", 18) + "</button>" +
      '<div class="breadcrumb">' +
      '<span class="crumb-root">' + meta.layer + "</span>" +
      '<span class="sep">/</span>' +
      '<span class="current">' + meta.title + "</span>" +
      "</div></div>" +
      '<div class="topbar-right">' +
      '<button class="topbar-search" type="button" data-command-open aria-label="全局搜索">' + icon("search", 15) +
      "<span>搜索功能、文档、流程…</span><span class=\"kbd\">Ctrl K</span></button>" +
      '<button class="icon-btn" type="button" data-theme-open aria-label="外观偏好" data-tip="外观偏好" data-tip-pos="bottom">' + icon("palette", 18) + "</button>" +
      '<button class="icon-btn" type="button" data-lang-quick aria-label="语言" data-tip="语言 / Language" data-tip-pos="bottom">' + icon("globe", 18) + "</button>" +
      '<button class="icon-btn" type="button" data-notify-open aria-label="通知" data-tip="通知" data-tip-pos="bottom">' + icon("bell", 18) +
      '<span class="dot-badge"></span></button>' +
      '<button class="icon-btn" type="button" data-help-open aria-label="帮助" data-tip="帮助" data-tip-pos="bottom">' + icon("help-circle", 18) + "</button>" +
      '<div class="divider-v" style="margin:0 6px"></div>' +
      '<button class="user-chip" type="button" data-user-menu aria-label="用户菜单">' +
      avatarMarkup(user, "") +
      '<span class="user-meta"><span class="user-name">' + user.name + "</span><br>" +
      '<span class="user-role">' + lt(user.dept) + " · " + lt(user.roleLabel) + "</span></span>" +
      icon("chevron-down", 14) +
      "</button></div></header>"
    );
  }

  function bindShell(session) {
    var app = document.querySelector(".app");
    var user = session.user;

    // Sidebar collapse / mobile toggle
    var collapsed = false;
    try {
      collapsed = localStorage.getItem("flowmind_sidebar_collapsed") === "1";
    } catch (e) {}
    document.body.classList.toggle("sidebar-collapsed", collapsed && window.innerWidth > 1024);

    document.querySelectorAll("[data-sidebar-toggle]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (window.innerWidth <= 1024) {
          app.classList.toggle("sidebar-open");
        } else {
          var next = !document.body.classList.contains("sidebar-collapsed");
          document.body.classList.toggle("sidebar-collapsed", next);
          try {
            localStorage.setItem("flowmind_sidebar_collapsed", next ? "1" : "0");
          } catch (e) {}
        }
      });
    });

    var backdrop = document.querySelector("[data-sidebar-backdrop]");
    if (backdrop)
      backdrop.addEventListener("click", function () {
        app.classList.remove("sidebar-open");
      });

    var orgBtn = document.querySelector("[data-org-switch]");
    if (orgBtn)
      orgBtn.addEventListener("click", function () {
        global.FMUI.menu(orgBtn, [
          { html: '<div style="padding:4px 10px 8px"><div class="text-xs muted-2">当前组织</div><div class="fw-600 text-sm" style="margin-top:2px">晨宇科技集团</div></div>' },
          { sep: true },
          { label: "晨宇科技集团", hint: "当前", icon: "check" },
          { label: "晨宇智能制造（子公司）", icon: "building", onClick: function () { global.FMUI.toast("演示环境仅包含集团数据", { type: "info" }); } },
          { sep: true },
          { label: "组织管理", icon: "settings", onClick: function () { location.href = "users.html"; } }
        ]);
      });

    var themeBtn = document.querySelector("[data-theme-open]");
    if (themeBtn) themeBtn.addEventListener("click", function () { global.FMTheme.openPanel(themeBtn); });

    var notifyBtn = document.querySelector("[data-notify-open]");
    var langBtn = document.querySelector("[data-lang-quick]");
    if (langBtn && global.FMI18N) {
      langBtn.addEventListener("click", function () {
        var next = global.FMI18N.getLang() === "en-US" ? "zh-CN" : "en-US";
        function applyLang() { global.FMI18N.setLang(next); }
        if (global.FMAPI && global.FMAPI.live) {
          global.FMAPI.request("/preferences", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ language: next })
          }).then(applyLang).catch(applyLang);
        } else {
          applyLang();
        }
      });
    }

    // 新浏览器首次进入时，以服务端语言偏好为准（每个会话只校正一次）
    if (global.FMI18N && global.FMAPI && global.FMAPI.live) {
      try {
        if (sessionStorage.getItem("fm_lang_synced") !== "1") {
          global.FMAPI.request("/preferences").then(function (p) {
            sessionStorage.setItem("fm_lang_synced", "1");
            if (p.language && p.language !== global.FMI18N.getLang()) {
              global.FMI18N.setLang(p.language);
            }
          }).catch(function () {});
        }
      } catch (e) {}
    }
    if (notifyBtn) {
      var notifyIcon = function (type) {
        if (type === "workflow") return "workflow";
        if (type === "ai_task") return "sparkles";
        return "bell";
      };

      var updateBell = function (unread) {
        var dot = notifyBtn.querySelector(".dot-badge");
        if (dot) dot.style.display = unread > 0 ? "" : "none";
      };

      var refreshBell = function () {
        if (!(global.FMAPI && global.FMAPI.live)) return;
        global.FMAPI.request("/notifications?limit=1")
          .then(function (res) { updateBell(res.unread || 0); })
          .catch(function () {});
      };

      var markRead = function (id) {
        if (!(global.FMAPI && global.FMAPI.live)) return;
        global.FMAPI.request("/notifications/" + id + "/read", { method: "POST" })
          .then(refreshBell)
          .catch(function () {});
      };

      var openAllNotifications = function () {
        if (!(global.FMAPI && global.FMAPI.live)) {
          location.href = "dashboard.html";
          return;
        }
        global.FMAPI.request("/notifications?limit=50").then(function (res) {
          var items = res.items || [];
          var rows = items.length
            ? items.map(function (n) {
                return '<div class="notify-row' + (n.read ? "" : " is-unread") + '" data-link="' + (n.link || "") + '" data-id="' + n.id + '">' +
                  '<span class="notify-dot"></span><div class="notify-body"><div class="notify-title">' + global.FMUI.esc(n.title) + "</div>" +
                  '<div class="notify-text">' + global.FMUI.esc(n.content || "") + "</div>" +
                  '<div class="notify-time">' + n.time + "</div></div></div>";
              }).join("")
            : '<div class="notify-empty">暂无通知</div>';

          global.FMUI.drawer({
            title: "通知中心",
            desc: "共 " + items.length + " 条 · " + (res.unread || 0) + " 条未读",
            body: '<div class="notify-toolbar"><button class="btn btn-secondary btn-sm" type="button" data-read-all>全部标为已读</button></div>' +
              '<div class="notify-list">' + rows + "</div>",
            onMount: function (el, close) {
              var btn = el.querySelector("[data-read-all]");
              if (btn) btn.addEventListener("click", function () {
                global.FMAPI.request("/notifications/read-all", { method: "POST" }).then(function () {
                  el.querySelectorAll(".notify-row").forEach(function (r) { r.classList.remove("is-unread"); });
                  updateBell(0);
                  global.FMUI.toast("已全部标为已读", { type: "success" });
                }).catch(function () {});
              });
              el.querySelectorAll(".notify-row").forEach(function (row) {
                row.addEventListener("click", function () {
                  var id = Number(row.getAttribute("data-id"));
                  var link = row.getAttribute("data-link");
                  markRead(id);
                  if (link) {
                    close();
                    location.href = link;
                  }
                });
              });
            }
          });
        }).catch(function () {
          global.FMUI.toast("通知加载失败", { type: "error" });
        });
      };

      notifyBtn.addEventListener("click", function () {
        if (!(global.FMAPI && global.FMAPI.live)) {
          global.FMUI.menu(notifyBtn, [
            { html: '<div style="padding:4px 10px 8px;display:flex;justify-content:space-between;align-items:center"><span class="fw-600 text-sm">通知</span><span class="badge badge-brand">3 条未读</span></div>' },
            { sep: true },
            { label: "合同审批识别到 1 项高风险条款", hint: "09:15", icon: "alert-triangle", onClick: function () { location.href = "workflows.html"; } },
            { label: "11 月人力成本月报已生成", hint: "09:24", icon: "sparkles", onClick: function () { location.href = "reports.html"; } },
            { label: "王思远入职材料待人工确认", hint: "10:05", icon: "user-check", onClick: function () { location.href = "workflows.html"; } },
            { sep: true },
            { label: "查看全部通知", icon: "bell", onClick: function () { location.href = "dashboard.html"; } }
          ], { width: 300 });
          return;
        }

        global.FMAPI.request("/notifications?limit=6").then(function (res) {
          var unread = res.unread || 0;
          var items = res.items || [];
          var menu = [
            { html: '<div style="padding:4px 10px 8px;display:flex;justify-content:space-between;align-items:center"><span class="fw-600 text-sm">通知</span><span class="badge ' + (unread ? "badge-brand" : "badge-neutral") + '">' + unread + " 条未读</span></div>" },
            { sep: true }
          ];
          if (!items.length) {
            menu.push({ label: "暂无通知", icon: "bell" });
          } else {
            items.forEach(function (n) {
              menu.push({
                label: n.title,
                hint: n.time,
                icon: notifyIcon(n.type),
                onClick: function () {
                  markRead(n.id);
                  if (n.link) location.href = n.link;
                }
              });
            });
          }
          menu.push({ sep: true });
          menu.push({ label: "全部标为已读", icon: "check", onClick: function () {
            global.FMAPI.request("/notifications/read-all", { method: "POST" }).then(function () {
              updateBell(0);
              global.FMUI.toast("已全部标为已读", { type: "success" });
            }).catch(function () {});
          } });
          menu.push({ label: "查看全部通知", icon: "bell", onClick: openAllNotifications });
          global.FMUI.menu(notifyBtn, menu, { width: 320 });
        }).catch(function () {
          global.FMUI.toast("通知加载失败", { type: "error" });
        });
      });

      refreshBell();
    }

    var helpBtn = document.querySelector("[data-help-open]");
    if (helpBtn)
      helpBtn.addEventListener("click", function () {
        global.FMUI.menu(helpBtn, [
          { label: "使用文档", icon: "book-open", onClick: function () { global.FMUI.toast("演示环境中可在 docs/ 查看交付文档", { type: "info" }); } },
          { label: "快捷键", icon: "command", hint: "Ctrl K", onClick: openCommandPalette },
          { label: "联系管理员", icon: "mail", onClick: function () { global.FMUI.toast("已发送消息给系统管理员 周远", { type: "success" }); } },
          { sep: true },
          { label: "关于智流 FlowMind", icon: "info", hint: "v1.0", onClick: function () {
            global.FMUI.modal({
              title: "智流 FlowMind",
              desc: "AI 智能办公与企业流程自动化平台",
              body: '<div class="text-sm muted" style="line-height:1.9"><p>版本：v1.0.0（演示环境）</p><p>技术栈：Python · Flask · MySQL · Redis · LangChain · LangGraph · MCP · Agent</p><p>本环境所有组织、人员与业务数据均为虚构，仅用于产品原型演示。</p></div>',
              footer: '<button class="btn btn-primary" data-close type="button">知道了</button>',
              onMount: function (el, close) { el.querySelector("[data-close]").addEventListener("click", close); }
            });
          } }
        ]);
      });

    var userBtn = document.querySelector("[data-user-menu]");
    if (userBtn)
      userBtn.addEventListener("click", function () {
        var u = global.FMAuth.getUser() || user;
        global.FMUI.menu(userBtn, [
          { html: '<div class="menu-profile">' + avatarMarkup(u, "avatar-lg") + '<div><div class="fw-600 text-sm">' + global.FMUI.esc(u.name) + '</div><div class="text-xs muted-2">' + global.FMUI.esc(u.email) + '</div><div class="badge badge-brand" style="margin-top:6px">' + lt(u.dept) + " · " + lt(u.roleLabel) + "</div></div></div>" },
          { sep: true },
          { label: "个人设置", icon: "user", onClick: function () { location.href = "profile.html"; } },
          { label: "AI 与模型偏好", icon: "sparkles", onClick: function () { location.href = "profile.html?tab=ai"; } },
          { label: "外观偏好", icon: "palette", onClick: function () { global.FMTheme.openPanel(document.querySelector("[data-theme-open]")); } },
          { label: "快捷键", icon: "command", hint: "Ctrl K", onClick: openCommandPalette },
          { sep: true },
          { label: "退出登录", icon: "logout", danger: true, onClick: function () {
            global.FMUI.confirm({
              title: "退出登录",
              message: "退出后需要重新输入账号与验证码，确定退出当前账号吗？",
              okText: "退出登录",
              danger: true
            }).then(function (ok) {
              if (ok) global.FMAuth.logout();
            });
          } }
        ], { width: 260 });
      });

    document.querySelectorAll("[data-command-open]").forEach(function (btn) {
      btn.addEventListener("click", openCommandPalette);
    });

    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openCommandPalette();
      }
    });

    if (new URLSearchParams(location.search).get("denied") === "1") {
      global.FMUI.toast("当前账号没有访问该页面的权限", { type: "error" });
      history.replaceState(null, "", location.pathname);
    }
  }

  /* ---------------- Command palette ---------------- */

  var paletteOpen = false;

  function openCommandPalette() {
    if (paletteOpen) return;
    paletteOpen = true;
    var session = global.FMAuth.getSession();
    var role = session ? session.user.role : "employee";
    var pages = [];
    navItems(role).forEach(function (group) {
      group.items.forEach(function (item) {
        pages.push({ title: item.name, group: group.group, icon: item.icon, href: item.href });
      });
    });
    pages.push({ title: "发起费用报销", group: "快捷操作", icon: "file-text", href: "workflows.html?new=reimburse" });
    pages.push({ title: "生成周报", group: "快捷操作", icon: "sparkles", href: "reports.html?new=weekly" });
    pages.push({ title: "上传并解析文档", group: "快捷操作", icon: "upload", href: "documents.html?upload=1" });
    pages.push({ title: "查看 AI 评测报告", group: "快捷操作", icon: "flask", href: "evaluation.html" });

    var overlay = document.createElement("div");
    overlay.className = "cmd-backdrop";
    overlay.innerHTML =
      '<div class="cmd-panel" role="dialog" aria-modal="true">' +
      '<div class="cmd-head">' + icon("search", 18) +
      '<input class="cmd-input" placeholder="搜索页面、功能或操作…" autocomplete="off">' +
      '<span class="kbd">ESC</span></div>' +
      '<div class="cmd-list"></div>' +
      '<div class="cmd-foot"><span>↑↓ 选择</span><span>Enter 打开</span><span>Esc 关闭</span></div>' +
      "</div>";
    document.body.appendChild(overlay);
    document.documentElement.style.overflow = "hidden";

    var input = overlay.querySelector(".cmd-input");
    var list = overlay.querySelector(".cmd-list");
    var activeIndex = 0;
    var filtered = pages.slice();

    function render() {
      if (!filtered.length) {
        list.innerHTML = '<div class="empty" style="padding:32px 0"><div class="empty-title">没有找到匹配项</div><div class="text-xs">试试搜索「流程」「报表」「AI」</div></div>';
        return;
      }
      list.innerHTML = filtered
        .map(function (p, i) {
          return (
            '<button class="cmd-item' + (i === activeIndex ? " is-active" : "") + '" data-i="' + i + '" type="button">' +
            '<span class="cmd-item-icon">' + icon(p.icon, 16) + "</span>" +
            '<span class="cmd-item-title">' + p.title + "</span>" +
            '<span class="cmd-item-group">' + p.group + "</span>" +
            (i === activeIndex ? icon("corner-down-left", 14) : "") +
            "</button>"
          );
        })
        .join("");
      list.querySelectorAll(".cmd-item").forEach(function (btn) {
        btn.addEventListener("click", function () {
          go(filtered[Number(btn.getAttribute("data-i"))]);
        });
      });
    }

    function go(item) {
      if (!item) return;
      close();
      location.href = item.href;
    }

    function close() {
      if (!paletteOpen) return;
      paletteOpen = false;
      overlay.remove();
      document.documentElement.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    }

    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        activeIndex = Math.min(activeIndex + 1, filtered.length - 1);
        render();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        activeIndex = Math.max(activeIndex - 1, 0);
        render();
      } else if (e.key === "Enter") {
        e.preventDefault();
        go(filtered[activeIndex]);
      }
    }

    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase();
      filtered = pages.filter(function (p) {
        return (p.title + " " + p.group).toLowerCase().indexOf(q) > -1;
      });
      activeIndex = 0;
      render();
    });

    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close();
    });

    document.addEventListener("keydown", onKey);
    render();
    setTimeout(function () { input.focus(); }, 30);
  }

  function rolesForPage(page) {
    var roles = null;
    NAV.forEach(function (group) {
      group.items.forEach(function (item) {
        if (item.id === page) roles = item.roles || ALL;
      });
    });
    return roles;
  }

  /* ---------------- Mount ---------------- */

  function mount() {
    var body = document.body;
    if (body.dataset.shell !== "app") return;

    var page = body.dataset.page || "";
    var roleAttr = body.dataset.roles || "";
    var roles = roleAttr
      ? roleAttr.split(",").map(function (r) { return r.trim(); }).filter(Boolean)
      : rolesForPage(page);
    var session = roles ? global.FMAuth.requireRole(roles) : global.FMAuth.requireAuth();
    if (!session) return;

    var sidebarRoot = document.getElementById("sidebar-root");
    var topbarRoot = document.getElementById("topbar-root");
    if (sidebarRoot) sidebarRoot.innerHTML = sidebarHtml(session, page);
    if (topbarRoot) topbarRoot.innerHTML = topbarHtml(session);

    var meta = PAGE_META[page];
    if (meta) document.title = meta.title + " · 智流 FlowMind";

    global.FMUI.hydrateIcons(document);
    bindShell(session);
    global.FMShell.session = session;
  }

  global.FMShell = { NAV: NAV, PAGE_META: PAGE_META, mount: mount, openCommandPalette: openCommandPalette };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})(window);
