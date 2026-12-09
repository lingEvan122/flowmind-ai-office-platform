/* =========================================================
   Users & permissions page
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var icon = window.icon;
  var data = window.FMData;

  var DEPTS = data.DEPT_TREE[0].children;
  var ROLES = ["系统管理员", "部门主管", "员工"];
  var ROLE_CODES = { "系统管理员": "admin", "部门主管": "manager", "员工": "employee" };
  var MODULES = ["工作台", "AI 助手", "文档", "流程", "数据看板", "用户管理", "审计", "评测"];
  var MODULE_PERMS = [
    ["dashboard:read"],
    ["assistant:use", "report:read", "report:write", "form:write", "knowledge:read", "knowledge:manage"],
    ["document:read", "document:write"],
    ["workflow:read", "workflow:approve", "workflow:design"],
    ["analytics:read"],
    ["user:manage"],
    ["audit:read"],
    ["evaluation:manage"]
  ];
  var ALL_MODULE_PERMS = MODULE_PERMS.reduce(function (acc, arr) { return acc.concat(arr); }, []);

  var DEFAULTS = {
    "系统管理员": [true, true, true, true, true, true, true, true],
    "高管": [true, true, true, true, true, false, true, false],
    "部门主管": [true, true, true, true, true, false, false, false],
    "员工": [true, true, true, true, false, false, false, false],
    "审计员": [true, false, true, false, true, false, true, false],
    "访客": [true, false, true, false, false, false, false, false]
  };

  var users = data.USERS_LIST.map(function (u) { return Object.assign({}, u); });
  var matrix = {};
  ROLES.forEach(function (role) {
    matrix[role] = (DEFAULTS[role] || MODULES.map(function () { return false; })).slice();
  });

  var state = {
    dept: "人力资源部",
    q: "",
    role: "",
    tab: "list",
    orgOpen: true,
    deletionItems: [],
    rolePerms: {}
  };

  var els = {
    tree: document.getElementById("orgTree"),
    foot: document.getElementById("orgFoot"),
    pane: document.getElementById("userPane"),
    tabCount: document.getElementById("userTabCount"),
    deletionCount: document.getElementById("deletionTabCount")
  };

  function roleBadge(role) {
    if (role === "系统管理员") return "badge-brand";
    if (role === "高管") return "badge-warning";
    if (role === "部门主管") return "badge-info";
    if (role === "审计员") return "badge-success";
    if (role === "访客") return "badge-outline";
    return "badge-neutral";
  }

  function deptOf(name) {
    return DEPTS.filter(function (d) { return d.name === name; })[0] || null;
  }

  function findUser(account) {
    return users.filter(function (u) { return u.account === account; })[0] || null;
  }

  function filteredUsers() {
    var q = state.q.toLowerCase();
    return users.filter(function (u) {
      if (state.dept && u.dept !== state.dept) return false;
      if (state.role && u.role !== state.role) return false;
      if (q) {
        var text = (u.name + " " + u.account + " " + u.dept + " " + u.title + " " + u.role).toLowerCase();
        if (text.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  /* ---------------- Org tree ---------------- */

  function renderTree() {
    var root = data.DEPT_TREE[0];
    var html =
      '<button class="u-org-node u-org-root' + (state.dept ? "" : " is-active") + '" type="button" data-root-toggle>' +
      icon("building", 15) +
      "<span>" + root.name + "</span>" +
      '<span class="u-org-count">' + Number(root.count).toLocaleString() + "</span>" +
      '<span class="u-org-chevron' + (state.orgOpen ? "" : " is-closed") + '">' + icon("chevron-down", 14) + "</span></button>";

    if (state.orgOpen) {
      html += '<div class="u-org-children">' + DEPTS.map(function (d) {
        return (
          '<button class="u-org-node u-org-dept' + (state.dept === d.name ? " is-active" : "") + '" type="button" data-dept="' + ui.esc(d.name) + '">' +
          '<span class="u-dot"></span><span>' + d.name + "</span>" +
          '<span class="u-org-count">' + d.count + "</span></button>"
        );
      }).join("") + "</div>";
    }

    els.tree.innerHTML = html;

    if (state.dept) {
      var dept = deptOf(state.dept);
      els.foot.textContent = "当前：" + state.dept + " · " + (dept ? dept.count : 0) + " 人";
    } else {
      els.foot.textContent = "当前：全集团 · " + Number(root.count).toLocaleString() + " 人";
    }
  }

  /* ---------------- List pane ---------------- */

  function toolbarHtml() {
    var roleOptions = ['<option value="">全部角色</option>'].concat(ROLES.map(function (r) {
      return '<option value="' + r + '"' + (state.role === r ? " selected" : "") + ">" + r + "</option>";
    })).join("");

    return (
      '<div class="u-toolbar">' +
      '<div class="toolbar-search">' + icon("search", 14) +
      '<input type="text" id="userSearch" value="' + ui.esc(state.q) + '" placeholder="搜索姓名 / 账号 / 部门" autocomplete="off" /></div>' +
      '<select class="toolbar-select" id="roleFilter">' + roleOptions + "</select>" +
      '<div class="toolbar-spacer"></div><span class="toolbar-count" id="userCount">共 0 名用户</span></div>'
    );
  }

  function renderListPane() {
    els.pane.innerHTML =
      toolbarHtml() +
      '<div class="u-table-wrap"><table class="data-table"><thead><tr>' +
      "<th>用户</th><th>部门</th><th>角色</th><th>状态</th><th>最近登录</th><th style=\"text-align:right\">操作</th>" +
      '</tr></thead><tbody id="userRows"></tbody></table></div>';
  }

  function rowHtml(u) {
    var on = u.status === "启用";
    return (
      '<tr data-account="' + ui.esc(u.account) + '"><td><div class="cell-user"><span class="avatar" data-tone="' + u.tone + '">' + ui.esc(u.initials) + "</span>" +
      '<div><div class="u-user-name">' + ui.esc(u.name) + '</div><div class="u-user-account">@' + ui.esc(u.account) + "</div></div></div></td>" +
      "<td>" + ui.esc(u.dept) + "</td>" +
      '<td><span class="badge ' + roleBadge(u.role) + '">' + u.role + "</span></td>" +
      '<td><div class="u-status-cell"><label class="switch"><input type="checkbox" data-status="' + u.account + '"' + (on ? " checked" : "") + '><span class="track"></span></label>' +
      '<span class="u-status-label' + (on ? "" : " is-off") + '" data-status-label="' + u.account + '">' + u.status + "</span></div></td>" +
      "<td>" + u.last + "</td>" +
      '<td><div class="u-actions"><button class="icon-btn btn-sm" type="button" data-edit="' + u.account + '" data-tip="编辑用户">' + icon("edit", 15) + "</button>" +
      '<button class="icon-btn btn-sm" type="button" data-more="' + u.account + '" data-tip="更多操作">' + icon("more-horizontal", 15) + "</button></div></td></tr>"
    );
  }

  function paintRows() {
    var rows = document.getElementById("userRows");
    if (!rows) return;
    var list = filteredUsers();

    els.tabCount.textContent = list.length;
    var countEl = document.getElementById("userCount");
    if (countEl) {
      countEl.textContent = "共 " + list.length + " 名用户" + (state.dept ? " · " + state.dept : "");
    }

    if (!list.length) {
      rows.innerHTML = '<tr><td colspan="6"><div class="u-empty"><b>没有匹配的用户</b>调整部门、角色或搜索关键词后重试</div></td></tr>';
      return;
    }
    rows.innerHTML = list.map(rowHtml).join("");
  }

  /* ---------------- Roles pane ---------------- */

  function renderRolesPane() {
    var head = ROLES.map(function (r) { return "<th>" + r + "</th>"; }).join("");
    var body = MODULES.map(function (name, mi) {
      return "<tr><td>" + name + "</td>" + ROLES.map(function (role) {
        return '<td><input class="u-matrix-check" type="checkbox" data-role="' + role + '" data-module="' + mi + '"' +
          (matrix[role][mi] ? " checked" : "") + " /></td>";
      }).join("") + "</tr>";
    }).join("");

    els.pane.innerHTML =
      '<div class="u-matrix-head"><div><div class="u-matrix-title">角色权限矩阵</div>' +
      '<div class="u-matrix-sub">勾选角色可访问的功能模块，保存后立即生效</div></div>' +
      '<button class="btn btn-primary btn-sm" type="button" id="savePerms">' + icon("check", 14) + " 保存权限</button></div>" +
      '<div class="u-matrix-wrap"><table class="data-table u-matrix"><thead><tr><th>模块</th>' + head +
      "</tr></thead><tbody>" + body + "</tbody></table></div>" +
      '<div class="u-note">' + icon("lock", 13) + "<span>数据权限按组织架构自动继承：部门主管仅能查看本部门及下级数据；用户管理、审计与评测为敏感模块，开通需二次审批。</span></div>";
  }

  /* ---------------- 注销申请 ---------------- */

  function fmtRequested(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    return isNaN(d.getTime()) ? "—" : d.toLocaleString("zh-CN", { hour12: false });
  }

  function loadDeletionRequests() {
    if (!(window.FMAPI && window.FMAPI.live)) {
      state.deletionItems = [];
      if (els.deletionCount) els.deletionCount.textContent = "0";
      if (state.tab === "deletion") renderPane();
      return;
    }
    window.FMAPI.request("/deletion-requests")
      .then(function (res) {
        state.deletionItems = res.items || [];
        if (els.deletionCount) els.deletionCount.textContent = String(state.deletionItems.length);
        if (state.tab === "deletion") renderPane();
      })
      .catch(function () {});
  }

  function renderDeletionPane() {
    if (!(window.FMAPI && window.FMAPI.live)) {
      els.pane.innerHTML = '<div class="empty-block">连接真实后端后可查看注销申请</div>';
      return;
    }
    var items = state.deletionItems;
    if (!items.length) {
      els.pane.innerHTML = '<div class="empty-block">暂无待处理的注销申请</div>';
      return;
    }
    els.pane.innerHTML =
      '<div class="u-table-wrap"><table class="data-table"><thead><tr>' +
      "<th>用户</th><th>账号</th><th>部门</th><th>角色</th><th>申请时间</th><th>操作</th></tr></thead><tbody>" +
      items.map(function (u) {
        return "<tr><td><div class=\"cell-user\"><span class=\"avatar\" data-tone=\"" + (u.tone || 1) + "\">" + u.initials + "</span>" +
          "<div><div class=\"cell-user-name\">" + ui.esc(u.name) + "</div><div class=\"text-xs muted-2\">" + ui.esc(u.email || "") + "</div></div></div></td>" +
          "<td>" + ui.esc(u.account) + "</td><td>" + ui.esc(u.dept) + "</td><td>" + u.role + "</td>" +
          "<td>" + fmtRequested(u.requested_at) + "</td>" +
          '<td><div class="cell-actions"><button class="btn btn-secondary btn-sm" type="button" data-deletion-reject="' + u.id + '">驳回</button>' +
          '<button class="btn btn-outline-danger btn-sm" type="button" data-deletion-approve="' + u.id + '">通过并停用</button></div></td></tr>';
      }).join("") + "</tbody></table></div>";
  }

  /* ---------------- 角色权限 ---------------- */

  function loadRolePermissions() {
    if (!(window.FMAPI && window.FMAPI.live)) return;
    window.FMAPI.request("/role-permissions")
      .then(function (res) {
        var roles = res.roles || {};
        ROLES.forEach(function (label) {
          var code = ROLE_CODES[label];
          var perms = roles[code] || [];
          state.rolePerms[code] = perms.slice();
          matrix[label] = MODULE_PERMS.map(function (group) {
            return group.some(function (p) { return perms.indexOf(p) > -1; });
          });
        });
        if (state.tab === "roles") renderPane();
      })
      .catch(function () {});
  }

  function saveRolePermissions() {
    var payload = { roles: {} };
    ROLES.forEach(function (label) {
      var code = ROLE_CODES[label];
      var kept = (state.rolePerms[code] || []).filter(function (p) {
        return ALL_MODULE_PERMS.indexOf(p) === -1;
      });
      var selected = [];
      MODULE_PERMS.forEach(function (group, i) {
        if (matrix[label][i]) selected = selected.concat(group);
      });
      payload.roles[code] = kept.concat(selected);
    });
    if (!(window.FMAPI && window.FMAPI.live)) {
      ui.toast("权限已保存（演示模式）", { type: "success" });
      return;
    }
    window.FMAPI.request("/role-permissions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (res) {
      Object.keys(res.roles || {}).forEach(function (code) { state.rolePerms[code] = res.roles[code]; });
      ui.toast("权限已保存", { type: "success", desc: "角色权限已实时生效" });
    }).catch(function (err) {
      ui.toast("保存失败", { type: "error", desc: err.message || "请稍后重试" });
    });
  }

  /* ---------------- Tabs ---------------- */

  function renderTabs() {
    document.querySelectorAll("#userTabs .tab").forEach(function (tab) {
      tab.classList.toggle("is-active", tab.getAttribute("data-tab") === state.tab);
    });
  }

  function renderPane() {
    if (state.tab === "list") {
      renderListPane();
      paintRows();
    } else if (state.tab === "roles") {
      renderRolesPane();
    } else {
      renderDeletionPane();
    }
  }

  function renderAll() {
    renderTree();
    renderTabs();
    renderPane();
  }

  /* ---------------- User modal ---------------- */

  function openUserModal(account) {
    var editing = account ? findUser(account) : null;
    var deptOptions = DEPTS.map(function (d) {
      var selected = editing ? editing.dept === d.name : state.dept === d.name;
      return '<option' + (selected ? " selected" : "") + ">" + d.name + "</option>";
    }).join("");
    var roleOptions = ROLES.map(function (r) {
      var selected = editing ? editing.role === r : r === "员工";
      return '<option' + (selected ? " selected" : "") + ">" + r + "</option>";
    }).join("");

    ui.modal({
      title: editing ? "编辑用户" : "新增用户",
      desc: editing ? "修改账号所属部门与角色，保存后立即生效" : "创建账号后系统将发送激活邮件",
      size: "sm",
      body:
        '<div class="field"><label class="field-label">姓名 <span class="req">*</span></label>' +
        '<input class="input" id="userName" value="' + (editing ? ui.esc(editing.name) : "") + '" placeholder="请输入真实姓名" autocomplete="off" /></div>' +
        '<div class="field mt-4"><label class="field-label">账号 <span class="req">*</span></label>' +
        '<input class="input" id="userAccount" value="' + (editing ? ui.esc(editing.account) : "") + '" placeholder="例如：zhangsan"' +
        (editing ? " disabled" : "") + ' autocomplete="off" /></div>' +
        '<div class="field mt-4"><label class="field-label">所属部门</label><select class="select" id="userDept">' + deptOptions + "</select></div>" +
        '<div class="field mt-4"><label class="field-label">角色</label><select class="select" id="userRole">' + roleOptions + "</select></div>",
      footer:
        '<button class="btn btn-secondary" data-cancel type="button">取消</button>' +
        '<button class="btn btn-primary" data-save type="button">' + (editing ? "保存修改" : "创建用户") + "</button>",
      onMount: function (el, close) {
        el.querySelector("[data-cancel]").addEventListener("click", close);
        el.querySelector("[data-save]").addEventListener("click", function () {
          var name = el.querySelector("#userName").value.trim();
          var acc = el.querySelector("#userAccount").value.trim();
          var dept = el.querySelector("#userDept").value;
          var role = el.querySelector("#userRole").value;

          if (!name || !acc) {
            ui.toast("请填写姓名与账号", { type: "info" });
            return;
          }
          if (acc.indexOf(" ") > -1) {
            ui.toast("账号不能包含空格", { type: "info" });
            return;
          }

          if (editing) {
            editing.name = name;
            editing.initials = name.charAt(0);
            editing.dept = dept;
            editing.role = role;
            editing.title = role === "部门主管" ? "部门主管" : role === "系统管理员" ? "平台管理员" : editing.title;
            renderAll();
            close();
            ui.toast("用户已更新", { type: "success", desc: name + " · " + dept + " · " + role });
            return;
          }

          var exists = users.filter(function (u) { return u.account === acc; })[0];
          if (exists) {
            ui.toast("账号已存在", { type: "error", desc: "请更换登录账号" });
            return;
          }

          var user = {
            name: name,
            account: acc,
            dept: dept,
            title: role === "系统管理员" ? "平台管理员" : role,
            role: role,
            status: "启用",
            last: "刚刚",
            tone: (users.length % 5) + 1,
            initials: name.charAt(0)
          };
          users.unshift(user);
          state.dept = dept;
          state.role = "";
          state.q = "";
          state.tab = "list";
          renderAll();
          close();
          ui.toast("用户已创建", { type: "success", desc: name + " · 激活邮件已发送" });
        });

        setTimeout(function () {
          var nameInput = el.querySelector("#userName");
          if (nameInput) nameInput.focus();
        }, 60);
      }
    });
  }

  /* ---------------- Events ---------------- */

  els.tree.addEventListener("click", function (e) {
    var rootBtn = e.target.closest("[data-root-toggle]");
    if (rootBtn) {
      state.orgOpen = !state.orgOpen;
      state.dept = "";
      state.q = "";
      state.role = "";
      renderAll();
      return;
    }
    var deptBtn = e.target.closest("[data-dept]");
    if (deptBtn) {
      state.dept = deptBtn.getAttribute("data-dept");
      state.q = "";
      state.role = "";
      renderAll();
    }
  });

  document.getElementById("userTabs").addEventListener("click", function (e) {
    var tab = e.target.closest("[data-tab]");
    if (!tab) return;
    state.tab = tab.getAttribute("data-tab");
    renderTabs();
    renderPane();
  });

  els.pane.addEventListener("input", function (e) {
    if (e.target.id !== "userSearch") return;
    state.q = e.target.value.trim();
    paintRows();
  });

  els.pane.addEventListener("change", function (e) {
    if (e.target.id === "roleFilter") {
      state.role = e.target.value;
      paintRows();
      return;
    }

    var check = e.target.closest(".u-matrix-check");
    if (check) {
      var role = check.getAttribute("data-role");
      var mi = Number(check.getAttribute("data-module"));
      if (matrix[role]) matrix[role][mi] = check.checked;
      return;
    }

    var sw = e.target.closest("[data-status]");
    if (!sw) return;
    var user = findUser(sw.getAttribute("data-status"));
    if (!user) return;
    var label = els.pane.querySelector('[data-status-label="' + user.account + '"]');

    if (user.name === "李萌") {
      sw.checked = false;
      sw.disabled = true;
      user.status = "已停用";
      if (label) {
        label.textContent = "已停用";
        label.classList.add("is-off");
      }
      ui.toast("李萌账号已暂时禁用", { type: "info", desc: "如需恢复请联系系统管理员审批" });
      setTimeout(function () {
        if (sw.isConnected) sw.disabled = false;
      }, 2600);
      return;
    }

    user.status = sw.checked ? "启用" : "已停用";
    if (label) {
      label.textContent = user.status;
      label.classList.toggle("is-off", !sw.checked);
    }
    ui.toast(sw.checked ? "账号已启用" : "账号已停用", {
      type: sw.checked ? "success" : "info",
      desc: user.name + " · " + user.dept
    });
  });

  els.pane.addEventListener("click", function (e) {
    if (e.target.closest("#savePerms")) {
      saveRolePermissions();
      return;
    }

    var approve = e.target.closest("[data-deletion-approve]");
    if (approve) {
      var aid = Number(approve.getAttribute("data-deletion-approve"));
      var target = state.deletionItems.filter(function (x) { return x.id === aid; })[0];
      ui.confirm({
        title: "通过注销申请",
        message: "将停用「" + (target ? target.name : "该用户") + "」的账号，并立即退出其所有登录会话。确定通过吗？",
        okText: "通过并停用",
        danger: true
      }).then(function (ok) {
        if (!ok) return;
        window.FMAPI.request("/deletion-requests/" + aid + "/approve", { method: "POST" })
          .then(function () {
            loadDeletionRequests();
            ui.toast("已通过注销申请", { type: "success", desc: "账号已停用" });
          })
          .catch(function (err) {
            ui.toast("操作失败", { type: "error", desc: err.message || "请稍后重试" });
          });
      });
      return;
    }

    var reject = e.target.closest("[data-deletion-reject]");
    if (reject) {
      var rid = Number(reject.getAttribute("data-deletion-reject"));
      window.FMAPI.request("/deletion-requests/" + rid + "/reject", { method: "POST" })
        .then(function () {
          loadDeletionRequests();
          ui.toast("已驳回注销申请", { type: "info" });
        })
        .catch(function (err) {
          ui.toast("操作失败", { type: "error", desc: err.message || "请稍后重试" });
        });
      return;
    }

    var edit = e.target.closest("[data-edit]");
    if (edit) {
      openUserModal(edit.getAttribute("data-edit"));
      return;
    }

    var more = e.target.closest("[data-more]");
    if (more) {
      var account = more.getAttribute("data-more");
      var user = findUser(account);
      if (!user) return;
      ui.menu(more, [
        { label: "查看权限", icon: "shield", onClick: function () {
          ui.toast("权限详情", { type: "info", desc: user.name + " · " + user.role + " · " + user.dept });
        } },
        { label: "重置密码", icon: "key", onClick: function () {
          ui.toast("密码重置邮件已发送", { type: "success", desc: user.name + " · " + user.account });
        } },
        { label: "查看操作日志", icon: "list", onClick: function () {
          ui.toast("演示环境暂未接入用户级日志", { type: "info" });
        } },
        { sep: true },
        { label: "停用账号", icon: "lock", danger: true, onClick: function () {
          user.status = "已停用";
          paintRows();
          ui.toast("账号已停用", { type: "success", desc: user.name });
        } }
      ]);
    }
  });

  document.getElementById("addUserBtn").addEventListener("click", function () { openUserModal(); });

  document.getElementById("exportUsersBtn").addEventListener("click", function () {
    ui.toast("用户清单已导出", { type: "success", desc: "用户与权限_2026-12-07.xlsx" });
  });

  renderAll();
  loadDeletionRequests();
  loadRolePermissions();
})();
