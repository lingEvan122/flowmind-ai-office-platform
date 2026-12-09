import json
import re
from typing import List

from sqlalchemy.orm import Session

from ..models import Chunk, Document, KnowledgeBase
from .embeddings import cosine, embed_texts


def _tokens(text: str) -> List[str]:
    text = (text or "").lower()
    words = re.findall(r"[a-z0-9]+", text)
    chinese = re.findall(r"[\u4e00-\u9fa5]+", text)
    grams = []
    for seg in chinese:
        grams.append(seg)
        for n in (2, 3):
            for i in range(max(0, len(seg) - n + 1)):
                grams.append(seg[i : i + n])
    return words + grams


def _load_vec(raw):
    if not raw:
        return None
    try:
        v = json.loads(raw)
        return v if isinstance(v, list) else None
    except Exception:
        return None


def retrieve(db: Session, query: str, kb_ids=None, top_k: int = 5, user=None):
    q_tokens = set(_tokens(query))
    rows = (
        db.query(Chunk, Document)
        .join(Document, Document.id == Chunk.document_id)
        .filter(Document.is_deleted == False)  # noqa: E712
        .all()
    )
    if kb_ids:
        rows = [r for r in rows if r[0].kb_id in kb_ids]

    # 知识库可见性 / 部门隔离：非管理员不能检索私有库，部门库仅限本部门文档
    if user is not None and getattr(user, "role", "") != "admin":
        kbs = {k.id: k for k in db.query(KnowledgeBase).all()}
        allowed = []
        for chunk, doc in rows:
            kb = kbs.get(chunk.kb_id)
            visibility = kb.visibility if kb else "department"
            if visibility == "private":
                continue
            if visibility == "department" and doc.owner != getattr(user, "department", ""):
                continue
            allowed.append((chunk, doc))
        rows = allowed

    q_vec = None
    if query and rows:
        vectors = embed_texts([query])
        if vectors:
            q_vec = vectors[0]

    scored = []
    keyword_max = 1.0
    sig_tokens = [t for t in q_tokens if len(t) >= 2]
    for chunk, doc in rows:
        c_tokens = _tokens(chunk.content)
        if not c_tokens:
            continue
        overlap = sum(1 for t in c_tokens if t in q_tokens)
        keyword = overlap / (len(set(c_tokens)) ** 0.5 + 1)
        hit = bool(sig_tokens) and any(t in chunk.content for t in sig_tokens)
        if hit:
            keyword += 0.6
        keyword_max = max(keyword_max, keyword)
        scored.append({"score": keyword, "chunk": chunk, "doc": doc, "hit": hit, "sem": 0.0})

    for item in scored:
        item["score"] = item["score"] / keyword_max

    if q_vec:
        for item in scored:
            vec = _load_vec(item["chunk"].embedding)
            sem = max(0.0, cosine(vec, q_vec)) if vec else 0.0
            item["sem"] = sem
            item["score"] = 0.62 * sem + 0.38 * item["score"]

    # 相关性门槛：无关键词命中且语义相似度偏低时视为未命中，避免"什么都返回"造成幻觉
    scored = [it for it in scored if it["hit"] or (q_vec and it["sem"] >= 0.4)]
    if not scored:
        return []

    scored.sort(key=lambda x: x["score"], reverse=True)
    out = []
    max_score = scored[0]["score"] or 1
    for item in scored[:top_k]:
        chunk = item["chunk"]
        doc = item["doc"]
        normalized = min(0.98, 0.55 + 0.43 * (item["score"] / max_score))
        out.append(
            {
                "chunk_id": chunk.id,
                "doc": doc.name,
                "doc_id": doc.id,
                "page": f"第 {chunk.page} 页",
                "score": round(normalized, 2),
                "content": chunk.content,
                "type": doc.file_type,
            }
        )
    return out
