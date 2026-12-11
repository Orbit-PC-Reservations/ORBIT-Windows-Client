$ErrorActionPreference = "Stop"
$taskName = "ORBIT Workstation Client"
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($task) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    Write-Host "Removed the ORBIT Workstation Client logon task."
} else {
    Write-Host "The ORBIT Workstation Client logon task was not installed."
}
