#!/usr/bin/env bash
# Start Humanus and open it in your browser.
#   ./start.sh            -> http://localhost:8000
#   ./start.sh 9000       -> http://localhost:9000
set -e
cd "$(dirname "$0")"
PORT="${1:-8000}"

if command -v python3 >/dev/null 2>&1; then PY=python3
elif command -v python >/dev/null 2>&1; then PY=python
else
  echo "Python 3 is required. Install it from https://www.python.org/downloads/" >&2
  exit 1
fi

URL="http://localhost:${PORT}"
( sleep 1.2
  if command -v open >/dev/null 2>&1; then open "$URL"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL" >/dev/null 2>&1
  fi ) &

exec "$PY" server.py --port "$PORT"
