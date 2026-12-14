#!/bin/sh
# Held-out rebuild: sh models/rebuild.sh <pool id | photo folder | draw> <out dir>   (draw = pool[HEAD commit hash mod pool size])     (env: LIB, ORACLE, PY, HELDOUT_PHOTOS)
# A photo folder holds: views.json (>= the oracle's view count, the held-out ones marked "heldout": true, "started_at" = ISO time the
# rebuild started from these photos; optional "rebuild": {"started_at", "prior_min"} = a later rebuild's start and the minutes the earlier builds took), the photos, mask-*.png, ignore-*.png, cams.json (fitted cameras: models/fit/fitcam.py on the
# non-held-out views), lines.json (traced crease lines of the held-out views) and object.json + its cage (authored from the
# non-held-out views only). The held-out views are scored only here, never seen by the fit.
# Exit 0 PASS, 1 FAIL, 2 BLOCKED (no photos).
set -u
M=$(cd "$(dirname "$0")" && pwd); HO=$1; OUT=$2; PY=${PY:-python3}; mkdir -p "$OUT"
NEED=$(MODELS=$M python3 - "$ORACLE" "$HO" <<'PY'
import json, sys, re, os
o = json.load(open(sys.argv[1])); ho = sys.argv[2]
pool = {p['id']: p for p in o['heldout_pool']}
if ho == 'draw':
    import subprocess
    h = subprocess.run(['git', '-C', os.environ['MODELS'], 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
    ho = o['heldout_pool'][int(h, 16) % len(o['heldout_pool'])]['id']
pid = ho if ho in pool else os.path.basename(ho.rstrip('/'))
p = pool.get(pid)
if not p and os.path.isfile(os.path.join(ho, 'views.json')):  # control run on a non-pool object: the strictest pool need applies
    pid = json.load(open(os.path.join(ho, 'views.json'))).get('object', pid)
    need = max((tuple(int(x) for x in re.findall(r'\d+', q['photo_need'])) for q in pool.values()))
    p = {'name': pid + ' (control, not a pool object)', 'shape_class': '-', 'photo_need': f'>={need[0]} views incl. {need[1]} held out'}
if not p: print(f'UNKNOWN {pid} not in heldout_pool {sorted(pool)}'); sys.exit()
n = [int(x) for x in re.findall(r'\d+', p['photo_need'])]
print(f"{pid}|{n[0]}|{n[1]}|{p['name']}|{p['shape_class']}|{p['photo_need']}")
PY
)
case $NEED in UNKNOWN*) echo "MODEL.heldout $NEED FAIL"; exit 1;; esac
ID=$(echo "$NEED" | cut -d'|' -f1); NV=$(echo "$NEED" | cut -d'|' -f2); NH=$(echo "$NEED" | cut -d'|' -f3)
if [ -d "$HO" ]; then PH=$HO; else PH=${HELDOUT_PHOTOS:-/nonexistent}/$ID; fi
if [ ! -f "$PH/views.json" ]; then
  echo "MODEL.heldout.$ID photos missing at $PH: need $(echo "$NEED" | cut -d'|' -f6) of a $(echo "$NEED" | cut -d'|' -f4) ($(echo "$NEED" | cut -d'|' -f5)); folder layout in models/rebuild.sh BLOCKED"
  exit 2
fi
python3 - "$PH" "$NV" "$NH" <<'PY' || exit 1
import json, sys, os
ph, nv, nh = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
V = json.load(open(f'{ph}/views.json'))['views']; C = json.load(open(f'{ph}/cams.json'))['cams']
bad = [k for k, v in V.items() for f in ('img', 'mask') if not os.path.exists(f"{ph}/{v[f]}")] + [k for k in V if k not in C]
held = [k for k, v in V.items() if v.get('heldout')]
ok = len(V) >= nv and len(held) >= nh and not bad and os.path.exists(f'{ph}/object.json')
print(f"MODEL.heldout.photos views={len(V)} (>= {nv}) heldout={len(held)} (>= {nh}) missing={bad} object={'yes' if os.path.exists(ph + '/object.json') else 'no'} {'PASS' if ok else 'FAIL'}")
sys.exit(0 if ok else 1)
PY
T0=$(date +%s); FAIL=0
python3 -c "import json,sys;c=json.load(open(sys.argv[1]));v=json.load(open(sys.argv[2]))['views'];c['cams']={k:x for k,x in c['cams'].items() if v[k].get('heldout')};json.dump(c,open(sys.argv[3],'w'))" "$PH/cams.json" "$PH/views.json" "$OUT/cams-heldout.json"
sh "$M/build/blender.sh" "$M/build/build.py" - -- --object "$PH/object.json" --glb "$OUT/$ID.glb" --blend "$OUT/model.blend" --cams "$OUT/cams-heldout.json" --outdir "$OUT" --modes mask,normal > "$OUT/build.log" 2>&1
$PY "$M/checks/silhouette.py" --renders "$OUT" --photos "$PH" --oracle "$ORACLE" --out "$OUT/silhouette.json" --views heldout --expect "$NH" || true
[ "$(python3 -c "import json;print(json.load(open('$OUT/silhouette.json'))['pass'])")" = True ] || FAIL=1
rm -f "$OUT/detail.json"
$PY "$M/checks/detail.py" --renders "$OUT" --photos "$PH" --params "$M/checks/detail.params.json" --out "$OUT/detail.json" --views heldout --expect "$NH" || FAIL=1
[ "$(python3 -c "import json;print(json.load(open('$OUT/detail.json'))['pass'])")" = True ] || FAIL=1
python3 -c "import json;o=json.load(open('$PH/object.json'));exit(0 if 'zebra' in o.get('checks',{}) else 1)" && {
  sh "$M/build/blender.sh" "$M/checks/zebra.py" "$OUT/model.blend" -- --object "$PH/object.json" --oracle "$ORACLE" --out "$OUT/zebra.json" 2>/dev/null | grep '^MODEL'
  [ "$(python3 -c "import json;print(json.load(open('$OUT/zebra.json'))['pass'])")" = True ] || FAIL=1; }
python3 -c "import json;o=json.load(open('$PH/object.json'));exit(0 if 'size' in o.get('checks',{}) else 1)" && {
  $PY "$M/checks/budget.py" --glb "$OUT/$ID.glb" --object "$PH/object.json" --oracle "$ORACLE" --out "$OUT/budget.json"
  [ "$(python3 -c "import json;print(json.load(open('$OUT/budget.json'))['pass'])")" = True ] || FAIL=1; }
python3 - "$PH" "$ORACLE" "$T0" "$OUT/$ID.glb" <<'PY' || FAIL=1
import json, sys, os, datetime
ph, orc, t0, glb = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
lim = next(t for t in json.load(open(orc))['thresholds'] if t['id'] == 'MODEL_TIME')
VJ = json.load(open(f'{ph}/views.json')); rb = VJ.get('rebuild')  # a rebuild: minutes of the earlier builds + this one's start to glb
st = rb['started_at'] if rb else VJ.get('started_at'); prior = rb['prior_min'] if rb else 0
end = os.path.getmtime(glb) if os.path.exists(glb) else None
mins = prior + (end - datetime.datetime.fromisoformat(st).timestamp()) / 60 if st and end else None
ok = mins is not None and mins <= lim['value']
print(f"MODEL.heldout.time photos_to_glb_min={None if mins is None else round(mins, 1)} (<= {lim['value']}) prior_min={prior} harness_s={int(end - t0) if end else None} {'PASS' if ok else 'FAIL'}")
sys.exit(0 if ok else 1)
PY
[ $FAIL -eq 0 ] && echo "MODEL.heldout PASS" && exit 0
echo "MODEL.heldout FAIL"; exit 1
