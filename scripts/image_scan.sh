#!/usr/bin/env bash
# 本地镜像漏洞扫描：构建并扫描 FlowMind 镜像
# 用法：bash scripts/image_scan.sh [image]
set -euo pipefail

IMAGE="${1:-ai--flowmind:latest}"

docker run --rm \
  -v /var/run/docker.sock:/var/run/docker.sock \
  aquasec/trivy:latest image \
  --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 "$IMAGE"
