#!/usr/bin/env bash
# Stops the VORTEX API started by run.sh, and nothing else.
PIDFILE="${VORTEX_HOME:-$HOME/vortex}/server.pid"
[ -f "$PIDFILE" ] || exit 0
PID="$(cat "$PIDFILE")"
if ps -p "$PID" -o args= 2>/dev/null | grep -q "dist/main.js\|dist-server/main.js"; then
  kill "$PID"
  for _ in 1 2 3 4 5 6 7 8 9 10; do kill -0 "$PID" 2>/dev/null || break; sleep 0.5; done
fi
rm -f "$PIDFILE"
