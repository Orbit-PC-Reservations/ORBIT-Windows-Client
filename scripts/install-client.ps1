$ErrorActionPreference = "Stop"

$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) {
    throw "Node.js 22 or newer is required. Install Node.js before installing ORBIT."
}
$versionText = (& $node.Source --version).Trim()
try { $nodeVersion = [version]$versionText.TrimStart('v') }
catch { throw "Could not determine the installed Node.js version: $versionText" }
if ($nodeVersion -lt [version]"22.15.0") {
    throw "Node.js 22.15 or newer is required for Windows system certificate trust. Found $versionText."
}

$sourceRoot = Split-Path -Parent $PSScriptRoot
$installRoot = Join-Path $env:LOCALAPPDATA "ORBIT\WindowsClient"
New-Item -ItemType Directory -Force -Path $installRoot | Out-Null

foreach ($directory in @("src", "scripts")) {
    $source = Join-Path $sourceRoot $directory
    if (-not (Test-Path -LiteralPath $source)) {
        throw "Missing client folder: $source"
    }
    Copy-Item -Path $source -Destination $installRoot -Recurse -Force
}
Copy-Item -LiteralPath (Join-Path $sourceRoot "package.json") -Destination $installRoot -Force

$envFile = Join-Path $installRoot ".env"
if (-not (Test-Path -LiteralPath $envFile)) {
    $serverUrl = Read-Host "ORBIT Server URL (example: https://ORBIT-SERVER:3000)"
    if ([string]::IsNullOrWhiteSpace($serverUrl)) {
        $serverUrl = "http://127.0.0.1:3000"
    }
    $kioskAnswer = Read-Host "Launch Edge/Chrome fullscreen after startup? (y/N)"
    $kioskMode = if ($kioskAnswer -match '^(y|yes)$') { "true" } else { "false" }
    @(
        "ORBIT_SERVER_URL=$serverUrl"
        "ORBIT_CLIENT_HOST=127.0.0.1"
        "ORBIT_CLIENT_PORT=4317"
        "ORBIT_KIOSK_MODE=$kioskMode"
        "ORBIT_HEARTBEAT_INTERVAL_MS=30000"
        "ORBIT_SESSION_POLL_INTERVAL_MS=5000"
    ) | Set-Content -LiteralPath $envFile -Encoding UTF8
}

$entry = Join-Path $installRoot "src\index.js"
$currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$taskName = "ORBIT Workstation Client"
$action = New-ScheduledTaskAction -Execute $node.Source -Argument ('--use-system-ca "' + $entry + '"') -WorkingDirectory $installRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $currentUser
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
$principal = New-ScheduledTaskPrincipal -UserId $currentUser -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description "Starts the ORBIT Windows workstation client." -Force | Out-Null
Start-ScheduledTask -TaskName $taskName

Write-Host ""
Write-Host "ORBIT Windows Client installed to: $installRoot"
Write-Host "The logon task has been registered and started."
Write-Host "Open http://127.0.0.1:4317 to enter the one-time pairing code."
Write-Host "Device credentials will be protected with Windows DPAPI for this Windows user."
Write-Host "To enable a locked public kiosk, configure Windows Assigned Access separately."
