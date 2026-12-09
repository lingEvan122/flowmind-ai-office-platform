import os
from pathlib import Path


def _load_dotenv():
    root = Path(__file__).resolve().parent.parent.parent
    env_name = os.getenv("APP_ENV", "dev")
    # 多环境分层：先读通用 .env，再读 .env.{APP_ENV} 覆盖
    candidates = [root / ".env", root / "backend" / ".env", root / f".env.{env_name}", root / "backend" / f".env.{env_name}"]
    for path in candidates:
        if not path.exists():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv()


class Settings:
    APP_NAME = "FlowMind API"
    VERSION = "1.0.0"
    APP_ENV = os.getenv("APP_ENV", "dev")
    IS_PRODUCTION = APP_ENV == "production"
    SEED_DEMO = os.getenv("SEED_DEMO", "0").strip() == "1"

    BASE_DIR = Path(__file__).resolve().parent.parent
    DATABASE_URL = os.getenv(
        "DATABASE_URL", f"sqlite:///{(Path(__file__).resolve().parent.parent / 'flowmind.db').as_posix()}"
    )
    REDIS_URL = os.getenv("REDIS_URL", "").strip()

    JWT_SECRET = os.getenv("JWT_SECRET", "flowmind-dev-secret-change-me")
    JWT_ALGORITHM = "HS256"
    JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "720"))

    # 生产默认 Secure Cookie；本地 HTTP 演示可用 COOKIE_SECURE=0 覆盖
    _cookie_secure_env = os.getenv("COOKIE_SECURE", "").strip().lower()
    COOKIE_SECURE = (
        _cookie_secure_env in ("1", "true", "yes")
        if _cookie_secure_env
        else APP_ENV == "production"
    )

    CORS_ORIGINS = [
        "http://localhost:8765",
        "http://127.0.0.1:8765",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://localhost:8080",
    ]

    LLM_API_KEY = os.getenv("LLM_API_KEY", "").strip()
    LLM_BASE_URL = os.getenv("LLM_BASE_URL", "https://api.deepseek.com/v1").rstrip("/")
    LLM_MODEL = os.getenv("LLM_MODEL", "deepseek-flash")

    LLM_FALLBACK_API_KEY = os.getenv("LLM_FALLBACK_API_KEY", "ollama").strip()
    LLM_FALLBACK_BASE_URL = os.getenv(
        "LLM_FALLBACK_BASE_URL", "http://127.0.0.1:11434/v1"
    ).rstrip("/")
    LLM_FALLBACK_MODEL = os.getenv("LLM_FALLBACK_MODEL", "qwen2.5:7b")

    EMBEDDING_ENABLED = os.getenv("EMBEDDING_ENABLED", "1").lower() not in ("0", "false", "no")
    EMBEDDING_URL = os.getenv("EMBEDDING_URL", "http://127.0.0.1:11434/api/embed")
    EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "bge-m3")

    # 演示短信二次验证：未接真实短信商，管理员登录使用固定验证码
    SMS_MFA_ENABLED = os.getenv("SMS_MFA_ENABLED", "0").lower() in ("1", "true", "yes", "admin")
    SMS_MFA_CODE = os.getenv("SMS_MFA_CODE", "123456")
    SMS_MFA_PHONE = os.getenv("SMS_MFA_PHONE", "138****8888")

    FRONTEND_DIR = os.getenv(
        "FRONTEND_DIR", str(Path(__file__).resolve().parent.parent.parent)
    )
    UPLOAD_DIR = os.getenv("UPLOAD_DIR", str(Path(__file__).resolve().parent.parent / "uploads"))

    # 邮件通知（未配置时只写站内通知，不报错）
    SMTP_HOST = os.getenv("SMTP_HOST", "").strip()
    SMTP_PORT = int(os.getenv("SMTP_PORT", "465"))
    SMTP_USER = os.getenv("SMTP_USER", "").strip()
    SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "").strip()
    SMTP_FROM = os.getenv("SMTP_FROM", "").strip()
    SMTP_TLS = os.getenv("SMTP_TLS", "1").lower() not in ("0", "false", "no")

    # PII 加密密钥（缺省时由 JWT_SECRET 派生，生产建议独立配置）
    PII_KEY = os.getenv("PII_KEY", "").strip()

    # 病毒扫描（ClamAV INSTREAM；未配置时使用内置 EICAR/危险扩展名检查）
    CLAMAV_HOST = os.getenv("CLAMAV_HOST", "").strip()
    CLAMAV_PORT = int(os.getenv("CLAMAV_PORT", "3310"))

    # 企业 IM 通知
    WECOM_WEBHOOK = os.getenv("WECOM_WEBHOOK", "").strip()
    FEISHU_WEBHOOK = os.getenv("FEISHU_WEBHOOK", "").strip()

    # 飞书扫码 / 授权登录
    FEISHU_APP_ID = os.getenv("FEISHU_APP_ID", "").strip()
    FEISHU_APP_SECRET = os.getenv("FEISHU_APP_SECRET", "").strip()
    FEISHU_REDIRECT_URI = os.getenv("FEISHU_REDIRECT_URI", "").strip()

    # 通用 OIDC 单点登录
    OIDC_ISSUER = os.getenv("OIDC_ISSUER", "").strip().rstrip("/")
    OIDC_CLIENT_ID = os.getenv("OIDC_CLIENT_ID", "").strip()
    OIDC_CLIENT_SECRET = os.getenv("OIDC_CLIENT_SECRET", "").strip()
    OIDC_REDIRECT_URI = os.getenv("OIDC_REDIRECT_URI", "").strip()
    OIDC_SCOPES = os.getenv("OIDC_SCOPES", "openid profile email").strip()
    SSO_AUTO_PROVISION = os.getenv("SSO_AUTO_PROVISION", "1").lower() not in ("0", "false", "no")

    # 可观测性
    OTEL_ENABLED = os.getenv("OTEL_ENABLED", "0").lower() in ("1", "true", "yes")
    OTEL_EXPORTER_OTLP_ENDPOINT = os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://127.0.0.1:4318")
    OTEL_SERVICE_NAME = os.getenv("OTEL_SERVICE_NAME", "flowmind-api")
    SENTRY_DSN = os.getenv("SENTRY_DSN", "").strip()
    SENTRY_ENV = os.getenv("SENTRY_ENV", os.getenv("APP_ENV", "dev"))

    # OCR（可选；容器内安装 tesseract 后开启）
    OCR_ENABLED = os.getenv("OCR_ENABLED", "0").lower() in ("1", "true", "yes")

    @property
    def smtp_configured(self) -> bool:
        return bool(self.SMTP_HOST and self.SMTP_USER and self.SMTP_PASSWORD)

    @property
    def llm_configured(self) -> bool:
        return bool(self.LLM_API_KEY)

    @property
    def llm_fallback_configured(self) -> bool:
        return bool(self.LLM_FALLBACK_BASE_URL)

    @property
    def llm_ready(self) -> bool:
        return self.llm_configured or self.llm_fallback_configured

    @property
    def test_mode(self) -> bool:
        return self.APP_ENV == "test"


settings = Settings()
