#!/usr/bin/env bash
# Assimilis Design launcher. Assimilis Design is an MCP server only.
# Usage: ./start.sh [--mcp (default) | --daemon | --build | --test]
set -euo pipefail
cd "$(dirname "$0")"
export OPEN_DESIGN_TELEMETRY=0
export POSTHOG_DISABLED=1
export ASSIMILIS_DESIGN_PORT="${ASSIMILIS_DESIGN_PORT:-4181}"

case "${1:---mcp}" in
  --test)
    shift
    exec node --test tests/mcp.test.mjs "$@"
    ;;
  --build)
    pnpm install
    exec pnpm run build
    ;;
  --daemon)
    [ -d node_modules ] || pnpm install
    [ -f apps/daemon/dist/cli.js ] || pnpm run build
    exec node apps/daemon/dist/cli.js --port "$ASSIMILIS_DESIGN_PORT" --no-open
    ;;
  *)
    exec node mcp/server.mjs
    ;;
esac
