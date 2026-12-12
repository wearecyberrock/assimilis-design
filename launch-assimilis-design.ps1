# Assimilis Design desktop launcher (the desktop shortcut runs this hidden).
# Assimilis Design has no web app any more: Hermes drives it through the MCP. This opens what there is to see,
# the gallery of every design and its exports, in its own app window. It starts the headless daemon first when
# it is not running, and refreshes the gallery so the newest designs show.
$ErrorActionPreference = 'Stop'

$Root      = $PSScriptRoot
$Port      = if ($env:ASSIMILIS_DESIGN_PORT) { $env:ASSIMILIS_DESIGN_PORT } else { '4181' }
$HealthUrl = "http://127.0.0.1:$Port/api/health"
$Gallery   = "http://127.0.0.1:$Port/api/projects/assimilis-design-gallery/raw/index.html"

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

if (-not (Test-Endpoint $HealthUrl)) {
    $cli = Join-Path $Root 'apps\daemon\dist\cli.js'
    if (-not (Test-Path $cli)) { Show-Problem "The Design daemon is not built yet.`nRun .\start.ps1 --build in $Root, then try again."; exit 1 }
    $env:OD_PORT = $Port
    Start-Process -FilePath $node -ArgumentList @("`"$cli`"", '--port', $Port, '--no-open') -WorkingDirectory $Root -WindowStyle Hidden
    $deadline = (Get-Date).AddSeconds(60)
    while (-not (Test-Endpoint $HealthUrl)) {
        if ((Get-Date) -gt $deadline) { Show-Problem "The Design daemon did not start on port $Port within 60 seconds."; exit 1 }
        Start-Sleep -Milliseconds 500
    }
}

# Rebuild the gallery page from the projects on disk (also creates it on a fresh install).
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
        Start-Process -FilePath $browser -ArgumentList "--app=$Gallery", '--window-size=1280,860'
        exit 0
    }
}
Start-Process -FilePath $Gallery
