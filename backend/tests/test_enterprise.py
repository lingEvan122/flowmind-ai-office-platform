"""企业级能力测试：多租户隔离、MFA、SSO、PII 加密、审计哈希链、病毒扫描。"""

import pyotp
from conftest import _login

from app.database import SessionLocal
from app.models import AuditLog, Document, KnowledgeBase, Tenant, User
from app.security import hash_password
from app.services import sso
from app.services.crypto import user_email


def _tenant2_setup():
    db = SessionLocal()
    try:
        if not db.get(Tenant, 2):
            db.add(Tenant(id=2, code="xinghe", name="星河医疗"))
            db.commit()
        if not db.query(User).filter(User.account == "xinghe_admin").first():
            db.add(
                User(
                    tenant_id=2,
                    account="xinghe_admin",
                    password_hash=hash_password("123456"),
                    name="星河管理员",
                    role="admin",
                    department="信息部",
                    title="管理员",
                )
            )
            db.commit()
        if not db.query(KnowledgeBase).filter(KnowledgeBase.tenant_id == 2).first():
            kb = KnowledgeBase(tenant_id=2, name="星河制度库", description="租户 2 私有")
            db.add(kb)
            db.commit()
            db.refresh(kb)
            db.add(Document(tenant_id=2, kb_id=kb.id, name="星河员工手册.txt", file_type="txt", status="parsed", progress=100))
            db.commit()
    finally:
        db.close()


def test_tenant_isolation(client, admin_headers):
    _tenant2_setup()
    token2 = _login(client, "xinghe_admin")
    h2 = {"Authorization": f"Bearer {token2}"}

    names2 = [d["name"] for d in client.get("/api/documents", headers=h2).json()["items"]]
    assert "星河员工手册.txt" in names2
    assert all("人力资源" not in n for n in names2)

    names1 = [d["name"] for d in client.get("/api/documents", headers=admin_headers).json()["items"]]
    assert "星河员工手册.txt" not in names1

    # 跨租户按 ID 访问应 404
    doc2 = client.get("/api/documents", headers=h2).json()["items"][0]["id"]
    assert client.get(f"/api/documents/{doc2}", headers=admin_headers).status_code == 404


def test_mfa_totp_flow(client, employee_headers):
    setup = client.post("/api/auth/mfa/setup", headers=employee_headers)
    assert setup.status_code == 200
    secret = setup.json()["secret"]
    code = pyotp.TOTP(secret).now()
    assert client.post("/api/auth/mfa/enable", headers=employee_headers, json={"code": code}).status_code == 200

    cap = client.get("/api/auth/captcha").json()
    login = client.post(
        "/api/auth/login",
        json={
            "account": "linxiao",
            "password": "123456",
            "captcha_id": cap["captcha_id"],
            "captcha": cap["debug_code"],
        },
    )
    assert login.status_code == 200
    data = login.json()
    assert data["mfa_required"] is True and data["mfa_type"] == "totp"

    verify = client.post(
        "/api/auth/mfa/verify",
        json={"mfa_token": data["mfa_token"], "code": pyotp.TOTP(secret).now()},
    )
    assert verify.status_code == 200
    assert verify.json()["access_token"]

    disable = client.post("/api/auth/mfa/disable", headers=employee_headers, json={"password": "123456"})
    assert disable.status_code == 200


def test_sso_providers_and_feishu_login(client, monkeypatch):
    from app.config import settings

    assert client.get("/api/auth/sso/providers").status_code == 200
    monkeypatch.setattr(settings, "FEISHU_APP_ID", "cli_demo")
    monkeypatch.setattr(settings, "FEISHU_APP_SECRET", "secret_demo")

    providers = client.get("/api/auth/sso/providers").json()["items"]
    assert any(p["id"] == "feishu" and p["enabled"] for p in providers)

    login = client.get("/api/auth/sso/feishu/login?redirect=pages/dashboard.html", follow_redirects=False)
    assert login.status_code in (302, 307)
    assert "app_id=cli_demo" in login.headers["location"]

    monkeypatch.setattr(
        sso,
        "feishu_exchange",
        lambda code: {"id": "ou_1", "name": "林晓", "email": "linxiao@chenyu-tech.com", "avatar": "", "source": "feishu"},
    )
    state = sso._state("pages/dashboard.html")
    callback = client.get(f"/api/auth/sso/feishu/callback?code=abc&state={state}", follow_redirects=False)
    assert callback.status_code in (302, 307)
    assert "sso=ok" in callback.headers["location"]
    me = client.get("/api/auth/me")
    assert me.status_code == 200 and me.json()["account"] == "linxiao"


def test_pii_email_encrypted_and_masked(client, employee_headers, admin_headers):
    res = client.patch("/api/profile", headers=employee_headers, json={"email": "lin.xiao@chenyu-tech.com"})
    assert res.status_code == 200
    assert res.json()["email"] == "lin.xiao@chenyu-tech.com"

    db = SessionLocal()
    try:
        u = db.query(User).filter(User.account == "linxiao").first()
        assert u.email == ""
        assert u.email_enc and "lin.xiao" not in u.email_enc
        assert user_email(u) == "lin.xiao@chenyu-tech.com"
    finally:
        db.close()

    users = client.get("/api/users", headers=admin_headers).json()["items"]
    linxiao = [u for u in users if u["account"] == "linxiao"][0]
    assert linxiao["email"].startswith("l***")
    assert "lin.xiao" not in linxiao["email"]


def test_audit_hash_chain_detects_tampering(client, admin_headers):
    assert client.get("/api/audit-logs/verify", headers=admin_headers).json()["valid"] is True
    db = SessionLocal()
    try:
        log = db.query(AuditLog).order_by(AuditLog.id.desc()).first()
        log.detail = {"tampered": True}
        db.commit()
        log_id = log.id
    finally:
        db.close()
    result = client.get("/api/audit-logs/verify", headers=admin_headers).json()
    assert result["valid"] is False
    assert result["broken_id"] == log_id


def test_upload_virus_signature_rejected(client, admin_headers):
    eicar = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
    r = client.post(
        "/api/documents",
        headers=admin_headers,
        files={"file": ("eicar.txt", eicar, "text/plain")},
        data={"kb_id": "1", "owner": "人力资源部"},
    )
    assert r.status_code == 400
    assert "安全检查" in r.json()["message"]

    r2 = client.post(
        "/api/documents",
        headers=admin_headers,
        files={"file": ("setup.exe", b"MZ fake", "application/octet-stream")},
        data={"kb_id": "1", "owner": "人力资源部"},
    )
    assert r2.status_code == 400


def test_profile_department_catalog_and_update(client, employee_headers):
    items = {d["name"]: d["positions"] for d in client.get("/api/profile/departments", headers=employee_headers).json()["items"]}
    # 部门表 + 用户实际部门都应出现在目录中，保证员工本部门可选
    assert {"人力资源部", "财务部", "信息技术部"} <= set(items)
    assert "招聘专员" in items["人力资源部"]

    bad = client.patch("/api/profile", headers=employee_headers, json={"department": "不存在部门"})
    assert bad.status_code == 400

    ok = client.patch("/api/profile", headers=employee_headers, json={"department": "信息技术部", "title": "平台管理员"})
    assert ok.status_code == 200
    assert ok.json()["dept"] == "信息技术部"

    # 恢复，避免影响同一会话中的其他用例
    client.patch("/api/profile", headers=employee_headers, json={"department": "人力资源部", "title": "招聘专员"})


def test_document_move_between_kbs(client, admin_headers):
    r = client.post(
        "/api/documents",
        headers=admin_headers,
        files={"file": ("move-me.txt", b"hello knowledge base", "text/plain")},
        data={"kb_id": "1", "owner": "人力资源部"},
    )
    assert r.status_code == 200, r.text
    doc = r.json()

    moved = client.patch(f"/api/documents/{doc['id']}", headers=admin_headers, json={"kb_id": 2})
    assert moved.status_code == 200
    assert moved.json()["kb_id"] == "2"

    missing = client.patch(f"/api/documents/{doc['id']}", headers=admin_headers, json={"kb_id": 999})
    assert missing.status_code == 404

    # 清理上传产生的原件文件
    assert client.delete(f"/api/documents/{doc['id']}", headers=admin_headers).status_code == 200


def test_report_export_and_delete(client, admin_headers):
    items = client.get("/api/reports", headers=admin_headers).json()["items"]
    assert items
    rid = items[0]["id"]

    md = client.get(f"/api/reports/{rid}/export?format=md", headers=admin_headers)
    assert md.status_code == 200 and "text/markdown" in md.headers["content-type"]

    docx = client.get(f"/api/reports/{rid}/export?format=docx", headers=admin_headers)
    assert docx.status_code == 200 and len(docx.content) > 100

    assert client.delete(f"/api/reports/{rid}", headers=admin_headers).status_code == 200
    assert client.get(f"/api/reports/{rid}", headers=admin_headers).status_code == 404


def test_document_preview_returns_text(client, admin_headers):
    content = "员工手册预览测试：年假每年十天，病假需提供证明。"
    up = client.post(
        "/api/documents",
        headers=admin_headers,
        files={"file": ("preview-test.txt", content.encode("utf-8"), "text/plain")},
        data={"kb_id": "1", "owner": "人力资源部"},
    )
    assert up.status_code == 200
    doc_id = up.json()["id"]
    preview = client.get(f"/api/documents/{doc_id}/preview", headers=admin_headers)
    assert preview.status_code == 200
    assert "年假每年十天" in preview.json()["text"]


def test_multi_node_workflow_template(client, employee_headers, manager_headers, finance_headers):
    created = client.post(
        "/api/workflows",
        headers=employee_headers,
        json={"workflow_code": "purchase", "title": "测试采购申请", "amount": 3200},
    )
    assert created.status_code == 200
    biz = created.json()["id"]

    # 非当前处理人（含发起人与财务）不能越权审批
    assert client.post(f"/api/workflows/{biz}/approve", headers=employee_headers, json={"comment": "越权"}).status_code == 403
    assert client.post(f"/api/workflows/{biz}/approve", headers=finance_headers, json={"comment": "越权"}).status_code == 403

    first = client.post(f"/api/workflows/{biz}/approve", headers=manager_headers, json={"comment": "同意"})
    assert first.status_code == 200
    assert first.json()["status"] == "审批中"

    # 流转到财务节点后，主管也不能再审批
    assert client.post(f"/api/workflows/{biz}/approve", headers=manager_headers, json={"comment": "越权"}).status_code == 403
    second = client.post(f"/api/workflows/{biz}/approve", headers=finance_headers, json={"comment": "财务同意"})
    assert second.status_code == 200
    assert second.json()["status"] == "已通过"
    detail = client.get(f"/api/workflows/{biz}", headers=manager_headers).json()
    assert len(detail["tasks"]) == 2


def test_only_initiator_can_withdraw(client, employee_headers, manager_headers):
    created = client.post(
        "/api/workflows",
        headers=employee_headers,
        json={"workflow_code": "purchase", "title": "撤回测试采购", "amount": 100},
    )
    biz = created.json()["id"]

    # 非发起人不能撤回
    assert client.post(f"/api/workflows/{biz}/withdraw", headers=manager_headers, json={"comment": "越权撤回"}).status_code == 403

    # 发起人撤回成功
    r = client.post(f"/api/workflows/{biz}/withdraw", headers=employee_headers, json={"comment": "不办了"})
    assert r.status_code == 200
    assert r.json()["status"] == "已撤回"

    # 已撤回不可重复撤回，也不可再审批
    assert client.post(f"/api/workflows/{biz}/withdraw", headers=employee_headers, json={}).status_code == 409
    assert client.post(f"/api/workflows/{biz}/approve", headers=manager_headers, json={"comment": "x"}).status_code == 409


def test_im_webhook_payload(monkeypatch):
    from app.config import settings
    from app.services import im

    calls = []
    monkeypatch.setattr(settings, "WECOM_WEBHOOK", "http://example.com/hook")
    monkeypatch.setattr(settings, "FEISHU_WEBHOOK", "")
    monkeypatch.setattr(im.httpx, "post", lambda url, json=None, timeout=None: calls.append((url, json)))
    im.send_im("审批提醒", "有一条待办")
    assert calls and calls[0][0] == "http://example.com/hook"
    assert calls[0][1]["msgtype"] == "markdown"
    assert "审批提醒" in calls[0][1]["markdown"]["content"]
