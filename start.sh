#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Starting Bhimavaram Ward No. 24 Backend (FastAPI on :8000)..."
(
  cd "$ROOT_DIR/backend"
  "$ROOT_DIR/backend/.venv/bin/uvicorn" main:app --host 127.0.0.1 --port 8000 --reload
) &
BACKEND_PID=$!

echo "Starting Bhimavaram Ward No. 24 Frontend (Vite on :5173)..."
(
  cd "$ROOT_DIR/frontend"
  npm run dev
) &
FRONTEND_PID=$!

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null || true" EXIT INT TERM
wait

