#!/usr/bin/env bash
# Assimilis Design launcher. Usage: ./start.sh [--mcp | --daemon | --web | --build | --test]
set -euo pipefail
cd "$(dirname "$0")"
export OPEN_DESIGN_TELEMETRY=0
export POSTHOG_DISABLED=1
export PORT="${ASSIMILIS_DESIGN_PORT:-4180}"

case "${1:-}" in
  --mcp)
    shift
    exec node mcp/server.mjs "$@"
    ;;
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
    exec pnpm run daemon
    ;;
  --web)
    [ -d node_modules ] || pnpm install
    exec pnpm run web
    ;;
  *)
    [ -d node_modules ] || pnpm install
    [ -f apps/daemon/dist/cli.js ] || pnpm run build
    exec pnpm run dev
    ;;
esac
