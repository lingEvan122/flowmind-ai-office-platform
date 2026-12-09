/* =========================================================
   FlowMind Auth — demo session / role guard
   ========================================================= */
(function (global) {
  "use strict";

  var SESSION_KEY = "flowmind_session";
  var REMEMBER_KEY = "flowmind_remember";
  var LOCK_KEY = "flowmind_login_lock";
  var MAX_ATTEMPTS = 5;
  var LOCK_SECONDS = 300;

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key) || "null");
    } catch (e) {
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  function remove(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  }

  function getSession() {
    var s = read(SESSION_KEY);
    if (!s || !s.userId) return null;
    var baseUser = (global.FMData && global.FMData.USERS && global.FMData.USERS[s.userId]) || {};
    var user = Object.assign({}, baseUser, s.user || {});
    if (!user.account) return null;
    return {
      userId: s.userId,
      loginAt: s.loginAt,
      lastLogin: s.lastLogin,
      user: user
    };
  }

  function getUser() {
    var s = getSession();
    return s ? s.user : null;
  }

  function login(account, password) {
    var user = null;
    var users = (global.FMData && global.FMData.USERS) || {};
    var key = String(account || "").trim().toLowerCase();
    Object.keys(users).forEach(function (k) {
      if (users[k].account.toLowerCase() === key || users[k].email.toLowerCase() === key) {
        user = users[k];
      }
    });

    if (!user) return { ok: false, error: "账号不存在，请使用演示账号或联系管理员" };
    if (user.password !== password) return { ok: false, error: "密码不正确，请重新输入" };

    var previous = read(SESSION_KEY);
    write(SESSION_KEY, {
      userId: user.id,
      loginAt: Date.now(),
      lastLogin: previous && previous.loginAt ? previous.loginAt : null
    });
    write(REMEMBER_KEY, { account: user.account });
    remove(LOCK_KEY);
    return { ok: true, user: user };
  }

  function logout() {
    try {
      if (global.FMAPI && global.FMAPI.logout) global.FMAPI.logout();
    } catch (e) {}
    remove(SESSION_KEY);
    remove("flowmind_token");
    remove("flowmind_user");
    try { sessionStorage.removeItem("flowmind_bootstrap_v1"); } catch (e) {}
    try { sessionStorage.removeItem("fm_lang_synced"); } catch (e) {}
    var root = (document.body && document.body.dataset.root) || "";
    location.href = root + "index.html";
  }

  function requireAuth() {
    var session = getSession();
    if (!session) {
      var root = (document.body && document.body.dataset.root) || "";
      var redirect = encodeURIComponent(location.pathname.split("/").pop() || "dashboard.html");
      location.replace(root + "index.html?redirect=" + redirect);
      return null;
    }
    return session;
  }

  function requireRole(roles) {
    var session = requireAuth();
    if (!session) return null;
    if (!roles || !roles.length) return session;
    if (session.user.role === "admin") return session;
    if (roles.indexOf(session.user.role) === -1) {
      location.replace("dashboard.html?denied=1");
      return null;
    }
    return session;
  }

  function getLock() {
    var lock = read(LOCK_KEY);
    if (!lock || !lock.until) return null;
    if (Date.now() > lock.until) {
      remove(LOCK_KEY);
      return null;
    }
    return { attempts: lock.attempts || 0, until: lock.until, seconds: Math.ceil((lock.until - Date.now()) / 1000) };
  }

  function recordFailure() {
    var lock = read(LOCK_KEY) || { attempts: 0, until: 0 };
    lock.attempts = (lock.attempts || 0) + 1;
    if (lock.attempts >= MAX_ATTEMPTS) {
      lock.until = Date.now() + LOCK_SECONDS * 1000;
    }
    write(LOCK_KEY, lock);
    return {
      attempts: lock.attempts,
      remaining: Math.max(0, MAX_ATTEMPTS - lock.attempts),
      locked: lock.attempts >= MAX_ATTEMPTS,
      seconds: LOCK_SECONDS
    };
  }

  function getRemembered() {
    return read(REMEMBER_KEY);
  }

  global.FMAuth = {
    getSession: getSession,
    getUser: getUser,
    login: login,
    logout: logout,
    requireAuth: requireAuth,
    requireRole: requireRole,
    getRemembered: getRemembered,
    getLock: getLock,
    recordFailure: recordFailure,
    MAX_ATTEMPTS: MAX_ATTEMPTS
  };
})(window);
