"""Triangle budget and real-world size of a built glb (the delivered file, read after the build).
usage: python3 models/checks/budget.py --glb <file.glb> --object <object.json> --oracle <oracle.json> --out <json>
Triangles <= oracle TRIS. Size: each dimension in object.checks.size.dims within tol_pct of its cited value; glb axes = object frame
(x left, y up, z forward). A dimension's box skips the meshes its 'exclude' list names (substring match)."""
import sys, json, struct
import numpy as np

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
O = json.load(open(a['--object'])); SZ = O['checks']['size']
TH = {t['id']: t for t in json.load(open(a['--oracle']))['thresholds']}
b = open(a['--glb'], 'rb').read()
n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n])
tris = 0; boxes = {}


def quat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


for nd in J['nodes']:
    if 'mesh' not in nd:
        continue
    me = J['meshes'][nd['mesh']]
    R = quat(nd.get('rotation', [0, 0, 0, 1])) * np.array(nd.get('scale', [1, 1, 1])); t = np.array(nd.get('translation', [0, 0, 0]))
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    for pr in me['primitives']:
        tris += (J['accessors'][pr['indices']]['count'] if 'indices' in pr else J['accessors'][pr['attributes']['POSITION']]['count']) // 3
        ac = J['accessors'][pr['attributes']['POSITION']]
        mn, mx = np.array(ac['min']), np.array(ac['max'])
        corners = np.array([[x, y, z] for x in (mn[0], mx[0]) for y in (mn[1], mx[1]) for z in (mn[2], mx[2])]) @ R.T + t
        lo, hi = np.minimum(lo, corners.min(0)), np.maximum(hi, corners.max(0))
    boxes[nd.get('name', me.get('name'))] = (lo, hi)
res = {'check': 'budget', 'tris': int(tris), 'tris_max': TH['TRIS']['value'], 'tris_src': TH['TRIS']['source'], 'dims': {}, 'tol_pct': SZ['tol_pct'], 'tol_src': SZ['tol_src']}
res['tris_pass'] = tris <= TH['TRIS']['value']
print(f"MODEL.budget.tris n={len(boxes)} tris={tris} (<= {TH['TRIS']['value']}) {'PASS' if res['tris_pass'] else 'FAIL'}")
ok = res['tris_pass']
for k, d in sorted(SZ['dims'].items()):
    sel = [v for nm, v in boxes.items() if not any(x in nm for x in d.get('exclude', []))]
    lo = np.min([v[0] for v in sel], 0); hi = np.max([v[1] for v in sel], 0)
    val = float(hi[d['axis']] - lo[d['axis']]); err = 100 * (val - d['value']) / d['value']
    p = abs(err) <= SZ['tol_pct']; ok = ok and p
    res['dims'][k] = {'model': round(val, 4), 'cited': d['value'], 'err_pct': round(err, 2), 'pass': p}
    print(f"MODEL.budget.size.{k} model={val:.4f} cited={d['value']} err={err:+.2f}% (<= {SZ['tol_pct']}%) {'PASS' if p else 'FAIL'}")
res['samples'] = len(res['dims']) + 1; res['expected'] = len(SZ['dims']) + 1
res['pass'] = ok and len(boxes) > 0 and res['samples'] >= res['expected']
json.dump(res, open(a['--out'], 'w'), indent=1)
