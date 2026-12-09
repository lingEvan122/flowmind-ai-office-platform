"""Playwright E2E：登录、16 页冒烟、AI 多轮、报告生成、流程审批。"""

import re

from conftest import login

PAGES = [
    "dashboard",
    "assistant",
    "documents",
    "reports",
    "workflows",
    "designer",
    "forms",
    "knowledge",
    "analytics",
    "users",
    "audit",
    "evaluation",
    "ai-platform",
    "settings",
    "profile",
]


def test_login_and_dashboard(page, errors):
    login(page, "zhouyuan")
    assert page.locator(".page-title").first.is_visible()
    assert page.locator("[data-nav='users']").count() == 1
    assert errors == [], errors


def test_all_pages_render_without_console_errors(page, errors):
    login(page, "zhouyuan")
    errors.clear()
    for name in PAGES:
        errors.clear()
        page.goto(f"/pages/{name}.html")
        page.wait_for_load_state("load")
        page.wait_for_timeout(900)
        assert page.locator("main.page-content").count() >= 1, f"{name} 未渲染主体"
        assert errors == [], f"{name} 控制台错误: {errors}"


def test_ai_multi_turn(page, errors):
    login(page, "linxiao")
    errors.clear()
    page.goto("/pages/assistant.html")
    page.wait_for_selector("#chatInput")

    def ask(text):
        before = page.locator(".msg-ai").count()
        page.fill("#chatInput", text)
        page.click("#sendBtn")
        page.wait_for_function(
            "n => document.querySelectorAll('.msg-ai').length > n",
            arg=before,
            timeout=60000,
        )
        page.wait_for_selector(".msg-ai .msg-actions", timeout=60000)

    ask("年假有多少天？")
    ask("那病假呢？")
    assert page.locator(".msg-ai").count() >= 2
    assert errors == [], errors


def test_report_generation(page, errors):
    login(page, "linxiao")
    errors.clear()
    page.goto("/pages/reports.html")
    page.wait_for_selector("#generateBtn")
    page.click("#generateBtn")
    page.wait_for_selector("[data-template='月报']")
    page.click("[data-template='月报']")
    page.click("[data-next]")
    page.wait_for_selector(".source-option")
    page.click("[data-next]")
    page.wait_for_timeout(200)
    page.click("[data-next]")
    page.wait_for_selector(".toast", timeout=60000)
    assert re.search("报告生成完成|报告生成失败", page.locator(".toast").last.inner_text())
    assert "报告生成失败" not in page.locator(".toast").last.inner_text()
    assert errors == [], errors


def test_workflow_approval(page, errors):
    login(page, "chenmo")
    errors.clear()
    page.goto("/pages/workflows.html")
    page.wait_for_selector("#wfRows tr.wf-row")
    # 采购流程当前节点处理人为陈默，主管可审批
    page.locator("#wfRows tr.wf-row[data-id='CG-2026-1207-011']").click()
    page.wait_for_selector("[data-act='approve']")
    page.click("[data-act='approve']")
    page.wait_for_selector("[data-ok]")
    page.click("[data-ok]")
    page.wait_for_selector(".toast", timeout=30000)
    assert "已同意该流程" in page.locator(".toast").last.inner_text()
    assert errors == [], errors


def test_admin_publish_prompt_new_version(page, errors):
    login(page, "zhouyuan")
    errors.clear()
    page.goto("/pages/ai-platform.html")
    page.click("[data-panel='prompts']")
    page.wait_for_selector("#publishVersionBtn")
    page.click("#publishVersionBtn")
    page.wait_for_selector("#pubName")
    page.click("[data-publish-ok]")
    page.wait_for_selector(".toast", timeout=30000)
    assert "已发布新版本" in page.locator(".toast").last.inner_text()
    page.reload()
    page.click("[data-panel='prompts']")
    page.wait_for_selector("#promptRows tr")
    assert "v2.4.2" in page.locator("#promptRows").inner_text()
    assert errors == [], errors
