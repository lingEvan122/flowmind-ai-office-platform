import json
import logging
import time
import uuid
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import settings
from .database import SessionLocal, engine
from .routers import (
    admin,
    auth,
    chat,
    dashboard,
    documents,
    notifications,
    preferences,
    profile,
    reports,
    sso,
    tasks,
    workflows,
)
from .security import AUTH_COOKIE, LATENCY_BUCKETS, METRICS, decode_token
from .seed import init_db
from .services import rate_limit, tasks as task_service
from .services.cache import get_client as get_redis
from .services.tenant import clear_tenant, install as install_tenant, set_tenant

install_tenant()

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("flowmind")

if settings.SENTRY_DSN:
    try:
        import sentry_sdk
        from sentry_sdk.integrations.fastapi import FastApiIntegration

        sentry_sdk.init(
            dsn=settings.SENTRY_DSN,
            environment=settings.SENTRY_ENV,
            traces_sample_rate=0.1,
            integrations=[FastApiIntegration()],
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning("sentry init failed: %s", exc)

app = FastAPI(title=settings.APP_NAME, version=settings.VERSION)

if settings.IS_PRODUCTION:
    _secret = settings.JWT_SECRET or ""
    if len(_secret) < 32 or "change-me" in _secret:
        raise RuntimeError("生产环境 JWT_SECRET 过弱：请设置 >=32 字符且非默认值的密钥")



def _setup_telemetry():
    if not settings.OTEL_ENABLED:
        return
    try:
        from opentelemetry import trace
        from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
        from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
        from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor

        provider = TracerProvider(resource=Resource.create({"service.name": settings.OTEL_SERVICE_NAME}))
        provider.add_span_processor(
            BatchSpanProcessor(
                OTLPSpanExporter(endpoint=settings.OTEL_EXPORTER_OTLP_ENDPOINT.rstrip("/") + "/v1/traces")
            )
        )
        trace.set_tracer_provider(provider)
        FastAPIInstrumentor.instrument_app(app)
        SQLAlchemyInstrumentor().instrument(engine=engine)
        HTTPXClientInstrumentor().instrument()
    except Exception as exc:  # noqa: BLE001
        logger.warning("otel setup failed: %s", exc)


_setup_telemetry()

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    detail = exc.detail
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "code": exc.status_code,
            "message": detail if isinstance(detail, str) else "请求失败",
            "detail": detail,
            "trace_id": getattr(request.state, "trace_id", ""),
        },
        headers=getattr(exc, "headers", None),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "code": 422,
            "message": "请求参数校验失败",
            "detail": exc.errors(),
            "trace_id": getattr(request.state, "trace_id", ""),
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("unhandled error: %s", exc)
    return JSONResponse(
        status_code=500,
        content={
            "code": 500,
            "message": "服务器内部错误",
            "detail": "请稍后重试或联系管理员",
            "trace_id": getattr(request.state, "trace_id", ""),
        },
    )


@app.middleware("http")
async def trace_middleware(request: Request, call_next):
    trace = "tr_" + uuid.uuid4().hex[:10]
    request.state.trace_id = trace
    start = time.time()
    METRICS["requests"] += 1

    ip = request.client.host if request.client else "unknown"
    # 在异步请求上下文中解析租户，确保线程池中的依赖与处理函数都能继承
    clear_tenant()
    auth_header = request.headers.get("authorization", "")
    raw_token = auth_header[7:] if auth_header.lower().startswith("bearer ") else request.cookies.get(AUTH_COOKIE, "")
    tenant_id = None
    if raw_token:
        payload = decode_token(raw_token)
        if payload and payload.get("tid"):
            tenant_id = int(payload["tid"])
            set_tenant(tenant_id)
            request.state.tenant_id = tenant_id
    try:
        from opentelemetry import trace as ot_trace

        span = ot_trace.get_current_span()
        if span and span.is_recording():
            span.set_attribute("flowmind.path", request.url.path)
            span.set_attribute("flowmind.method", request.method)
            if tenant_id:
                span.set_attribute("flowmind.tenant_id", tenant_id)
    except Exception:
        pass
    # 跨站请求伪造防护：Cookie 登录态下，写请求的 Origin 必须是本站或白名单来源
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.url.path.startswith("/api/"):
        origin = request.headers.get("origin", "")
        if origin and origin not in settings.CORS_ORIGINS:
            req_host = request.headers.get("host", "")
            if origin.split("://", 1)[-1] != req_host:
                return JSONResponse(
                    status_code=403,
                    content={"code": 403, "message": "非法请求来源", "detail": "origin not allowed", "trace_id": trace},
                )
    if request.url.path.startswith("/api/") and not rate_limit.check(ip, request.url.path):
        METRICS["errors"] += 1
        METRICS["errors_4xx"] += 1
        return JSONResponse(
            status_code=429,
            content={"code": 429, "message": "请求过于频繁，请稍后再试", "detail": "rate limited", "trace_id": trace},
            headers={"X-Trace-Id": trace, "Retry-After": "60"},
        )

    try:
        response = await call_next(request)
    except Exception:
        METRICS["errors"] += 1
        METRICS["errors_5xx"] += 1
        raise
    duration = int((time.time() - start) * 1000)
    METRICS["latency_sum"] += duration
    METRICS["latency_count"] += 1
    for i, boundary in enumerate(LATENCY_BUCKETS):
        if duration <= boundary:
            METRICS["latency_buckets"][i] += 1
    if response.status_code >= 500:
        METRICS["errors"] += 1
        METRICS["errors_5xx"] += 1
    elif response.status_code >= 400:
        METRICS["errors"] += 1
        METRICS["errors_4xx"] += 1
    response.headers["X-Trace-Id"] = trace
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; "
        "font-src 'self' data:; "
        "connect-src 'self'; "
        "object-src 'none'; "
        "base-uri 'self'; "
        "frame-ancestors 'none'"
    )
    if request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    if settings.APP_ENV != "production" and (
        request.url.path.endswith(".html") or request.url.path.startswith("/assets/")
    ):
        response.headers["Cache-Control"] = "no-store"
    logger.info(
        json.dumps(
            {
                "trace_id": trace,
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "ms": duration,
                "ip": request.client.host if request.client else "",
            },
            ensure_ascii=False,
        )
    )
    if duration > 1000:
        logger.warning(
            json.dumps(
                {"trace_id": trace, "slow_request": True, "path": request.url.path, "ms": duration},
                ensure_ascii=False,
            )
        )
    return response


@app.on_event("startup")
def startup():
    init_db()
    try:
        task_service.recover()
    except Exception:  # noqa: BLE001
        logger.exception("task recovery failed")


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "version": settings.VERSION,
        "llm_configured": settings.llm_configured,
        "llm_fallback_configured": settings.llm_fallback_configured,
        "llm_ready": settings.llm_ready,
        "llm_model": settings.LLM_MODEL if settings.llm_configured else settings.LLM_FALLBACK_MODEL,
        "env": settings.APP_ENV,
    }


@app.get("/api/health/live")
def health_live():
    return {"status": "ok"}


@app.get("/api/health/ready")
def health_ready():
    db_ok = False
    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:  # noqa: BLE001
        db_ok = False
    finally:
        db.close()
    redis_client = get_redis()
    redis_state = "disabled" if not settings.REDIS_URL else ("ok" if redis_client else "unavailable")
    payload = {"status": "ok" if db_ok else "degraded", "db": "ok" if db_ok else "down", "redis": redis_state}
    if not db_ok:
        return JSONResponse(status_code=503, content=payload)
    return payload


@app.get("/api/metrics/prometheus")
def prometheus_metrics():
    count = METRICS["latency_count"] or 1
    queued = running = failed = success = 0
    db = SessionLocal()
    try:
        from .models import Job

        rows = db.query(Job.status, Job.id).all()
        for status, _ in rows:
            if status == "queued":
                queued += 1
            elif status == "running":
                running += 1
            elif status == "failed":
                failed += 1
            elif status == "success":
                success += 1
    except Exception:  # noqa: BLE001
        pass
    finally:
        db.close()
    lines = [
        "# HELP flowmind_requests_total Total HTTP requests",
        "# TYPE flowmind_requests_total counter",
        f"flowmind_requests_total {METRICS['requests']}",
        "# HELP flowmind_errors_total Total HTTP errors (4xx+5xx)",
        "# TYPE flowmind_errors_total counter",
        f"flowmind_errors_total {METRICS['errors']}",
        "# HELP flowmind_http_4xx_total Total 4xx responses",
        "# TYPE flowmind_http_4xx_total counter",
        f"flowmind_http_4xx_total {METRICS['errors_4xx']}",
        "# HELP flowmind_http_5xx_total Total 5xx responses",
        "# TYPE flowmind_http_5xx_total counter",
        f"flowmind_http_5xx_total {METRICS['errors_5xx']}",
        "# HELP flowmind_chat_total Total AI chat requests",
        "# TYPE flowmind_chat_total counter",
        f"flowmind_chat_total {METRICS['chat_count']}",
        "# HELP flowmind_ai_tokens_total Total AI tokens",
        "# TYPE flowmind_ai_tokens_total counter",
        f"flowmind_ai_tokens_total {METRICS['ai_tokens']}",
        "# HELP flowmind_request_latency_ms_avg Average request latency",
        "# TYPE flowmind_request_latency_ms_avg gauge",
        f"flowmind_request_latency_ms_avg {METRICS['latency_sum'] / count:.2f}",
        "# HELP flowmind_jobs_queued Async jobs waiting",
        "# TYPE flowmind_jobs_queued gauge",
        f"flowmind_jobs_queued {queued}",
        "# HELP flowmind_jobs_running Async jobs running",
        "# TYPE flowmind_jobs_running gauge",
        f"flowmind_jobs_running {running}",
        "# HELP flowmind_jobs_failed_total Async jobs failed",
        "# TYPE flowmind_jobs_failed_total gauge",
        f"flowmind_jobs_failed_total {failed}",
        "# HELP flowmind_jobs_success_total Async jobs finished",
        "# TYPE flowmind_jobs_success_total gauge",
        f"flowmind_jobs_success_total {success}",
    ]
    cumulative = []
    acc = 0
    for v in METRICS["latency_buckets"]:
        acc += v
        cumulative.append(acc)
    hist = [
        "# HELP flowmind_request_duration_ms Request duration in milliseconds",
        "# TYPE flowmind_request_duration_ms histogram",
    ]
    for i, boundary in enumerate(LATENCY_BUCKETS):
        hist.append(f'flowmind_request_duration_ms_bucket{{le="{boundary}"}} {cumulative[i]}')
    hist.append(f'flowmind_request_duration_ms_bucket{{le="+Inf"}} {METRICS["latency_count"]}')
    hist.append(f"flowmind_request_duration_ms_sum {METRICS['latency_sum']}")
    hist.append(f"flowmind_request_duration_ms_count {METRICS['latency_count']}")
    return PlainTextResponse("\n".join(lines + hist) + "\n")


app.include_router(auth.router)
app.include_router(sso.router)
app.include_router(dashboard.router)
app.include_router(documents.router)
app.include_router(workflows.router)
app.include_router(reports.router)
app.include_router(tasks.router)
app.include_router(chat.router)
app.include_router(notifications.router)
app.include_router(preferences.router)
app.include_router(profile.router)
app.include_router(admin.router)

# 上传文件（头像等）
upload_dir = Path(settings.UPLOAD_DIR)
upload_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(upload_dir)), name="uploads")

# 静态前端：API 路由注册后再挂载，避免拦截 /api
app.mount("/", StaticFiles(directory=settings.FRONTEND_DIR, html=True), name="frontend")
