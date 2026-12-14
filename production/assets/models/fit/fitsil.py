"""Fit one camera to a photo mask by silhouette IoU (Nelder-Mead on rotation, position, focal), starting from a look-at guess.
usage: python models/fit/fitsil.py --obj <model.obj (object frame)> --photos <photo folder> --view <id> --init '[[eye],[target],[up],f]' --out <cams.json> [--iters 600] [--scale 0.5]
Writes/updates cams.json (models/build/build.py cam_from_fit format) and fit-<view>.png (red = model only, blue = photo only)."""
import json, sys, os
import numpy as np
from PIL import Image
from scipy.optimize import minimize
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cam import look, raster, load_obj, cam_dict, from_dict

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
ph = a['--photos']; k = a['--view']; v = json.load(open(f'{ph}/views.json'))['views'][k]
sc = float(a.get('--scale', 0.5))
full = Image.open(f"{ph}/{v['mask']}").convert('L'); W, H = full.size
mk = np.asarray(full.resize((int(W * sc), int(H * sc)), Image.BILINEAR)) > 127
size = mk.shape[::-1]
Vx, Fx = load_obj(a['--obj'])
e, t, u, f = json.loads(a.get('--init', '[[0,0,1],[0,0,0],[0,1,0],1000]'))
p0 = look(e, t, u, f * sc)
if '--mirrorOf' in a:  # start from another view's camera seen in a mirror at x = 0 (the left side from the right side)
    c = json.load(open(a['--mirrorOf']))['cams'][a['--mirrorView']]; Fm = np.diag([-1., 1, 1])
    R = Fm @ np.array(c['R']) @ Fm; tt = Fm @ np.array(c['t'])
    from cam import r2v
    p0 = np.array(list(r2v(R)) + list(tt) + [c['f'] * sc, -c.get('cx', 0) * sc, c.get('cy', 0) * sc])
iou = lambda p: (lambda m: (m & mk).sum() / max(1, (m | mk).sum()))(raster(p, Vx, Fx, size))
step = np.array([0.02] * 3 + [0.02] * 3 + [p0[6] * 0.05, 5, 5])
n = 7
for rnd in range(3):
    r = minimize(lambda q: 1 - iou(np.concatenate([p0[:n] + q * step[:n], p0[n:]])), np.zeros(n), method='Nelder-Mead',
                 options={'initial_simplex': np.vstack([np.zeros(n), np.eye(n)]), 'maxiter': int(a.get('--iters', 600)), 'xatol': 1e-4, 'fatol': 1e-6})
    p0 = np.concatenate([p0[:n] + r.x * step[:n], p0[n:]]); step = step * 0.3
    print(k, 'round', rnd, 'iou', round(1 - r.fun, 4))
p = p0.copy(); p[6] /= sc
out = json.load(open(a['--out'])) if os.path.exists(a['--out']) else {'about': 'cameras fitted by models/fit/fitsil.py', 'cams': {}}
out['cams'][k] = cam_dict(p, (W, H)); out['cams'][k]['fitIoU'] = round(1 - r.fun, 4)
json.dump(out, open(a['--out'], 'w'), indent=1)
m = raster(p0, Vx, Fx, size); o = np.full(size[::-1] + (3,), 255.0)
o[m & ~mk] = [255, 0, 0]; o[~m & mk] = [0, 0, 255]; o[m & mk] = [200, 200, 200]
Image.fromarray(o.astype(np.uint8)).save(f"{os.path.dirname(a['--out'])}/fit-{k}.png")
