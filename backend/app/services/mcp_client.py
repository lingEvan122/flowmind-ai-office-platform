import asyncio
import sys
from pathlib import Path
from typing import Any, Dict, List

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

SERVER = Path(__file__).resolve().parents[2] / "mcp_server" / "hr_server.py"

# 工具白名单与必填参数：只允许显式登记的工具，避免 Agent 任意调用外部能力
ALLOWED_TOOLS = {"get_leave_balance", "create_leave_draft"}
REQUIRED_ARGS = {"get_leave_balance": ["employee_id"]}


async def list_tools() -> List[Dict[str, Any]]:
    params = StdioServerParameters(command=sys.executable, args=[str(SERVER)])
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools = await session.list_tools()
            return [
                {"name": t.name, "description": t.description or "", "inputSchema": t.inputSchema}
                for t in tools.tools
            ]


async def call_tool(name: str, arguments: Dict[str, Any], timeout: float = 15.0) -> Dict[str, Any]:
    if name not in ALLOWED_TOOLS:
        return {"ok": False, "tool": name, "error": f"工具未登记在白名单：{name}", "is_error": True, "content": []}
    missing = [k for k in REQUIRED_ARGS.get(name, []) if k not in (arguments or {})]
    if missing:
        return {"ok": False, "tool": name, "error": "缺少参数：" + ", ".join(missing), "is_error": True, "content": []}

    params = StdioServerParameters(command=sys.executable, args=[str(SERVER)])

    async def _run():
        async with stdio_client(params) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                result = await session.call_tool(name, arguments)
                content = []
                for item in result.content:
                    text = getattr(item, "text", None)
                    if text:
                        content.append(text)
                return {
                    "ok": not result.isError,
                    "tool": name,
                    "content": content,
                    "is_error": bool(result.isError),
                }

    return await asyncio.wait_for(_run(), timeout=timeout)
