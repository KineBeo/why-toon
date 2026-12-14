"""IoU and crease distance of a built model against a photo folder.
usage: python models/checks/silhouette.py --renders <dir with <view>-mask.png, <view>-normal.png> --photos <photo folder> --oracle <oracle.json> --out <json> [--views heldout|all] [--gate all|heldout]
--gate heldout: every selected view is measured and printed, only held-out views can fail the check (AC-11 G9 scores held-out views).
The renders come from build.py --cams <photos>/cams.json --modes mask,normal. Edge pixels of the render = silhouette border plus pixels
where the camera-space normal turns by more than crease_deg within step_px (params in the photo folder's views.json or the defaults below,
which are the round-3 values of P3-blender/fit/measure.json). Line distance = mean distance of a traced photo line to the nearest render
edge pixel, at 1000 px photo width. A view is a sample; a check with fewer samples than expected fails.
A view without traced crease lines (no lines.json, or none for its photo) gets crease_max_px=None and FAILs: the crease check is never off."""
import sys, json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
ph = a['--photos']; rd = a['--renders']
VW = json.load(open(f'{ph}/views.json'))
TH = {t['id']: t for t in json.load(open(a['--oracle']))['thresholds']}
EP = VW.get('edge_params', {'crease_deg': 12, 'step_px': 2, 'src': '$OUT_DIR/P3-blender/fit/measure.json (round 3 B2)'})
L = json.load(open(f'{ph}/lines.json'))['photos'] if os.path.exists(f'{ph}/lines.json') else {}
which = a.get('--views', 'heldout')
views = {k: v for k, v in VW['views'].items() if which == 'all' or v.get('heldout')}
for k, v in views.items():
    if not v.get('stem'): sys.exit(f"MODEL.silhouette views.json: view '{k}' has no 'stem' (the photo file name without extension; the mask is mask-<stem>.png)")


def edges(v, size):
    m = np.asarray(Image.open(f'{rd}/{v}-mask.png').convert('RGBA').resize(size, Image.NEAREST))[..., 3] > 127
    border = m ^ nd.binary_erosion(m)
    if not os.path.exists(f'{rd}/{v}-normal.png'):
        return m, border
    raw = np.asarray(Image.open(f'{rd}/{v}-normal.png').resize(size, Image.NEAREST))
    n = raw[..., :3].astype(float) / (65535 if raw.dtype == np.uint16 else 255) * 2 - 1
    n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-9
    s = int(EP['step_px']); ang = np.zeros(m.shape)
    for dy, dx in [(0, s), (s, 0), (s, s), (s, -s)]:
        c = np.clip((n * np.roll(n, (dy, dx), (0, 1))).sum(2), -1, 1)
        ang = np.maximum(ang, np.degrees(np.arccos(c)))
    return m, ((ang > EP['crease_deg']) & nd.binary_erosion(m, iterations=s + 1)) | border


def densify(pl):
    pts = []
    for p, q in zip(pl, pl[1:]):
        k = max(2, int(np.hypot(q[0] - p[0], q[1] - p[1])))
        pts += [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for t in np.linspace(0, 1, k, endpoint=False)]
    return np.array(pts + [tuple(pl[-1])])


res = {'check': 'silhouette', 'views': {}, 'iou_min': TH['IOU']['value'], 'edge_max_px': TH['EDGE']['value'],
       'src': {'iou': TH['IOU']['source'], 'edge': TH['EDGE']['source']}, 'select': which}
ok = True
for k, v in sorted(views.items()):
    if not os.path.exists(f'{rd}/{k}-mask.png'):
        res['views'][k] = {'missing': True, 'pass': False}; ok = False; continue
    photo = Image.open(f"{ph}/{v['img']}").convert('RGB'); size = photo.size
    mk = np.asarray(Image.open(f"{ph}/{v['mask']}").convert('L')) > 127
    ig = np.asarray(Image.open(f"{ph}/{v['ignore']}").convert('L')) > 127 if v.get('ignore') else np.zeros_like(mk)
    m, E = edges(k, size)
    iou = float(((m & mk) & ~ig).sum() / max(1, ((m | mk) & ~ig).sum()))
    r = {'iou': round(iou, 4), 'heldout': bool(v.get('heldout')), 'lines': {}}
    dt = nd.distance_transform_edt(~E); sc = 1000 / size[0]
    for nm, pl in sorted(L.get(v['stem'], {}).get('lines', {}).items()):
        p = densify(pl)
        d = dt[np.clip(p[:, 1].round().astype(int), 0, size[1] - 1), np.clip(p[:, 0].round().astype(int), 0, size[0] - 1)] * sc
        r['lines'][nm] = round(float(d.mean()), 2)
    r['edge_worst_px'] = max(r['lines'].values()) if r['lines'] else None
    # B2: a view with no traced crease line (lines.json missing, or no line for this photo) has no crease value: FAIL, never a pass
    r['pass'] = iou >= TH['IOU']['value'] and bool(r['lines']) and all(x <= TH['EDGE']['value'] for x in r['lines'].values())
    gate = a.get('--gate', 'all') == 'all' or r['heldout']
    r['gated'] = gate
    ok = ok and (r['pass'] or not gate)
    o = np.asarray(photo).astype(float); mm = mk & ~ig; aa = m & ~ig
    o[aa & ~mm] = o[aa & ~mm] * 0.4 + np.array([255, 0, 0]) * 0.6
    o[~aa & mm] = o[~aa & mm] * 0.4 + np.array([0, 0, 255]) * 0.6
    o[E] = [255, 230, 0]
    im = Image.fromarray(o.astype(np.uint8)); d = ImageDraw.Draw(im)
    for pl in L.get(v['stem'], {}).get('lines', {}).values():
        d.line([tuple(q) for q in pl], fill=(40, 255, 40), width=2)
    d.text((10, 10), f"{k} IoU {iou:.4f} lines max {r['edge_worst_px']}", fill=(255, 255, 255))
    im.save(f'{rd}/{k}-overlay.png')
    res['views'][k] = r
    print(f"MODEL.silhouette.{k} heldout={r['heldout']} iou={r['iou']} (>= {TH['IOU']['value']}) crease_max_px={r['edge_worst_px']} (<= {TH['EDGE']['value']}) {'PASS' if r['pass'] else ('FAIL' if gate else 'WARN (fit view, not gated)')}")
exp = int(a.get('--expect', 2 if which == 'heldout' else len(VW['views'])))
res['samples'] = len(res['views']); res['expected'] = exp
res['pass'] = ok and res['samples'] >= exp
print(f"MODEL.silhouette n={res['samples']} expected>={exp} {'PASS' if res['pass'] else 'FAIL'}")
json.dump(res, open(a['--out'], 'w'), indent=1)
