"""FlowMind 压测脚本（locust）。

目标服务需以 APP_ENV=test 启动，这样验证码接口会返回 debug_code，便于批量登录。

    locust -f loadtest/locustfile.py --headless -u 50 -r 10 -t 3m \
        --host http://127.0.0.1:8012 --html loadtest/report.html \
        --csv loadtest/result
"""

import random
import uuid

from locust import HttpUser, between, task


class FlowMindUser(HttpUser):
    wait_time = between(1, 3)

    def on_start(self):
        cap = self.client.get("/api/auth/captcha").json()
        res = self.client.post(
            "/api/auth/login",
            json={
                "account": random.choice(["linxiao", "chenmo", "zhouyuan"]),
                "password": "123456",
                "captcha_id": cap["captcha_id"],
                "captcha": cap["debug_code"],
            },
            name="/api/auth/login",
        )
        data = res.json()
        token = data.get("access_token", "")
        self.headers = {"Authorization": f"Bearer {token}"}

    @task(6)
    def list_documents(self):
        self.client.get("/api/documents?page=1&page_size=20", headers=self.headers, name="/api/documents")

    @task(4)
    def list_workflows(self):
        self.client.get("/api/workflows", headers=self.headers, name="/api/workflows")

    @task(3)
    def bootstrap(self):
        self.client.get("/api/bootstrap", headers=self.headers, name="/api/bootstrap")

    @task(2)
    def notifications(self):
        self.client.get("/api/notifications", headers=self.headers, name="/api/notifications")

    @task(2)
    def generate_report(self):
        self.client.post(
            "/api/reports/generate",
            headers={**self.headers, "Idempotency-Key": uuid.uuid4().hex},
            json={"template": "周报", "period": "2026-12"},
            name="/api/reports/generate",
        )

    @task(1)
    def chat_stream(self):
        self.client.post(
            "/api/chat/stream",
            headers={**self.headers, "Content-Type": "application/json"},
            json={"message": "年假有多少天？", "conversation_id": None},
            name="/api/chat/stream",
        )
