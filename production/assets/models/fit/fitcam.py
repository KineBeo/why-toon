import json, sys, os, numpy as np
from PIL import Image, ImageDraw
from scipy.optimize import least_squares, minimize
sys.path.insert(0, 'fit')
from cam import *
a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
VS = json.load(open(a['--views'])); P = points3d(a['--json'], a['--views'])
k = a['--view']; view = VS['views'][k]; stem = view.get('stem') or sys.exit(f"fitcam: views.json view '{k}' has no 'stem' (photo file name without extension)")
mask = np.asarray(Image.open(f'work/mask-{stem}.png')) > 127; ign = np.asarray(Image.open(f'work/ignore-{stem}.png')) > 127
size = mask.shape[::-1]
fr = Image.new('L', size, 0)
for poly in view.get('fit_ignore', []): ImageDraw.Draw(fr).polygon([tuple(q) for q in poly], fill=255)
ign = ign | (np.asarray(fr) > 127)
Vx, Fx = load_obj(a['--obj'])
out = json.load(open(a['--out'])) if os.path.exists(a['--out']) else {'cams': {}}
p0 = from_dict(out['cams'][k]) if k in out['cams'] and a.get('--fresh') != '1' else look(*view['init'])
ks, X, obs = landmarks(view, P)
wl = float(a.get('--wl', 3)); wi = float(a.get('--wi', 400)); fixc = a.get('--fixc', '1') == '1'
def lres(p): return (proj(p, X, size) - obs).ravel() if len(ks) else np.zeros(0)
def iou(p):
    m = raster(p, Vx, Fx, size) & ~ign; mk = mask & ~ign; return (m & mk).sum() / (m | mk).sum()
print('start iou', round(iou(p0), 4), 'lm rms', round(float(np.sqrt((lres(p0) ** 2).mean())) if len(ks) else 0, 2))
if a.get('--lsq', '0') == '1' and len(ks) >= 3:
    lo = np.array([-np.inf] * 6 + [float(a.get('--fmin', 800)), -200, -200.]); hi = np.array([np.inf] * 6 + [30000, 200, 200.]); p0 = np.clip(p0, lo + 1e-6, hi - 1e-6)
    s = least_squares(lambda p: np.concatenate([lres(p), p[7:9] * 1.0]), p0, x_scale='jac', bounds=(lo, hi)); p0 = s.x
    print('lsq iou', round(iou(p0), 4), 'lm rms', round(float(np.sqrt((lres(p0) ** 2).mean())), 2))
n = 7 if fixc else 9
scale = np.array([0.01] * 3 + [0.05] * 3 + [p0[6] * 0.03, 10, 10])[:n]
def obj(q):
    p = p0.copy(); p[:n] += q * scale
    r = lres(p); return wl * (np.sqrt((r ** 2).mean()) if len(r) else 0) + wi * (1 - iou(p))
r = minimize(obj, np.zeros(n), method='Nelder-Mead', options={'initial_simplex': np.vstack([np.zeros(n), np.eye(n)]), 'maxiter': int(a.get('--iters', 400)), 'xatol': 1e-3, 'fatol': 1e-4})
p = p0.copy(); p[:n] += r.x * scale
res = lres(p).reshape(-1, 2)
print('end iou', round(iou(p), 4), 'lm rms', round(float(np.sqrt((res ** 2).sum(1).mean())) if len(ks) else 0, 2))
for kk, e in zip(ks, res): print(' ', kk, np.round(e, 1))
out['cams'][k] = cam_dict(p, size)
json.dump(out, open(a['--out'], 'w'), indent=1)
m = raster(p, Vx, Fx, size); o = np.asarray(Image.open(view['img']).convert('RGB')).astype(float)
o[m & ~mask & ~ign] = o[m & ~mask & ~ign] * 0.4 + np.array([255, 0, 0]) * 0.6; o[~m & mask & ~ign] = o[~m & mask & ~ign] * 0.4 + np.array([0, 0, 255]) * 0.6
uv = proj(p, X, size) if len(ks) else []
im = Image.fromarray(o.astype(np.uint8)); d = ImageDraw.Draw(im)
for (x, y), (c_, e) in zip(uv, obs): d.line([(x, y), (c_, e)], fill=(255, 255, 0), width=2); d.ellipse([c_ - 3, e - 3, c_ + 3, e + 3], outline=(0, 255, 0))
im.save(f'work/fit-{k}.png')
