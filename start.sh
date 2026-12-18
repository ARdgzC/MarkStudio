#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Building frontend if needed..."
DIST_INDEX="$ROOT_DIR/frontend/dist/index.html"
if [ ! -f "$DIST_INDEX" ] || [ -n "$(find "$ROOT_DIR/frontend/src" "$ROOT_DIR/frontend/public" "$ROOT_DIR/frontend/index.html" -type f -newer "$DIST_INDEX" 2>/dev/null | head -n 1)" ]; then
  npm --prefix "$ROOT_DIR/frontend" run build
fi

echo "Starting MarkStudio at http://127.0.0.1:8000"
cd "$ROOT_DIR/backend"
exec "$ROOT_DIR/.venv/bin/uvicorn" main:app --host 127.0.0.1 --port 8000
