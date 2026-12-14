#!/bin/sh
# AC-11 G9 entry for the pyramid and the runner: sh models/g9.sh <film dir> <oracle json> <out dir | -> [--mutants]
# --mutants (the pyramid's self-test of F25): the same full run, then 'MUTANTS caught k of n' over the MODEL.mutant lines;
# exit 0 only when every object mutant is killed. Out dir '-' = a fresh temp dir.
# Reads from the core's topic file (topics/<one>.json): model_golden_core (golden object.json, relative to this core),
# model_lib (library root the golden glb path is relative to, relative to the film), model_heldout (pool id | draw),
# model_golden_photos (the golden's photo folder: photos, masks, cams.json, views.json, lines.json; relative to the film).
# Runs models/repro-selftest.sh (the glb lock), then models/repro.sh with LIB, ORACLE and OUT set. Exit = repro.sh's.
set -u
M=$(cd "$(dirname "$0")" && pwd); CORE=$(dirname "$M"); FILM=$1; ORACLE=$2; OUT=$3; MODE=${4:-}; [ "$OUT" = - ] && OUT=$(mktemp -d)
TOPIC=$(ls "$CORE"/topics/*.json | head -2); [ "$(echo "$TOPIC" | wc -l)" -eq 1 ] || { echo "MODEL.input FAIL: models/g9.sh needs exactly one topics/*.json"; exit 1; }
t() { python3 -c "import json,sys;print(json.load(open(sys.argv[1]))[sys.argv[2]])" "$TOPIC" "$1"; }
G=$CORE/$(t model_golden_core); LIB=$(cd "$FILM/$(t model_lib)" && pwd); HO=$(t model_heldout); GP=$FILM/$(t model_golden_photos)
[ -f "$GP/cams.json" ] && [ -f "$GP/views.json" ] || { echo "MODEL.input golden photos missing at $GP (cams.json, views.json) FAIL"; exit 1; }
echo "MODEL.input golden=$G lib=$LIB heldout=$HO photos=$GP oracle=$ORACLE"
mkdir -p "$OUT"
# python with numpy/scipy/PIL: $PY, else the nearest .venv above the film (as tools/lib/core.mjs python()), else python3
if [ -z "${PY:-}" ]; then d=$FILM; PY=python3; while [ "$d" != / ]; do [ -x "$d/.venv/bin/python" ] && { PY=$d/.venv/bin/python; break; }; d=$(dirname "$d"); done; fi
# --mutants: the glb-lock self-test still gates the run, but its own "caught k of n" line goes to a file, so the one count
# on stdout is the object mutants' (the pyramid reads the first "caught k of n")
if [ "$MODE" = --mutants ]; then sh "$M/repro-selftest.sh" "$OUT/repro-selftest" > "$OUT/repro-selftest.txt" 2>&1 || { echo "MODEL.selftest FAIL (see $OUT/repro-selftest.txt)"; exit 1; }
else sh "$M/repro-selftest.sh" "$OUT/repro-selftest" || exit 1; fi
if [ "$MODE" = --mutants ]; then
  LIB=$LIB ORACLE=$ORACLE OUT=$OUT PY=$PY sh "$M/repro.sh" "$G" "$HO" "$GP" > "$OUT/repro.txt" 2>&1
  grep '^MODEL.mutant' "$OUT/repro.txt"; n=$(grep -c '^MODEL.mutant' "$OUT/repro.txt"); k=$(grep -c '^MODEL.mutant.* killed PASS$' "$OUT/repro.txt")
  echo "MUTANTS caught $k of $n"; [ "$n" -gt 0 ] && [ "$k" = "$n" ]; exit
fi
LIB=$LIB ORACLE=$ORACLE OUT=$OUT PY=$PY exec sh "$M/repro.sh" "$G" "$HO" "$GP"
