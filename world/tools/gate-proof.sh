#!/bin/sh
# Re-run the proof in GATE-PROOF.md (about 4 minutes; run it in the background): sh my-styles/why-toon/world/tools/gate-proof.sh
# The orchard through the engine (must PASS), v1 and the test10 set from their delivered mp4s (must FAIL), and the orchard with
# black ink in a scratch copy of the engine (must FAIL on ink). Outputs in films/why-toon-test/harvest/gate/<name>/result.json.
HERE=$(cd "$(dirname "$0")" && pwd); WORLD=$(dirname "$HERE"); LIB=$(cd "$WORLD/../../.." && pwd); cd "$LIB"
H=films/why-toon-test/harvest; PY=.venv/bin/python; T=my-styles/why-toon/world/tools
node $T/test.mjs
node $T/gate.mjs orchard --out $H/gate/orchard; $PY $T/measure.py $H/gate/orchard --json > /dev/null
node $T/legacy.mjs films/why-toon-test/world10 films/why-toon-test/world10/out/new.mp4 --out $H/gate/v1 > /dev/null; $PY $T/measure.py $H/gate/v1 --json
node $T/legacy.mjs films/why-toon-test/world10/old films/why-toon-test/world10/out/old.mp4 --out $H/gate/test10 > /dev/null; $PY $T/measure.py $H/gate/test10 --json
rm -rf $H/cf-black && mkdir -p $H/cf-black/world && cp -R "$WORLD"/engine "$WORLD"/kit "$WORLD"/fonts "$WORLD"/places "$WORLD"/tools "$WORLD"/index.html $H/cf-black/world/
sed -i '' "s/export const INK = '#352834';/export const INK = '#000000';/" $H/cf-black/world/engine/constants.js
node $H/cf-black/world/tools/gate.mjs orchard --out $H/gate/cf-black-ink; $PY $T/measure.py $H/gate/cf-black-ink --json > /dev/null
exit 0
