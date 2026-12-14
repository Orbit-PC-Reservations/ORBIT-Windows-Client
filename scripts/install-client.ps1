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
$orbitRoot = Join-Path $env:LOCALAPPDATA "ORBIT"
$installRoot = Join-Path $orbitRoot "WindowsClient"
$stagingRoot = Join-Path $orbitRoot "WindowsClient.next"
$previousRoot = Join-Path $orbitRoot "WindowsClient.previous"
$taskName = "ORBIT Workstation Client"
$installSwapped = $false
New-Item -ItemType Directory -Force -Path $orbitRoot | Out-Null

if (Test-Path -LiteralPath $stagingRoot) {
    Remove-Item -LiteralPath $stagingRoot -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $stagingRoot | Out-Null

try {
    foreach ($directory in @("src", "scripts")) {
        $source = Join-Path $sourceRoot $directory
        if (-not (Test-Path -LiteralPath $source)) {
            throw "Missing client folder: $source"
        }
        Copy-Item -Path $source -Destination $stagingRoot -Recurse -Force
    }
    Copy-Item -LiteralPath (Join-Path $sourceRoot "package.json") -Destination $stagingRoot -Force

    $existingEnv = Join-Path $installRoot ".env"
    $stagedEnv = Join-Path $stagingRoot ".env"
    if (Test-Path -LiteralPath $existingEnv) {
        Copy-Item -LiteralPath $existingEnv -Destination $stagedEnv -Force
    } else {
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
        ) | Set-Content -LiteralPath $stagedEnv -Encoding UTF8
    }

    $entry = Join-Path $installRoot "src\index.js"
    $currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    $existingTask = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
    if ($existingTask) {
        Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }

    if (Test-Path -LiteralPath $previousRoot) {
        Remove-Item -LiteralPath $previousRoot -Recurse -Force
    }
    if (Test-Path -LiteralPath $installRoot) {
        Move-Item -LiteralPath $installRoot -Destination $previousRoot
    }
    Move-Item -LiteralPath $stagingRoot -Destination $installRoot
    $installSwapped = $true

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
    Write-Host "Existing configuration and DPAPI device credentials were preserved."
    Write-Host "To enable a locked public kiosk, configure Windows Assigned Access separately."
} catch {
    if (Test-Path -LiteralPath $stagingRoot) {
        Remove-Item -LiteralPath $stagingRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
    if ($installSwapped -and (Test-Path -LiteralPath $installRoot)) {
        Remove-Item -LiteralPath $installRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
    if ((Test-Path -LiteralPath $previousRoot) -and -not (Test-Path -LiteralPath $installRoot)) {
        Move-Item -LiteralPath $previousRoot -Destination $installRoot -Force
    }
    $oldTask = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
    if ($oldTask) { Start-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue }
    throw
}
