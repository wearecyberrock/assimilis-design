# Assimilis Design launcher (Windows): the MCP server, or the daemon that also serves the studio window.
# Usage: .\start.ps1 [--mcp (default) | --daemon | --build | --test]
#   --mcp     stdio MCP server; starts the headless design daemon on first use
#   --daemon  only the daemon (http://127.0.0.1:4181); it serves the studio built in apps\web\out
#   --build   pnpm install, then build the core packages, the daemon and the studio
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$env:OPEN_DESIGN_TELEMETRY = "0"
$env:POSTHOG_DISABLED = "1"
if (-not $env:ASSIMILIS_DESIGN_PORT) { $env:ASSIMILIS_DESIGN_PORT = "4181" }

$mode = if ($args.Count) { $args[0] } else { "--mcp" }
switch ($mode) {
  "--test" { node --test tests\mcp.test.mjs }
  "--build" { pnpm install; pnpm run build }
  "--daemon" {
    if (-not (Test-Path node_modules)) { pnpm install }
    if (-not (Test-Path apps\daemon\dist\cli.js)) { pnpm run build }
    node apps\daemon\dist\cli.js --port $env:ASSIMILIS_DESIGN_PORT --no-open
  }
  default { node mcp\server.mjs }
}
