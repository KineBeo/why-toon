#!/bin/sh
# AC-13 G3 MOVE-ONLY: sh move-only.sh --core DIR --film DIR [--tag pre-move] [--manifest <film>/pipeline/manifest.sha256]
# Each repo: git diff -M100% --name-status <tag>..HEAD; every line must be R100 (a pure rename) or A of a gate file
# (pipeline/..., LEGACY.md, path-map.json). Then every sha256 of the manifest must still exist in the film tree.
H=$(cd "$(dirname "$0")" && pwd); TAG=pre-move; CORE=; FILM=; MAN=
while [ $# -gt 0 ]; do case $1 in --core) CORE=$2; shift;; --film) FILM=$2; shift;; --tag) TAG=$2; shift;; --manifest) MAN=$2; shift;; esac; shift; done
[ -n "$CORE" ] && [ -n "$FILM" ] || { echo "MOVE-ONLY FAIL usage: --core DIR --film DIR"; exit 1; }
MAN=${MAN:-$FILM/pipeline/manifest.sha256}; bad=0
for R in "$CORE" "$FILM"; do
  if ! git -C "$R" rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then echo "  FAIL $R has no tag $TAG"; bad=$((bad+1)); continue; fi
  n=$(git -C "$R" diff -M100% --name-status "$TAG"..HEAD | wc -l | tr -d ' ')
  b=$(git -C "$R" diff -M100% --name-status "$TAG"..HEAD | awk -F'\t' '$1=="R100"{next} $1=="A" && ($2 ~ /^pipeline\// || $2 ~ /(^|\/)LEGACY\.md$/ || $2 ~ /(^|\/)path-map\.json$/){next} {print}')
  c=$(printf '%s' "$b" | grep -c .)
  printf '%s\n' "$b" | head -10 | sed '/^$/d; s/^/  not a pure move: /'
  echo "  $(basename "$R"): $n changes since $TAG, $c not a pure move"; bad=$((bad+c))
done
node "$H/manifest-cover.mjs" "$FILM" "$MAN" | sed 's/^/  /' || true
node "$H/manifest-cover.mjs" "$FILM" "$MAN" >/dev/null 2>&1 || bad=$((bad+1))
[ $bad = 0 ] && echo "MOVE-ONLY PASS" || { echo "MOVE-ONLY FAIL $bad findings"; exit 1; }
