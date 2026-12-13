#!/bin/sh
# AC-11 G9 entry for the pyramid and the runner: sh models/g9.sh <film dir> <oracle json> <out dir>
# Reads from the core's topic file (topics/<one>.json): model_golden_core (golden object.json, relative to this core),
# model_lib (library root the golden glb path is relative to, relative to the film), model_heldout (pool id | draw).
# Runs models/repro-selftest.sh (the glb lock), then models/repro.sh with LIB, ORACLE and OUT set. Exit = repro.sh's.
set -u
M=$(cd "$(dirname "$0")" && pwd); CORE=$(dirname "$M"); FILM=$1; ORACLE=$2; OUT=$3
TOPIC=$(ls "$CORE"/topics/*.json | head -2); [ "$(echo "$TOPIC" | wc -l)" -eq 1 ] || { echo "MODEL.input FAIL: models/g9.sh needs exactly one topics/*.json"; exit 1; }
t() { python3 -c "import json,sys;print(json.load(open(sys.argv[1]))[sys.argv[2]])" "$TOPIC" "$1"; }
G=$CORE/$(t model_golden_core); LIB=$(cd "$FILM/$(t model_lib)" && pwd); HO=$(t model_heldout)
echo "MODEL.input golden=$G lib=$LIB heldout=$HO oracle=$ORACLE"
mkdir -p "$OUT"
sh "$M/repro-selftest.sh" "$OUT/repro-selftest" || exit 1
LIB=$LIB ORACLE=$ORACLE OUT=$OUT PY=${PY:-python3} exec sh "$M/repro.sh" "$G" "$HO"
