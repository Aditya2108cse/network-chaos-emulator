#!/usr/bin/env bash
# Launch the local dashboard and backend together (no sudo, no public binding).
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
if (( EUID == 0 )); then
  echo "Run as an ordinary Linux user, not root." >&2
  exit 1
fi
if [[ "$(uname -s)" != Linux || "$(node -p process.platform 2>/dev/null || true)" != linux ]]; then
  echo "Run inside Linux/WSL with native Linux Node.js (not Windows npm)." >&2
  exit 1
fi
if [[ ! -x .venv/bin/uvicorn || ! -x frontend/node_modules/.bin/vite ]]; then
  echo "Install Python requirements into .venv and run npm ci in frontend/ first (see README)." >&2
  exit 1
fi
if [[ ! -x build/chaos_emulator ]]; then
  echo "C++ engine not built: laptop monitoring works, but simulations require cmake --build build." >&2
fi
backend_pid=""
frontend_pid=""
cleanup() {
  [[ -z "$backend_pid" ]] || kill "$backend_pid" 2>/dev/null || true
  [[ -z "$frontend_pid" ]] || kill "$frontend_pid" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
NETCHAOS_ORIGIN=http://localhost:5173 .venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000 --workers 1 --no-proxy-headers &
backend_pid=$!
(cd frontend && VITE_PUBLIC_DEMO=false VITE_API_BASE_URL=http://127.0.0.1:8000 exec ./node_modules/.bin/vite --host localhost --port 5173 --strictPort) &
frontend_pid=$!
echo "Open http://localhost:5173/#/laptop in your laptop's browser. Ctrl+C to stop both services."
wait -n "$backend_pid" "$frontend_pid"
