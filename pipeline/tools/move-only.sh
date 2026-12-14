#!/bin/sh
# AC-13 G3 MOVE-ONLY: sh move-only.sh --core DIR --film DIR [--tag pre-move] [--manifest <film>/pipeline/manifest.sha256]
# Each repo: move-only.mjs judges git diff -M100% <tag>..HEAD by content (moves, shims with a LEGACY.md row, gate files,
# edits only on pipeline/gates/move-allow.json). Then every sha256 of the manifest must still exist in the film tree.
H=$(cd "$(dirname "$0")" && pwd); TAG=pre-move; CORE=; FILM=; MAN=
while [ $# -gt 0 ]; do case $1 in --core) CORE=$2; shift;; --film) FILM=$2; shift;; --tag) TAG=$2; shift;; --manifest) MAN=$2; shift;; esac; shift; done
[ -n "$CORE" ] && [ -n "$FILM" ] || { echo "MOVE-ONLY FAIL usage: --core DIR --film DIR"; exit 1; }
MAN=${MAN:-$FILM/pipeline/manifest.sha256}; bad=0
o=$(node "$H/move-only.mjs" --core "$CORE" --film "$FILM" --tag "$TAG"); printf '%s\n' "$o" | grep -v '^BAD '
bad=$(printf '%s\n' "$o" | sed -n 's/^BAD //p'); bad=${bad:-1}
node "$H/manifest-cover.mjs" "$FILM" "$MAN" | sed 's/^/  /' || true
node "$H/manifest-cover.mjs" "$FILM" "$MAN" >/dev/null 2>&1 || bad=$((bad+1))
[ $bad = 0 ] && echo "MOVE-ONLY PASS" || { echo "MOVE-ONLY FAIL $bad findings"; exit 1; }
