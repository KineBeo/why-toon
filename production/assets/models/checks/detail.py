"""Detail inside the silhouette: do the model's own lines (creases of the normal render) fall on the photo's lines?
usage: python models/checks/detail.py --renders <dir with <view>-mask.png, <view>-normal.png> --photos <photo folder> --params <detail.params.json>
       --out <json> [--views heldout|all] [--gate heldout|all] [--expect n] [--floor-from <json of an earlier run>]
G9's silhouette check only sees the outline, so a plain slab with the right outline passes it. This check looks inside it:
 interior   = photo mask minus ignore mask, eroded by erode_px (the outline itself is the silhouette check's job);
 photo line = grey photo blurred by blur_px, gradient magnitude over photo_edge_rel x its p99 inside the interior;
 model line = pixels where the camera-space normal turns by more than crease_deg within step_px (as models/checks/silhouette.py),
              plus the lines of the model's grey head-light shading (normal . towards the camera, which is -z in the camera-space normal render, 0-255), blurred the same, gradient over shade_edge:
              a rounded edge has no crease but turns light into shade the way the photo does;
 recall     = share of photo-line pixels with a model line within tol_px; precision = the same the other way; score = F1.
Pixel sizes are at 1000 px photo width. The floor comes from the params file (its source names the golden it was measured on);
a view with no model line inside scores 0. A view is a sample; fewer samples than expected fails the check."""
import sys, json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
ph, rd = a['--photos'], a['--renders']
VW = json.load(open(f'{ph}/views.json'))
PR = json.load(open(a['--params']))
P = {k: v['value'] for k, v in PR.items() if isinstance(v, dict) and 'value' in v}
EP = VW.get('edge_params', {'crease_deg': P['crease_deg'], 'step_px': P['step_px']})
which = a.get('--views', 'heldout')
views = {k: v for k, v in VW['views'].items() if which == 'all' or v.get('heldout')}


def model_lines(v, size):
    m = np.asarray(Image.open(f'{rd}/{v}-mask.png').convert('RGBA').resize(size, Image.NEAREST))[..., 3] > 127
    raw = np.asarray(Image.open(f'{rd}/{v}-normal.png').resize(size, Image.NEAREST))
    n = raw[..., :3].astype(float) / (65535 if raw.dtype == np.uint16 else 255) * 2 - 1
    n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-9
    s = int(EP['step_px']); ang = np.zeros(m.shape)
    for dy, dx in [(0, s), (s, 0), (s, s), (s, -s)]:
        c = np.clip((n * np.roll(n, (dy, dx), (0, 1))).sum(2), -1, 1)
        ang = np.maximum(ang, np.degrees(np.arccos(c)))
    shade = nd.gaussian_filter(np.clip(-n[..., 2], 0, 1) * 255, P['blur_px'] * size[0] / 1000)
    sm = np.hypot(nd.sobel(shade, 0), nd.sobel(shade, 1))
    return m, ((ang > EP['crease_deg']) | (sm > P['shade_edge'])) & m


res = {'check': 'detail', 'views': {}, 'select': which, 'params': {k: PR[k] for k in PR if isinstance(PR[k], dict)}}
floor = P['floor']
ok = True
for k, v in sorted(views.items()):
    if not os.path.exists(f'{rd}/{k}-normal.png'):
        res['views'][k] = {'missing': True, 'pass': False}; ok = False; continue
    photo = Image.open(f"{ph}/{v['img']}").convert('L'); size = photo.size; sc = size[0] / 1000
    mk = np.asarray(Image.open(f"{ph}/{v['mask']}").convert('L')) > 127
    ig = np.asarray(Image.open(f"{ph}/{v['ignore']}").convert('L')) > 127 if v.get('ignore') else np.zeros_like(mk)
    m, E = model_lines(k, size)
    inner = nd.binary_erosion(mk & ~ig, iterations=max(1, round(P['erode_px'] * sc)))
    g = nd.gaussian_filter(np.asarray(photo).astype(float), P['blur_px'] * sc)
    mag = np.hypot(nd.sobel(g, 0), nd.sobel(g, 1))
    t = P['photo_edge_rel'] * np.percentile(mag[inner], 99) if inner.any() else np.inf
    Pe = (mag > t) & inner; Em = E & inner
    tol = P['tol_px'] * sc
    if Pe.sum() == 0 or Em.sum() == 0:
        rec = pre = f1 = 0.0
    else:
        rec = float((nd.distance_transform_edt(~Em)[Pe] <= tol).mean())
        pre = float((nd.distance_transform_edt(~Pe)[Em] <= tol).mean())
        f1 = 2 * rec * pre / (rec + pre) if rec + pre else 0.0
    r = {'heldout': bool(v.get('heldout')), 'recall': round(rec, 4), 'precision': round(pre, 4), 'score': round(f1, 4),
         'photo_line_px': int(Pe.sum()), 'model_line_px': int(Em.sum()), 'floor': floor}
    r['pass'] = f1 >= floor
    gate = a.get('--gate', 'heldout') == 'all' or r['heldout']
    r['gated'] = gate
    ok = ok and (r['pass'] or not gate)
    # overlay: photo grey, photo lines blue, model lines on a photo line green, model lines off any photo line red
    o = np.stack([np.asarray(photo)] * 3, -1).astype(float) * 0.5 + 100
    dP = nd.distance_transform_edt(~Pe) <= tol
    o[Pe] = [60, 120, 255]; o[Em & dP] = [40, 220, 40]; o[Em & ~dP] = [255, 40, 40]
    im = Image.fromarray(o.clip(0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    d.text((10, 10), f"{k} detail F1 {f1:.3f} (floor {floor}) recall {rec:.3f} precision {pre:.3f}", fill=(0, 0, 0))
    im.save(f'{rd}/{k}-detail.png')
    res['views'][k] = r
    print(f"MODEL.detail.{k} heldout={r['heldout']} score={r['score']} (>= {floor}) recall={r['recall']} precision={r['precision']} "
          f"{'PASS' if r['pass'] else ('FAIL' if gate else 'WARN (fit view, not gated)')}")
exp = int(a.get('--expect', 2 if which == 'heldout' else len(VW['views'])))
res['samples'] = len(res['views']); res['expected'] = exp
res['pass'] = ok and res['samples'] >= exp
print(f"MODEL.detail n={res['samples']} expected>={exp} {'PASS' if res['pass'] else 'FAIL'}")
json.dump(res, open(a['--out'], 'w'), indent=1)
