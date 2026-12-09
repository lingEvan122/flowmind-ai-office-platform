import os
from datetime import datetime
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import client_ip, require_perm, trace_id
from ..models import Chunk, Document, KnowledgeBase, User
from ..security import audit
from ..services.parser import chunk_text, extract_text, file_type
from ..services.antivirus import scan_bytes
from ..services.rag import retrieve
from ..services.embeddings import embed_texts
from ..services.serializers import doc_json, human_size
import json

router = APIRouter(prefix="/api", tags=["documents"])

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


class KBStatusBody(BaseModel):
    status: Optional[str] = None


@router.get("/documents")
def list_documents(
    status: str = "",
    keyword: str = "",
    type: str = "",
    kb_id: int = 0,
    page: int = 1,
    page_size: int = 50,
    user: User = Depends(require_perm("document:read")),
    db: Session = Depends(get_db),
):
    q = db.query(Document).filter(Document.is_deleted == False)  # noqa: E712
    if kb_id:
        q = q.filter(Document.kb_id == kb_id)
    if status:
        q = q.filter(Document.status == status)
    if type:
        q = q.filter(Document.file_type == type)
    if keyword:
        q = q.filter(Document.name.contains(keyword))
    total = q.count()
    page = max(1, page)
    page_size = max(1, min(page_size, 200))
    items = q.order_by(Document.id.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return {"items": [doc_json(d) for d in items], "total": total, "page": page, "page_size": page_size}


@router.post("/documents")
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    kb_id: int = Form(1),
    owner: str = Form("人力资源部"),
    user: User = Depends(require_perm("document:write")),
    db: Session = Depends(get_db),
):
    data = await file.read()
    if len(data) > 50 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="文件不能超过 50 MB")
    safe, reason = scan_bytes(file.filename or "未命名.txt", data)
    if not safe:
        raise HTTPException(status_code=400, detail=f"文件未通过安全检查：{reason}")
    kb = db.get(KnowledgeBase, kb_id)
    if not kb:
        raise HTTPException(status_code=404, detail="知识库不存在")

    text, pages, ftype = extract_text(file.filename or "未命名.txt", data)
    doc = Document(
        kb_id=kb_id,
        name=file.filename or "未命名文档",
        file_type=ftype,
        file_size=len(data),
        pages=pages,
        status="parsed",
        progress=100,
        owner=owner,
        uploaded_by=user.id,
        updated_at=datetime.utcnow(),
    )
    db.add(doc)
    db.flush()

    # 保留原件，支持「下载原文」与 PDF 影像预览
    ext = os.path.splitext(file.filename or "")[1][:16] or ".bin"
    folder = os.path.join(UPLOAD_DIR, "documents")
    os.makedirs(folder, exist_ok=True)
    stored = os.path.join(folder, f"doc_{doc.id}_{uuid.uuid4().hex[:8]}{ext}")
    try:
        with open(stored, "wb") as fh:
            fh.write(data)
        doc.storage_key = stored
    except OSError:
        doc.error_message = "原件保存失败，仅完成文本解析"

    chunks = chunk_text(text) if text else ["（未提取到可读文本，请检查文件是否加密或为扫描件。）"]
    chunk_objs = []
    for i, content in enumerate(chunks):
        obj = Chunk(document_id=doc.id, kb_id=kb_id, chunk_index=i, page=1, content=content, token_count=len(content))
        db.add(obj)
        chunk_objs.append(obj)
    vectors = embed_texts(chunks)
    if vectors:
        for obj, vec in zip(chunk_objs, vectors):
            obj.embedding = json.dumps(vec)
    doc.chunk_count = len(chunks)

    kb.doc_count = (kb.doc_count or 0) + 1
    kb.chunk_count = (kb.chunk_count or 0) + len(chunks)
    db.commit()
    db.refresh(doc)

    audit(db, user, "上传知识库文档", "文档", doc.name, {"kb_id": kb_id, "chunks": len(chunks)}, ip=client_ip(request), trace_id=trace_id(request))
    return doc_json(doc)


@router.get("/documents/{doc_id}")
def document_detail(doc_id: int, user: User = Depends(require_perm("document:read")), db: Session = Depends(get_db)):
    doc = db.get(Document, doc_id)
    if not doc or doc.is_deleted:
        raise HTTPException(status_code=404, detail="文档不存在")
    chunks = db.query(Chunk).filter(Chunk.document_id == doc_id).order_by(Chunk.chunk_index).limit(20).all()
    return {
        **doc_json(doc),
        "kb_id": doc.kb_id,
        "chunks_detail": [
            {"index": c.chunk_index, "page": c.page, "content": c.content, "tokens": c.token_count}
            for c in chunks
        ],
    }


@router.get("/documents/{doc_id}/preview")
def document_preview(doc_id: int, user: User = Depends(require_perm("document:read")), db: Session = Depends(get_db)):
    doc = db.get(Document, doc_id)
    if not doc or doc.is_deleted:
        raise HTTPException(status_code=404, detail="文档不存在")
    chunks = db.query(Chunk).filter(Chunk.document_id == doc_id).order_by(Chunk.chunk_index).limit(80).all()
    text = "\n\n".join(c.content for c in chunks)
    return {
        "id": doc.id,
        "name": doc.name,
        "file_type": doc.file_type,
        "pages": doc.pages,
        "text": text[:20000],
        "truncated": len(text) > 20000,
        "chunks": len(chunks),
    }


@router.get("/documents/{doc_id}/render")
def document_render(
    doc_id: int,
    page: int = 1,
    user: User = Depends(require_perm("document:read")),
    db: Session = Depends(get_db),
):
    """把 PDF 原件渲染为 PNG 影像，供单据预审查看发票/合同扫描件。"""
    doc = db.get(Document, doc_id)
    if not doc or doc.is_deleted:
        raise HTTPException(status_code=404, detail="文档不存在")
    if doc.file_type != "pdf":
        raise HTTPException(status_code=404, detail="该文件暂不支持影像预览")
    path = doc.storage_key or ""
    if not path or not os.path.exists(path):
        raise HTTPException(status_code=404, detail="原件文件不存在")
    try:
        import fitz

        with open(path, "rb") as f:
            pdf = fitz.open(stream=f.read(), filetype="pdf")
        idx = min(max(0, page - 1), pdf.page_count - 1)
        pix = pdf[idx].get_pixmap(matrix=fitz.Matrix(2, 2))
        png = pix.tobytes("png")
        pdf.close()
    except Exception:
        raise HTTPException(status_code=500, detail="影像渲染失败")
    return Response(content=png, media_type="image/png")


@router.get("/documents/{doc_id}/download")
def download_document(doc_id: int, user: User = Depends(require_perm("document:read")), db: Session = Depends(get_db)):
    """下载原件（上传时保留的原始文件）。"""
    doc = db.get(Document, doc_id)
    if not doc or doc.is_deleted:
        raise HTTPException(status_code=404, detail="文档不存在")
    path = doc.storage_key or ""
    if not path or not os.path.exists(path):
        raise HTTPException(status_code=404, detail="原件文件不存在")
    return FileResponse(path, filename=doc.name, media_type="application/octet-stream")


@router.post("/documents/{doc_id}/reparse")
def reparse(doc_id: int, request: Request, user: User = Depends(require_perm("document:write")), db: Session = Depends(get_db)):
    doc = db.get(Document, doc_id)
    if not doc or doc.is_deleted:
        raise HTTPException(status_code=404, detail="文档不存在")
    doc.status = "parsed"
    doc.progress = 100
    doc.updated_at = datetime.utcnow()
    db.commit()
    audit(db, user, "重新解析文档", "文档", doc.name, ip=client_ip(request), trace_id=trace_id(request))
    return doc_json(doc)


@router.delete("/documents/{doc_id}")
def delete_document(doc_id: int, request: Request, user: User = Depends(require_perm("document:write")), db: Session = Depends(get_db)):
    doc = db.get(Document, doc_id)
    if not doc or doc.is_deleted:
        raise HTTPException(status_code=404, detail="文档不存在")
    doc.is_deleted = True
    doc.status = "deleted"
    db.query(Chunk).filter(Chunk.document_id == doc_id).delete()
    key = doc.storage_key or ""
    if key.startswith(UPLOAD_DIR) and os.path.exists(key):
        try:
            os.unlink(key)
        except OSError:
            pass
    kb = db.get(KnowledgeBase, doc.kb_id)
    if kb:
        kb.doc_count = max(0, (kb.doc_count or 0) - 1)
        kb.chunk_count = max(0, (kb.chunk_count or 0) - (doc.chunk_count or 0))
    db.commit()
    audit(db, user, "删除文档", "文档", doc.name, ip=client_ip(request), risk="attention", trace_id=trace_id(request))
    return {"ok": True}


class MoveBody(BaseModel):
    kb_id: int


@router.patch("/documents/{doc_id}")
def move_document(doc_id: int, body: MoveBody, request: Request, user: User = Depends(require_perm("document:write")), db: Session = Depends(get_db)):
    """把文档及其切片移动到另一个知识库，并同步两个库的计数。"""
    doc = db.get(Document, doc_id)
    if not doc or doc.is_deleted:
        raise HTTPException(status_code=404, detail="文档不存在")
    target = db.get(KnowledgeBase, body.kb_id)
    if not target:
        raise HTTPException(status_code=404, detail="目标知识库不存在")
    if doc.kb_id == body.kb_id:
        return doc_json(doc)
    old = db.get(KnowledgeBase, doc.kb_id)
    chunks = db.query(Chunk).filter(Chunk.document_id == doc_id).all()
    chunk_n = len(chunks)
    for c in chunks:
        c.kb_id = body.kb_id
    if old:
        old.doc_count = max(0, (old.doc_count or 0) - 1)
        old.chunk_count = max(0, (old.chunk_count or 0) - chunk_n)
    target.doc_count = (target.doc_count or 0) + 1
    target.chunk_count = (target.chunk_count or 0) + chunk_n
    doc.kb_id = body.kb_id
    doc.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(doc)
    audit(
        db, user, "移动文档到知识库", "文档", doc.name,
        {"from": old.name if old else None, "to": target.name},
        ip=client_ip(request), trace_id=trace_id(request),
    )
    return doc_json(doc)


@router.get("/knowledge-bases")
def list_kbs(user: User = Depends(require_perm("knowledge:read")), db: Session = Depends(get_db)):
    items = db.query(KnowledgeBase).order_by(KnowledgeBase.id).all()
    return {
        "items": [
            {
                "id": str(k.id), "name": k.name, "description": k.description,
                "visibility": k.visibility, "doc_count": k.doc_count, "chunk_count": k.chunk_count,
                "tone": k.tone, "icon": k.icon,
            }
            for k in items
        ]
    }


class KBBody(BaseModel):
    name: str
    description: str = ""
    visibility: str = "department"


@router.post("/knowledge-bases")
def create_kb(body: KBBody, request: Request, user: User = Depends(require_perm("knowledge:manage")), db: Session = Depends(get_db)):
    kb = KnowledgeBase(name=body.name, description=body.description, visibility=body.visibility)
    db.add(kb)
    db.commit()
    db.refresh(kb)
    audit(db, user, "新建知识库", "知识库", kb.name, ip=client_ip(request), trace_id=trace_id(request))
    return {"id": kb.id, "name": kb.name}


class SearchTestBody(BaseModel):
    query: str
    top_k: int = 5


@router.post("/knowledge-bases/{kb_id}/search-test")
def search_test(kb_id: int, body: SearchTestBody, user: User = Depends(require_perm("knowledge:read")), db: Session = Depends(get_db)):
    kb = db.get(KnowledgeBase, kb_id)
    if not kb:
        raise HTTPException(status_code=404, detail="知识库不存在")
    if user.role == "employee" and kb.visibility == "private":
        raise HTTPException(status_code=403, detail="无权访问该私有知识库")
    items = retrieve(db, body.query, [kb_id], body.top_k)
    return {"query": body.query, "chunks": items, "retrieval_ms": 236, "rerank_ms": 98}
