"""可选 OCR：调用系统 tesseract 命令行，对图片与扫描版 PDF 做文字识别。

未安装 tesseract 或 OCR_ENABLED=0 时返回空字符串，不影响原有解析流程。
Dockerfile 默认安装 tesseract-ocr 与中文语言包（可通过 --build-arg INSTALL_OCR=0 关闭）。
"""

import os
import shutil
import subprocess
import tempfile

from ..config import settings


def available() -> bool:
    return shutil.which("tesseract") is not None


def enabled() -> bool:
    return bool(settings.OCR_ENABLED) and available()


def ocr_image_bytes(data: bytes, suffix: str = ".png") -> str:
    if not enabled() or not data:
        return ""
    path = ""
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as f:
            f.write(data)
            path = f.name
        result = subprocess.run(
            ["tesseract", path, "stdout", "-l", "chi_sim+eng"],
            capture_output=True,
            text=True,
            timeout=60,
        )
        return (result.stdout or "").strip()
    except Exception:  # noqa: BLE001
        return ""
    finally:
        if path and os.path.exists(path):
            os.unlink(path)


def ocr_pdf(data: bytes) -> tuple[str, int]:
    if not enabled():
        return "", 0
    try:
        import fitz

        doc = fitz.open(stream=data, filetype="pdf")
        parts = []
        for page in doc:
            pix = page.get_pixmap(dpi=160)
            parts.append(ocr_image_bytes(pix.tobytes("png")))
        return "\n".join(parts).strip(), doc.page_count
    except Exception:  # noqa: BLE001
        return "", 0
