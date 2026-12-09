/* =========================================================
   FlowMind API client — 真实后端接入，失败自动回退 Mock
   ========================================================= */
(function (global) {
  "use strict";

  // 登录态由服务端 HttpOnly Cookie 承载，前端不再持久化 token
  var token = "";

  // 后端直出时（任意端口，除 8765 静态 Mock 模式）走同源 /api
  var isBackendOrigin = location.port !== "8765";
  var base = isBackendOrigin
    ? "/api"
    : location.protocol + "//" + location.hostname + ":8000/api";

  var ROLE_LABEL = {
    employee: "员工",
    manager: "部门主管",
    admin: "系统管理员",
    executive: "高管"
  };

  function setToken(value) {
    token = value || "";
    // 仅保留在内存中，不再写入 localStorage
    try { localStorage.removeItem("flowmind_token"); } catch (e) {}
  }

  function getToken() {
    return token;
  }

  function headers(extra) {
    var h = extra || {};
    if (token) h.Authorization = "Bearer " + token;
    return h;
  }

  function isLoginPage() {
    return location.pathname === "/" || /index\.html$/.test(location.pathname);
  }

  /* 会话过期（Cookie 失效但本地仍有会话）时清理本地状态并回登录页，避免各页面只报 401。 */
  function expireSession() {
    try {
      localStorage.removeItem("flowmind_session");
      localStorage.removeItem("flowmind_user");
      sessionStorage.removeItem("flowmind_bootstrap_v1");
      sessionStorage.removeItem("fm_lang_synced");
    } catch (e) {}
    if (isLoginPage()) return;
    var root = (document.body && document.body.dataset.root) || "";
    var page = location.pathname.split("/").pop() || "dashboard.html";
    location.replace(root + "index.html?redirect=" + encodeURIComponent(page) + "&expired=1");
  }

  async function request(path, options) {
    options = options || {};
    var res = await fetch(base + path, {
      method: options.method || "GET",
      headers: headers(options.headers || {}),
      body: options.body,
      credentials: "include"
    });
    var data = null;
    try {
      data = await res.json();
    } catch (e) {}
    if (!res.ok) {
      if (res.status === 401 && !isLoginPage() && path.indexOf("/auth/") !== 0) expireSession();
      var msg = (data && (data.detail || data.message)) || "请求失败（" + res.status + "）";
      var err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    if ((options.method || "GET").toUpperCase() !== "GET") {
      try { sessionStorage.removeItem(BOOT_CACHE_KEY); } catch (e) {}
    }
    return data;
  }

  async function download(path, filename) {
    var res = await fetch(base + path, { headers: headers(), credentials: "include" });
    if (!res.ok) throw new Error("下载失败（" + res.status + "）");
    var blob = await res.blob();
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename || "export.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  }

  function buildSession(user) {
    return {
      userId: user.account,
      loginAt: Date.now(),
      user: {
        id: user.id,
        account: user.account,
        name: user.name,
        role: user.role,
        roleLabel: ROLE_LABEL[user.role] || user.role,
        title: user.title,
        dept: user.dept,
        email: user.email || user.account + "@chenyu-tech.com",
        tone: user.tone || 1,
        avatar: user.avatar || "",
        initials: user.initials || user.name.slice(0, 1)
      }
    };
  }

  async function fetchCaptcha() {
    return request("/auth/captcha");
  }

  function storeLogin(data) {
    setToken(data.access_token);
    try { sessionStorage.removeItem("flowmind_bootstrap_v1"); } catch (e) {}
    try {
      localStorage.setItem("flowmind_session", JSON.stringify(buildSession(data.user)));
      localStorage.setItem("flowmind_user", JSON.stringify(data.user));
      sessionStorage.removeItem("fm_lang_synced");
    } catch (e) {}
  }

  async function login(account, password, captchaId, captcha) {
    var data = await request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        account: account,
        password: password,
        captcha_id: captchaId,
        captcha: captcha
      })
    });
    if (!data.mfa_required) storeLogin(data);
    return data;
  }

  async function verifyMfa(mfaToken, code) {
    var data = await request("/auth/mfa/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mfa_token: mfaToken, code: code })
    });
    storeLogin(data);
    return data;
  }

  async function me() {
    return request("/auth/me");
  }

  async function adoptSession() {
    var account = await me();
    storeLogin({ access_token: "", user: account });
    return account;
  }

  async function logout() {
    try {
      await request("/auth/logout", { method: "POST" });
    } catch (e) {}
    setToken("");
    try {
      localStorage.removeItem("flowmind_session");
      localStorage.removeItem("flowmind_user");
      sessionStorage.removeItem("fm_lang_synced");
    } catch (e) {}
  }

  function mergeBootstrap(data) {
    if (!global.FMData || !data) return;
    Object.keys(data).forEach(function (key) {
      if (data[key] != null) global.FMData[key] = data[key];
    });
  }

  /* 同步拉取 bootstrap：首次（无缓存）同步一次，之后用会话内缓存瞬时渲染 + 后台异步刷新。
     只在同源（8000 端口）下执行；静态 8765 端口自动回退 Mock。 */
  var BOOT_CACHE_KEY = "flowmind_bootstrap_v1";

  function _sessionAccount() {
    try {
      var s = JSON.parse(localStorage.getItem("flowmind_session") || "null");
      return s && s.user ? s.user.account : "";
    } catch (e) {
      return "";
    }
  }

  function _readBootCache() {
    try {
      var raw = sessionStorage.getItem(BOOT_CACHE_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (!obj || !obj.account || obj.account !== _sessionAccount()) return null;
      return obj.data;
    } catch (e) {
      return null;
    }
  }

  function _writeBootCache(data) {
    try {
      var acct = _sessionAccount();
      if (acct) sessionStorage.setItem(BOOT_CACHE_KEY, JSON.stringify({ account: acct, data: data }));
    } catch (e) {}
  }

  function refreshBootstrapAsync() {
    try {
      fetch(base + "/bootstrap", { credentials: "include" })
        .then(function (r) {
          if (r.status === 401) {
            expireSession();
            return null;
          }
          return r.ok ? r.json() : null;
        })
        .then(function (data) {
          if (!data) return;
          mergeBootstrap(data);
          _writeBootCache(data);
          try { global.dispatchEvent(new CustomEvent("fmdata:refresh", { detail: data })); } catch (e) {}
        })
        .catch(function () {});
    } catch (e) {}
  }

  function bootstrapSync() {
    if (!isBackendOrigin) return false;
    // 登录页不探测会话，避免未登录时在控制台产生 401 噪音
    if (location.pathname === "/" || /index\.html$/.test(location.pathname)) return false;
    var cached = _readBootCache();
    if (cached) {
      mergeBootstrap(cached);
      refreshBootstrapAsync();
      return true;
    }
    try {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", base + "/bootstrap", false);
      xhr.withCredentials = true;
      xhr.send(null);
      if (xhr.status === 200) {
        var data = JSON.parse(xhr.responseText);
        mergeBootstrap(data);
        _writeBootCache(data);
        return true;
      }
      if (xhr.status === 401) expireSession();
    } catch (e) {}
    return false;
  }

  var live = bootstrapSync();

  async function streamChat(payload, handlers) {
    handlers = handlers || {};
    var res = await fetch(base + "/chat/stream", {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
      credentials: "include"
    });
    if (!res.ok || !res.body) {
      var msg = "AI 服务暂不可用";
      try {
        var j = await res.json();
        msg = j.detail || msg;
      } catch (e) {}
      throw new Error(msg);
    }
    var reader = res.body.getReader();
    var decoder = new TextDecoder("utf-8");
    var buffer = "";
    while (true) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      var parts = buffer.split("\n\n");
      buffer = parts.pop();
      parts.forEach(function (part) {
        var event = "message";
        var data = "";
        part.split("\n").forEach(function (line) {
          if (line.indexOf("event:") === 0) event = line.slice(6).trim();
          if (line.indexOf("data:") === 0) data += line.slice(5).trim();
        });
        if (!data) return;
        var obj = null;
        try {
          obj = JSON.parse(data);
        } catch (e) {}
        if (handlers[event]) handlers[event](obj || {});
        if (handlers.any) handlers.any(event, obj || {});
      });
    }
  }

  async function uploadDocument(file, kbId, owner) {
    var form = new FormData();
    form.append("file", file);
    form.append("kb_id", String(kbId || 1));
    form.append("owner", owner || "人力资源部");
    return request("/documents", { method: "POST", body: form });
  }

  global.FMAPI = {
    base: base,
    isBackendOrigin: isBackendOrigin,
    live: live,
    getToken: getToken,
    setToken: setToken,
    request: request,
    download: download,
    fetchCaptcha: fetchCaptcha,
    login: login,
    verifyMfa: verifyMfa,
    me: me,
    adoptSession: adoptSession,
    logout: logout,
    bootstrapSync: bootstrapSync,
    mergeBootstrap: mergeBootstrap,
    streamChat: streamChat,
    uploadDocument: uploadDocument,
    documents: function (query) {
      return request("/documents" + (query || ""));
    },
    documentDetail: function (id) {
      return request("/documents/" + id);
    },
    deleteDocument: function (id) {
      return request("/documents/" + id, { method: "DELETE" });
    },
    workflows: function (query) {
      return request("/workflows" + (query || ""));
    },
    workflowDetail: function (id) {
      return request("/workflows/" + encodeURIComponent(id));
    },
    createWorkflow: function (payload) {
      return request("/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    },
    approveWorkflow: function (id, comment) {
      return request("/workflows/" + encodeURIComponent(id) + "/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: comment || "" })
      });
    },
    rejectWorkflow: function (id, comment) {
      return request("/workflows/" + encodeURIComponent(id) + "/reject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: comment || "" })
      });
    },
    generateReport: function (payload) {
      return request("/reports/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    },
    reports: function () {
      return request("/reports");
    },
    users: function () {
      return request("/users");
    },
    auditLogs: function () {
      return request("/audit-logs");
    },
    analytics: function () {
      return request("/analytics/overview");
    },
    evalRuns: function () {
      return request("/eval/runs");
    },
    platform: function () {
      return request("/platform/summary");
    }
  };
})(window);
