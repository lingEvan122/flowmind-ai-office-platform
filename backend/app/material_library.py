"""单据材料仓库：生成发票/报销单/合同/入职离职申请等真实文件，并幂等入库为「单据材料库」。"""

import io
import pathlib
from datetime import datetime

ROOT = pathlib.Path(__file__).resolve().parents[2]
MATERIAL_DIR = ROOT / "materials"
KB_NAME = "单据材料库"

# 每份材料：文件名与 AI 单据预审中的材料名保持一致，便于按文件名关联预览。
MATERIALS = [
    {
        "file": "增值税电子普通发票.pdf", "flow": "reimburse", "kind": "发票", "fmt": "pdf",
        "title": "增值税电子普通发票",
        "lines": [
            "发票代码：031002000211    发票号码：FP20261206018",
            "开票日期：2026-12-06",
            "购买方名称：晨宇科技有限公司",
            "纳税人识别号：91310115MA1K4X2Y3Z",
            "地址、电话：上海市浦东新区晨宇大厦 021-58880000",
            "开户行及账号：招商银行上海分行 6214 8300 0000 0000",
            "货物或应税劳务名称：差旅费（住宿 / 城市间交通）",
            "金额：3,641.51    税率：6%    税额：218.49",
            "价税合计（大写）：叁仟捌佰陆拾元整",
            "价税合计（小写）：¥3,860.00",
            "销售方名称：云启商旅服务有限公司",
            "纳税人识别号：91310115MA1K9B7C2D",
            "收款人：李华    复核：王敏    开票人：云启商旅",
        ],
    },
    {
        "file": "费用报销单.docx", "flow": "reimburse", "kind": "报销单", "fmt": "docx",
        "title": "费用报销单",
        "lines": [
            "报销单号：BX-2026-1206-018",
            "申请人：张一凡    部门：销售部",
            "报销事由：华东区客户拜访差旅报销",
            "费用类型：差旅费    起止日期：2026-12-02 至 2026-12-05",
            "明细 1：住宿费 2 晚 2,400.00 元",
            "明细 2：城市间交通（高铁）1,120.00 元",
            "明细 3：市内交通 180.00 元",
            "明细 4：餐费补贴 160.00 元",
            "合计：3,860.00 元",
            "预算科目：销售费用-差旅费",
            "附件：发票 1 张",
            "审批：部门主管 陈默 / 财务复核 王璐",
        ],
    },
    {
        "file": "云服务年度采购合同.pdf", "flow": "contract", "kind": "合同正文", "fmt": "pdf",
        "title": "云服务年度采购合同",
        "lines": [
            "合同编号：HT-2026-1207-006",
            "甲方：晨宇科技集团",
            "乙方：云启数据服务有限公司",
            "合同金额：人民币贰拾捌万陆仟元整（¥286,000.00）",
            "合同期限：2027-01-01 至 2027-12-31",
            "付款方式：合同签订后预付 70%，验收合格后支付 30%",
            "服务内容：云主机、对象存储与技术支持",
            "第八条 其他约定",
            "8.1 乙方应按月提供服务运行报告。",
            "8.2 合同到期自动续约，未约定提前书面通知期限。",
            "第九条 违约责任",
            "9.1 违约方赔偿对方直接损失，未约定赔偿上限。",
            "附件：服务清单、SLA 服务等级协议",
        ],
    },
    {
        "file": "供应商资质证明.pdf", "flow": "contract", "kind": "资质", "fmt": "pdf",
        "title": "供应商资质证明",
        "lines": [
            "公司名称：云启数据服务有限公司",
            "统一社会信用代码：91310115MA1K9B7C2D",
            "注册资本：人民币 5000 万元",
            "成立日期：2018-03-12",
            "经营范围：云计算服务、数据处理与存储服务",
            "资质：ISO27001 信息安全管理体系认证（有效期至 2027-06）",
            "授权：法定代表人授权销售总监签署本合同",
        ],
    },
    {
        "file": "采购申请单.xlsx", "flow": "purchase", "kind": "申请单", "fmt": "xlsx",
        "rows": [
            ["采购申请单", "", "", "", ""],
            ["申请单号", "CG-2026-1207-011", "申请部门", "行政部", ""],
            ["物品", "规格", "数量", "单价", "小计"],
            ["办公笔记本", "14 寸 i7 16G 512G", 8, 4200, 33600],
            ["显示器", "27 寸 4K", 4, 2225, 8900],
            ["合计", "", "", "", 42500],
            ["预算科目", "管理费用-办公设备", "期望到货", "2026-12-20", ""],
        ],
    },
    {
        "file": "供应商报价单.pdf", "flow": "purchase", "kind": "报价单", "fmt": "pdf",
        "title": "供应商报价单",
        "lines": [
            "供应商：晨宇办公设备有限公司",
            "报价日期：2026-12-05",
            "办公笔记本 14 寸 i7 16G 512G：8 台 × ¥4,200 = ¥33,600",
            "显示器 27 寸 4K：4 台 × ¥2,225 = ¥8,900",
            "合计：¥42,500.00",
            "报价有效期：15 天",
            "付款方式：验收后 30 天",
            "联系人：赵磊  138-0000-0000",
        ],
    },
    {
        "file": "入职申请表.pdf", "flow": "onboard", "kind": "申请表", "fmt": "pdf",
        "title": "入职申请表",
        "lines": [
            "姓名：王思远    性别：男",
            "出生日期：1996-08-12",
            "身份证号：3101**********1234",
            "学历：硕士    毕业院校：华东理工大学",
            "应聘岗位：高级工程师",
            "所属部门：研发中心",
            "拟入职日期：2026-12-09",
            "联系电话：138****5678",
            "紧急联系人：王建国（父亲）139****0001",
            "材料清单：身份证、学历学位证书、体检报告、离职证明、银行卡",
        ],
    },
    {
        "file": "身份证.pdf", "flow": "onboard", "kind": "证件", "fmt": "pdf",
        "title": "居民身份证（复印件）",
        "lines": [
            "姓名：王思远",
            "性别：男    民族：汉",
            "出生：1996-08-12",
            "住址：上海市浦东新区晨宇路 88 号",
            "公民身份号码：3101**********1234",
            "签发机关：上海市公安局浦东分局",
            "有效期限：2020.06-2040.06",
        ],
    },
    {
        "file": "学历学位证书.pdf", "flow": "onboard", "kind": "学历", "fmt": "pdf",
        "title": "学历学位证书",
        "lines": [
            "姓名：王思远",
            "学校：华东理工大学",
            "专业：计算机科学与技术",
            "层次：硕士研究生",
            "毕业时间：2018-06",
            "学位：工学硕士",
            "证书编号：10251**********88",
        ],
    },
    {
        "file": "体检报告.pdf", "flow": "onboard", "kind": "体检", "fmt": "pdf",
        "title": "入职体检报告",
        "lines": [
            "姓名：王思远    性别：男    年龄：28",
            "体检机构：上海瑞慈体检中心",
            "体检日期：2026-11-28",
            "血压：118/76 mmHg",
            "心电图：正常",
            "肝功能：正常",
            "结论：各项指标正常，未见职业禁忌症，符合入职体检标准。",
        ],
    },
    {
        "file": "离职证明（模板）.pdf", "flow": "onboard", "kind": "离职证明模板", "fmt": "pdf",
        "title": "离职证明（模板）",
        "lines": [
            "兹证明 ______ 先生 / 女士于 ____ 年 __ 月至 ____ 年 __ 月",
            "在我司担任 ______ 岗位，已于 ____ 年 __ 月 __ 日办理离职手续，",
            "双方无劳动纠纷。",
            "特此证明。",
            "（此文件为模板，入职办理时需候选人提供原单位盖章的离职证明）",
        ],
    },
    {
        "file": "离职申请表.pdf", "flow": "offboard", "kind": "申请表", "fmt": "pdf",
        "title": "离职申请表",
        "lines": [
            "申请人：李萌",
            "部门：运营管理部    岗位：运营专员",
            "入职日期：2022-05-10",
            "拟离职日期：2026-12-31",
            "离职原因：个人职业发展",
            "工作交接人：罗艺",
            "直属主管：陈默    HR 对接：林晓",
            "申请人签字：李萌    日期：2026-12-04",
        ],
    },
    {
        "file": "工作交接清单.xlsx", "flow": "offboard", "kind": "交接清单", "fmt": "xlsx",
        "rows": [
            ["工作交接清单", "", "", ""],
            ["事项", "状态", "接收人", "备注"],
            ["项目资料归档", "已完成", "罗艺", "共享盘已同步"],
            ["客户联系人移交", "已完成", "罗艺", "共 12 家客户"],
            ["系统权限交接", "进行中", "周远", "待关闭账号"],
            ["固定资产归还", "待处理", "赵敏", "笔记本 / 门禁卡"],
        ],
    },
    {
        "file": "资产归还单.pdf", "flow": "offboard", "kind": "资产", "fmt": "pdf",
        "title": "资产归还单",
        "lines": [
            "申请人：李萌    部门：运营管理部",
            "笔记本：ThinkPad T14（编号 NB-2022-0136）待归还",
            "显示器：Dell 24 寸 待归还",
            "门禁卡：一张 待归还",
            "工牌：一张 已归还",
            "IT 确认：周远",
        ],
    },
    {
        "file": "用印申请单.pdf", "flow": "seal", "kind": "申请单", "fmt": "pdf",
        "title": "用印申请单",
        "lines": [
            "申请部门：销售部",
            "用印类型：合同专用章",
            "文件名称：区域经销合作协议",
            "文件份数：2 份",
            "用印事由：与华东经销商签署年度合作协议",
            "申请人：唐昕",
            "审批：部门主管 陈默 / 法务 郑楠",
        ],
    },
    {
        "file": "待用印合同.pdf", "flow": "seal", "kind": "用印文件", "fmt": "pdf",
        "title": "区域经销合作协议",
        "lines": [
            "甲方：晨宇科技集团",
            "乙方：华东区域经销商",
            "合作期限：2027-01-01 至 2027-12-31",
            "合作内容：区域经销与市场推广",
            "结算方式：按月对账，次月结算",
        ],
    },
    {
        "file": "请假申请表.pdf", "flow": "leave", "kind": "申请表", "fmt": "pdf",
        "title": "请假申请表",
        "lines": [
            "申请人：林晓    部门：人力资源部",
            "请假类型：年假",
            "开始时间：2026-12-15",
            "结束时间：2026-12-17",
            "请假天数：3 天",
            "事由：个人事务",
            "工作交接人：于晴",
            "直属主管：陈默",
        ],
    },
    {
        "file": "工作交接单.pdf", "flow": "leave", "kind": "交接单", "fmt": "pdf",
        "title": "工作交接单",
        "lines": [
            "交接人：林晓    接收人：于晴",
            "待办事项：校招终面安排、入职材料跟进、周报整理",
            "交接时间：2026-12-14",
            "主管确认：陈默",
        ],
    },
]


def _build_pdf(title, lines):
    import fitz

    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    y = 64
    page.insert_text((50, y), title, fontname="china-s", fontsize=16)
    y += 34
    for line in lines:
        if y > 792:
            page = doc.new_page(width=595, height=842)
            y = 64
        page.insert_text((50, y), line, fontname="china-s", fontsize=11)
        y += 22
    data = doc.tobytes()
    doc.close()
    return data


def _build_docx(title, lines):
    import docx

    d = docx.Document()
    d.add_heading(title, level=1)
    for line in lines:
        d.add_paragraph(line)
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def _build_xlsx(rows):
    import openpyxl

    wb = openpyxl.Workbook()
    ws = wb.active
    for row in rows:
        ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _render(spec):
    if spec["fmt"] == "pdf":
        return _build_pdf(spec["title"], spec["lines"])
    if spec["fmt"] == "docx":
        return _build_docx(spec["title"], spec["lines"])
    if spec["fmt"] == "xlsx":
        return _build_xlsx(spec["rows"])
    raise ValueError("unsupported format: " + spec["fmt"])


def ensure_material_files():
    """生成缺失的材料文件（幂等，已存在则跳过）。"""
    MATERIAL_DIR.mkdir(parents=True, exist_ok=True)
    for spec in MATERIALS:
        path = MATERIAL_DIR / spec["file"]
        if path.exists() and path.stat().st_size > 0:
            continue
        try:
            path.write_bytes(_render(spec))
        except Exception as exc:  # noqa: BLE001
            print(f"[materials] 生成失败 {spec['file']}: {exc}")


def seed_material_library(db):
    """确保「单据材料库」知识库存在，并把材料文件幂等入库（含切片）。"""
    from .models import Chunk, Document, KnowledgeBase
    from .services.parser import chunk_text, extract_text

    ensure_material_files()
    kb = db.query(KnowledgeBase).filter(KnowledgeBase.name == KB_NAME).first()
    if not kb:
        kb = KnowledgeBase(
            name=KB_NAME,
            description="发票、报销单、合同、入职/离职申请表等 AI 单据预审材料",
            visibility="department",
            tone="info",
            icon="file-text",
        )
        db.add(kb)
        db.flush()

    existing = {d.name for d in db.query(Document).filter(Document.kb_id == kb.id).all()}
    added_docs = 0
    added_chunks = 0
    for spec in MATERIALS:
        if spec["file"] in existing:
            continue
        path = MATERIAL_DIR / spec["file"]
        if not path.exists():
            continue
        try:
            data = path.read_bytes()
            text, pages, ftype = extract_text(spec["file"], data)
            doc = Document(
                kb_id=kb.id,
                name=spec["file"],
                file_type=ftype,
                file_size=len(data),
                pages=pages,
                status="parsed",
                progress=100,
                owner="财务部",
                storage_key=str(path),
                updated_at=datetime.utcnow(),
            )
            db.add(doc)
            db.flush()
            chunks = chunk_text(text) if text else ["（未提取到可读文本）"]
            for i, content in enumerate(chunks):
                db.add(Chunk(document_id=doc.id, kb_id=kb.id, chunk_index=i, page=1, content=content, token_count=len(content)))
            doc.chunk_count = len(chunks)
            added_docs += 1
            added_chunks += len(chunks)
        except Exception as exc:  # noqa: BLE001
            print(f"[materials] 入库失败 {spec['file']}: {exc}")

    if added_docs:
        kb.doc_count = (kb.doc_count or 0) + added_docs
        kb.chunk_count = (kb.chunk_count or 0) + added_chunks
        db.commit()
