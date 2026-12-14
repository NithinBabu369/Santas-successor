#!/usr/bin/env bash
# Cinevva game launcher
# This game uses JavaScript module imports, which browsers block when you open
# index.html directly (file://). This script starts a small local web server
# using a tool you already have (Python, PHP, Ruby, or Node) and opens the game.
set -e
PORT=8000
cd "$(dirname "$0")"
URL="http://localhost:$PORT/"

open_browser() { sleep 1; xdg-open "$URL" >/dev/null 2>&1 || true; }

serve() {
  echo "Serving game at $URL"
  echo "Press Ctrl+C to stop."
  open_browser &
  exec "$@"
}

if command -v python3 >/dev/null 2>&1; then
  serve python3 -m http.server "$PORT"
elif command -v python >/dev/null 2>&1; then
  if python -c 'import sys; sys.exit(0 if sys.version_info[0] >= 3 else 1)' >/dev/null 2>&1; then
    serve python -m http.server "$PORT"
  else
    serve python -m SimpleHTTPServer "$PORT"
  fi
elif command -v php >/dev/null 2>&1; then
  serve php -S "localhost:$PORT"
elif command -v ruby >/dev/null 2>&1; then
  serve ruby -run -e httpd . -p "$PORT"
elif command -v npx >/dev/null 2>&1; then
  serve npx --yes http-server -p "$PORT"
else
  echo "No local web server found."
  echo "Please install Python 3, PHP, Ruby, or Node.js, then run this script again."
  exit 1
fi
