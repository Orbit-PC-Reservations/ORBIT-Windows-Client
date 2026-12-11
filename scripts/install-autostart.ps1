$ErrorActionPreference = "Stop"

$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) {
    throw "Node.js 22 or newer is required. Install Node.js, then run this script again."
}
$versionText = (& $node.Source --version).Trim()
try { $nodeVersion = [version]$versionText.TrimStart('v') }
catch { throw "Could not determine the installed Node.js version: $versionText" }
if ($nodeVersion -lt [version]"22.15.0") {
    throw "Node.js 22.15 or newer is required for Windows system certificate trust. Found $versionText."
}

$clientRoot = Split-Path -Parent $PSScriptRoot
$entry = Join-Path $clientRoot "src\index.js"
if (-not (Test-Path -LiteralPath $entry)) {
    throw "ORBIT client files were not found at $clientRoot."
}

$taskName = "ORBIT Workstation Client"
$currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute $node.Source -Argument ('--use-system-ca "' + $entry + '"') -WorkingDirectory $clientRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description "Starts the ORBIT workstation agent for the signed-in Windows user." -Force | Out-Null
Write-Host "Installed the ORBIT Workstation Client logon task."
Write-Host "The task runs as the current Windows user so DPAPI-protected credentials remain accessible."
Write-Host "To start it now, run: Start-ScheduledTask -TaskName '$taskName'"
