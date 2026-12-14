#!/bin/sh
# Re-run the mutation proof and rewrite GATE-PROOF.md (measured 2026-12-09: 4.3 min; run it in the background): sh my-styles/why-toon/characters/tools/gate-proof.sh
HERE=$(cd "$(dirname "$0")" && pwd); L=$HERE; while [ ! -f "$L/core/render/page.mjs" ] && [ "$L" != "/" ]; do L=$(dirname "$L"); done; export LEMO_LIB="$L"   # library root for tools/lib (render, clearance, carcheck)
CHAR=$(dirname "$HERE"); LIB=$(cd "$CHAR/../../.." && pwd); cd "$LIB"
J=$(mktemp -d)/proof.json
GATE_PROOF_JSON=$J node "$HERE/proof.mjs"; S=$?
node "$HERE/lib/proofmd.mjs" "$J" "$CHAR/GATE-PROOF.md"
exit $S
