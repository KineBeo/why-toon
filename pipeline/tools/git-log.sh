#!/bin/sh
# AC-13 G8 VERSION: sh git-log.sh --core DIR --film DIR [--e2e DIR] [--tag pre-move]
# 1 every commit since <tag> that renames files starts with "move:" (core and film)
# 2 every version folder in the film stages is {VNNN}: v + 3 digits (an optional -NAME after), and holds lock.json if its name says LOCK
# 3 every symlink in core and film is named in LEGACY.md (as `path`) on a row with a removal condition
# 4 {DEBT} (pipeline/gates/debt.json) does not rise: not_built, pending_mutants, film_words measured now
H=$(cd "$(dirname "$0")" && pwd); CORE=$(cd "$H/../.." && pwd); FILM=; E2E=; TAG=pre-move
while [ $# -gt 0 ]; do case $1 in --core) CORE=$2; shift;; --film) FILM=$2; shift;; --e2e) E2E=$2; shift;; --tag) TAG=$2; shift;; esac; shift; done
[ -n "$FILM" ] || { echo "VERSION FAIL usage: --film DIR"; exit 1; }
E2E=${E2E:-$CORE}; bad=0
for R in "$CORE" "$FILM"; do
  if git -C "$R" rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then RANGE="$TAG..HEAD"; else RANGE="-20"; echo "  $(basename "$R"): no tag $TAG yet, last 20 commits checked"; fi
  m=0; for c in $(git -C "$R" log --format=%h $RANGE); do
    s=$(git -C "$R" log -1 --format=%s "$c"); r=$(git -C "$R" show -M --name-status --format= "$c" | grep -c '^R')
    case "$s" in move:*) m=$((m+1));; *) [ "$r" -gt 0 ] && [ -n "$(git -C "$R" rev-parse -q --verify "refs/tags/$TAG")" ] && { echo "  FAIL $c renames $r files but does not start with move: ($s)"; bad=$((bad+1)); };; esac
  done; echo "  $(basename "$R"): $m move: commits"
done
v=$(cd "$FILM" && find preprod production post -type d -name 'v[0-9]*' 2>/dev/null | grep -Ev '/v[0-9]{3}(-[A-Za-z0-9-]+)?$')
[ -n "$v" ] && { printf '%s\n' "$v" | head -5 | sed 's/^/  FAIL not {VNNN}: /'; bad=$((bad+$(printf '%s\n' "$v" | grep -c .))); }
for d in $(cd "$FILM" && find preprod production post -type d -name 'v[0-9][0-9][0-9]-*LOCK*' 2>/dev/null); do [ -f "$FILM/$d/lock.json" ] || { echo "  FAIL $d has no lock.json"; bad=$((bad+1)); }; done
L=$(cat "$FILM/LEGACY.md" "$CORE/LEGACY.md" 2>/dev/null); FN=$(basename "$CORE")
# film: the root and the new tree only (folders listed in LEGACY.md hold old content, not path shims)
links(){ if [ "$1" = "$CORE" ]; then (cd "$1" && find . \( -name ".?*" -o -name node_modules -o -name _legacy \) -prune -o -type l -print); else (cd "$1" && find . -maxdepth 1 -type l; find preprod production post pipeline \( -name backup -o -name records \) -prune -o -type l -print 2>/dev/null); fi | sed 's#^\./##'; }
for R in "$CORE" "$FILM"; do for l in $(links "$R"); do
  [ "$R" = "$CORE" ] && k="$FN/$l" || k="$l"
  case "$k" in $FN/*) [ "$R" = "$FILM" ] && continue;; esac
  printf '%s\n' "$L" | grep -E "^\| \`($k|$l)\` \|" | grep -qvE '\| *\| *$' || { echo "  FAIL symlink $k has no LEGACY.md row with a removal condition"; bad=$((bad+1)); }
done; done
D="$CORE/pipeline/gates/debt.json"
nb=$(for f in "$E2E"/tools/checks/*.mjs; do head -1 "$f" | grep -q "not built yet" && echo "$f"; done | wc -l | tr -d ' ')
pm=$(node -e 'const f=require(process.argv[1]);console.log((Array.isArray(f)?f:f.faults).filter(x=>x.mutant&&x.mutant.kind==="pending").length)' "$E2E/faults.json" 2>/dev/null || echo NA)
fw=$(node "$CORE/pipeline/lint/tree-lint.mjs" --split --core "$CORE" | tail -1 | sed -nE 's/^SPLIT (FAIL ([0-9]+)|PASS 0).*/\2/p'); fw=${fw:-0}
for k in not_built:$nb pending_mutants:$pm film_words:$fw; do n=${k%%:*}; now=${k#*:}; was=$(node -e 'console.log(require(process.argv[1])[process.argv[2]].value)' "$D" "$n")
  if [ "$now" = NA ] || [ "$now" -gt "$was" ]; then echo "  FAIL DEBT $n rose: $was -> $now"; bad=$((bad+1)); else echo "  debt $n: $now (cap $was)"; fi; done
[ $bad = 0 ] && echo "VERSION PASS" || { echo "VERSION FAIL $bad findings"; exit 1; }
