"""上传文件安全检查。

优先使用 ClamAV（clamd INSTREAM）；未配置时执行内置规则：
EICAR 测试病毒签名 + 危险可执行扩展名。配置了 ClamAV 但不可用时按失败处理（fail-closed）。
"""

import socket
import struct

from ..config import settings

EICAR = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"

DANGEROUS_EXT = {
    "exe", "dll", "com", "bat", "cmd", "ps1", "vbs", "js", "jse", "wsf", "scr",
    "msi", "jar", "sh", "bin", "hta", "cpl", "pif",
}


def scan_bytes(filename: str, data: bytes) -> tuple[bool, str]:
    """返回 (是否安全, 原因)。"""
    if EICAR in data:
        return False, "检测到 EICAR 测试病毒签名"
    ext = (filename.rsplit(".", 1)[-1] if "." in filename else "").lower()
    if ext in DANGEROUS_EXT:
        return False, f"不允许上传可执行文件类型 .{ext}"
    if settings.CLAMAV_HOST:
        ok, message = _clamd_scan(data)
        if not ok:
            return False, message
    return True, ""


def _clamd_scan(data: bytes) -> tuple[bool, str]:
    try:
        sock = socket.create_connection((settings.CLAMAV_HOST, settings.CLAMAV_PORT), timeout=8)
    except OSError:
        return False, "病毒扫描服务不可用，请稍后重试"
    try:
        sock.sendall(b"zINSTREAM\0")
        for i in range(0, len(data), 64 * 1024):
            chunk = data[i : i + 64 * 1024]
            sock.sendall(struct.pack(">I", len(chunk)) + chunk)
        sock.sendall(struct.pack(">I", 0))
        response = sock.recv(2048).decode("utf-8", "ignore")
    except OSError:
        return False, "病毒扫描超时，请稍后重试"
    finally:
        sock.close()
    if "FOUND" in response:
        return False, "文件包含病毒：" + response.split("FOUND")[0].strip()
    if "OK" in response:
        return True, ""
    return False, "病毒扫描失败"
