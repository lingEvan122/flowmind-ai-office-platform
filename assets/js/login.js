/* =========================================================
   Login page — captcha / validation / demo accounts
   ========================================================= */
(function () {
  "use strict";

  var ui = window.FMUI;
  var auth = window.FMAuth;
  var data = window.FMData;

  var CHAR_POOL = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  var captchaCode = "";

  var form = document.getElementById("loginForm");
  var accountInput = document.getElementById("account");
  var passwordInput = document.getElementById("password");
  var captchaInput = document.getElementById("captcha");
  var rememberInput = document.getElementById("remember");
  var loginBtn = document.getElementById("loginBtn");
  var loginError = document.getElementById("loginError");
  var loginErrorText = document.getElementById("loginErrorText");
  var accountField = document.getElementById("accountField");
  var passwordField = document.getElementById("passwordField");
  var captchaField = document.getElementById("captchaField");
  var accountError = document.getElementById("accountError");
  var passwordError = document.getElementById("passwordError");
  var captchaError = document.getElementById("captchaError");
  var canvas = document.getElementById("captchaCanvas");
  var captchaBox = document.getElementById("captchaBox");
  var lockTimer = null;
  var submitting = false;
  var serverCaptcha = false;
  var captchaId = "";

  /* ---------------- Captcha ---------------- */

  function randomCode() {
    var out = "";
    for (var i = 0; i < 4; i++) {
      out += CHAR_POOL.charAt(Math.floor(Math.random() * CHAR_POOL.length));
    }
    return out;
  }

  function drawCaptcha() {
    captchaCode = randomCode();
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;

    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#f3f7fe");
    bg.addColorStop(1, "#e6eefb");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // subtle grid
    ctx.strokeStyle = "rgba(29,78,216,0.06)";
    ctx.lineWidth = 1;
    for (var g = 0; g < w; g += 22) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, h);
      ctx.stroke();
    }

    // noise dots
    for (var d = 0; d < 42; d++) {
      ctx.fillStyle = "rgba(29,78,216," + (0.08 + Math.random() * 0.14).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 2 + 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // noise curves
    for (var l = 0; l < 3; l++) {
      ctx.strokeStyle = "rgba(29,78,216," + (0.12 + Math.random() * 0.12).toFixed(2) + ")";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(Math.random() * w * 0.3, Math.random() * h);
      ctx.bezierCurveTo(w * 0.35, Math.random() * h, w * 0.65, Math.random() * h, w * (0.7 + Math.random() * 0.3), Math.random() * h);
      ctx.stroke();
    }

    var colors = ["#1d4ed8", "#0f766e", "#b45309", "#6d28d9", "#0e1729"];
    var chars = captchaCode.split("");
    chars.forEach(function (ch, i) {
      ctx.save();
      var x = 28 + i * 52 + (Math.random() * 8 - 4);
      var y = h / 2 + 2;
      var angle = (Math.random() * 30 - 15) * (Math.PI / 180);
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.font = "600 " + (32 + Math.floor(Math.random() * 5)) + "px 'Segoe UI', 'Microsoft YaHei', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
      ctx.globalAlpha = 0.92;
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
  }

  function refreshCaptcha() {
    captchaInput.value = "";
    if (serverCaptcha && window.FMAPI) {
      loadServerCaptcha();
      return;
    }
    drawCaptcha();
  }

  function drawServerImage(src) {
    var img = new Image();
    img.onload = function () {
      var ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = src;
  }

  function loadServerCaptcha() {
    if (!window.FMAPI || !window.FMAPI.isBackendOrigin) return Promise.resolve(false);
    return window.FMAPI.fetchCaptcha()
      .then(function (data) {
        serverCaptcha = true;
        captchaId = data.captcha_id;
        drawServerImage(data.image_base64);
        captchaInput.value = "";
        return true;
      })
      .catch(function () {
        serverCaptcha = false;
        drawCaptcha();
        return false;
      });
  }

  captchaBox.addEventListener("click", refreshCaptcha);

  /* ---------------- Validation ---------------- */

  function setFieldError(field, errorEl, message) {
    field.classList.add("has-error");
    if (message) errorEl.textContent = message;
  }

  function clearFieldError(field) {
    field.classList.remove("has-error");
  }

  function showError(message) {
    loginErrorText.textContent = message;
    loginError.classList.add("show");
    loginError.style.animation = "none";
    void loginError.offsetHeight;
    loginError.style.animation = "fm-shake .4s var(--ease)";
  }

  function hideError() {
    loginError.classList.remove("show");
  }

  [accountInput, passwordInput, captchaInput].forEach(function (input) {
    input.addEventListener("input", function () {
      var field = input.closest(".field");
      if (field) clearFieldError(field);
      hideError();
    });
  });

  /* ---------------- Lock ---------------- */

  function applyLock(lock) {
    if (!lock) return;
    loginBtn.disabled = true;
    loginBtn.classList.add("is-loading");
    clearInterval(lockTimer);
    var left = lock.seconds;
    var tick = function () {
      if (left <= 0) {
        clearInterval(lockTimer);
        loginBtn.disabled = false;
        loginBtn.classList.remove("is-loading");
        hideError();
        return;
      }
      loginErrorText.textContent = "验证失败次数过多，请 " + left + " 秒后再试";
      loginError.classList.add("show");
      left -= 1;
    };
    tick();
    lockTimer = setInterval(tick, 1000);
  }

  /* ---------------- Submit ---------------- */

  function redirectAfterLogin() {
    var params = new URLSearchParams(location.search);
    var redirect = params.get("redirect") || "pages/dashboard.html";
    if (!/^[a-zA-Z0-9_-]+\.html$/.test(redirect)) redirect = "pages/dashboard.html";
    if (redirect.indexOf("pages/") !== 0) redirect = "pages/" + redirect;
    return redirect;
  }

  function showMfaModal(data, original) {
    submitting = false;
    loginBtn.classList.remove("is-loading");
    loginBtn.disabled = false;
    loginBtn.innerHTML = original;
    ui.hydrateIcons(loginBtn);

    ui.modal({
      title: "短信二次验证",
      desc: "验证码已发送至 " + data.phone,
      size: "sm",
      body:
        '<div class="field"><label class="field-label">6 位短信验证码</label>' +
        '<input class="input" id="mfaCode" maxlength="6" inputmode="numeric" placeholder="请输入验证码" autocomplete="one-time-code" /></div>' +
        '<div class="login-error show mt-3" style="background:var(--brand-soft);border-color:var(--brand-200);color:var(--brand-text)">' +
        window.icon("info", 15) + '<span>演示环境验证码：<b class="mono">' + (data.demo_code || "123456") + "</b>（未接真实短信商）</span></div>",
      footer:
        '<button class="btn btn-secondary" data-cancel type="button">取消</button>' +
        '<button class="btn btn-primary" data-verify type="button">验证并登录</button>',
      onMount: function (el, close) {
        var input = el.querySelector("#mfaCode");
        setTimeout(function () { input.focus(); }, 80);
        el.querySelector("[data-cancel]").addEventListener("click", close);
        var btn = el.querySelector("[data-verify]");
        function verify() {
          var code = input.value.trim();
          if (code.length !== 6) {
            input.focus();
            return;
          }
          btn.disabled = true;
          btn.innerHTML = '<span class="spinner" style="border-color:rgba(255,255,255,.35);border-top-color:#fff"></span> 验证中';
          window.FMAPI.verifyMfa(data.mfa_token, code)
            .then(function (res) {
              close();
              ui.toast("验证通过", { type: "success", desc: "欢迎回来，" + res.user.name });
              setTimeout(function () { location.href = redirectAfterLogin(); }, 420);
            })
            .catch(function (err) {
              btn.disabled = false;
              btn.textContent = "验证并登录";
              ui.toast("验证失败", { type: "error", desc: err.message || "验证码不正确" });
            });
        }
        btn.addEventListener("click", verify);
        input.addEventListener("keydown", function (e) {
          if (e.key === "Enter") verify();
        });
      }
    });
  }

  function serverLogin(account, password, code) {
    var original = loginBtn.innerHTML;
    submitting = true;
    loginBtn.classList.add("is-loading");
    loginBtn.innerHTML = '<span class="spinner" style="border-color:rgba(255,255,255,.35);border-top-color:#fff"></span><span>正在验证…</span>';
    loginBtn.disabled = true;

    window.FMAPI.login(account, password, captchaId, code)
      .then(function (data) {
        if (data.mfa_required) {
          showMfaModal(data, original);
          return;
        }
        if (!rememberInput.checked) {
          try { localStorage.removeItem("flowmind_remember"); } catch (e) {}
        }
        if (window.FMI18N && window.FMAPI && window.FMAPI.live) {
          window.FMAPI.request("/preferences", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ language: window.FMI18N.getLang() })
          }).catch(function () {});
        }
        ui.toast("登录成功", { type: "success", desc: "欢迎回来，" + data.user.name + " · " + data.user.dept });
        setTimeout(function () {
          location.href = redirectAfterLogin();
        }, 480);
      })
      .catch(function (err) {
        submitting = false;
        loginBtn.classList.remove("is-loading");
        loginBtn.disabled = false;
        loginBtn.innerHTML = original;
        ui.hydrateIcons(loginBtn);
        showError(err.message || "登录失败，请重试");
        refreshCaptcha();
        if (err.status === 423) {
          var m = /(\d+)\s*秒/.exec(err.message || "");
          applyLock({ seconds: m ? Number(m[1]) : 30 });
        }
      });
  }

  /* ---------------- SSO ---------------- */

  function loadSsoProviders() {
    var box = document.getElementById("ssoProviders");
    if (!box || !window.FMAPI || !window.FMAPI.isBackendOrigin) return;
    window.FMAPI.request("/auth/sso/providers")
      .then(function (res) {
        var items = (res && res.items) || [];
        var enabled = items.filter(function (p) { return p.enabled; });
        if (!enabled.length) return;
        box.hidden = false;
        box.innerHTML =
          '<div class="sso-divider"><span>或使用企业账号登录</span></div>' +
          enabled
            .map(function (p) {
              var target = "/api/auth/sso/" + p.id + "/login?redirect=" + encodeURIComponent(redirectAfterLogin());
              return (
                '<a class="btn btn-secondary btn-block sso-btn" href="' + target + '">' +
                window.icon(p.id === "feishu" ? "send" : "shield", 15) + " " + ui.esc(p.name) +
                "</a>"
              );
            })
            .join("");
        ui.hydrateIcons(box);
      })
      .catch(function () {});
  }

  function handleSsoCallback() {
    var params = new URLSearchParams(location.search);
    if (params.get("sso") !== "ok" || !window.FMAPI) return;
    window.FMAPI.adoptSession()
      .then(function (user) {
        ui.toast("单点登录成功", { type: "success", desc: "欢迎回来，" + user.name });
        var redirect = params.get("redirect") || "pages/dashboard.html";
        setTimeout(function () { location.href = "/" + redirect; }, 300);
      })
      .catch(function () {
        showError("单点登录失败，请重试或使用账号密码登录");
      });
  }

  if (window.FMAPI) {
    handleSsoCallback();
    loadSsoProviders();
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (submitting) return;

    if (!serverCaptcha) {
      var existingLock = auth.getLock();
      if (existingLock) {
        applyLock(existingLock);
        return;
      }
    }

    hideError();
    var account = accountInput.value.trim();
    var password = passwordInput.value;
    var code = captchaInput.value.trim().toUpperCase();
    var valid = true;

    if (!account) {
      setFieldError(accountField, accountError, "请输入企业账号");
      valid = false;
    }
    if (!password) {
      setFieldError(passwordField, passwordError, "请输入登录密码");
      valid = false;
    }
    if (!code) {
      setFieldError(captchaField, captchaError, "请输入图形验证码");
      valid = false;
    } else if (!serverCaptcha && code !== captchaCode) {
      setFieldError(captchaField, captchaError, "验证码不正确，请重新输入");
      refreshCaptcha();
      valid = false;
    }

    if (!valid) return;

    if (serverCaptcha && window.FMAPI) {
      serverLogin(account, password, code);
      return;
    }

    // 验证码一次性使用
    var snapshot = captchaCode;
    captchaCode = "";

    submitting = true;
    var original = loginBtn.innerHTML;
    loginBtn.classList.add("is-loading");
    loginBtn.innerHTML = '<span class="spinner" style="border-color:rgba(255,255,255,.35);border-top-color:#fff"></span><span>正在验证…</span>';

    setTimeout(function () {
      var result = auth.login(account, password);
      if (!result.ok) {
        submitting = false;
        loginBtn.classList.remove("is-loading");
        loginBtn.innerHTML = original;
        ui.hydrateIcons(loginBtn);
        showError(result.error);
        refreshCaptcha();

        var failure = auth.recordFailure();
        if (failure.locked) {
          applyLock({ seconds: failure.seconds });
        } else if (failure.remaining <= 2) {
          loginErrorText.textContent = result.error + "，还可尝试 " + failure.remaining + " 次";
        }
        if (result.error.indexOf("验证码") > -1) return;
        return;
      }

      if (!rememberInput.checked) {
        try {
          localStorage.removeItem("flowmind_remember");
        } catch (err) {}
      }

      ui.toast("登录成功", { type: "success", desc: "欢迎回来，" + result.user.name + " · " + result.user.dept });

      var params = new URLSearchParams(location.search);
      var redirect = params.get("redirect") || "pages/dashboard.html";
      if (!/^[a-zA-Z0-9_-]+\.html$/.test(redirect)) redirect = "pages/dashboard.html";
      if (redirect.indexOf("pages/") === 0) {
        // already page-relative
      } else {
        redirect = "pages/" + redirect;
      }
      setTimeout(function () {
        location.href = redirect;
      }, 520);
    }, 720);
  });

  /* ---------------- Password visibility ---------------- */

  document.getElementById("togglePassword").addEventListener("click", function () {
    var showing = passwordInput.type === "text";
    passwordInput.type = showing ? "password" : "text";
    this.innerHTML = window.icon(showing ? "eye" : "eye-off", 16);
    this.setAttribute("aria-label", showing ? "显示密码" : "隐藏密码");
  });

  /* ---------------- Demo accounts ---------------- */

  document.querySelectorAll("[data-demo]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-demo");
      var user = data.USERS[id];
      var account = user ? user.account : id;
      var password = user ? user.password : "123456";
      var nameEl = btn.querySelector("b");
      var roleEl = btn.querySelector("em");
      var label = user
        ? user.name + " · " + user.roleLabel
        : (nameEl ? nameEl.textContent : id) + (roleEl ? " · " + roleEl.textContent : "");
      accountInput.value = account;
      passwordInput.value = password;
      refreshCaptcha();
      clearFieldError(accountField);
      clearFieldError(passwordField);
      hideError();
      ui.toast("已填入演示账号", { type: "info", desc: label + "（密码 123456）" });
      captchaInput.focus();
    });
  });

  /* ---------------- Forgot ---------------- */

  document.getElementById("forgotLink").addEventListener("click", function (e) {
    e.preventDefault();
    ui.modal({
      title: "找回密码",
      desc: "演示环境不发送真实邮件",
      size: "sm",
      body:
        '<div class="text-sm muted" style="line-height:1.9">' +
        "<p>企业版正式环境中，密码重置会通过企业邮箱或管理员后台完成：</p>" +
        '<ul style="padding-left:16px;margin-top:8px"><li style="list-style:disc">员工：向所属部门主管或人力资源部提交重置申请</li>' +
        '<li style="list-style:disc">管理员：在「用户与权限」中直接重置并强制下次登录修改</li></ul>' +
        '<p style="margin-top:10px">演示账号密码统一为 <strong class="mono">123456</strong>，可直接登录体验。</p></div>',
      footer: '<button class="btn btn-primary" data-ok type="button">知道了</button>',
      onMount: function (el, close) {
        el.querySelector("[data-ok]").addEventListener("click", close);
      }
    });
  });

  /* ---------------- Init ---------------- */

  ui.hydrateIcons(document);
  drawCaptcha();
  loadServerCaptcha();

  var preselect = new URLSearchParams(location.search).get("account");
  if (preselect && /^[a-z0-9_]+$/.test(preselect)) {
    // 多窗口演示：?account=linxiao 预填账号与统一演示密码，验证码仍需手动输入
    accountInput.value = preselect;
    passwordInput.value = "123456";
    captchaInput.focus();
  } else {
    var remembered = auth.getRemembered();
    if (remembered && remembered.account) {
      accountInput.value = remembered.account;
      rememberInput.checked = true;
      passwordInput.focus();
    } else {
      accountInput.focus();
    }
  }

  var expired = new URLSearchParams(location.search).get("expired");
  if (expired) {
    var expTip = document.createElement("div");
    expTip.className = "login-error show";
    expTip.style.background = "var(--warning-bg)";
    expTip.style.borderColor = "rgba(180, 83, 9, 0.25)";
    expTip.style.color = "var(--warning)";
    expTip.innerHTML = window.icon("info", 15) + "<span>登录状态已过期，请重新登录。</span>";
    form.parentNode.insertBefore(expTip, form);
  }

  var lock = auth.getLock();
  if (lock) {
    applyLock(lock);
  } else if (auth.getSession()) {
    var tip = document.createElement("div");
    tip.className = "login-error show";
    tip.style.background = "var(--brand-soft)";
    tip.style.borderColor = "var(--brand-200)";
    tip.style.color = "var(--brand-text)";
    tip.innerHTML =
      window.icon("info", 15) +
      '<span>检测到已登录账号，可直接 <a href="pages/dashboard.html">进入工作台</a>，或重新登录。</span>';
    form.parentNode.insertBefore(tip, form);
  }

  if (location.protocol === "file:") {
    var fileTip = document.createElement("div");
    fileTip.className = "login-error show";
    fileTip.style.background = "var(--warning-bg)";
    fileTip.style.borderColor = "rgba(180, 83, 9, 0.25)";
    fileTip.style.color = "var(--warning)";
    fileTip.innerHTML =
      window.icon("alert-triangle", 15) +
      '<span>当前是通过本地文件直接打开，部分浏览器会限制登录状态存储。请改用本地服务访问：在项目目录运行 <b>python -m http.server 8765</b>，然后打开 <b>http://localhost:8765</b>。</span>';
    form.parentNode.insertBefore(fileTip, form);
  }
})();
