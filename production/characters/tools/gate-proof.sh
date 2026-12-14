#!/bin/sh
# Re-run the mutation proof and rewrite GATE-PROOF.md (measured 2026-12-09: 4.3 min; run it in the background): sh my-styles/why-toon/characters/tools/gate-proof.sh
HERE=$(cd "$(dirname "$0")" && pwd); CHAR=$(dirname "$HERE"); LIB=$(cd "$CHAR/../../.." && pwd); cd "$LIB"
J=$(mktemp -d)/proof.json
GATE_PROOF_JSON=$J node "$HERE/proof.mjs"; S=$?
node "$HERE/lib/proofmd.mjs" "$J" "$CHAR/GATE-PROOF.md"
exit $S
