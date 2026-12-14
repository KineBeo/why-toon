#!/bin/sh
# Golden reproduction (AC G11): the whole hero path, run fresh from the golden's photos with the golden cage hidden, must remake the golden.
# usage: sh checks/golden_repro.sh        env: GOLDEN_PHOTOS (folder with the golden photos, mask-<photo stem>.png, ignore-<photo stem>.png;
#        kept outside this repo), ORACLE (thresholds json; default written from $LANE/params.json), PY, OUT (default $TMPDIR/golden-repro)
# Inputs from golden/aventador/picks/: views.json (view key -> photo file), landmarks.json, curves2d.json, patches.json (topology only),
# object.json (wheels, sizes, zebra regions; "cage": "cage.json" is the one this run writes). golden/aventador/cage.json is made
# unreadable for the whole run (chmod 000, restored on exit), so no number can come from it.
# Steps: fit/landmarks.py check + coverage, fit/ba.py, fit/curves.py, fit/patches.py, checks/cage.py, checks/provenance.py,
# build.py at the held-out cameras, checks/silhouette.py (held-out), checks/budget.py (size).
# PASS: held-out IoU >= model_iou on every held-out view, crease <= model_edge_px, size within 1 %, cage and provenance PASS.
# The sha256 rebuild of the golden glb stays a separate check (repro.sh).
set -u; set -o pipefail 2>/dev/null || true
M=$(cd "$(dirname "$0")/.." && pwd); G=$M/golden/aventador; K=$G/picks; PY=${PY:-python3}
OUT=${OUT:-${TMPDIR:-/tmp}/golden-repro}; rm -rf "$OUT"; mkdir -p "$OUT"; W=$OUT/build; mkdir -p "$W"
GP=${GOLDEN_PHOTOS:-}
[ -n "$GP" ] && [ -d "$GP" ] || { echo "MODEL.golden_repro GOLDEN_PHOTOS not set or missing (the golden photos stay in the film, never in this repo) FAIL"; exit 1; }
for f in views.json landmarks.json curves2d.json patches.json object.json; do
  [ -f "$K/$f" ] || { echo "MODEL.golden_repro picks/$f missing: the golden picks are not complete FAIL"; exit 1; }
  cp "$K/$f" "$W/"
done
chmod 000 "$G/cage.json"; trap 'chmod 644 "$G/cage.json"' EXIT INT TERM
cat "$G/cage.json" > /dev/null 2>&1 && { echo "MODEL.golden_repro the golden cage is still readable FAIL"; exit 1; }
echo "MODEL.golden_repro.hidden golden/aventador/cage.json unreadable during the run PASS"
"$PY" - "$W" "$GP" <<'PY' || exit 1
import json, os, shutil, sys
w, gp = sys.argv[1:3]; V = json.load(open(f'{w}/views.json'))
for k, v in V['views'].items():
    ph = v['photo']; st = os.path.splitext(ph)[0]
    if not os.path.exists(f'{gp}/{ph}'): sys.exit(f'MODEL.golden_repro photo {ph} not in GOLDEN_PHOTOS FAIL')
    shutil.copy(f'{gp}/{ph}', f"{w}/{v['img']}")
    for kind in ('mask', 'ignore'):
        src = f'{gp}/{kind}-{st}.png'
        if os.path.exists(src): shutil.copy(src, f"{w}/{kind}-{v['stem']}.png"); v[kind] = f"{kind}-{v['stem']}.png"
        elif kind == 'mask': sys.exit(f'MODEL.golden_repro {src} missing FAIL')
json.dump(V, open(f'{w}/views.json', 'w'), indent=1)
print(f"MODEL.golden_repro.photos views={len(V['views'])} heldout={sum(1 for v in V['views'].values() if v.get('heldout'))}")
PY
if [ -z "${ORACLE:-}" ]; then ORACLE=$OUT/thresholds.json
  "$PY" -c "import json,sys;d=json.load(open(sys.argv[1]));json.dump({'thresholds':[{'id':v['oracle_id'],'value':v['value'],'source':v['source']} for v in d.values() if isinstance(v,dict) and 'oracle_id' in v]},open(sys.argv[2],'w'))" "${LANE:?set ORACLE or LANE}/params.json" "$ORACLE"; fi
FAIL=0
"$PY" "$M/fit/landmarks.py" check --build "$W" --preview "$OUT/landmarks" | grep -v preview || FAIL=1
"$PY" "$M/fit/landmarks.py" coverage --build "$W" || FAIL=1
"$PY" "$M/fit/ba.py" --build "$W" --report | tail -1 || FAIL=1
"$PY" "$M/fit/curves.py" --build "$W" | tail -1 || FAIL=1
"$PY" "$M/fit/patches.py" --build "$W" || { echo "MODEL.golden_repro no cage FAIL"; exit 1; }
"$PY" "$M/checks/cage.py" --cage "$W/cage.json" | tail -1 || FAIL=1
"$PY" "$M/checks/provenance.py" --cage "$W/cage.json" | tail -1 || FAIL=1
"$PY" -c "import json,sys;c=json.load(open(sys.argv[1]));v=json.load(open(sys.argv[2]))['views'];c['cams']={k:x for k,x in c['cams'].items() if v[k].get('heldout')};json.dump(c,open(sys.argv[3],'w'))" "$W/cams.json" "$W/views.json" "$OUT/cams-heldout.json"
sh "$M/build/blender.sh" "$M/build/build.py" - -- --object "$W/object.json" --glb "$OUT/repro.glb" --cams "$OUT/cams-heldout.json" --outdir "$OUT/r" --modes mask,normal > "$OUT/build.log" 2>&1 || { echo "MODEL.golden_repro build error ($OUT/build.log) FAIL"; exit 1; }
"$PY" "$M/checks/silhouette.py" --renders "$OUT/r" --photos "$W" --oracle "$ORACLE" --out "$OUT/silhouette.json" --views heldout || FAIL=1
"$PY" "$M/checks/budget.py" --glb "$OUT/repro.glb" --object "$W/object.json" --oracle "$ORACLE" --out "$OUT/budget.json" | grep size || FAIL=1
[ "$("$PY" -c "import json;print(json.load(open('$OUT/budget.json'))['pass'])")" = True ] || FAIL=1
R=$("$PY" -c "import json;s=json.load(open('$OUT/silhouette.json'))['views'];print(' '.join(f\"{k}:iou={v['iou']},crease={v['edge_worst_px']}\" for k,v in s.items()))")
[ $FAIL -eq 0 ] && { echo "MODEL.golden_repro held-out $R PASS ($OUT)"; exit 0; }
echo "MODEL.golden_repro held-out $R FAIL ($OUT)"; exit 1
