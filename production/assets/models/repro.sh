#!/bin/sh
# AC-11 G9 MODEL: sh models/repro.sh <golden object.json> <heldout: pool id or photo folder> [golden photo folder]
# env: LIB = library root (golden.glb paths are relative to it), ORACLE = signed oracle json, OUT = output dir,
#      PY = python with numpy/scipy/PIL (default python3), HELDOUT_PHOTOS = folder holding <pool id>/ photo folders.
#      REPRO_BL = Blender command (default models/build/blender.sh), REPRO_STOP_AFTER_REPLAY=1 = stop after step 1 (models/repro-selftest.sh).
# 1 replay: the golden data built twice by the pinned Blender with the golden glb unreadable; both sha256 must equal the golden.
# 2 checks on the golden: zebra, silhouette (IoU + crease, every view), budget (triangles + size), detail (lines inside the outline).
# 3 mutants from object.checks.mutants: each must turn its check red.
# 4 held-out rebuild: models/rebuild.sh on the held-out photo folder, timed against MODEL_TIME.
# Prints one MODEL.* line per assert; exit 0 PASS, 1 FAIL, 2 BLOCKED (held-out photos missing).
set -u
M=$(cd "$(dirname "$0")" && pwd)
G=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); HO=$2; GP=${3:-${GOLDEN_PHOTOS:-$(dirname "$G")/photos}}
: "${LIB:?set LIB}"; : "${ORACLE:?set ORACLE}"; OUT=${OUT:-$PWD/models-out}; PY=${PY:-python3}
BL=${REPRO_BL:-"sh $M/build/blender.sh"}; mkdir -p "$OUT"; FAIL=0
j() { python3 -c "import json,sys;d=json.load(open(sys.argv[1]));print(eval(sys.argv[2]))" "$@"; }
T0=$(date +%s)

# 1 replay: the REAL golden glb (the path build.py could read under $LIB) is chmod 000 while both builds run, and its
# mode is restored by a trap on any exit; the probe reads that same path. A copy is kept for the hash compare.
SB=$OUT/sandbox; rm -rf "$SB"; mkdir -p "$SB"
GLB=$LIB/$(j "$G" "d['golden']['glb']"); WANT=$(j "$G" "d['golden']['glb_sha256']")
cp "$GLB" "$SB/golden.glb"
MODE=$(python3 -c "import os,sys;print(oct(os.stat(sys.argv[1]).st_mode & 0o7777)[2:])" "$GLB")
trap 'chmod "$MODE" "$GLB"' EXIT; trap 'chmod "$MODE" "$GLB"; exit 130' INT TERM HUP
chmod 000 "$GLB"
for i in 1 2; do
  $BL "$M/build/build.py" - -- --object "$G" --glb "$SB/run$i.glb" > "$SB/run$i.log" 2>&1 || echo "MODEL.replay.run$i build error (see $SB/run$i.log)"
done
if cat "$GLB" >/dev/null 2>&1; then echo "MODEL.replay golden glb $GLB was readable during the build FAIL"; FAIL=1
else echo "MODEL.replay golden glb $GLB unreadable during both builds PASS"; fi
chmod "$MODE" "$GLB"; trap - EXIT INT TERM HUP
H1=$(shasum -a 256 "$SB/run1.glb" | cut -c1-64); H2=$(shasum -a 256 "$SB/run2.glb" | cut -c1-64); HG=$(shasum -a 256 "$SB/golden.glb" | cut -c1-64)
for k in run1:$H1 run2:$H2 golden-file:$HG; do
  n=${k%%:*}; h=${k#*:}; [ "$h" = "$WANT" ] && r=PASS || { r=FAIL; FAIL=1; }
  echo "MODEL.replay.$n sha256=$h want=$WANT $r"
done
printf '{"run1":"%s","run2":"%s","golden_file":"%s","recorded":"%s"}\n' "$H1" "$H2" "$HG" "$WANT" > "$OUT/replay.json"
[ -n "${REPRO_STOP_AFTER_REPLAY:-}" ] && { [ $FAIL -eq 0 ] && echo "MODEL.replay-only PASS" || echo "MODEL.replay-only FAIL"; exit $FAIL; }

# 2 checks on the golden
R=$OUT/golden; mkdir -p "$R"
$BL "$M/build/build.py" - -- --object "$G" --blend "$R/model.blend" --cams "$GP/cams.json" --outdir "$R" --modes mask,normal > "$R/build.log" 2>&1
$BL "$M/checks/zebra.py" "$R/model.blend" -- --object "$G" --oracle "$ORACLE" --out "$R/zebra.json" 2>/dev/null | grep '^MODEL' || true
$PY "$M/checks/silhouette.py" --renders "$R" --photos "$GP" --oracle "$ORACLE" --out "$R/silhouette.json" --views all --gate heldout
$PY "$M/checks/budget.py" --glb "$SB/run1.glb" --object "$G" --oracle "$ORACLE" --out "$R/budget.json"
rm -f "$R/detail.json"
$PY "$M/checks/detail.py" --renders "$R" --photos "$GP" --params "$M/checks/detail.params.json" --out "$R/detail.json" --views all --gate heldout || FAIL=1
for c in zebra silhouette budget detail; do [ "$(j "$R/$c.json" "d['pass']")" = True ] || FAIL=1; done

# 3 mutants: each must turn its check red
for id in $(j "$G" "' '.join(m['id'] for m in d['checks']['mutants'])"); do
  MD=$OUT/mutant-$id; rm -rf "$MD"; $PY "$M/checks/mutate.py" --object "$G" --id "$id" --out "$MD" > /dev/null
  K=$(j "$MD/object.json" "next(m['kills'] for m in d['checks']['mutants'] if m['id']==d['mutant_of'])")
  case $K in
    zebra) $BL "$M/build/build.py" - -- --object "$MD/object.json" --blend "$MD/m.blend" > "$MD/build.log" 2>&1
           $BL "$M/checks/zebra.py" "$MD/m.blend" -- --object "$MD/object.json" --oracle "$ORACLE" --out "$MD/check.json" > /dev/null 2>&1 ;;
    silhouette|detail) python3 -c "import json,sys;c=json.load(open(sys.argv[1]));v=json.load(open(sys.argv[2]))['views'];c['cams']={k:x for k,x in c['cams'].items() if v.get(k,{}).get('heldout')};json.dump(c,open(sys.argv[3],'w'))" "$GP/cams.json" "$GP/views.json" "$MD/cams.json"
           $BL "$M/build/build.py" - -- --object "$MD/object.json" --cams "$MD/cams.json" --outdir "$MD" --modes mask,normal > "$MD/build.log" 2>&1
           if [ "$K" = detail ]; then $PY "$M/checks/detail.py" --renders "$MD" --photos "$GP" --params "$M/checks/detail.params.json" --out "$MD/check.json" --views heldout > /dev/null
           else $PY "$M/checks/silhouette.py" --renders "$MD" --photos "$GP" --oracle "$ORACLE" --out "$MD/check.json" --views heldout > /dev/null; fi ;;
    budget) $BL "$M/build/build.py" - -- --object "$MD/object.json" --glb "$MD/m.glb" > "$MD/build.log" 2>&1
           $PY "$M/checks/budget.py" --glb "$MD/m.glb" --object "$MD/object.json" --oracle "$ORACLE" --out "$MD/check.json" > /dev/null ;;
  esac
  P=$(j "$MD/check.json" "d['pass']" 2>/dev/null || echo missing)
  BASE=$(python3 -c "
import json,sys
d=json.load(open(sys.argv[1]))
print(all(v['pass'] for v in d['views'].values() if v.get('heldout')) if 'views' in d else d['pass'])" "$R/$K.json")
  if [ "$BASE" != True ]; then r="not-meaningful FAIL (the unmutated golden already fails $K)"; FAIL=1
  elif [ "$P" = False ]; then r="killed PASS"; else r="survived FAIL"; FAIL=1; fi
  S=$(python3 -c "
import json,sys
d=json.load(open(sys.argv[1]))
if 'regions' in d: print(' '.join(f\"{k}={v['p95_deg']}\" for k,v in d['regions'].items()))
elif d.get('check') == 'detail': print(' '.join(f\"{k}:detail={v.get('score')}\" for k,v in d['views'].items()), 'floor=%s' % d['params']['floor']['value'])
elif 'views' in d: print(' '.join(f\"{k}:iou={v.get('iou')},crease={v.get('edge_worst_px')}\" for k,v in d['views'].items()))
else: print('tris=%s' % d['tris'], ' '.join(f\"{k}={v['err_pct']}%\" for k,v in d['dims'].items()))" "$MD/check.json" 2>/dev/null)
  echo "MODEL.mutant.$id check=$K $S $r"
done
echo "MODEL.golden wall=$(( $(date +%s) - T0 ))s"

# 4 held-out rebuild
sh "$M/rebuild.sh" "$HO" "$OUT/heldout"; HR=$?
[ $HR -eq 1 ] && FAIL=1
if [ $FAIL -eq 1 ]; then echo "MODEL FAIL"; exit 1; fi
if [ $HR -eq 2 ]; then echo "MODEL BLOCKED (held-out photos)"; exit 2; fi
echo "MODEL PASS"
