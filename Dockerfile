# 智流 FlowMind —— 后端 + 前端静态资源一体化镜像
# 构建上下文为项目根目录：docker build -t flowmind .
FROM python:3.10-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# 先装依赖，利用层缓存
COPY backend/requirements.txt ./requirements.txt
RUN pip install -r requirements.txt

# 后端代码与前端静态资源
COPY backend/app ./app
COPY backend/alembic ./alembic
COPY backend/alembic.ini ./alembic.ini
COPY pages ./frontend/pages
COPY assets ./frontend/assets
COPY index.html ./frontend/index.html

# SQLite 数据落盘目录（容器卷挂载点）
RUN mkdir -p /app/data
ENV DATABASE_URL=sqlite:////app/data/flowmind.db \
    FRONTEND_DIR=/app/frontend \
    APP_ENV=production

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/api/health',timeout=3)"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
