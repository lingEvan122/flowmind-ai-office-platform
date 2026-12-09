"""智流 FlowMind · 全功能演示录制脚本。

启动一个独立演示实例（默认 8020 端口 + 全新 SQLite 库），用 Playwright 驱动真实页面并录屏，
实时注入中文字幕、章节标题卡与光标高亮，最后把 webm 转码为 1080p mp4。

用法：
    python demo/record_demo.py                 # 正常录制（约 7-8 分钟）
    $env:DEMO_SCALE="0.05"; $env:DEMO_NOVIDEO="1"; python demo/record_demo.py   # 快速干跑，仅验证选择器
"""

import os
import pathlib
import struct
import subprocess
import sys
import time
import urllib.request
import zlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
DEMO_DIR = ROOT / "demo"
RAW_DIR = DEMO_DIR / "_raw"
DB_PATH = DEMO_DIR / "demo.db"
AVATAR = DEMO_DIR / "_avatar.png"
PORT = int(os.environ.get("DEMO_PORT", "8020"))
BASE = f"http://127.0.0.1:{PORT}"
SCALE = float(os.environ.get("DEMO_SCALE", "1"))
NOVIDEO = os.environ.get("DEMO_NOVIDEO", "0") == "1"

os.environ.setdefault("PYTHONIOENCODING", "utf-8")
sys.path.insert(0, str(BACKEND))


# ---------- 工具 ----------
def wait(page, ms):
    page.wait_for_timeout(max(1, int(ms * SCALE)))


def remove_db():
    for suffix in ("", "-wal", "-shm"):
        p = pathlib.Path(str(DB_PATH) + suffix)
        if p.exists():
            p.unlink()


def make_avatar(path):
    w = h = 96
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w):
            raw += bytes(((37 + (x * 2) % 90) % 256, (90 + (y) % 70) % 256, 235 - (x // 2) % 90))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw), 9)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", ihdr))
        f.write(chunk(b"IDAT", idat))
        f.write(chunk(b"IEND", b""))


def start_server():
    env = os.environ.copy()
    env.update({
        "APP_ENV": "test",
        "DATABASE_URL": f"sqlite:///{DB_PATH.as_posix()}",
        "FRONTEND_DIR": str(ROOT),
        "JWT_SECRET": "demo-secret-at-least-32-bytes-long!!!!",
        "EMBEDDING_ENABLED": "0",
        "SMS_MFA_ENABLED": "0",
        "LLM_API_KEY": "",
        "LLM_FALLBACK_BASE_URL": "",
        "REDIS_URL": "",
        "OCR_ENABLED": "0",
    })
    log = open(DEMO_DIR / "server.log", "w", encoding="utf-8")
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(PORT)],
        cwd=str(BACKEND), env=env, stdout=log, stderr=subprocess.STDOUT,
    )
    deadline = time.time() + 60
    while time.time() < deadline:
        if proc.poll() is not None:
            raise RuntimeError("演示服务启动失败，见 demo/server.log")
        try:
            urllib.request.urlopen(BASE + "/api/health", timeout=1)
            return proc, log
        except Exception:
            time.sleep(0.3)
    raise RuntimeError("演示服务启动超时")


# ---------- 视觉注入 ----------
SUB_JS = """(text) => {
  let el = document.getElementById('__fm_sub');
  if (!el) {
    el = document.createElement('div');
    el.id = '__fm_sub';
    el.style.cssText = 'position:fixed;left:0;right:0;bottom:54px;z-index:2147483000;display:flex;justify-content:center;pointer-events:none;';
    document.body.appendChild(el);
  }
  el.innerHTML = '<div style="max-width:80%;background:rgba(15,23,42,.86);color:#fff;padding:12px 24px;border-radius:12px;font-size:23px;line-height:1.55;font-weight:500;font-family:\\'Microsoft YaHei\\',Segoe UI,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.08)">' + text + '</div>';
}"""

CUR_INIT = """() => {
  if (document.getElementById('__fm_cur')) return;
  const c = document.createElement('div');
  c.id = '__fm_cur';
  c.style.cssText = 'position:fixed;left:-60px;top:-60px;width:24px;height:24px;border-radius:50%;border:3px solid #2563eb;background:rgba(37,99,235,.25);z-index:2147483001;pointer-events:none;transition:left .26s ease,top .26s ease;box-shadow:0 0 0 6px rgba(37,99,235,.12)';
  document.body.appendChild(c);
}"""

CUR_MOVE = """(p) => {
  const c = document.getElementById('__fm_cur');
  if (!c) return;
  c.style.left = (p.x - 12) + 'px';
  c.style.top = (p.y - 12) + 'px';
}"""

CHAPTER_JS = """(d) => {
  let el = document.getElementById('__fm_chap');
  if (!el) {
    el = document.createElement('div');
    el.id = '__fm_chap';
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483002;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(1200px 600px at 50% 30%, rgba(37,99,235,.35), rgba(15,23,42,.96) 70%);color:#fff;font-family:\\'Microsoft YaHei\\',Segoe UI,sans-serif;';
    document.body.appendChild(el);
  }
  el.innerHTML = '<div style="font-size:62px;font-weight:800;letter-spacing:2px;text-align:center;padding:0 40px">' + d.title + '</div>' +
    '<div style="margin-top:18px;font-size:25px;color:#c7d2fe;font-weight:500;text-align:center;padding:0 60px">' + d.sub + '</div>' +
    '<div style="margin-top:36px;width:120px;height:4px;border-radius:2px;background:linear-gradient(90deg,#60a5fa,#a78bfa)"></div>';
}"""


def sub(page, text):
    try:
        page.evaluate(SUB_JS, text)
    except Exception:
        pass


def ensure_ui(page):
    try:
        page.evaluate(CUR_INIT)
    except Exception:
        pass


def move_sel(page, selector):
    try:
        box = page.locator(selector).first.bounding_box()
        if box:
            page.evaluate(CUR_MOVE, {"x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2})
            wait(page, 280)
    except Exception:
        pass


def move_loc(page, locator):
    try:
        box = locator.bounding_box()
        if box:
            page.evaluate(CUR_MOVE, {"x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2})
            wait(page, 260)
    except Exception:
        pass


def click(page, selector, **kw):
    move_sel(page, selector)
    page.click(selector, **kw)


MARKERS = []
T0 = [0.0]


def chapter(page, title, subtitle, hold=2100):
    MARKERS.append((time.monotonic() - T0[0], f"{title}｜{subtitle}"))
    try:
        page.evaluate(CHAPTER_JS, {"title": title, "sub": subtitle})
    except Exception:
        pass
    page.wait_for_timeout(hold)
    try:
        page.evaluate("() => { const e=document.getElementById('__fm_chap'); if(e) e.remove(); }")
    except Exception:
        pass


def go(page, path, subtitle=None, settle=900):
    page.goto(path)
    page.wait_for_load_state("load")
    wait(page, settle)
    ensure_ui(page)
    if subtitle:
        sub(page, subtitle)


def do_login(page, account, subtitle=None):
    page.goto("/index.html")
    page.wait_for_selector("#account", timeout=20000)
    wait(page, 800)
    ensure_ui(page)
    if subtitle:
        sub(page, subtitle)
    try:
        click(page, f'[data-demo="{account}"]')
        wait(page, 500)
    except Exception:
        page.fill("#account", account)
        page.fill("#password", "123456")
    page.fill("#captcha", "TEST")
    wait(page, 300)
    click(page, "#loginBtn")
    page.wait_for_url("**/pages/dashboard.html", timeout=25000)
    wait(page, 1200)
    ensure_ui(page)


def do_logout(page, subtitle=None):
    if subtitle:
        sub(page, subtitle)
    ensure_ui(page)
    click(page, "[data-user-menu]")
    wait(page, 500)
    try:
        item = page.locator(".menu button.menu-item", has_text="退出登录").first
        move_loc(page, item)
        item.click()
    except Exception:
        page.locator("button.menu-item.danger").first.click()
    page.wait_for_selector(".modal [data-ok]", timeout=6000)
    wait(page, 400)
    page.locator(".modal [data-ok]").last.click()
    page.wait_for_url("**/index.html**", timeout=15000)
    wait(page, 900)
    ensure_ui(page)


def toast(page, timeout=15000):
    try:
        return page.wait_for_selector(".toast", timeout=timeout)
    except Exception:
        return None


# ---------- 主体流程 ----------
def run(page, errors):
    # 1 开场
    page.goto("/index.html")
    page.wait_for_selector("#account", timeout=20000)
    wait(page, 700)
    ensure_ui(page)
    chapter(page, "智流 FlowMind", "AI 智能办公与企业流程自动化平台 · 全功能演示", hold=2600)

    # 2 员工登录 + 工作台
    chapter(page, "01 · 员工工作台", "linxiao（员工）· 登录 → 待办、图表面板、通知、主题与命令面板")
    do_login(page, "linxiao", "员工 linxiao 登录：服务端图形验证码 + 账号密码")
    sub(page, "工作台：待办事项、审批进度与数据概览一屏掌握")
    wait(page, 1400)
    try:
        click(page, "#todoTabs [data-tab='mine']")
        wait(page, 1000)
        click(page, "#todoTabs [data-tab='pending']")
        wait(page, 800)
    except Exception as e:
        print("[warn] dashboard todo", e)
    sub(page, "顶栏通知铃铛：流程待办 / 审批结果 / AI 任务实时推送")
    try:
        click(page, "[data-notify-open]")
        wait(page, 1600)
        page.keyboard.press("Escape")
        wait(page, 400)
    except Exception as e:
        print("[warn] notify", e)
    sub(page, "主题面板：4 套主题 × 明暗 × 8 种强调色，即时生效")
    try:
        click(page, "[data-theme-open]")
        wait(page, 700)
        click(page, "[data-mode-id='dark']")
        wait(page, 1100)
        click(page, "[data-mode-id='light']")
        wait(page, 900)
        page.keyboard.press("Escape")
        wait(page, 400)
    except Exception as e:
        print("[warn] theme", e)
    sub(page, "命令面板 Ctrl+K：全局搜索页面、知识库与操作，回车直达")
    try:
        page.keyboard.press("Control+K")
        wait(page, 700)
        page.fill(".cmd-input", "文档")
        wait(page, 900)
        page.keyboard.press("Escape")
        wait(page, 400)
    except Exception as e:
        print("[warn] command", e)

    # 3 AI 助手
    chapter(page, "02 · AI 助手", "企业知识库 RAG 问答：流式回答、引用溯源、工具调用、人工确认")
    go(page, "/pages/assistant.html", "多轮对话：基于企业制度知识库检索并生成带引用的回答")
    try:
        page.wait_for_selector("#chatInput", timeout=15000)
        click(page, "[data-welcome='cost']")
        page.wait_for_selector(".msg-ai .msg-actions", timeout=40000)
        wait(page, 800)
        page.wait_for_timeout(1800)
    except Exception as e:
        print("[warn] assistant welcome", e)
    sub(page, "回答附带检索轨迹、工具调用与引用来源，可点击溯源")
    try:
        click(page, ".msg-ai .citations .citation")
        wait(page, 1300)
        page.keyboard.press("Escape")
        wait(page, 400)
    except Exception as e:
        print("[warn] citation", e)
    sub(page, "敏感操作触发人工确认卡片，确认后才继续执行")
    try:
        btn = page.locator("[data-confirm='ok']").first
        if btn.count():
            move_loc(page, btn)
            wait(page, 900)
            btn.click()
            wait(page, 1200)
    except Exception as e:
        print("[warn] confirm", e)
    try:
        page.fill("#chatInput", "年假有多少天？")
        click(page, "#sendBtn")
        page.wait_for_selector(".msg-ai .msg-actions", timeout=40000)
        wait(page, 700)
        page.wait_for_timeout(1500)
    except Exception as e:
        print("[warn] assistant q2", e)

    # 4 文档中心
    chapter(page, "03 · 文档中心", "上传 → 自动解析 → 切片入库 → 全文预览")
    go(page, "/pages/documents.html", "上传 PDF / Word / Excel / 图片，自动解析、切片并入库")
    try:
        click(page, "#uploadBtn")
        page.wait_for_selector("#dropzone", timeout=8000)
        wait(page, 700)
        click(page, "#dropzone")
        wait(page, 800)
        click(page, ".modal-footer [data-start]")
        wait(page, 2600)
    except Exception as e:
        print("[warn] upload", e)
    sub(page, "解析完成后在列表一键打开全文预览")
    try:
        btn = page.locator("#docRows button[data-open]").first
        move_loc(page, btn)
        btn.click()
        page.wait_for_selector("#fullPreview", timeout=9000)
        wait(page, 1600)
        click(page, "[data-drawer-close]")
        wait(page, 700)
    except Exception as e:
        print("[warn] preview", e)

    # 5 报告中心
    chapter(page, "04 · 报告中心", "选模板与数据源，AI 生成报告并预览导出")
    go(page, "/pages/reports.html", "三步向导：选择模板、勾选数据源、AI 生成")
    try:
        click(page, "#generateBtn")
        page.wait_for_selector("[data-template='月报']", timeout=8000)
        click(page, "[data-template='月报']")
        wait(page, 500)
        click(page, "[data-next]")
        page.wait_for_selector(".source-option", timeout=8000)
        wait(page, 500)
        page.locator(".source-option input[type=checkbox]").first.check()
        wait(page, 400)
        click(page, "[data-next]")
        wait(page, 400)
        click(page, "[data-next]")
        page.wait_for_selector(".toast", timeout=40000)
        wait(page, 2000)
    except Exception as e:
        print("[warn] report", e)
    sub(page, "生成结果自动弹出预览，支持导出 PDF / Word")
    try:
        page.keyboard.press("Escape")
        wait(page, 600)
    except Exception:
        pass

    # 6 流程中心 + 个人设置
    chapter(page, "05 · 流程中心 & 个人设置", "发起与追踪审批；资料、AI 偏好、通知、外观、安全与 MFA")
    go(page, "/pages/workflows.html", "流程中心：请假/采购/合同/入职/离职/用印等模板审批链")
    try:
        page.wait_for_selector("#wfRows tr.wf-row", timeout=10000)
        row = page.locator("#wfRows tr.wf-row").first
        move_loc(page, row)
        row.click()
        wait(page, 1500)
        page.wait_for_selector(".timeline", timeout=8000)
        wait(page, 1500)
        click(page, "[data-drawer-close]")
        wait(page, 600)
    except Exception as e:
        print("[warn] workflow view", e)

    go(page, "/pages/profile.html", "个人设置：5 个 Tab 覆盖资料、AI 偏好、通知、外观、安全与隐私")
    # 基本资料
    try:
        page.wait_for_selector("#basicName", timeout=10000)
        wait(page, 900)
        page.fill("#basicTitle", "HRBP · 人力资源")
        wait(page, 400)
        click(page, "#saveBasic")
        toast(page)
        wait(page, 900)
    except Exception as e:
        print("[warn] basic", e)
    # 头像
    try:
        page.set_input_files("#avatarInput", str(AVATAR))
        toast(page)
        wait(page, 1100)
    except Exception as e:
        print("[warn] avatar", e)
    # AI 偏好
    try:
        click(page, "#profileTabs [data-tab='ai']")
        wait(page, 800)
        try:
            page.select_option("#answerStyle", index=1)
        except Exception:
            pass
        try:
            page.select_option("#defaultKb", index=1)
        except Exception:
            pass
        wait(page, 500)
        click(page, "#saveAi")
        toast(page)
        wait(page, 800)
    except Exception as e:
        print("[warn] ai pref", e)
    # 通知
    try:
        click(page, "#profileTabs [data-tab='notify']")
        wait(page, 700)
        page.locator("#notifyEmail").set_checked(True)
        wait(page, 400)
        click(page, "#saveNotify")
        toast(page)
        wait(page, 700)
    except Exception as e:
        print("[warn] notify pref", e)
    # 外观
    try:
        click(page, "#profileTabs [data-tab='appearance']")
        wait(page, 700)
        click(page, "#modeSeg [data-mode='dark']")
        wait(page, 1100)
        click(page, "#modeSeg [data-mode='light']")
        wait(page, 900)
    except Exception as e:
        print("[warn] appearance", e)
    # 安全与隐私
    try:
        click(page, "#profileTabs [data-tab='security']")
        wait(page, 900)
    except Exception as e:
        print("[warn] security tab", e)
    sub(page, "两步验证（MFA）：开启后登录需输入 TOTP 动态码")
    try:
        move_sel(page, "#mfaToggle")
        with page.expect_response("**/api/auth/mfa/setup", timeout=10000) as resp_info:
            page.click("#mfaToggle")
        secret = (resp_info.value.json() or {}).get("secret", "")
        page.wait_for_selector("#mfaCode", timeout=8000)
        wait(page, 1200)
        try:
            import pyotp
            code = pyotp.TOTP(secret).now()
        except Exception:
            code = "000000"
        page.fill("#mfaCode", code)
        wait(page, 500)
        page.locator(".modal [data-ok]").last.click()
        toast(page)
        wait(page, 1500)
    except Exception as e:
        print("[warn] mfa enable", e)
    sub(page, "登录设备可查看并单独退出；支持导出个人数据与注销申请")
    try:
        wait(page, 800)
        page.evaluate("() => { const el=document.querySelector('#sessionList'); if(el) el.scrollIntoView({block:'center'}); }")
        wait(page, 1500)
    except Exception:
        pass
    try:
        with page.expect_download(timeout=8000) as dl:
            click(page, "#exportData")
        dl.value.save_as(str(DEMO_DIR / "_export.json"))
        wait(page, 600)
    except Exception as e:
        print("[warn] export", e)
    # 关闭 MFA，还原演示状态
    try:
        wait(page, 700)
        move_sel(page, "#mfaToggle")
        page.click("#mfaToggle")
        page.wait_for_selector("#mfaPassword", timeout=8000)
        page.fill("#mfaPassword", "123456")
        wait(page, 400)
        page.locator(".modal [data-ok]").last.click()
        wait(page, 1200)
    except Exception as e:
        print("[warn] mfa disable", e)

    # 员工登出
    do_logout(page, "员工会话结束，安全退出（清 Cookie 与本地会话）")
    wait(page, 700)

    # 7 主管审批
    chapter(page, "06 · 主管审批", "chenmo（部门主管）· 待办审批 → 同意 / 驳回 / 转交 → 流程轨迹")
    do_login(page, "chenmo", "部门主管 chenmo 登录")
    go(page, "/pages/workflows.html", "主管待办：待我审批的流程任务")
    try:
        page.wait_for_selector("#wfRows tr.wf-row", timeout=10000)
        row = page.locator("#wfRows tr.wf-row[data-id='CG-2026-1207-011']")
        if row.count() == 0:
            row = page.locator("#wfRows tr.wf-row").first
        move_loc(page, row)
        row.click()
        page.wait_for_selector("[data-act='approve']", timeout=9000)
        wait(page, 1200)
        click(page, "[data-act='approve']")
        page.wait_for_selector(".modal [data-ok]", timeout=6000)
        wait(page, 500)
        page.locator(".modal [data-ok]").last.click()
        toast(page)
        wait(page, 1600)
    except Exception as e:
        print("[warn] approve", e)
    sub(page, "审批轨迹清晰可追溯：AI 预审、各级处理人与动作全程留痕")
    wait(page, 1400)
    try:
        click(page, "[data-drawer-close]")
        wait(page, 600)
    except Exception:
        pass
    do_logout(page, "主管会话结束，安全退出")
    wait(page, 600)

    # 8 管理员治理
    chapter(page, "07 · 管理员治理", "zhouyuan（系统管理员）· 数据看板、用户权限、审计日志、AI 评测")
    do_login(page, "zhouyuan", "系统管理员 zhouyuan 登录")
    go(page, "/pages/analytics.html", "数据看板：AI 使用、流程效率、部门分布与成本趋势")
    try:
        page.wait_for_selector("#rangeSeg [data-range='30']", timeout=10000)
        wait(page, 1200)
        click(page, "#rangeSeg [data-range='7']")
        wait(page, 1300)
        click(page, "#rangeSeg [data-range='30']")
        wait(page, 1200)
    except Exception as e:
        print("[warn] analytics", e)

    go(page, "/pages/users.html", "用户与权限：新增用户、角色权限矩阵、注销申请审批")
    try:
        page.wait_for_selector("#addUserBtn", timeout=10000)
        wait(page, 800)
        click(page, "#addUserBtn")
        page.wait_for_selector("#userName", timeout=8000)
        wait(page, 600)
        page.fill("#userName", "演示员工")
        page.fill("#userAccount", "demo_staff")
        try:
            page.select_option("#userDept", index=1)
        except Exception:
            pass
        try:
            page.select_option("#userRole", index=1)
        except Exception:
            pass
        wait(page, 500)
        click(page, ".modal [data-save]")
        toast(page)
        wait(page, 1400)
    except Exception as e:
        print("[warn] add user", e)
    try:
        click(page, "#userTabs [data-tab='roles']")
        wait(page, 900)
        box = page.locator("input.u-matrix-check").first
        move_loc(page, box)
        if box.is_checked():
            box.uncheck()
        else:
            box.check()
        wait(page, 500)
        click(page, "#savePerms")
        toast(page)
        wait(page, 1000)
    except Exception as e:
        print("[warn] role matrix", e)
    try:
        click(page, "#userTabs [data-tab='deletion']")
        wait(page, 1100)
        click(page, "#userTabs [data-tab='list']")
        wait(page, 700)
    except Exception as e:
        print("[warn] deletion tab", e)

    go(page, "/pages/audit.html", "审计日志：按时间/类型/风险/用户筛选，可下钻查看详情")
    try:
        page.wait_for_selector("#auditStart", timeout=10000)
        wait(page, 600)
        page.fill("#auditStart", "2026-01-01")
        page.dispatch_event("#auditStart", "change")
        page.fill("#auditEnd", "2026-12-31")
        page.dispatch_event("#auditEnd", "change")
        page.wait_for_selector("#auditRows tr[data-id]", timeout=10000)
        wait(page, 900)
        btn = page.locator("#auditRows [data-detail]").first
        move_loc(page, btn)
        btn.click()
        wait(page, 1500)
        click(page, "[data-drawer-close]")
        wait(page, 600)
    except Exception as e:
        print("[warn] audit", e)

    go(page, "/pages/evaluation.html", "AI 评测中心：新建评测任务，量化准确率、召回与幻觉率")
    try:
        page.wait_for_selector("#newEvalBtn", timeout=10000)
        wait(page, 800)
        click(page, "#newEvalBtn")
        page.wait_for_selector("#runDataset", timeout=8000)
        wait(page, 700)
        try:
            page.select_option("#runDataset", index=1)
            page.select_option("#runModel", index=1)
        except Exception:
            pass
        wait(page, 500)
        click(page, ".modal [data-start]")
        page.wait_for_selector("#runProgress", timeout=10000)
        wait(page, 3500)
    except Exception as e:
        print("[warn] evaluation", e)

    # 9 能力中台 + 系统设置
    chapter(page, "08 · AI 能力中台 & 系统设置", "模型、Prompt 发布、MCP 测试连接、系统配置")
    go(page, "/pages/ai-platform.html", "AI 能力中台：模型管理、Prompt 版本、Agent 工具、MCP 与 RAG")
    try:
        page.wait_for_selector("#platformTabs", timeout=10000)
        wait(page, 900)
        panel = page.locator("#platformTabs [data-panel='prompts']")
        click(page, "#platformTabs [data-panel='prompts']")
        wait(page, 1000)
        try:
            page.wait_for_selector("#publishVersionBtn", timeout=8000)
            click(page, "#publishVersionBtn")
            page.wait_for_selector("#pubName", timeout=6000)
            wait(page, 600)
            click(page, "[data-publish-ok]")
            toast(page)
            wait(page, 1400)
        except Exception as e:
            print("[warn] publish prompt", e)
        click(page, "#platformTabs [data-panel='mcp']")
        wait(page, 1000)
        try:
            mc = page.locator("[data-test-mcp='0']")
            move_loc(page, mc)
            mc.click()
            toast(page, timeout=15000)
            wait(page, 1500)
        except Exception as e:
            print("[warn] mcp test", e)
    except Exception as e:
        print("[warn] platform", e)

    go(page, "/pages/settings.html", "系统设置：企业信息、品牌、通知、安全策略、集成与套餐")
    try:
        page.wait_for_selector("#saveCompany", timeout=10000)
        wait(page, 900)
        click(page, "#saveCompany")
        toast(page)
        wait(page, 1200)
    except Exception as e:
        print("[warn] settings", e)

    # 10 设计器 + 填报 + 知识空间
    chapter(page, "09 · 设计与协同", "流程设计器试运行/发布、数据填报导入、知识空间检索")
    go(page, "/pages/designer.html", "流程设计器：节点面板、画布连线、属性配置")
    try:
        page.wait_for_selector("#testBtn", timeout=10000)
        wait(page, 900)
        click(page, "#testBtn")
        page.wait_for_selector(".toast", timeout=15000)
        wait(page, 1800)
    except Exception as e:
        print("[warn] designer test", e)
    try:
        click(page, "#publishBtn")
        page.wait_for_selector(".modal [data-ok]", timeout=6000)
        wait(page, 500)
        page.locator(".modal [data-ok]").last.click()
        toast(page)
        wait(page, 1400)
    except Exception as e:
        print("[warn] designer publish", e)

    go(page, "/pages/forms.html", "数据填报：在线表格校验、汇总与批量导入")
    try:
        page.wait_for_selector("#importBtn", timeout=10000)
        wait(page, 800)
        click(page, "#importBtn")
        page.wait_for_selector("#importDrop", timeout=7000)
        wait(page, 600)
        click(page, "#importDrop")
        page.wait_for_selector("#importResult table", timeout=9000)
        wait(page, 2000)
        click(page, "[data-import]")
        toast(page)
        wait(page, 1600)
    except Exception as e:
        print("[warn] forms import", e)

    go(page, "/pages/knowledge.html", "知识空间：知识库、成员权限与检索测试")
    try:
        page.wait_for_selector("#kbList .kb-item", timeout=10000)
        wait(page, 700)
        click(page, "#kbList .kb-item")
        wait(page, 900)
        click(page, "#kbTabs [data-tab='test']")
        wait(page, 700)
        page.fill("#kbQuery", "年假 调休 制度")
        wait(page, 400)
        click(page, "#kbSearchBtn")
        page.wait_for_selector("#kbResults .hit-card", timeout=12000)
        wait(page, 1800)
    except Exception as e:
        print("[warn] knowledge", e)

    # 11 中英文切换
    chapter(page, "10 · 中英文切换", "一键切换 English，界面文案与日期/数字格式本地化")
    go(page, "/pages/dashboard.html", "点击顶栏语言按钮，立即切换英文界面")
    try:
        click(page, "[data-lang-quick]")
        page.wait_for_load_state("load", timeout=15000)
        wait(page, 1800)
        ensure_ui(page)
        sub(page, "English UI · dates, numbers and relative time are localized")
        wait(page, 1800)
        click(page, "[data-lang-quick]")
        page.wait_for_load_state("load", timeout=15000)
        wait(page, 1600)
        ensure_ui(page)
    except Exception as e:
        print("[warn] i18n", e)

    # 12 管理员登出 + 结尾
    do_logout(page, "演示会话结束，安全退出")
    wait(page, 600)
    chapter(page, "演示结束", "37 条接口测试 · 6 条 E2E · 压测 0 失败 · Prometheus / Tempo / Loki 全链路", hold=3000)


def write_srt():
    out = DEMO_DIR / "flowmind-demo.srt"
    def ts(sec):
        h = int(sec // 3600); m = int(sec % 3600 // 60); s = int(sec % 60); ms = int((sec - int(sec)) * 1000)
        return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"
    lines = []
    for i, (t, text) in enumerate(MARKERS):
        end = MARKERS[i + 1][0] if i + 1 < len(MARKERS) else t + 8
        lines.append(f"{i + 1}\n{ts(t)} --> {ts(end)}\n{text}\n")
    out.write_text("\n".join(lines), encoding="utf-8")
    return out


def convert(webm):
    import imageio_ffmpeg
    exe = imageio_ffmpeg.get_ffmpeg_exe()
    out = DEMO_DIR / "flowmind-demo.mp4"
    cmd = [exe, "-y", "-i", str(webm), "-c:v", "libx264", "-preset", "medium", "-crf", "23",
           "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", str(out)]
    subprocess.run(cmd, check=True)
    return out


def main():
    DEMO_DIR.mkdir(parents=True, exist_ok=True)
    remove_db()
    make_avatar(AVATAR)
    if RAW_DIR.exists():
        for f in RAW_DIR.glob("*.webm"):
            f.unlink()
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    proc, log = start_server()
    print("演示服务已启动:", BASE)
    video = None
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            ctx_kwargs = dict(
                viewport={"width": 1920, "height": 1080},
                base_url=BASE,
                locale="zh-CN",
                accept_downloads=True,
            )
            if not NOVIDEO:
                ctx_kwargs.update(record_video_dir=str(RAW_DIR), record_video_size={"width": 1920, "height": 1080})
            context = browser.new_context(**ctx_kwargs)
            page = context.new_page()
            page.set_default_timeout(15000)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            T0[0] = time.monotonic()
            try:
                run(page, errors)
            finally:
                if errors:
                    print("页面错误:", errors[:5])
                video_path = page.video.path() if (page.video and not NOVIDEO) else None
                context.close()
                browser.close()
                video = video_path
        print("录屏完成")
        srt = write_srt()
        print("字幕文件:", srt)
        if video and pathlib.Path(video).exists():
            mp4 = convert(video)
            print("视频输出:", mp4)
        else:
            print("未生成视频（干跑模式）")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except Exception:
            proc.kill()
        log.close()
        remove_db()


if __name__ == "__main__":
    main()
