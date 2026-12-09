#!/usr/bin/env python3
"""未安装 Helm 时的降级校验脚本（PyYAML）。

用途：在 CI 或本机没有 helm 的情况下，对 Helm Chart 做基础语法自检。
校验内容：
1. 直接解析 Chart.yaml、values*.yaml、.github/workflows/cd.yml；
2. 检查 templates/*.yaml|tpl 中 Go 模板控制块（if/range/with/define 与 end）是否配对、{{ }} 是否闭合；
3. 去掉控制行、把取值动作替换为占位符后，按 YAML 多文档解析模版清单，发现缩进/结构错误；
4. 检查 .env.*.example 是否覆盖约定的变量名。

注意：本脚本不是 Go 模板渲染器，不能替代 helm template；安装 helm 后请以 helm lint / helm template 为准。
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent
REPO_ROOT = ROOT.parent.parent
CHART = ROOT / "helm" / "flowmind"

ACTION_RE = re.compile(r"\{\{-?.*?-?\}\}", re.S)
COMMENT_RE = re.compile(r"\{\{/\*.*?\*/\}\}", re.S)
BLOCK_OPEN_RE = re.compile(r"\{\{-?\s*(?:if|range|with|define|block)\b")
BLOCK_END_RE = re.compile(r"\{\{-?\s*end\b")
REQUIRED_ENV_KEYS = [
    "DATABASE_URL",
    "REDIS_URL",
    "JWT_SECRET",
    "PII_KEY",
    "COOKIE_SECURE",
    "OTEL_ENABLED",
    "OTEL_EXPORTER_OTLP_ENDPOINT",
    "OTEL_SERVICE_NAME",
    "SENTRY_DSN",
    "FEISHU_APP_ID",
    "FEISHU_APP_SECRET",
    "FEISHU_REDIRECT_URI",
    "OIDC_ISSUER",
    "OIDC_CLIENT_ID",
    "OIDC_CLIENT_SECRET",
    "OIDC_REDIRECT_URI",
    "WECOM_WEBHOOK",
    "FEISHU_WEBHOOK",
    "CLAMAV_HOST",
]

errors: list[str] = []
checks = 0


def check(condition: bool, message: str) -> None:
    global checks
    checks += 1
    if not condition:
        errors.append(message)


def parse_yaml_file(path: Path) -> None:
    try:
        docs = list(yaml.safe_load_all(path.read_text(encoding="utf-8")))
        check(bool(docs), f"{path}: YAML 文档为空")
    except yaml.YAMLError as exc:
        errors.append(f"{path}: YAML 解析失败 -> {exc}")


def check_block_balance(path: Path, text: str) -> None:
    opens = len(BLOCK_OPEN_RE.findall(text))
    ends = len(BLOCK_END_RE.findall(text))
    check(opens == ends, f"{path}: 模板控制块未配对（open={opens}, end={ends}）")
    check(text.count("{{") == text.count("}}"), f"{path}: 模板动作花括号未闭合")


def strip_actions(text: str) -> str:
    """按行移除控制行/多行展开行，其余取值动作替换为占位符。"""
    text = COMMENT_RE.sub("", text)
    output: list[str] = []
    for line in text.splitlines():
        if not ACTION_RE.search(line):
            output.append(line)
            continue
        if "nindent" in line or "toYaml" in line:
            # 这些动作会展开为多行，降级校验时直接移除该行
            continue
        if line.strip().startswith("{{"):
            # 整行都是模板动作（if/else/end/define/include/赋值），移除
            continue
        output.append(ACTION_RE.sub("__TPL__", line))
    return "\n".join(output)


def validate_template(path: Path, is_manifest: bool) -> None:
    text = path.read_text(encoding="utf-8")
    check_block_balance(path, text)
    if not is_manifest:
        return
    stripped = strip_actions(text)
    if not stripped.strip():
        return
    try:
        list(yaml.safe_load_all(stripped))
    except yaml.YAMLError as exc:
        errors.append(f"{path}: 去除模板动作后 YAML 解析失败 -> {exc}")


def main() -> int:
    # 1. 静态 YAML 文件
    yaml_files = [CHART / "Chart.yaml", *sorted(CHART.glob("values*.yaml"))]
    workflow = REPO_ROOT / ".github" / "workflows" / "cd.yml"
    if workflow.exists():
        yaml_files.append(workflow)
    for path in yaml_files:
        parse_yaml_file(path)

    # 2. 模板配对与降级 YAML 解析
    templates = sorted((CHART / "templates").glob("*"))
    check(len(templates) >= 10, f"{CHART}/templates: 模板数量异常（{len(templates)}）")
    for path in templates:
        suffix = path.suffix.lower()
        if suffix == ".yaml":
            validate_template(path, is_manifest=True)
        elif suffix == ".tpl":
            validate_template(path, is_manifest=False)
        elif suffix == ".txt":
            text = path.read_text(encoding="utf-8")
            check_block_balance(path, text)

    # 3. 环境变量模板
    for env_name in ("dev", "staging", "prod"):
        path = REPO_ROOT / f".env.{env_name}.example"
        if not path.exists():
            errors.append(f"{path}: 缺失")
            continue
        text = path.read_text(encoding="utf-8")
        for key in REQUIRED_ENV_KEYS:
            check(re.search(rf"(?m)^{re.escape(key)}=.*$", text) is not None,
                  f"{path}: 缺少变量 {key}")

    if errors:
        print("校验失败：")
        for item in errors:
            print(" -", item)
        return 1
    print(f"校验通过：{checks} 项检查全部通过")
    print("（降级校验，不等价于 helm lint / helm template）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
