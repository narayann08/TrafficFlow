# schedule_backup.ps1: makes Windows back up the live database every day at 8 pm.
#
#   powershell -ExecutionPolicy Bypass -File scripts\schedule_backup.ps1            set it up
#   powershell -ExecutionPolicy Bypass -File scripts\schedule_backup.ps1 -Remove    stop it
#
# It runs as you, without a window, only while you are signed in. If the PC was off at
# 8 pm, it runs soon after you sign in. The newest 30 backups are kept.
# To see how it went: data_exports\backups\backup.log
param([switch]$Remove)

$ErrorActionPreference = "Stop"
$name = "TrafficFlow database backup"

if ($Remove) {
    Unregister-ScheduledTask -TaskName $name -Confirm:$false
    "Removed. The backups themselves are still there."
    exit 0
}

$backend = Split-Path $PSScriptRoot -Parent
$python = Join-Path $backend ".venv\Scripts\pythonw.exe"   # pythonw = no window
if (-not (Test-Path $python)) { throw "Not found: $python. Create the virtual environment first." }

$action = New-ScheduledTaskAction -Execute $python -Argument "-m scripts.backup --database trafficflow --keep 30" -WorkingDirectory $backend
$trigger = New-ScheduledTaskTrigger -Daily -At "20:00"
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
$me = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $me -Force `
    -Description "Copies the TrafficFlow database to backend\data_exports\backups (kept private, not in git)." | Out-Null
"Set up: every day at 8 pm."
