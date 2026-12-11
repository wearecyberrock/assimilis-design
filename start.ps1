# Assimilis Design launcher (Windows). Usage: .\start.ps1 [--mcp | --daemon | --web | --build | --test]
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$env:OPEN_DESIGN_TELEMETRY = "0"
$env:POSTHOG_DISABLED = "1"
if (-not $env:ASSIMILIS_DESIGN_PORT) { $env:ASSIMILIS_DESIGN_PORT = "4180" }
$env:PORT = $env:ASSIMILIS_DESIGN_PORT

$mode = if ($args.Count) { $args[0] } else { "" }
switch ($mode) {
  "--mcp" { node mcp\server.mjs }
  "--test" { node --test tests\mcp.test.mjs }
  "--build" { pnpm install; pnpm run build }
  "--daemon" {
    if (-not (Test-Path node_modules)) { pnpm install }
    if (-not (Test-Path apps\daemon\dist\cli.js)) { pnpm run build }
    pnpm run daemon
  }
  "--web" {
    if (-not (Test-Path node_modules)) { pnpm install }
    pnpm run web
  }
  default {
    if (-not (Test-Path node_modules)) { pnpm install }
    if (-not (Test-Path apps\daemon\dist\cli.js)) { pnpm run build }
    pnpm run dev
  }
}
