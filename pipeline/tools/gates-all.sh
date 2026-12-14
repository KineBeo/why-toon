#!/bin/sh
# AC-13 {GATES_ALL}: sh why-toon/pipeline/tools/gates-all.sh --film DIR [--core DIR] [--e2e DIR] [--a before] [--b after] [--tag pre-move]
# Refuses a dirty git (core and film). Runs G1..G9 in AC order; prints "G<n> PASS|FAIL <HEAD core> <HEAD film>" and the gate's last line.
# Full logs: $GATES_LOG (default a new temp folder). Run by the tester, never by the builder.
H=$(cd "$(dirname "$0")" && pwd); CORE=$(cd "$H/../.." && pwd); FILM=; E2E=; A=before; B=after; TAG=pre-move
while [ $# -gt 0 ]; do case $1 in --film) FILM=$2; shift;; --core) CORE=$2; shift;; --e2e) E2E=$2; shift;; --a) A=$2; shift;; --b) B=$2; shift;; --tag) TAG=$2; shift;; esac; shift; done
[ -n "$FILM" ] || { echo "usage: gates-all.sh --film DIR [--e2e DIR]"; exit 2; }
FILM=$(cd "$FILM" && pwd); E2E=${E2E:-$CORE}
for R in "$CORE" "$FILM"; do d=$(git -C "$R" status --porcelain | head -5); [ -z "$d" ] || { echo "REFUSE dirty git in $R:"; echo "$d"; exit 2; }; done
HC=$(git -C "$CORE" rev-parse --short HEAD); HF=$(git -C "$FILM" rev-parse --short HEAD); LOG=${GATES_LOG:-$(mktemp -d)}; mkdir -p "$LOG"
PY=$(node -e 'const c=require(process.argv[1]);const p=require("path");console.log(c.python?p.resolve(process.argv[2],c.python):"python3")' "$FILM/pipeline/same.config.json" "$FILM" 2>/dev/null || echo python3)
export SAME_PYTHON=$PY; fails=0
gate(){ n=$1; shift; ( cd "$FILM" && "$@" ) > "$LOG/$n.log" 2>&1; c=$?; [ $c = 0 ] && v=PASS || { v=FAIL; fails=$((fails+1)); }
  echo "$n $v $HC $HF  $(tail -1 "$LOG/$n.log")"; }
gate G1 bash "$H/same.sh" compare "$A" "$B" --film "$FILM" --e2e "$E2E"
gate G2 sh "$H/backup-check.sh" --film "$FILM"
gate G3 sh "$H/move-only.sh" --core "$CORE" --film "$FILM" --tag "$TAG"
gate G4 node "$CORE/pipeline/lint/tree-lint.mjs" --film "$FILM"
gate G5 node "$CORE/pipeline/lint/boundaries.mjs" --core "$CORE"
gate G6 node "$CORE/pipeline/lint/tree-lint.mjs" --split --core "$CORE"
gate G7 node "$H/mutants.mjs" --film "$CORE/pipeline/fixture-film" --python "$PY"
gate G8 sh "$H/git-log.sh" --core "$CORE" --film "$FILM" --e2e "$E2E" --tag "$TAG"
gate G9 sh "$FILM/pipeline/find-test.sh"
echo "GATES $((9-fails))/9 PASS, logs in $LOG"; [ $fails = 0 ]
