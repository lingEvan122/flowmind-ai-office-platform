@echo off
chcp 65001 >nul
cd /d "%~dp0backend"
title 智流 FlowMind 本地服务

echo ==================================================
echo   智流 FlowMind - AI 智能办公与企业流程自动化平台
echo --------------------------------------------------
echo   访问地址: http://127.0.0.1:8000
echo   演示账号: linxiao / chenmo / zhouyuan
echo   登录密码: 123456
echo --------------------------------------------------
echo   首次启动会自动建库并写入演示数据
echo   保持此窗口打开；按 Ctrl+C 可停止服务
echo ==================================================
echo.

python -c "import fastapi, uvicorn" >nul 2>&1
if errorlevel 1 (
  echo 正在安装后端依赖，请稍候...
  python -m pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple
)

set JWT_SECRET=flowmind-dev-secret-please-change-32bytes
start "" http://127.0.0.1:8000/index.html
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000

echo.
echo 服务已停止。
pause
