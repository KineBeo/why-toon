#!/usr/bin/env bash
# AC-13 move B (Kai 14/12: move A = core, move B = film). Spec: review/ac/AC-13-pipeline-refactor.md, tree review/tree-swarm/target-tree-v1.md,
# placement review/tree-swarm/w1.md, A=B risks review/tree-swarm/w3.md. Art direction stays in production (Kai 14/12).
#   bash why-toon/pipeline/moves/move-b-film.sh --dry-run            print every command and the plan, change nothing
#   bash why-toon/pipeline/moves/move-b-film.sh [--until N]          run steps 1..N (default all), stop on the first error
#   --plan FILE   also write the plan table (source -> target, refs) to FILE
# Steps (each ends in its own film commit starting "move:"; a step already done is skipped, so a re-run is safe):
#   1 script   preprod/script/take-1..3 -> v001..v003; v1,v2,v5,v6 -> v004..v007
#   2 voice    vo/ -> preprod/voice/ ; vo/takes/t23 -> preprod/voice/v023 (shim takes/t23 -> ../v023)
#   3 storyboard/ -> preprod/storyboard/v001 ; animatic/ -> preprod/animatic/v001
#   4 previs   previs/* -> preprod/previs/* ; previs/v3/LOCK-1312 -> preprod/previs/v001-LOCK-1312 ; v3 children one by one;
#              v3 experiments (world-m2-*, blind-*, r[0-9]*) with 0 refs -> _legacy/previs-v3/ ; previs/v3/world-prod NEVER moved
#   5 production  art-direction.md + archive/ -> production/art-direction/ ; world-pv/places -> production/assets/places ;
#              production/world -> production/layout/v001 ; qc/ already in place
#   6 post     e2e-out/m2w1/final4/run/post -> post/deliver/v001-MOC
#   7 e2e/ (old film copy, the core has it since move A) -> _legacy/e2e
#   8 review/ -> pipeline/review
#   9 LEGACY.md rows (one per shim), previs path-map.json beside the lock, .gitignore check of the new tree
# Every moved path keeps a relative symlink (shim) at its old path, so code and lock.json keep resolving.
# Relative symlinks inside a moved folder that point outside it are re-pointed (previs/world, previs/v2/world, stage-* links).
# Never touches: lock.json bytes (previs/lock.json and LOCK-1312/lock.json, sha256 checked at start and end), previs/v3/world-prod
# (another session works there), tools/ at the film root (7 files locked by lock.json stay this move), the core, my-styles/.
# Deletes no file.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd); CORE=$(cd "$HERE/../.." && pwd); FILM=$(cd "$CORE/.." && pwd)
DRY=0; UNTIL=9; PLAN=""
while [ $# -gt 0 ]; do case $1 in --dry-run) DRY=1;; --until) UNTIL=$2; shift;; --film) FILM=$(cd "$2" && pwd); shift;; --plan) PLAN=$2; shift;; *) echo "unknown arg $1"; exit 2;; esac; shift; done
EXPIRY_B="end of AC-13 move C (shim sweep)"; EXPIRY_LOCK="previs delivered"
LOCK_OLD=previs/v3/LOCK-1312/lock.json; LOCK_NEW=preprod/previs/v001-LOCK-1312/lock.json
TMP=$(mktemp -d "${TMPDIR:-/tmp}/move-b.XXXXXX"); trap 'rm -rf "$TMP"' EXIT
REFS=$TMP/refs.tsv; : > "$REFS"; SHIMS=$TMP/shims.tsv; : > "$SHIMS"; PLANROWS=$TMP/plan.tsv; : > "$PLANROWS"

say() { echo "# $*"; }
run() { echo "+ $*"; [ "$DRY" = 1 ] || "$@"; }
die() { echo "MOVE-B FAIL: $*"; exit 1; }
rel() { python3 -c 'import os,sys;print(os.path.relpath(sys.argv[2],sys.argv[1]))' "$1" "$2"; }
lockfile() { if [ -e "$FILM/$LOCK_OLD" ]; then echo "$FILM/$LOCK_OLD"; else echo "$FILM/$LOCK_NEW"; fi; }
sha() { shasum -a 256 "$1" | cut -d' ' -f1; }

# refs: code files in the film (outside the moved folder itself) naming an old path. One read of the tree per batch.
refs_batch() { # args: old paths (film-relative); appends "path<TAB>count" to $REFS
  python3 - "$FILM" "$@" >> "$REFS" <<'PY'
import os,re,sys
F=sys.argv[1]; pats=sys.argv[2:]
EXT=('.mjs','.js','.cjs','.py','.sh','.json','.html')
SKIP={'.git','node_modules','records','backup','e2e-out','_legacy','cache','__pycache__'}
files=[]
for root,dirs,fs in os.walk(F):
    dirs[:]=[d for d in dirs if d not in SKIP and not os.path.islink(os.path.join(root,d))]
    for f in fs:
        if f.endswith(EXT):
            p=os.path.join(root,f)
            try:
                if os.path.getsize(p)<4_000_000: files.append(p)
            except OSError: pass
texts={}
for p in files:
    try: texts[p]=open(p,'r',errors='ignore').read()
    except OSError: pass
for pat in pats:
    own=os.path.join(F,pat)+os.sep
    rx=re.compile(r'(?<![\w.-])'+re.escape(pat)+r'(?![\w.-])')   # whole path segment: "vo" never matches "voice"
    n=sum(1 for p,t in texts.items() if not p.startswith(own) and pat in t and rx.search(t))
    print(f"{pat}\t{n}")
PY
}
refs() { awk -F'\t' -v p="$1" '$1==p{print $2; f=1; exit} END{if(!f)print "?"}' "$REFS"; }

# film-relative paths. tracked -> git mv; ignored/untracked -> mv. Skipped when dst exists and src is gone or a shim.
fmv() { local s=$1 d=$2
  echo "$s	$d	$(refs "$s")" >> "$PLANROWS"
  if [ -e "$FILM/$d" ] && { [ ! -e "$FILM/$s" ] || [ -L "$FILM/$s" ]; }; then say "done: $s -> $d"; return; fi
  [ -e "$FILM/$s" ] || [ -L "$FILM/$s" ] || { [ "$DRY" = 1 ] && { say "SKIP missing $s"; return; }; die "missing $s"; }
  [ ! -e "$FILM/$d" ] || die "target exists, would clobber: $d"
  case "$s/" in previs/v3/world-prod/*|previs/v3/world-prod/) die "refusing to move previs/v3/world-prod";; previs/|previs/v3/) die "refusing to move a parent of world-prod: $s";; esac
  links_save "$s"
  run mkdir -p "$(dirname "$FILM/$d")"
  if [ -n "$(git -C "$FILM" ls-files -- "$s" | head -1)" ]; then run git -C "$FILM" mv "$s" "$d"; else run mv "$FILM/$s" "$FILM/$d"; fi
  links_fix "$s" "$d"; }
# relative symlinks inside a folder that point outside it: record before the move, re-point after (absolute target kept)
links_save() { local s=$1; [ -d "$FILM/$s" ] && [ ! -L "$FILM/$s" ] || { [ -L "$FILM/$s" ] && printf '%s\t%s\t%s\n' "$s" "$(python3 -c 'import os,sys;print(os.path.normpath(os.path.join(os.path.dirname(sys.argv[1]),os.readlink(sys.argv[1]))))' "$FILM/$s")" "$(readlink "$FILM/$s")" > "$TMP/links.$$"; return 0; }
  python3 - "$FILM" "$s" > "$TMP/links.$$" <<'PY'
import os,sys
F,s=sys.argv[1:]; S=os.path.join(F,s)
for root,dirs,fs in os.walk(S):
    for n in dirs+fs:
        p=os.path.join(root,n)
        if not os.path.islink(p): continue
        t=os.readlink(p)
        if os.path.isabs(t): continue
        a=os.path.normpath(os.path.join(os.path.dirname(p),t))
        if a==S or a.startswith(S+os.sep): continue
        print(os.path.relpath(p,F)+"\t"+a+"\t"+t)
PY
  local n; n=$(wc -l < "$TMP/links.$$" | tr -d ' '); [ "$n" = 0 ] || say "  $n relative symlink(s) under $s point outside it: re-pointed after the move"; }
links_fix() { local s=$1 d=$2 p a t np nt
  [ -s "$TMP/links.$$" ] || return 0
  while IFS=$'\t' read -r p a t; do
    np=$d${p#$s}
    nt=$(rel "$(dirname "$FILM/$np")" "$a")
    [ "$nt" = "$t" ] && continue
    run ln -sfn "$nt" "$FILM/$np"
  done < "$TMP/links.$$"; rm -f "$TMP/links.$$"; }
# relative symlink at the old path pointing to the new one
shim() { local old=$1 new=$2 t; t=$(rel "$(dirname "$FILM/$old")" "$FILM/$new")
  echo "$old	$new" >> "$SHIMS"
  if [ -L "$FILM/$old" ] && [ "$(readlink "$FILM/$old")" = "$t" ]; then say "done: shim $old"; return; fi
  [ "$DRY" = 1 ] || [ ! -e "$FILM/$old" ] || die "shim path is a real file: $old"
  run mkdir -p "$(dirname "$FILM/$old")"; run ln -s "$t" "$FILM/$old"; }
mvs() { fmv "$1" "$2"; shim "$1" "$2"; }
# git add only what the whitelist .gitignore lets in (an ignored path makes git add fail)
gadd() { local p; for p in "$@"; do
  if [ "$DRY" = 1 ]; then echo "+ git -C $FILM add -A -- $p   (if not ignored)"; continue; fi
  if [ -e "$FILM/$p" ] || [ -L "$FILM/$p" ]; then git -C "$FILM" check-ignore -q -- "$p" || git -C "$FILM" add -A -- "$p"; else git -C "$FILM" add -A -- "$p" 2>/dev/null || true; fi; done; }
commit() { local msg=$1
  if [ "$DRY" = 1 ]; then echo "+ git -C $FILM commit -m \"$msg\""; return; fi
  if git -C "$FILM" diff --cached --quiet; then say "nothing to commit: $msg"; else git -C "$FILM" commit -q -m "$msg"; echo "committed $(git -C "$FILM" rev-parse --short HEAD) $msg"; fi; }

# ---------- guards ----------
[ -f "$(lockfile)" ] || die "LOCK-1312 lock.json not found"
LOCK_SHA=$(sha "$(lockfile)"); PLOCK_SHA=$(sha "$FILM/previs/lock.json" 2>/dev/null || sha "$FILM/preprod/previs/lock.json")
[ "$DRY" = 1 ] || [ -z "$(git -C "$FILM" status --porcelain)" ] || die "dirty git in $FILM"
say "move B  film=$FILM  dry=$DRY  until=$UNTIL  LOCK-1312 lock.json ${LOCK_SHA:0:16}  previs/lock.json ${PLOCK_SHA:0:16}"

V3=previs/v3
EXPER=$(cd "$FILM/$V3" 2>/dev/null && ls -d world-m2-* blind-* r[0-9]* 2>/dev/null || true)
V3REST=$(cd "$FILM/$V3" 2>/dev/null && ls -A | grep -v -E '^(world-m2-|blind-|r[0-9]|world-prod$|LOCK-1312$|\.DS_Store$)' || true)
PTOP=$(cd "$FILM/previs" 2>/dev/null && ls -A | grep -v -E '^(v3|\.DS_Store)$' || true)
ALL="preprod/script/take-1 preprod/script/take-2 preprod/script/take-3 v1 v2 v5 v6 vo vo/takes/t23 storyboard animatic $V3/LOCK-1312 production/art-direction.md production/archive world-pv/places production/world e2e-out/m2w1/final4/run/post e2e review"
for n in $EXPER $V3REST; do ALL="$ALL $V3/$n"; done; for n in $PTOP; do ALL="$ALL previs/$n"; done
say "counting refs for $(echo $ALL | wc -w | tr -d ' ') paths (code files: mjs js cjs py sh json html; records, backup, e2e-out, _legacy, cache skipped)"
refs_batch $ALL

# ---------- steps ----------
step1() { say "STEP 1 script versions into preprod/script/vNNN"
  local i=1 t; for t in take-1 take-2 take-3; do mvs "preprod/script/$t" "preprod/script/v00$i"; i=$((i+1)); done
  for t in v1 v2 v5 v6; do mvs "$t" "preprod/script/v00$i"; i=$((i+1)); done
  gadd preprod/script; commit "move: script takes 1..3 -> preprod/script/v001..v003, old v1,v2,v5,v6 -> v004..v007; shims at old paths"; }
step2() { say "STEP 2 voice: vo/ -> preprod/voice/, t23 (locked) -> preprod/voice/v023"
  mvs vo preprod/voice
  fmv preprod/voice/takes/t23 preprod/voice/v023; shim preprod/voice/takes/t23 preprod/voice/v023
  gadd preprod/voice; commit "move: vo -> preprod/voice, locked take t23 -> preprod/voice/v023; shims vo and takes/t23"; }
step3() { say "STEP 3 storyboard and animatic into preprod/<branch>/v001"
  mvs storyboard preprod/storyboard/v001; mvs animatic preprod/animatic/v001
  gadd preprod/storyboard preprod/animatic; commit "move: storyboard -> preprod/storyboard/v001, animatic -> preprod/animatic/v001; shims"; }
step4() { say "STEP 4 previs into preprod/previs (LOCK-1312 -> v001-LOCK-1312, bytes kept; experiments with 0 refs -> _legacy; world-prod stays)"
  local n r
  for n in $PTOP; do mvs "previs/$n" "preprod/previs/$n"; done
  mvs "$V3/LOCK-1312" preprod/previs/v001-LOCK-1312
  for n in $V3REST; do mvs "$V3/$n" "preprod/previs/v3/$n"; done
  for n in $EXPER; do r=$(refs "$V3/$n")
    if [ "$r" = 0 ]; then fmv "$V3/$n" "_legacy/previs-v3/$n"; else say "  stays (refs $r): $V3/$n"; echo "$V3/$n	(stays)	$r" >> "$PLANROWS"; fi; done
  say "  previs/v3 keeps: world-prod (other session), experiments with refs > 0, shims"
  gadd preprod/previs; commit "move: previs -> preprod/previs (LOCK-1312 -> v001-LOCK-1312, lock.json bytes kept), v3 experiments with 0 refs -> _legacy/previs-v3; world-prod untouched; shims"; }
step5() { say "STEP 5 production: art-direction/ (stays in production, Kai 14/12), assets/places, layout/v001"
  mvs production/art-direction.md production/art-direction/art-direction.md
  mvs production/archive production/art-direction/archive
  mvs world-pv/places production/assets/places
  mvs production/world production/layout/v001
  gadd production; commit "move: production art-direction/, assets/places (from world-pv/places), layout/v001 (from production/world); shims"; }
step6() { say "STEP 6 post: delivered reel MOC -> post/deliver/v001-MOC (moved, never re-muxed)"
  mvs e2e-out/m2w1/final4/run/post post/deliver/v001-MOC
  gadd post; commit "move: final4 post (reel MOC) -> post/deliver/v001-MOC; shim"; }
step7() { say "STEP 7 film e2e/ copy -> _legacy/e2e (the core holds e2e since move A)"
  local r; r=$(refs e2e); fmv e2e _legacy/e2e
  if [ "$r" != 0 ]; then shim e2e _legacy/e2e; say "  e2e has $r refs: shim kept, LEGACY row"; fi
  commit "move: film e2e copy -> _legacy/e2e (merged into the core by move A)"; }
step8() { say "STEP 8 review/ -> pipeline/review"
  mvs review pipeline/review
  gadd pipeline/review; commit "move: review -> pipeline/review; shim"; }
step9() { say "STEP 9 LEGACY rows, previs path-map, whitelist check"
  local old new r exp
  while IFS=$'\t' read -r old new; do
    [ "$DRY" = 1 ] || ! grep -qF "| \`$old\` |" "$FILM/LEGACY.md" || continue
    r=$(refs "$old"); case $old in vo|vo/*|preprod/voice/takes/t23|previs/*|world-pv/*|why-toon/*) exp=$EXPIRY_LOCK;; *) exp=$EXPIRY_B;; esac
    run sh -c "printf '%s\n' '| \`$old\` | \`$new\` | $r | $exp |' >> '$FILM/LEGACY.md'"; done < "$SHIMS"
  # path map beside the lock (lock.json never written)
  run node -e '
const fs=require("fs"),path=require("path"),[F,L,O]=process.argv.slice(1),j=JSON.parse(fs.readFileSync(L,"utf8")),m={};
for(const k of Object.keys(j.files)){const p=path.join(F,k);if(!fs.existsSync(p)){m[k]="MISSING";continue}const r=path.relative(F,fs.realpathSync(p));if(r!==k)m[k]=r}
fs.writeFileSync(O,JSON.stringify({why:"AC-13 move A+B: old locked path (as in lock.json, unchanged) -> where its bytes live now. lock.json is never rewritten.",lock:path.relative(F,L),map:m},null,1)+"\n");
const miss=Object.values(m).filter(v=>v==="MISSING").length;console.log("path-map: "+Object.keys(m).length+" mapped, "+miss+" missing");if(miss)process.exit(1);' "$FILM" "$FILM/$LOCK_NEW" "$FILM/preprod/previs/path-map.json"
  local p; for p in preprod/voice/v023 preprod/previs/v001-LOCK-1312/lock.json preprod/storyboard/v001 post/deliver/v001-MOC pipeline/review; do
    if [ "$DRY" = 1 ]; then echo "+ git check-ignore $p (must not be ignored)"; else ! git -C "$FILM" check-ignore -q -- "$p" || die "new path ignored by .gitignore: $p"; fi; done
  gadd LEGACY.md preprod/previs/path-map.json
  commit "move: LEGACY rows for the move B shims, previs path-map.json beside the unchanged lock"; }

for n in 1 2 3 4 5 6 7 8 9; do [ "$n" -le "$UNTIL" ] || break; "step$n"; done

if [ -n "$PLAN" ]; then { echo "# AC-13 move B plan: source -> target, refs = live code files naming the source path (scan $(date '+%d/%m %H:%M'))"
  echo "# source	target	refs"; cat "$PLANROWS"
  echo "# shims: $(wc -l < "$SHIMS" | tr -d ' ')   moves: $(wc -l < "$PLANROWS" | tr -d ' ')"; } > "$PLAN"; fi
NOW=$(sha "$(lockfile)"); [ "$NOW" = "$LOCK_SHA" ] || die "LOCK-1312 lock.json changed: $LOCK_SHA -> $NOW"
NOWP=$(sha "$FILM/previs/lock.json" 2>/dev/null || sha "$FILM/preprod/previs/lock.json"); [ "$NOWP" = "$PLOCK_SHA" ] || die "previs/lock.json changed"
say "MOVE-B DONE (steps 1..$UNTIL, dry=$DRY). lock.json files unchanged. Next: lock-check 121/121, same.sh post, same-compare (w3 checklist)."
