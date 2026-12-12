param(
    [switch]$RemoveAllData
)

$ErrorActionPreference = "Stop"
$taskName = "ORBIT Workstation Client"
$orbitRoot = Join-Path $env:LOCALAPPDATA "ORBIT"
$installRoot = Join-Path $orbitRoot "WindowsClient"
$entry = Join-Path $installRoot "src\index.js"

if ($RemoveAllData) {
    Write-Warning "This also deletes the saved server URL, DPAPI device credentials, and client logs."
    $confirmation = Read-Host "Type REMOVE ORBIT DATA to permanently remove all ORBIT client data"
    if ($confirmation -cne "REMOVE ORBIT DATA") {
        Write-Host "Uninstall cancelled. No changes were made."
        exit 1
    }
}

$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($task) {
    Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    Write-Host "Removed scheduled task: $taskName"
}

try {
    $processes = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction Stop
    foreach ($process in $processes) {
        if ($process.CommandLine -and $process.CommandLine.IndexOf($entry, [StringComparison]::OrdinalIgnoreCase) -ge 0) {
            Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
        }
    }
} catch {
    Write-Warning "Could not inspect all Node.js processes. Close any ORBIT client process manually if it remains open."
}

if ($RemoveAllData) {
    if (Test-Path -LiteralPath $orbitRoot) {
        Remove-Item -LiteralPath $orbitRoot -Recurse -Force
    }
    Write-Host "ORBIT client and all local client data removed."
    exit 0
}

# Preserve .env, DPAPI credentials, and logs by default. A reinstall can reuse
# the server URL and the existing device identity on this same Windows account.
foreach ($name in @("src", "scripts", "node_modules", "package.json")) {
    $path = Join-Path $installRoot $name
    if (Test-Path -LiteralPath $path) {
        Remove-Item -LiteralPath $path -Recurse -Force
    }
}

Write-Host "ORBIT client program files removed."
Write-Host "Saved configuration, device credentials, and logs were preserved under $orbitRoot."
Write-Host "Run scripts\install-client.ps1 from the repository to reinstall."
