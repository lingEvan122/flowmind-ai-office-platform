from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import User
from ..services.serializers import bootstrap

router = APIRouter(prefix="/api", tags=["dashboard"])

FLOW_TREND = {
    "days": ["12-01", "12-02", "12-03", "12-04", "12-05", "12-06", "12-07"],
    "started": [18, 24, 21, 28, 26, 14, 19],
    "completed": [15, 21, 19, 25, 24, 13, 16],
}
AI_TREND = {
    "days": ["12-01", "12-02", "12-03", "12-04", "12-05", "12-06", "12-07"],
    "calls": [1240, 1680, 1520, 1920, 2100, 1680, 2240],
    "hit": [81.2, 82.6, 83.1, 84.4, 85.2, 85.8, 86.4],
}
DEPT_USAGE = [
    {"name": "人力资源部", "value": 32},
    {"name": "研发中心", "value": 26},
    {"name": "销售部", "value": 18},
    {"name": "财务部", "value": 12},
    {"name": "其他部门", "value": 12},
]
PROCESS_TYPES = [
    {"name": "费用报销", "hours": 1.8},
    {"name": "合同审批", "hours": 4.6},
    {"name": "采购申请", "hours": 3.2},
    {"name": "入职办理", "hours": 2.1},
    {"name": "用印申请", "hours": 0.9},
]
TOP_USERS = [
    {"name": "林晓", "dept": "人力资源部", "sessions": 128, "saved": "12.4h", "tone": 1},
    {"name": "陈默", "dept": "人力资源部", "sessions": 96, "saved": "8.8h", "tone": 2},
    {"name": "王璐", "dept": "财务部", "sessions": 74, "saved": "6.2h", "tone": 3},
    {"name": "孙倩", "dept": "采购部", "sessions": 61, "saved": "5.1h", "tone": 5},
]
SCHEDULES = [
    {"time": "10:00", "title": "人力资源周例会", "meta": "线上会议 · 8 人", "tone": "brand", "now": False},
    {"time": "14:00", "title": "校招面试 · 研发中心", "meta": "3 位候选人 · 会议室 A3", "tone": "info", "now": True},
    {"time": "16:30", "title": "与法务确认合同条款", "meta": "线下 · 2 人", "tone": "violet", "now": False},
]
TEAM_FEED = [
    {"who": "陈默", "action": "审批通过", "target": "采购申请 CG-2026-1206-008", "time": "12 分钟前", "icon": "check-circle", "tone": "success"},
    {"who": "王璐", "action": "在合同审批中添加了评论", "target": "CT-2026-1207-006", "time": "38 分钟前", "icon": "message-square", "tone": "info"},
    {"who": "AI 助手", "action": "生成了", "target": "2026 年 11 月人力资源月报", "time": "1 小时前", "icon": "sparkles", "tone": "brand"},
    {"who": "周远", "action": "更新了 MCP 连接器", "target": "用友 U8 · v2.4.1", "time": "2 小时前", "icon": "plug", "tone": "violet"},
]
AI_INSIGHTS = [
    {"icon": "alert-triangle", "tone": "warning", "title": "合同条款风险", "text": "《云服务年度采购合同》第 8.2 条自动续约条款缺少提前 30 天书面通知约定，建议补充。"},
    {"icon": "trending-up", "tone": "success", "title": "流程效率提升", "text": "费用报销平均处理时长由 3.6h 降至 2.4h，AI 单据预审减少了 41% 的人工核对。"},
]


@router.get("/bootstrap")
def get_bootstrap(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = bootstrap(db, user)
    data.update(
        {
            "FLOW_TREND": FLOW_TREND,
            "AI_TREND": AI_TREND,
            "DEPT_USAGE": DEPT_USAGE,
            "PROCESS_TYPES": PROCESS_TYPES,
            "TOP_USERS": TOP_USERS,
            "SCHEDULES": SCHEDULES,
            "TEAM_FEED": TEAM_FEED,
            "AI_INSIGHTS": AI_INSIGHTS,
        }
    )
    return data


@router.get("/dashboard")
def dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_bootstrap(user, db)
