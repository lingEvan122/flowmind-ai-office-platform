#!/usr/bin/env bash
# 本地 DAST：对已启动的 FlowMind 做 OWASP ZAP 基线扫描
# 用法：bash scripts/dast.sh [target] [output]
set -euo pipefail

TARGET="${1:-http://127.0.0.1:8000}"
OUTPUT="${2:-zap-report.html}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"

mkdir -p "$DIR/.zap"
docker run --rm --network host \
  -v "$DIR/.zap:/zap/wrk/:rw" \
  zaproxy/zap-stable zap-baseline.py -t "$TARGET" -I -r "$OUTPUT"

echo "ZAP 报告：$DIR/.zap/$OUTPUT"
