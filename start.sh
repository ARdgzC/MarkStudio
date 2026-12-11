#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Building frontend if needed..."
if [ ! -d "$ROOT_DIR/frontend/dist" ]; then
  npm --prefix "$ROOT_DIR/frontend" run build
fi

echo "Starting MarkStudio at http://127.0.0.1:8000"
cd "$ROOT_DIR/backend"
exec "$ROOT_DIR/.venv/bin/uvicorn" main:app --host 127.0.0.1 --port 8000
