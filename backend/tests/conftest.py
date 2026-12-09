import os
import pathlib

os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = "sqlite:///./test_flowmind.db"
os.environ["JWT_SECRET"] = "test-secret-key-at-least-32-bytes-long"
os.environ["FRONTEND_DIR"] = str(pathlib.Path(__file__).resolve().parents[2])
os.environ["LLM_API_KEY"] = ""
os.environ["EMBEDDING_ENABLED"] = "0"
os.environ["SMS_MFA_ENABLED"] = "0"

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="session", autouse=True)
def _clean_db():
    db = pathlib.Path("test_flowmind.db")
    if db.exists():
        db.unlink()
    yield


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


def _login(client, account):
    cap = client.get("/api/auth/captcha").json()
    res = client.post(
        "/api/auth/login",
        json={
            "account": account,
            "password": "123456",
            "captcha_id": cap["captcha_id"],
            "captcha": cap["debug_code"],
        },
    )
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


@pytest.fixture(scope="session")
def admin_token(client):
    return _login(client, "zhouyuan")


@pytest.fixture(scope="session")
def employee_token(client):
    return _login(client, "linxiao")


@pytest.fixture(scope="session")
def manager_token(client):
    return _login(client, "chenmo")


@pytest.fixture(scope="session")
def finance_token(client):
    return _login(client, "wanglu")


@pytest.fixture(scope="session")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


@pytest.fixture(scope="session")
def employee_headers(employee_token):
    return {"Authorization": f"Bearer {employee_token}"}


@pytest.fixture(scope="session")
def manager_headers(manager_token):
    return {"Authorization": f"Bearer {manager_token}"}


@pytest.fixture(scope="session")
def finance_headers(finance_token):
    return {"Authorization": f"Bearer {finance_token}"}
