# FlowMind Kubernetes 部署说明

本目录提供 FlowMind 的 Helm Chart（`deploy/k8s/helm/flowmind`）与多环境发布、蓝绿/灰度切流、回滚操作说明。
Chart 同时部署 API 与 RQ Worker，依赖外部 MySQL 8、Redis 7（地址通过 values/Secret 注入）。

## 1. 目录结构

```
deploy/k8s/
├── README.md                  # 本文档
├── validate_templates.py      # 未安装 helm 时的降级 YAML 校验脚本
└── helm/flowmind/
    ├── Chart.yaml
    ├── values.yaml            # 基础层
    ├── values-dev.yaml        # dev 环境差异
    ├── values-staging.yaml    # staging 环境差异
    ├── values-prod.yaml       # prod 环境差异
    └── templates/
        ├── deployment-api.yaml      # API（支持 blueGreen / canary）
        ├── deployment-worker.yaml   # RQ Worker
        ├── service.yaml             # 主 Service + 金丝雀 Service
        ├── ingress.yaml             # 主 Ingress + 金丝雀 Ingress
        ├── configmap.yaml
        ├── secret.yaml              # stringData + 占位值
        ├── hpa.yaml
        ├── pdb.yaml
        ├── serviceaccount.yaml
        ├── _helpers.tpl
        └── NOTES.txt
```

## 2. 多环境差异

| 配置项 | dev | staging | prod |
| --- | --- | --- | --- |
| API 副本 | 1 | 2 | 3 |
| Worker 副本 | 1 | 1 | 2 |
| API requests/limits | 50m/128Mi ~ 300m/384Mi | 200m/384Mi ~ 800m/768Mi | 500m/768Mi ~ 2C/1536Mi |
| 镜像 tag | dev | staging | v1.0.0（CD 覆盖为 git sha） |
| 日志级别 | debug | info | warning |
| OTEL / Sentry | 关闭 | 开启 | 开启 |
| HPA | 关闭 | 2~5，CPU 70% | 3~10，CPU 65%、内存 75% |
| Ingress | dev 域名，无 TLS | staging 域名 + TLS | 生产域名 + TLS |
| PDB | 关闭 | minAvailable=1 | minAvailable=2 |

渲染与安装：

```bash
helm upgrade --install flowmind ./deploy/k8s/helm/flowmind \
  --namespace flowmind-prod --create-namespace \
  -f deploy/k8s/helm/flowmind/values-prod.yaml \
  --set image.repository=ghcr.io/<owner>/<repo> \
  --set image.tag=<git-sha>
```

生产密钥不要写入 values 文件，使用 `--set-string secrets.jwtSecret=...` 或外部密钥管理（Vault / External Secrets）注入。

## 3. 发布模式

`rollout.strategy` 支持三种取值：

- `RollingUpdate`：默认滚动发布，单个 Deployment。
- `blueGreen`：同时存在 `<release>-api-blue` 与 `<release>-api-green` 两个 Deployment，主 Service 的 `flowmind.io/track` 选择器指向 `blueGreen.activeColor`。
- `canary`：稳定版 Deployment + `<release>-api-canary` Deployment，通过两个 Ingress（`nginx.ingress.kubernetes.io/canary` / `canary-weight`）按权重引流。

### 3.1 蓝绿发布 / 切流 / 回滚

```bash
# 1) 把新版本部署到绿色（蓝色继续承接全部流量）
helm upgrade --install flowmind ./deploy/k8s/helm/flowmind \
  -n flowmind-prod -f deploy/k8s/helm/flowmind/values-prod.yaml \
  --set rollout.strategy=blueGreen \
  --set blueGreen.activeColor=blue \
  --set blueGreen.green.imageTag=<new-sha> --wait

# 2) 验证绿色 Pod 后切流：Service selector 切换到 green
helm upgrade --install flowmind ./deploy/k8s/helm/flowmind \
  -n flowmind-prod -f deploy/k8s/helm/flowmind/values-prod.yaml \
  --set rollout.strategy=blueGreen \
  --set blueGreen.activeColor=green \
  --set blueGreen.green.imageTag=<new-sha> --set blueGreen.blue.imageTag=<old-sha> --wait

# 3) 回滚：流量切回蓝色
helm upgrade --install flowmind ./deploy/k8s/helm/flowmind \
  -n flowmind-prod -f deploy/k8s/helm/flowmind/values-prod.yaml \
  --set rollout.strategy=blueGreen --set blueGreen.activeColor=blue --wait
```

也可不重新渲染，直接切换 Service 选择器（等价于切流）：

```bash
kubectl -n flowmind-prod patch svc flowmind \
  -p '{"spec":{"selector":{"flowmind.io/track":"green"}}}'
```

### 3.2 金丝雀发布 / 放量 / 回滚

```bash
# 1) 部署金丝雀并导入 10% 流量
helm upgrade --install flowmind ./deploy/k8s/helm/flowmind \
  -n flowmind-prod -f deploy/k8s/helm/flowmind/values-prod.yaml \
  --set rollout.strategy=canary \
  --set canary.imageTag=<new-sha> --set canary.weight=10 --wait

# 2) 放量到 50%（观察错误率与延迟）
helm upgrade --install flowmind ./deploy/k8s/helm/flowmind \
  -n flowmind-prod -f deploy/k8s/helm/flowmind/values-prod.yaml \
  --set rollout.strategy=canary \
  --set canary.imageTag=<new-sha> --set canary.weight=50 --wait

# 3) 回滚：权重归零（或 helm rollback）
helm upgrade --install flowmind ./deploy/k8s/helm/flowmind \
  -n flowmind-prod -f deploy/k8s/helm/flowmind/values-prod.yaml \
  --set rollout.strategy=canary --set canary.weight=0 --wait
```

金丝雀验证通过后的全量方式：`--set rollout.strategy=RollingUpdate --set image.tag=<new-sha>`，
或保留 `canary.weight=100` 观察一个版本周期后再合并为滚动发布。

### 3.3 版本级回滚

```bash
helm history flowmind -n flowmind-prod
helm rollback flowmind <revision> -n flowmind-prod --wait
```

## 4. 多环境配置分层（.env）

项目根目录提供 `.env.dev.example`、`.env.staging.example`、`.env.prod.example` 三个模板，只包含变量名与安全占位值。

`backend/app/config.py` 已支持分层加载：启动时先读 `.env`（及 `backend/.env`），再读 `.env.{APP_ENV}`（及 `backend/.env.{APP_ENV}`），
使用 `os.environ.setdefault` 写入，因此已存在的进程环境变量优先，不会被文件覆盖。
本地开发可复制为 `.env.dev` 并令 `APP_ENV=dev`；容器/K8s/CI 场景应直接注入环境变量（Chart 已通过 ConfigMap + Secret 完成）。

## 5. 校验与自检

已安装 helm 时：

```bash
helm lint deploy/k8s/helm/flowmind -f deploy/k8s/helm/flowmind/values-dev.yaml
helm template flowmind deploy/k8s/helm/flowmind -f deploy/k8s/helm/flowmind/values-dev.yaml > /dev/null
helm template flowmind deploy/k8s/helm/flowmind -f deploy/k8s/helm/flowmind/values-staging.yaml > /dev/null
helm template flowmind deploy/k8s/helm/flowmind -f deploy/k8s/helm/flowmind/values-prod.yaml > /dev/null
helm template flowmind deploy/k8s/helm/flowmind -f deploy/k8s/helm/flowmind/values-dev.yaml \
  --set rollout.strategy=blueGreen > /dev/null
helm template flowmind deploy/k8s/helm/flowmind -f deploy/k8s/helm/flowmind/values-dev.yaml \
  --set rollout.strategy=canary --set canary.weight=20 > /dev/null
```

本机没有 helm 但装有 Docker 时，可用容器执行同样的校验（无需安装 helm）：

```bash
docker run --rm -v "$PWD:/work" -w /work alpine/helm:3.16.2 \
  lint deploy/k8s/helm/flowmind -f deploy/k8s/helm/flowmind/values-prod.yaml
```

未安装 helm 时（降级校验，PyYAML 已随后端依赖安装）：

```bash
python deploy/k8s/validate_templates.py
```

该脚本会：直接解析 `Chart.yaml`、`values*.yaml`、`.github/workflows/cd.yml`；检查模板中 Go 模板动作配对（if/else/end、range、with、define）；
将模板动作替换为占位符后按 YAML 多文档解析，用于发现缩进与结构错误。它不等价于 `helm template` 的真实渲染，安装 helm 后请以 helm 结果为准。

## 6. 注意事项

- Chart 默认不创建 MySQL/Redis，`secrets.databaseUrl` / `secrets.redisUrl` 指向外部实例；本地可用仓库根目录的 docker-compose 起依赖。
- 容器内 `/data` 为临时存储，生产如需持久化上传文件，请挂载共享 PVC 或改用对象存储。
- `secret.yaml` 中的值均为占位符；生产严禁提交真实密钥。
- 首次部署时 API 容器会执行 `alembic upgrade head`，多副本并发迁移前请先在预发验证迁移脚本。
