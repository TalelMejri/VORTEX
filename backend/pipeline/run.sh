#!/usr/bin/env bash
# The whole chain on this instance: prepare the data, run the three tasks, refresh the app.
# The app is updated after each task, so the churn scores appear long before the rest is done.
#   nohup bash pipeline/run.sh >~/vortex/pipeline.log 2>&1 &
# Finished steps are skipped on a second run; `bash pipeline/run.sh --force` trains the models again.
# On a 4 GB instance add swap first: see pipeline/README.md.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONUTF8=1 VORTEX_MEMORY="${VORTEX_MEMORY:-600MB}"
PYTHON="${PYTHON:-$HOME/.venvs/odc-hackathon/bin/python}"
SUBMISSIONS="${VORTEX_SUBMISSIONS:-$HOME/cxpulse/submissions}"
FORCE="${1:-}"

refresh() {
  bash ../run.sh --allow-missing | grep -E "data loaded|TEST RUN|VORTEX API on"
}
# Training needs the memory the app server holds.
free_memory() { bash ../stop.sh; }
task() {
  if [ "$FORCE" = "--force" ] || [ ! -f "$SUBMISSIONS/$2" ]; then
    free_memory
    "$PYTHON" run.py "$1"
    refresh
  else
    echo "== $1 already done ($2)"
  fi
}

free_memory
"$PYTHON" prepare.py bss
task t1 t1_final.csv
refresh
"$PYTHON" prepare.py sessions
free_memory
"$PYTHON" prepare.py engine
task t3 t3_formula.csv
task t2 t2_final.csv
echo "PIPELINE COMPLETE"
