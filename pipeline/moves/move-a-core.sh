#!/usr/bin/env bash
# AC-13 move A (Kai 14/12: move A = core, move B = film). Spec: review/ac/AC-13-pipeline-refactor.md, tree review/tree-swarm/target-tree-v1.md.
#   bash why-toon/pipeline/moves/move-a-core.sh --dry-run            print every command, change nothing
#   bash why-toon/pipeline/moves/move-a-core.sh [--until N]          run steps 1..N (default all), stop on the first error
# Steps (each ends in its own commit starting "move:"; a step already done is skipped, so a re-run is safe):
#   1 e2e main fast-forwards to m2int (tag pre-move)        [e2e git, no commit: a fast-forward]
#   2 e2e history merged into the core under _e2e/            [core commit]
#   3 e2e files git mv'd into tree-v1 slots + shims           [core commit] + topic out to the film [film commit]
#   4 core branches renamed: characters -> preprod/character-design, world -> production/layout/world, kit/places -> production/assets
#   5 film casts/props/acting/parts mv'd out of the core to FILM/production/assets/characters + shims  [core + film commits]
#   6 same.config.json, tree-lint allowed list, LEGACY.md rows, previs/path-map.json                  [core + film commits]
# Never touches: previs/lock.json (sha256 checked at start and end), previs/v3/*, files named in pipeline/locked-files.txt
# (moved by git mv / mv only, never rewritten), my-styles/, the lemo repo. Deletes no file.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd); CORE=$(cd "$HERE/../.." && pwd); FILM=$(cd "$CORE/.." && pwd)
DRY=0; UNTIL=6
while [ $# -gt 0 ]; do case $1 in --dry-run) DRY=1;; --until) UNTIL=$2; shift;; --film) FILM=$(cd "$2" && pwd); shift;; --core) CORE=$(cd "$2" && pwd); shift;; *) echo "unknown arg $1"; exit 2;; esac; shift; done
E2E=$FILM/e2e; SLUG=$(basename "$FILM"); LOCK=$FILM/previs/v3/LOCK-1312/lock.json
CD=preprod/character-design                     # core-relative, after step 4
FA=production/assets/characters                 # film-relative target of the film's character pieces
EXPIRY_B="end of AC-13 move B"; EXPIRY_LOCK="previs delivered"

say() { echo "# $*"; }
run() { echo "+ $*"; [ "$DRY" = 1 ] || "$@"; }
die() { echo "MOVE-A FAIL: $*"; exit 1; }
need() { [ "$DRY" = 1 ] || [ -e "$1" ] || [ -L "$1" ] || die "missing $1"; }
rel() { python3 -c 'import os,sys;print(os.path.relpath(sys.argv[2],sys.argv[1]))' "$1" "$2"; }

# git mv inside the core; skipped when dst exists and src is gone or already a shim
gmv() { local s=$1 d=$2
  if [ -e "$CORE/$d" ] && { [ ! -e "$CORE/$s" ] || [ -L "$CORE/$s" ]; }; then say "done: $s -> $d"; return; fi
  need "$CORE/$s"; [ "$DRY" = 1 ] || [ ! -e "$CORE/$d" ] || die "target exists, would clobber: $d"
  run mkdir -p "$(dirname "$CORE/$d")"; run git -C "$CORE" mv "$s" "$d"; }
# mv core -> film (outside the core repo); the core records the removal, the film whitelist covers the new path
fmv() { local s=$1 d=$2
  if [ -e "$FILM/$d" ] && { [ ! -e "$CORE/$s" ] || [ -L "$CORE/$s" ]; }; then say "done: core $s -> film $d"; return; fi
  need "$CORE/$s"; [ "$DRY" = 1 ] || [ ! -e "$FILM/$d" ] || die "target exists, would clobber: film $d"
  run mkdir -p "$(dirname "$FILM/$d")"; run mv "$CORE/$s" "$FILM/$d"; run git -C "$CORE" add -A -- "$s"; }
# relative symlink at the old path (absolute file paths in, relative link out); git add in the repo that holds it
shim() { local link=$1 target=$2 t; t=$(rel "$(dirname "$link")" "$target")
  if [ -L "$link" ] && [ "$(readlink "$link")" = "$t" ]; then say "done: shim ${link#$FILM/}"; else
    [ "$DRY" = 1 ] || [ ! -e "$link" ] || die "shim path is a real file: $link"
    run mkdir -p "$(dirname "$link")"; run ln -s "$t" "$link"; fi
  case $link in "$CORE"/*) run git -C "$CORE" add -- "${link#$CORE/}";; esac
  SHIMS+=("${link#$FILM/}|${target#$FILM/}"); }
commit() { local repo=$1 msg=$2
  if [ "$DRY" = 1 ]; then echo "+ git -C $repo commit -m \"$msg\""; return; fi
  if git -C "$repo" diff --cached --quiet; then say "nothing to commit in ${repo#$FILM/}: $msg"; else git -C "$repo" commit -q -m "$msg"; echo "committed $(git -C "$repo" rev-parse --short HEAD) $msg"; fi; }
SHIMS=()

# ---------- guards ----------
LOCK_SHA=$(shasum -a 256 "$LOCK" | cut -d' ' -f1)
for R in "$CORE" "$FILM"; do [ "$DRY" = 1 ] || [ -z "$(git -C "$R" status --porcelain)" ] || die "dirty git in $R"; done
say "move A  core=$CORE  film=$FILM  dry=$DRY  until=$UNTIL  lock.json sha256 ${LOCK_SHA:0:16}"

# ---------- 1 e2e main -> m2int ----------
step1() { say "STEP 1 e2e main fast-forward to m2int"
  [ "$(git -C "$E2E" rev-parse 'pre-move^{commit}')" = "$(git -C "$E2E" rev-parse m2int)" ] || die "tag pre-move is not on m2int"
  if [ "$(git -C "$E2E" rev-parse main)" = "$(git -C "$E2E" rev-parse m2int)" ]; then say "done: main = m2int"; return; fi
  [ "$(git -C "$E2E" rev-parse --abbrev-ref HEAD)" = main ] || die "e2e is not on main"
  [ "$DRY" = 1 ] || [ -z "$(git -C "$E2E" status --porcelain)" ] || die "dirty e2e"
  run git -C "$E2E" merge --ff-only m2int; }

# ---------- 2 e2e history into the core ----------
step2() { say "STEP 2 e2e into the core under _e2e/, history kept (git subtree is not installed: fetch + merge -s ours + read-tree)"
  local tip; tip=$(git -C "$E2E" rev-parse m2int)
  if git -C "$CORE" merge-base --is-ancestor "$tip" HEAD 2>/dev/null; then say "done: e2e $tip is in core history"; return; fi
  run git -C "$CORE" fetch -q "$E2E" "m2int:refs/import/e2e-m2int"
  run git -C "$CORE" merge -s ours --no-commit --allow-unrelated-histories refs/import/e2e-m2int
  run git -C "$CORE" read-tree --prefix=_e2e/ -u refs/import/e2e-m2int
  commit "$CORE" "move: e2e (m2int ${tip:0:7}) merged into the core under _e2e/, history kept"; }

# ---------- 3 e2e into tree-v1 slots ----------
E2E_TOOLS=(run.mjs schema.mjs pyramid.mjs pyramid-rows.json core-shape.mjs core-shape.params.json lib checks proof)
E2E_SCHEMAS=(decisions.schema.json faults.schema.json line-times.schema.json oracle.schema.json params.json steps.json voice-take.schema.json)
PROD_RENDER=(light-render.mjs render-shots.mjs light-layer.js swap)
POST_SOUND=(sound.py sound_plan.py measure.py)
POST_CAPTIONS=(captions.py capstyle.py labels.py label_moves.py asr_words.py)
POST_DELIVER=(run-post.mjs)
step3() { say "STEP 3 e2e files into tree-v1 slots (REPO of tools/lib/core.mjs becomes why-toon/pipeline; shims keep REPO-relative paths)"
  local f
  for f in "${E2E_TOOLS[@]}"; do gmv "_e2e/tools/$f" "pipeline/tools/$f"; done
  gmv _e2e/tools/mutants pipeline/mutants;              shim "$CORE/pipeline/tools/mutants" "$CORE/pipeline/mutants"
  for f in "${E2E_SCHEMAS[@]}"; do gmv "_e2e/schemas/$f" "pipeline/schemas/$f"; done
  gmv _e2e/schemas/rows.json pipeline/gates/rows.json;  shim "$CORE/pipeline/schemas/rows.json" "$CORE/pipeline/gates/rows.json"
  gmv _e2e/faults.json pipeline/faults.json
  gmv _e2e/README.md pipeline/tools/README.md
  gmv _e2e/.gitignore pipeline/.gitignore
  for f in "${PROD_RENDER[@]}"; do gmv "_e2e/production/$f" "production/render/$f"; done
  shim "$CORE/pipeline/production" "$CORE/production/render"            # REPO/production/light-render.mjs, light-layer.js
  shim "$CORE/production/tools/lib" "$CORE/pipeline/tools/lib"          # production/render/*.mjs import '../tools/lib/core.mjs'
  for f in "${POST_SOUND[@]}"; do gmv "_e2e/post/$f" "post/sound/$f"; shim "$CORE/pipeline/post/$f" "$CORE/post/sound/$f"; done
  for f in "${POST_CAPTIONS[@]}"; do gmv "_e2e/post/$f" "post/captions/$f"; shim "$CORE/pipeline/post/$f" "$CORE/post/captions/$f"; done
  for f in "${POST_DELIVER[@]}"; do gmv "_e2e/post/$f" "post/deliver/$f"; shim "$CORE/pipeline/post/$f" "$CORE/post/deliver/$f"; done
  gmv _e2e/post/params.json post/params.json;            shim "$CORE/pipeline/post/params.json" "$CORE/post/params.json"
  # run-post.mjs reads HERE/{params.json,sound.py,captions.py}; HERE is its real folder post/deliver
  shim "$CORE/post/deliver/params.json" "$CORE/post/params.json"
  shim "$CORE/post/deliver/sound.py" "$CORE/post/sound/sound.py"
  shim "$CORE/post/deliver/captions.py" "$CORE/post/captions/captions.py"
  gmv _e2e/models production/assets/models;             shim "$CORE/pipeline/models" "$CORE/production/assets/models"
  # topic: film data leaves the core; REPO/topics/<slug>{.json,/} keep resolving through two shims
  fmv "_e2e/topics/$SLUG.json" topic.json;              shim "$CORE/pipeline/topics/$SLUG.json" "$FILM/topic.json"
  fmv "_e2e/topics/$SLUG" pipeline/topic;               shim "$CORE/pipeline/topics/$SLUG" "$FILM/pipeline/topic"
  if [ "$DRY" = 1 ] || [ -d "$CORE/_e2e" ]; then
    [ "$DRY" = 1 ] || [ -z "$(find "$CORE/_e2e" -type f ! -name .DS_Store)" ] || die "_e2e still holds files: $(find "$CORE/_e2e" -type f | head -3)"
    run find "$CORE/_e2e" -depth -type d -empty -exec rmdir {} \; ; fi
  commit "$CORE" "move: e2e into tree-v1 slots (pipeline tools/schemas/gates/mutants/faults, production/render, post/sound|captions|deliver, production/assets/models), topic out to the film; shims for old paths"
  if [ "$DRY" = 1 ] || ! grep -qx '!/topic.json' "$FILM/.gitignore"; then run sh -c "printf '%s\n' '!/topic.json' >> '$FILM/.gitignore'"; fi
  run git -C "$FILM" add -- .gitignore topic.json pipeline/topic
  commit "$FILM" "move: topic.json and pipeline/topic from the e2e core (was e2e topics/$SLUG), whitelisted"; }

# ---------- 4 core branches ----------
step4() { say "STEP 4 core branches into tree-v1 names (storyboard is already preprod/storyboard)"
  gmv production/characters "$CD";                      shim "$CORE/production/characters" "$CORE/$CD"
  gmv production/world production/layout/world;         shim "$CORE/production/world" "$CORE/production/layout/world"
  gmv production/layout/world/kit production/assets/kit;       shim "$CORE/production/layout/world/kit" "$CORE/production/assets/kit"
  gmv production/layout/world/places production/assets/places; shim "$CORE/production/layout/world/places" "$CORE/production/assets/places"
  commit "$CORE" "move: core branches: characters -> $CD (Creator, engine, archetypes), world engine -> production/layout/world, kit and places -> production/assets; shims for old paths"; }

# ---------- 5 film pieces out of the core ----------
# Enumerated through the top symlink why-toon/characters (it resolves before and after step 4).
film_pieces() {
  local C=$CORE/characters f
  for f in "$C"/casts/*; do f=${f##*/}; case $f in archetype-*.json) ;; *) echo "casts/$f";; esac; done
  for f in "$C"/props/aventador* "$C"/props/taxi*; do echo "props/${f##*/}"; done
  echo assets/aventador
  for f in "$C"/acting/sb-*; do echo "acting/${f##*/}"; done
  for f in "$C"/parts/*/braess-* "$C"/parts/eyewear/driver-glasses.json; do echo "parts/${f#$C/parts/}"; done; }
step5() { say "STEP 5 film casts, props, acting, parts out of the core to FILM/$FA (w6 W6-1)"
  local p; while read -r p; do fmv "$CD/$p" "$FA/$p"; shim "$CORE/$CD/$p" "$FILM/$FA/$p"; done < <(film_pieces)
  commit "$CORE" "move: film casts, props (aventador, taxi), acting sb-*, parts braess-*/driver-glasses out of the core to the film; shims for old paths"
  run git -C "$FILM" add -- "$FA"
  commit "$FILM" "move: film casts, props, acting, parts from the core into $FA"; }

# ---------- 6 configs, lint list, LEGACY, path map ----------
step6() { say "STEP 6 same.config.json, tree-lint allowed list, LEGACY.md rows, previs/path-map.json"
  run node -e '
const fs=require("fs"),f=process.argv[1],j=JSON.parse(fs.readFileSync(f,"utf8")),r=j.rerun;
j.why=j.why.replace(/\{E2E\} = the e2e repo[^,]*,/,"{E2E} = the core pipeline folder (pass --e2e <core>/pipeline: e2e was merged into it by AC-13 move A),");
j.topic="topic.json"; j.light_render="{CORE}/production/render/light-render.mjs";
r.post.run_post="{CORE}/post/deliver/run-post.mjs"; r.creator.dir="{CORE}/preprod/character-design/creator";
for(const g of r.gate_proof){const b=g.name==="world"?"{CORE}/production/layout/world":"{CORE}/preprod/character-design";g.script=b+"/tools/gate-proof.sh";g.proof=b+"/GATE-PROOF.md";}
fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n");' "$FILM/pipeline/same.config.json"
  if [ "$DRY" = 1 ] || ! grep -q "'pipeline', 'topic.json'" "$CORE/pipeline/lint/tree-lint.mjs"; then
    run sed -i '' "s/const CORE_TOP = \['why-toon', /const CORE_TOP = ['why-toon', 'pipeline', 'topic.json', /" "$CORE/pipeline/lint/tree-lint.mjs"; fi
  run git -C "$CORE" add -- pipeline/lint/tree-lint.mjs
  commit "$CORE" "move: tree-lint AC-12 allowed list takes the film's pipeline/ and topic.json"
  # LEGACY rows: one per shim, refs = code files naming the old path, expiry by lock.json
  local s link tgt key exp refs
  for s in "${SHIMS[@]}"; do link=${s%%|*}; tgt=${s#*|}
    [ "$DRY" = 1 ] || ! grep -qF "| \`$link\` |" "$FILM/LEGACY.md" || continue
    key=${link#why-toon/}; key=${key#$CD/}; key=${key#production/characters}
    if [ "$link" = why-toon/production/characters ] || grep -qF "\"why-toon/characters/$key" "$LOCK"; then exp=$EXPIRY_LOCK; else exp=$EXPIRY_B; fi
    refs=$(old_refs "$(oldname "${link#why-toon/}")")
    run sh -c "printf '%s\n' '| \`$link\` | \`$tgt\` | $refs | $exp |' >> '$FILM/LEGACY.md'"; done
  run git -C "$FILM" add -- LEGACY.md pipeline/same.config.json
  commit "$FILM" "move: LEGACY rows for the move A shims, same.config.json paths ({E2E} is the core pipeline)"
  # path map beside the lock (lock.json itself never written); previs/ is outside film git
  run node -e '
const fs=require("fs"),path=require("path"),[F,L,O]=process.argv.slice(1),j=JSON.parse(fs.readFileSync(L,"utf8")),m={};
for(const k of Object.keys(j.files)){const p=path.join(F,k);if(!fs.existsSync(p)){m[k]="MISSING";continue}const r=path.relative(F,fs.realpathSync(p));if(r!==k)m[k]=r}
fs.writeFileSync(O,JSON.stringify({why:"AC-13 move A: old locked path (as in lock.json, unchanged) -> where its bytes live now. lock.json is never rewritten.",lock:path.relative(F,L),map:m},null,1)+"\n");
const miss=Object.values(m).filter(v=>v==="MISSING").length;console.log("path-map: "+Object.keys(m).length+" mapped, "+miss+" missing");if(miss)process.exit(1);' "$FILM" "$LOCK" "$FILM/previs/path-map.json"; }

oldname() { # how live code names the old path: REPO-relative for e2e (REPO was the e2e root), characters/ and world/ for the core
  local o=$1; o=${o#pipeline/}; o=${o/#preprod\/character-design/characters}; o=${o/#production\/layout\/world/world}
  o=${o/#production\/characters/characters}; o=${o/#production\/world/world}; echo "$o"; }
old_refs() { # code files in the film naming this old path (media and records excluded)
  [ "$DRY" = 1 ] && { echo "?"; return; }
  grep -rlF --include='*.mjs' --include='*.js' --include='*.cjs' --include='*.py' --include='*.sh' --include='*.json' --include='*.html' \
    --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=records --exclude-dir=backup --exclude-dir=e2e-out --exclude-dir=_legacy \
    -- "$1" "$FILM" 2>/dev/null | wc -l | tr -d ' ' || true; }

for n in 1 2 3 4 5 6; do [ "$n" -le "$UNTIL" ] || break; "step$n"; done
# steps 4..6 add shims whose rows step 6 writes: on a partial run (--until < 6) re-run later with the full range
NOW=$(shasum -a 256 "$LOCK" | cut -d' ' -f1); [ "$NOW" = "$LOCK_SHA" ] || die "previs lock.json changed: $LOCK_SHA -> $NOW"
say "MOVE-A DONE (steps 1..$UNTIL, dry=$DRY). lock.json unchanged. Next: the tester runs gates-all.sh --film $FILM --e2e $CORE/pipeline on a clean git."
