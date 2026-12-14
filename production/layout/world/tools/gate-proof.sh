#!/bin/sh
# Re-run the proof in GATE-PROOF.md (about 8 minutes; run it in the background): sh <world>/tools/gate-proof.sh
# 1. the cheap tests, 2. the orchard through the engine (must PASS), 3. v1 and the test10 set from their delivered mp4s (must FAIL; only
# where the film's test_films_dir exists), 4. mutants, each a scratch copy of the engine or a place with one rule broken, that must FAIL on exactly
# the row that guards the rule: black ink (ink row), the day light state read as dawn (sky and midday-key rows), a dark desk with no lamp
# (lead-is-lit rows), the grove measured in room-size depth bands (depth rows). Output: <world>/out/proof/<name>/result.json and RESULT lines.
HERE=$(cd "$(dirname "$0")" && pwd); WORLD=$(dirname "$HERE"); LIB=$WORLD
while [ ! -f "$LIB/core/render/page.mjs" ] && [ "$LIB" != "/" ]; do LIB=$(dirname "$LIB"); done
export LEMO_LIB="$LIB"; cd "$LIB"; PY=.venv/bin/python; T="$HERE"; REL=$(echo "$WORLD" | sed "s#^$LIB/##"); P="$WORLD/out/proof"; mkdir -p "$P"
node $T/test.mjs
node $T/gate.mjs orchard --out $P/orchard; $PY $T/measure.py $P/orchard --json | tail -1
[ -n "${LEMO_FILM:-}" ] && [ -f "$LEMO_FILM/topic.json" ] || { echo "FAIL LEMO_FILM is not a film folder (${LEMO_FILM:-unset}): run \"source <film>/pipeline/env.sh\" first"; exit 1; }
FILM=$LEMO_FILM; TF=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("test_films_dir",""))' "$FILM/topic.json" 2>/dev/null)
if [ -n "$TF" ] && [ -d "$TF/world10" ]; then
  node $T/legacy.mjs $TF/world10 $TF/world10/out/new.mp4 --out $P/v1 > /dev/null; $PY $T/measure.py $P/v1 --json | tail -1
  node $T/legacy.mjs $TF/world10/old $TF/world10/out/old.mp4 --out $P/test10 > /dev/null; $PY $T/measure.py $P/test10 --json | tail -1
fi
# mutant: copy the world (not out/), apply one edit with python, run the gate on a place, print the rows that FAIL
mutant() {   # name place edit-file-relative-to-copy 'python statement on s (the file text)'
  rm -rf $P/mut-$1 && mkdir -p $P/mut-$1/world && cp -R "$WORLD"/engine "$WORLD"/kit "$WORLD"/fonts "$WORLD"/places "$WORLD"/tools "$WORLD"/index.html $P/mut-$1/world/
  python3 - "$P/mut-$1/world/$3" "$4" <<'PYEOF'
import sys
f, code = sys.argv[1], sys.argv[2]; s = open(f).read(); n = s
exec(code); assert n != s, 'mutant edit changed nothing'; open(f, 'w').write(n)
PYEOF
  node $P/mut-$1/world/tools/gate.mjs $2 --out $P/$1 > /dev/null; echo "mutant $1 ($2):"; $PY $T/measure.py $P/$1 --json | grep "FAIL\|RESULT"
}
mutant black-ink orchard engine/constants.js "n = s.replace(\"INK = '#352834'\", \"INK = '#000000'\")"
mutant day-as-dawn neckar-bridge engine/light.js "n = s.replace(\"DAY = TOD.from === 'day'\", 'DAY = false')"
mutant desk-no-lamp braess-desk places/braess-desk/spec.json "import json; d = json.loads(s); d['practicals'] = []; d['timeOfDay']['exposure'] = [[0, 1.9], [10, 1.9]]; n = json.dumps(d, indent=1)"
mutant grove-in-room-bands orchard engine/constants.js "n = s.replace('defaultExtentM: 60', 'defaultExtentM: 6')"
# the Visual Dev boards: both must PASS; each mutant (one edit in a scratch copy) must FAIL
for b in materials bgprops; do node $T/boards.mjs $b | tail -1; done
for m in grain-heavy fine-bevel; do echo "mutant $m:"; node $T/boards.mjs materials --mutant $m | grep "FAIL\|RESULT"; done
for m in bright-bin no-instancing; do echo "mutant $m:"; node $T/boards.mjs bgprops --mutant $m | grep "FAIL\|RESULT"; done
exit 0
