#!/bin/sh
# Photo curve (AC G9): does every added photo make the model better?
# usage: sh checks/photo_curve.sh <id> <counts, e.g. 3,5,8,all> [<version>]      env: HERO_ROOT (folder of <id>/<version>/, default $LANE/hero),
#        ORACLE (thresholds json; default: written from $LANE/params.json model_* like check.sh), PY, OUT (default $TMPDIR/photo-curve-<id>)
# For each count k: a copy of build/ keeps the first k fit photos (views.json "photo_order", else the fit view keys in order) and every
# held-out photo; landmarks and traces of the dropped photos are removed. Then the hero path runs on the copy: fit/ba.py, fit/curves.py,
# fit/patches.py --partial 1 (a patch whose curve is now seen on < 2 photos is left out), build.py at the held-out cameras,
# checks/silhouette.py on the held-out views. The same held-out views score every count.
# Prints one table row per count, MODEL.photo_curve ... PASS|FAIL and writes photo-curve.png (IoU and crease px against photo count).
# PASS: IoU never drops by more than 0.005 and crease px never rises by more than 0.5 px from one count to the next (AC G9 margin,
# only when the next count recovers it), and the all-photos build beats the 3-photo build on both.
set -u; set -o pipefail 2>/dev/null || true
M=$(cd "$(dirname "$0")/.." && pwd); ID=${1:?id}; COUNTS=${2:-3,5,8,all}; PY=${PY:-python3}
HR=${HERO_ROOT:-${LANE:?set HERO_ROOT or LANE}/hero}
VER=${3:-$(ls "$HR/$ID" | grep -E '^v[0-9]+$' | sort | tail -1)}; B=$HR/$ID/$VER/build
OUT=${OUT:-${TMPDIR:-/tmp}/photo-curve-$ID}; rm -rf "$OUT"; mkdir -p "$OUT"
if [ -z "${ORACLE:-}" ]; then ORACLE=$OUT/thresholds.json
  "$PY" -c "import json,sys;d=json.load(open(sys.argv[1]));json.dump({'thresholds':[{'id':v['oracle_id'],'value':v['value'],'source':v['source']} for v in d.values() if isinstance(v,dict) and 'oracle_id' in v]},open(sys.argv[2],'w'))" "$LANE/params.json" "$ORACLE"; fi
for k in $(echo "$COUNTS" | tr ',' ' '); do
  W=$OUT/n-$k; mkdir -p "$W"
  for f in "$B"/*; do ln -sf "$f" "$W/"; done
  for f in views.json landmarks.json curves2d.json cams.json points3d.json curves3d.json cage.json lines.json; do rm -f "$W/$f"; done
  "$PY" - "$B" "$W" "$k" <<'PY'
import json, sys
b, w, k = sys.argv[1:4]
V = json.load(open(f'{b}/views.json')); views = V['views']
order = V.get('photo_order') or [x for x in views if not views[x].get('heldout')]
fit = [x for x in order if not views[x].get('heldout')]
keep = set(fit if k == 'all' else fit[:int(k)]) | {x for x in views if views[x].get('heldout')}
V['views'] = {x: v for x, v in views.items() if x in keep}; json.dump(V, open(f'{w}/views.json', 'w'), indent=1)
L = json.load(open(f'{b}/landmarks.json')); L['views'] = {x: v for x, v in L['views'].items() if x in keep}; json.dump(L, open(f'{w}/landmarks.json', 'w'), indent=1)
C = json.load(open(f'{b}/curves2d.json'))
for c in C['curves'].values(): c['traces'] = {t: p for t, p in c['traces'].items() if t.removesuffix('_m') in keep}
C['curves'] = {n: c for n, c in C['curves'].items() if c['traces']}
json.dump(C, open(f'{w}/curves2d.json', 'w'), indent=1)
print(f"photos {k}: fit {sorted(set(fit) & keep)} held out {sorted(x for x in keep if views[x].get('heldout'))}")
PY
  { "$PY" "$M/fit/ba.py" --build "$W" --report; "$PY" "$M/fit/curves.py" --build "$W"; "$PY" "$M/fit/patches.py" --build "$W" --partial 1; } > "$W/fit.log" 2>&1
  "$PY" -c "import json,sys;c=json.load(open(sys.argv[1]));v=json.load(open(sys.argv[2]))['views'];c['cams']={x:y for x,y in c['cams'].items() if v[x].get('heldout')};json.dump(c,open(sys.argv[3],'w'))" "$W/cams.json" "$W/views.json" "$W/cams-heldout.json" 2>>"$W/fit.log"
  if [ -f "$W/cage.json" ] && [ -f "$W/object.json" ]; then
    sh "$M/build/blender.sh" "$M/build/build.py" - -- --object "$W/object.json" --cams "$W/cams-heldout.json" --outdir "$W/r" --modes mask,normal > "$W/build.log" 2>&1
    "$PY" "$M/checks/silhouette.py" --renders "$W/r" --photos "$W" --oracle "$ORACLE" --out "$W/silhouette.json" --views heldout > "$W/silhouette.txt" 2>&1
  fi
  "$PY" - "$W" "$k" "$OUT/rows.json" <<'PY'
import json, os, re, sys
w, k, rp = sys.argv[1:4]; rows = json.load(open(rp)) if os.path.exists(rp) else []
log = open(f'{w}/fit.log').read()
ba = re.search(r'reproj mean fit=([\d.]+)', log); left = re.search(r'left_out=(\d+)', log); ref = re.search(r'refused_or_failed=(\d+)', log)
r = {'photos': k, 'ba_px': float(ba.group(1)) if ba else None, 'curves_refused': int(ref.group(1)) if ref else None, 'patches_left_out': int(left.group(1)) if left else None}
s = json.load(open(f'{w}/silhouette.json'))['views'] if os.path.exists(f'{w}/silhouette.json') else {}
if s:
    r['iou'] = {v: x.get('iou', 0) for v, x in s.items()}; r['crease'] = {v: x.get('edge_worst_px') for v, x in s.items()}
    r['iou_mean'] = round(sum(r['iou'].values()) / len(r['iou']), 4)
    cr = [x for x in r['crease'].values()]; r['crease_max'] = None if None in cr or not cr else max(cr)
else:
    r['iou_mean'], r['crease_max'] = 0.0, None
rows.append(r); json.dump(rows, open(rp, 'w'), indent=1)
PY
  "$PY" -c "import json,sys;r=json.load(open(sys.argv[1]))[-1];print('MODEL.photo_curve.row photos=%s ba_px=%s curves_refused=%s patches_left_out=%s iou_mean=%s iou=%s crease_max_px=%s' % (r['photos'],r['ba_px'],r['curves_refused'],r['patches_left_out'],r['iou_mean'],r.get('iou'),r['crease_max']))" "$OUT/rows.json"
done
"$PY" - "$OUT/rows.json" "$OUT/photo-curve.png" <<'PY'
import json, sys
from PIL import Image, ImageDraw
R = json.load(open(sys.argv[1])); bad = []
cr = lambda r: r['crease_max'] if r['crease_max'] is not None else 99.0
print('| photos | BA px | curves refused | patches left out | held-out IoU mean | crease max px |')
print('|---|---|---|---|---|---|')
for r in R: print(f"| {r['photos']} | {r['ba_px']} | {r['curves_refused']} | {r['patches_left_out']} | {r['iou_mean']} | {r['crease_max']} |")
for i, (a, b) in enumerate(zip(R, R[1:])):
    nxt = R[i + 2] if i + 2 < len(R) else None
    di, dc = b['iou_mean'] - a['iou_mean'], cr(b) - cr(a)
    if di < 0 and not (di >= -0.005 and nxt and nxt['iou_mean'] >= a['iou_mean']): bad.append(f"IoU drops {a['photos']} -> {b['photos']}")
    if dc > 0 and not (dc <= 0.5 and nxt and cr(nxt) <= cr(a)): bad.append(f"crease rises {a['photos']} -> {b['photos']}")
if len(R) >= 2 and not (R[-1]['iou_mean'] > R[0]['iou_mean'] and cr(R[-1]) < cr(R[0])): bad.append('the last count does not beat the first on both')
W, H = 900, 420; im = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(im)
x0, x1, y0, y1 = 70, W - 70, 40, H - 60; n = len(R)
X = lambda i: x0 + (x1 - x0) * i / max(n - 1, 1)
d.rectangle([x0, y0, x1, y1], outline=(180, 180, 180))
iy = lambda v: y1 - (y1 - y0) * (max(0.6, min(1.0, v)) - 0.6) / 0.4
cy = lambda v: y1 - (y1 - y0) * min(v, 30) / 30
d.line([(x0, iy(0.95)), (x1, iy(0.95))], fill=(120, 160, 255)); d.text((x1 + 4, iy(0.95) - 6), 'IoU 0.95', fill=(60, 90, 200))
d.line([(x0, cy(8)), (x1, cy(8))], fill=(255, 170, 120)); d.text((x1 + 4, cy(8) - 6), 'crease 8 px', fill=(200, 90, 40))
for i, r in enumerate(R):
    d.text((X(i) - 10, y1 + 10), str(r['photos']), fill='black')
    d.ellipse([X(i) - 5, iy(r['iou_mean']) - 5, X(i) + 5, iy(r['iou_mean']) + 5], fill=(40, 80, 220)); d.text((X(i) + 8, iy(r['iou_mean']) - 14), f"{r['iou_mean']:.3f}", fill=(40, 80, 220))
    d.rectangle([X(i) - 5, cy(cr(r)) - 5, X(i) + 5, cy(cr(r)) + 5], fill=(220, 100, 40)); d.text((X(i) + 8, cy(cr(r)) + 4), f"{r['crease_max']}", fill=(220, 100, 40))
    if i: d.line([(X(i - 1), iy(R[i - 1]['iou_mean'])), (X(i), iy(r['iou_mean']))], fill=(40, 80, 220), width=2); d.line([(X(i - 1), cy(cr(R[i - 1]))), (X(i), cy(cr(r)))], fill=(220, 100, 40), width=2)
d.text((x0, 12), 'held-out IoU mean (blue, 0.6-1.0) and crease max px (orange, 0-30) against photos used', fill='black'); d.text((W // 2 - 30, H - 25), 'photos', fill='black')
im.save(sys.argv[2])
print(f"MODEL.photo_curve counts={'>'.join(str(r['photos']) for r in R)} chart={sys.argv[2]} {'PASS' if not bad else 'FAIL ' + '; '.join(bad)}")
PY
