# Assimilis Design Studio Windows Launcher
# Checks if Assimilis Design is already responding on http://127.0.0.1:4180/api/health;
# if not running, starts start.bat in a minimized window and waits up to 25s until reachable,
# then opens http://127.0.0.1:4180 in a standalone app window.
$ErrorActionPreference = 'Stop'

$Root      = 'C:\Users\shaki\Desktop\Assimilis-Design'
$BaseUrl   = 'http://127.0.0.1:4180'
$HealthUrl = 'http://127.0.0.1:4180/api/health'

function Test-Endpoint([string]$Url) {
    try {
        $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        return ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400)
    } catch {
        return $false
    }
}

function Open-AppWindow([string]$Target) {
    $candidates = @(
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
        "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
    )
    foreach ($browser in $candidates) {
        if ($browser -and (Test-Path $browser)) {
            Start-Process -FilePath $browser -ArgumentList "--app=$Target"
            return
        }
    }
    Start-Process -FilePath $Target
}

if (-not (Test-Endpoint $HealthUrl)) {
    $startBat = Join-Path $Root 'start.bat'
    Start-Process -FilePath $startBat -WorkingDirectory $Root -WindowStyle Minimized

    $deadline = (Get-Date).AddSeconds(25)
    while (-not ((Test-Endpoint $HealthUrl) -or (Test-Endpoint $BaseUrl))) {
        if ((Get-Date) -gt $deadline) {
            break
        }
        Start-Sleep -Milliseconds 500
    }
}

Open-AppWindow $BaseUrl
