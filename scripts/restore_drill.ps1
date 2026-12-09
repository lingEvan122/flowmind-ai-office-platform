# FlowMind 备份恢复演练（Windows PowerShell）
# 用法：powershell -ExecutionPolicy Bypass -File scripts/restore_drill.ps1
param(
    [string]$Container = "flowmind-mysql",
    [string]$DbUser = "flowmind",
    [string]$DbPassword = "flowmind",
    [string]$Database = "flowmind",
    [string]$RestoreDb = "flowmind_restore"
)

$ErrorActionPreference = "Stop"
$backupPath = Join-Path $env:TEMP "flowmind_backup.sql"

Write-Host "[1/4] dump $Database ..."
$dumpCmd = "mysqldump --user=$DbUser --password=$DbPassword $Database > /tmp/flowmind_backup.sql"
docker exec $Container sh -c $dumpCmd
docker cp "${Container}:/tmp/flowmind_backup.sql" $backupPath | Out-Null

Write-Host "[2/4] create $RestoreDb ..."
docker exec $Container mysql "--user=$DbUser" "--password=$DbPassword" -e "DROP DATABASE IF EXISTS $RestoreDb; CREATE DATABASE $RestoreDb CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

Write-Host "[3/4] restore backup ..."
docker cp $backupPath "${Container}:/tmp/flowmind_restore.sql" | Out-Null
$restoreCmd = "mysql --user=$DbUser --password=$DbPassword $RestoreDb < /tmp/flowmind_restore.sql"
docker exec $Container sh -c $restoreCmd

Write-Host "[4/4] verify row counts ..."
$source = docker exec $Container mysql "--user=$DbUser" "--password=$DbPassword" -N -B -e "SELECT COUNT(*) FROM $Database.users"
$restored = docker exec $Container mysql "--user=$DbUser" "--password=$DbPassword" -N -B -e "SELECT COUNT(*) FROM $RestoreDb.users"
$sourceAudit = docker exec $Container mysql "--user=$DbUser" "--password=$DbPassword" -N -B -e "SELECT COUNT(*) FROM $Database.audit_logs"
$restoredAudit = docker exec $Container mysql "--user=$DbUser" "--password=$DbPassword" -N -B -e "SELECT COUNT(*) FROM $RestoreDb.audit_logs"
$source = "$source".Trim()
$restored = "$restored".Trim()
$sourceAudit = "$sourceAudit".Trim()
$restoredAudit = "$restoredAudit".Trim()

if ($source -ne $restored -or $sourceAudit -ne $restoredAudit) {
    throw "restore mismatch: users $source/$restored, audit_logs $sourceAudit/$restoredAudit"
}
Write-Host "RESTORE_DRILL_OK users=$source audit_logs=$sourceAudit" -ForegroundColor Green
