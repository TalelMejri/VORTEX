#!/usr/bin/env bash
# Prepares the data and (re)starts the VORTEX API on this instance.
#   bash run.sh                  needs the T1, T2 and T3 result files
#   bash run.sh --allow-missing  test run with placeholders for missing results
set -euo pipefail
APP="$(cd "$(dirname "$0")" && pwd)"
HOME_DIR="${VORTEX_HOME:-$HOME/vortex}"
PYTHON="${PYTHON:-$HOME/.venvs/odc-hackathon/bin/python}"

[ -f "$APP/dist/main.js" ] || (cd "$APP" && npm ci --no-audit --no-fund && npm run build)
bash "$APP/fetch-data.sh" >/dev/null
"$PYTHON" "$APP/data/etl.py" "$@"
bash "$APP/stop.sh"
VORTEX_HOME="$HOME_DIR" nohup node "$APP/dist/main.js" </dev/null >"$HOME_DIR/server.log" 2>&1 &
echo $! >"$HOME_DIR/server.pid"
for _ in $(seq 1 90); do
  curl -sf -o /dev/null http://127.0.0.1:8787/api/health && break
  kill -0 "$(cat "$HOME_DIR/server.pid")" 2>/dev/null || { echo "The server stopped. See $HOME_DIR/server.log"; exit 1; }
  sleep 1
done
cat "$HOME_DIR/server.log"
echo "On your laptop:  ssh -L 8787:127.0.0.1:8787 odc-hackathon   then, in frontend/:  npm run dev"
