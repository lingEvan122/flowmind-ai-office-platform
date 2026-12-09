#!/usr/bin/env bash
# 备份 MySQL 与上传文件；建议配合 cron 每日执行并同步到对象存储。
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/data/backups}"
STAMP="$(date +%Y%m%d-%H%M%S)"
MYSQL_HOST="${MYSQL_HOST:-127.0.0.1}"
MYSQL_USER="${MYSQL_USER:-flowmind}"
MYSQL_PASSWORD="${MYSQL_PASSWORD:-flowmind}"
MYSQL_DATABASE="${MYSQL_DATABASE:-flowmind}"

mkdir -p "$BACKUP_DIR"

mysqldump -h "$MYSQL_HOST" -u "$MYSQL_USER" -p"$MYSQL_PASSWORD" \
  --single-transaction --routines --triggers "$MYSQL_DATABASE" \
  | gzip > "$BACKUP_DIR/flowmind-db-$STAMP.sql.gz"

if [ -d /data/uploads ]; then
  tar -czf "$BACKUP_DIR/flowmind-uploads-$STAMP.tar.gz" -C /data uploads
fi

find "$BACKUP_DIR" -type f -mtime +14 -delete
echo "backup finished: $BACKUP_DIR/*-$STAMP.*"
