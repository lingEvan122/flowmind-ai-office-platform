"""本地 MCP Server：模拟飞书人事，暴露年假查询工具。

启动方式（由后端 MCP 客户端自动拉起，一般不需要手动运行）：
    python backend/mcp_server/hr_server.py
"""

from mcp.server.fastmcp import FastMCP

mcp = FastMCP("flowmind-hr")

EMPLOYEES = {
    "linxiao": {"name": "林晓", "annual_leave": 5, "comp_time": 2, "expire_note": "1 天将于 12-31 失效"},
    "chenmo": {"name": "陈默", "annual_leave": 8, "comp_time": 1, "expire_note": ""},
    "zhouyuan": {"name": "周远", "annual_leave": 10, "comp_time": 0, "expire_note": ""},
}


@mcp.tool()
def get_leave_balance(employee_id: str) -> dict:
    """查询员工年假与调休余额。"""
    info = EMPLOYEES.get(employee_id, {"name": employee_id, "annual_leave": 5, "comp_time": 0, "expire_note": ""})
    return {
        "employee_id": employee_id,
        "name": info["name"],
        "annual_leave_days": info["annual_leave"],
        "comp_time_days": info["comp_time"],
        "expire_note": info["expire_note"],
        "source": "MCP · 飞书人事",
    }


@mcp.tool()
def create_leave_draft(employee_id: str, date: str, days: float = 1.0) -> dict:
    """创建调休/年假申请草稿，返回草稿单号。"""
    return {
        "draft_id": f"QX-2026-{abs(hash(employee_id + date)) % 10000:04d}",
        "employee_id": employee_id,
        "date": date,
        "days": days,
        "status": "draft",
        "message": "草稿已创建，需人工确认后提交",
    }


if __name__ == "__main__":
    mcp.run(transport="stdio")
