# Assimilis Design desktop launcher (the desktop shortcut runs this hidden).
# Opens the design studio (gallery, project editor with live preview, templates, design systems, plugins) in its
# own app window. The studio is a static web app in apps\web\out that the headless daemon serves on port 4181; this
# starts the daemon first when it is not running. Hermes drives the same daemon through the MCP (mcp\server.mjs).
$ErrorActionPreference = 'Stop'

$Root      = $PSScriptRoot
$Port      = if ($env:ASSIMILIS_DESIGN_PORT) { $env:ASSIMILIS_DESIGN_PORT } else { '4181' }
$HealthUrl = "http://127.0.0.1:$Port/api/health"
$Studio    = "http://127.0.0.1:$Port/"

function Test-Endpoint([string]$Url) {
    try {
        $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        return ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400)
    } catch {
        return $false
    }
}

function Show-Problem([string]$Text) {
    Add-Type -AssemblyName PresentationFramework
    [void][System.Windows.MessageBox]::Show($Text, 'Assimilis Design')
}

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { Show-Problem 'Node.js was not found. Install Node 24 from nodejs.org, then try again.'; exit 1 }

$cli = Join-Path $Root 'apps\daemon\dist\cli.js'
$studioIndex = Join-Path $Root 'apps\web\out\index.html'
if (-not (Test-Path $cli) -or -not (Test-Path $studioIndex)) {
    Show-Problem "Assimilis Design is not built yet.`nRun .\start.ps1 --build in $Root, then try again."
    exit 1
}

if (-not (Test-Endpoint $HealthUrl)) {
    $env:OD_PORT = $Port
    Start-Process -FilePath $node -ArgumentList @("`"$cli`"", '--port', $Port, '--no-open') -WorkingDirectory $Root -WindowStyle Hidden
    $deadline = (Get-Date).AddSeconds(60)
    while (-not (Test-Endpoint $HealthUrl)) {
        if ((Get-Date) -gt $deadline) { Show-Problem "The Design daemon did not start on port $Port within 60 seconds."; exit 1 }
        Start-Sleep -Milliseconds 500
    }
}

# The daemon only serves the studio if apps\web\out existed when it started (a daemon started before the first build
# answers 404 here); say so instead of opening a blank window.
if (-not (Test-Endpoint $Studio)) {
    Show-Problem "The Design daemon on port $Port is running without the studio.`nClose it (or restart the PC) and open Assimilis Design again."
    exit 1
}

# Refresh the gallery page Assimilis shows on its canvas (it lists every design and its exports).
Push-Location $Root
try { & $node -e "import('./mcp/lib/gallery.mjs').then((m) => m.updateGallery()).catch(() => {})" 2>$null } finally { Pop-Location }

$candidates = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
)
foreach ($browser in $candidates) {
    if ($browser -and (Test-Path $browser)) {
        Start-Process -FilePath $browser -ArgumentList "--app=$Studio", '--window-size=1440,900'
        exit 0
    }
}
Start-Process -FilePath $Studio
