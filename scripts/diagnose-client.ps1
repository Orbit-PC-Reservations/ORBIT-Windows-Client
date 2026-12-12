$ErrorActionPreference = "Continue"
$orbitRoot = Join-Path $env:LOCALAPPDATA "ORBIT"
$installRoot = Join-Path $orbitRoot "WindowsClient"
$envFile = Join-Path $installRoot ".env"
$logFile = Join-Path $orbitRoot "logs\client.log"
$failed = $false

function Write-Check([string]$Name, [bool]$Ok, [string]$Detail) {
    $mark = if ($Ok) { "[OK]" } else { "[FAIL]" }
    Write-Host "$mark $Name - $Detail"
    if (-not $Ok) { $script:failed = $true }
}

Write-Host "ORBIT Windows Client diagnostics"
Write-Host "Computer: $env:COMPUTERNAME"
Write-Host "User: $([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)"
Write-Host ""

$node = Get-Command node.exe -ErrorAction SilentlyContinue
if ($node) {
    $nodeVersion = (& $node.Source --version 2>$null).Trim()
    $versionOk = $false
    try { $versionOk = ([version]$nodeVersion.TrimStart("v")) -ge [version]"22.15.0" } catch {}
    Write-Check "Node.js" $versionOk "Found $nodeVersion; 22.15.0 or newer is required"
} else {
    Write-Check "Node.js" $false "node.exe was not found on PATH"
}

Write-Check "Installed client" (Test-Path -LiteralPath (Join-Path $installRoot "src\index.js")) $installRoot
$task = Get-ScheduledTask -TaskName "ORBIT Workstation Client" -ErrorAction SilentlyContinue
Write-Check "Logon task" ([bool]$task) $(if ($task) { "State: $($task.State)" } else { "Task is not installed" })

try {
    $local = Invoke-RestMethod -Uri "http://127.0.0.1:4317/status" -TimeoutSec 4
    Write-Check "Local kiosk UI" $true "Responding; state: $($local.status)"
} catch {
    Write-Check "Local kiosk UI" $false "No response at http://127.0.0.1:4317/status"
}

$serverUrl = $null
if (Test-Path -LiteralPath $envFile) {
    foreach ($line in Get-Content -LiteralPath $envFile) {
        if ($line -match '^\s*ORBIT_SERVER_URL\s*=\s*(.*?)\s*$') {
            $serverUrl = $Matches[1].Trim('"').Trim("'")
            break
        }
    }
}
if ($serverUrl) {
    try {
        $health = Invoke-RestMethod -Uri (($serverUrl.TrimEnd("/") + "/health")) -TimeoutSec 5
        Write-Check "ORBIT server" ($health.status -eq "ok") "Health endpoint responded"
    } catch {
        Write-Check "ORBIT server" $false "Could not reach the configured server health endpoint"
    }
} else {
    Write-Check "ORBIT server URL" $false "No ORBIT_SERVER_URL was found in the installed .env file"
}

if (Test-Path -LiteralPath $logFile) {
    Write-Check "Client log" $true $logFile
    Write-Host ""
    Write-Host "Recent log entries (last 20 lines):"
    Get-Content -LiteralPath $logFile -Tail 20
} else {
    Write-Check "Client log" $false "No log file found yet"
}

Write-Host ""
if ($failed) {
    Write-Host "One or more checks failed. Review the details above."
    exit 1
}
Write-Host "All available diagnostics passed."
exit 0
