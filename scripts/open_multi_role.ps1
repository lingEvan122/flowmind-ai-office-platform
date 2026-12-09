<#
  一键多角色并排演示：为每个角色用独立的浏览器配置目录打开一个窗口，登录态互不影响。
  用法：
    powershell -ExecutionPolicy Bypass -File .\scripts\open_multi_role.ps1
    .\scripts\open_multi_role.ps1 -DryRun        # 只检测浏览器与参数，不真正开窗口
    .\scripts\open_multi_role.ps1 -Roles linxiao,chenmo,zhouyuan
#>
param(
  [string]$Base = "http://127.0.0.1:8000/index.html",
  [string[]]$Roles = @("linxiao", "chenmo", "wanglu", "zhouyuan"),
  [string]$ProfileRoot = (Join-Path $env:LOCALAPPDATA "FlowMindProfiles"),
  [switch]$DryRun
)

try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}

$pf = $env:ProgramFiles
$pf86 = ${env:ProgramFiles(x86)}
$local = $env:LOCALAPPDATA
$candidates = @()
if ($pf) {
  $candidates += "$pf\Google\Chrome\Application\chrome.exe"
  $candidates += "$pf\Microsoft\Edge\Application\msedge.exe"
}
if ($pf86) {
  $candidates += "$pf86\Google\Chrome\Application\chrome.exe"
  $candidates += "$pf86\Microsoft\Edge\Application\msedge.exe"
}
if ($local) {
  $candidates += "$local\Google\Chrome\Application\chrome.exe"
}

$exe = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $exe) {
  Write-Error "未找到 Chrome 或 Edge，请先安装浏览器。"
  exit 1
}
Write-Host "浏览器: $exe"

try {
  $origin = ([System.Uri]$Base).GetLeftPart([System.UriPartial]::Authority)
  Invoke-WebRequest -Uri "$origin/api/health" -UseBasicParsing -TimeoutSec 5 | Out-Null
} catch {
  Write-Warning "无法访问 $Base 对应的后端，请先启动服务（8000 端口）。"
}

if (-not $DryRun) {
  New-Item -ItemType Directory -Force -Path $ProfileRoot | Out-Null
}

foreach ($role in $Roles) {
  $dir = Join-Path $ProfileRoot $role
  $url = "$Base`?account=$role"
  if ($DryRun) {
    Write-Host "[DryRun] profile=$dir url=$url"
    continue
  }
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $chromeArgs = @(
    "--user-data-dir=$dir",
    "--no-first-run",
    "--no-default-browser-check",
    "--new-window",
    $url
  )
  Start-Process -FilePath $exe -ArgumentList $chromeArgs
  Write-Host "已打开窗口: $role -> $url"
  Start-Sleep -Milliseconds 600
}

Write-Host ""
Write-Host "每个窗口使用独立配置目录，登录态互不影响；验证码需手动输入。"
Write-Host "首次登录后，该窗口会记住此账号，下次打开可直接使用。"
