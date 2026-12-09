import io
import os

from . import ocr


def file_type(filename: str) -> str:
    ext = os.path.splitext(filename)[1].lower()
    if ext == ".pdf":
        return "pdf"
    if ext in (".docx", ".doc"):
        return "word"
    if ext in (".xlsx", ".xls", ".csv"):
        return "excel"
    if ext in (".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"):
        return "image"
    return "txt"


def extract_text(filename: str, data: bytes):
    ftype = file_type(filename)
    text = ""
    pages = 1
    try:
        if ftype == "pdf":
            import fitz

            doc = fitz.open(stream=data, filetype="pdf")
            pages = doc.page_count
            text = "\n".join(page.get_text() for page in doc)
            if len(text.strip()) < 20:
                # 扫描版 PDF：走 OCR
                ocr_text, ocr_pages = ocr.ocr_pdf(data)
                if ocr_text:
                    text, pages = ocr_text, ocr_pages or pages
        elif ftype == "word":
            import docx

            d = docx.Document(io.BytesIO(data))
            text = "\n".join(p.text for p in d.paragraphs)
            pages = max(1, len(text) // 1500)
        elif ftype == "excel":
            import openpyxl

            wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
            parts = []
            for ws in wb.worksheets:
                parts.append(f"Sheet: {ws.title}")
                for row in ws.iter_rows(values_only=True):
                    cells = [str(c) for c in row if c is not None]
                    if cells:
                        parts.append(" | ".join(cells))
            text = "\n".join(parts)
            pages = len(wb.worksheets)
        elif ftype == "image":
            text = ocr.ocr_image_bytes(data, os.path.splitext(filename)[1].lower())
        else:
            text = data.decode("utf-8", errors="ignore")
    except Exception:
        text = ""
    return text.strip(), pages, ftype


def chunk_text(text: str, size: int = 600, overlap: int = 80):
    text = " ".join(text.split())
    if not text:
        return []
    chunks = []
    start = 0
    while start < len(text):
        end = min(len(text), start + size)
        chunks.append(text[start:end])
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks
