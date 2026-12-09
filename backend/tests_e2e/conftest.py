import os
import pathlib
import subprocess
import sys
import time
import urllib.request

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
PORT = 8011
BASE = f"http://127.0.0.1:{PORT}"
DB_PATH = BACKEND / "test_e2e.db"


def _remove_db():
    for suffix in ("", "-wal", "-shm"):
        path = pathlib.Path(str(DB_PATH) + suffix)
        if path.exists():
            path.unlink()


@pytest.fixture(scope="session")
def server():
    _remove_db()
    env = os.environ.copy()
    env.update(
        {
            "APP_ENV": "test",
            "DATABASE_URL": f"sqlite:///{DB_PATH.as_posix()}",
            "FRONTEND_DIR": str(ROOT),
            "JWT_SECRET": "e2e-secret-at-least-32-bytes-long!!",
            "EMBEDDING_ENABLED": "0",
            "SMS_MFA_ENABLED": "0",
            "LLM_API_KEY": "",
            "LLM_FALLBACK_BASE_URL": "",
            "REDIS_URL": "",
        }
    )
    log = open(BACKEND / "test_e2e_server.log", "w", encoding="utf-8")
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(PORT)],
        cwd=str(BACKEND),
        env=env,
        stdout=log,
        stderr=subprocess.STDOUT,
    )
    try:
        deadline = time.time() + 40
        while time.time() < deadline:
            if proc.poll() is not None:
                raise RuntimeError("E2E server exited early, see backend/test_e2e_server.log")
            try:
                urllib.request.urlopen(BASE + "/api/health", timeout=1)
                break
            except Exception:  # noqa: BLE001
                time.sleep(0.3)
        else:
            raise RuntimeError("E2E server start timeout")
        yield BASE
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except Exception:  # noqa: BLE001
            proc.kill()
        log.close()
        _remove_db()


@pytest.fixture(scope="session")
def browser():
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        instance = pw.chromium.launch()
        yield instance
        instance.close()


@pytest.fixture()
def errors():
    return []


@pytest.fixture()
def page(browser, server, errors):
    context = browser.new_context(base_url=server)
    p = context.new_page()
    p.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    p.on("pageerror", lambda exc: errors.append(str(exc)))
    yield p
    context.close()


def login(page, account, password="123456"):
    with page.expect_response("**/api/auth/captcha"):
        page.goto("/index.html")
    page.wait_for_selector("#account")
    page.fill("#account", account)
    page.fill("#password", password)
    page.fill("#captcha", "TEST")
    page.click("#loginBtn")
    page.wait_for_url("**/pages/dashboard.html", timeout=20000)
