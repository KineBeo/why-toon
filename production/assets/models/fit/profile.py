"""Side-profile key lines from one side-view mask, without hand tracing:
  python3 models/fit/profile.py --mask build/mask-<stem>.png --view <views.json key> --out build/lines2d.json
    [--points 12] [--photo build/<photo>] [--preview build/profile-<view>.png] [--edit edits.json]
    [--stations from,to,count] [--roof-x 0.0] [--plane-x 0.8] [--min-notch 0.06]
The mask is white (> 127) where the object is; the camera of the view is fitted in cams.json (fit/lines3d.py reads it, not this file).
Lines, each a polyline of --points points sampled evenly along the length axis (image u), pixels (u, v):
  roof      top contour of the mask over its whole length
  sill      bottom contour between the two wheel arches (over the whole length when fewer than 2 arches are found)
  beltline  only with --photo: the strongest horizontal edge inside the mask (Canny, row histogram), followed along u
  arches    circle fits of the notches of the lower contour: a notch is a stretch where the lower contour lies more than
            --min-notch x mask height above the lower convex hull; the two widest are kept (arch_0 left, arch_1 right);
            each is written as points on the fitted circle's upper arc. A mask whose wheels fill the notches gives no arch.
Output merges into an existing lines2d.json: this view's polylines replace the old ones, the traces of other views stay.
Written in the format fit/lines3d.py reads: "lines": {name: {"views": {view: [[u, v], ...]}, "x": ..}} and "arches" with "view",
"points", "x", "below", "min_gap". Lifting a one-view line needs a plane: roof gets "x": --roof-x (the silhouette top is near the
centre line), sill and beltline get "plane": {"x": --plane-x}, arches get "x": --plane-x. "axis" is 2 and "stations" comes from
--stations (kept from the existing file when not given).
Adjusting by number: --edit edits.json = {"roof": {"3": [812, 270]}, "arch_0": {"0": [300, 560]}}: line name -> point index ->
[u, v]; applied after extraction, before writing. The preview (--preview png, drawn on the photo, else on the mask) labels every
point by its index, so one wrong point can be fixed by number."""
import json, os, sys
import numpy as np, cv2

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
for k in ('--mask', '--view', '--out'):
    if k not in a: sys.exit(__doc__.split('\n')[1])
N = int(a.get('--points', 12)); view = a['--view']
M = cv2.imread(a['--mask'], 0)
if M is None: sys.exit('cannot read ' + a['--mask'])
M = (M > 127).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(M)
if n < 2: sys.exit('empty mask')
M = (lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)  # largest blob only
ys, xs = np.where(M > 0); u0, u1, v0, v1 = xs.min(), xs.max(), ys.min(), ys.max(); H = v1 - v0
cols = np.arange(u0, u1 + 1)
top = np.array([np.where(M[:, u])[0].min() for u in cols], float)
bot = np.array([np.where(M[:, u])[0].max() for u in cols], float)
sm = lambda x, k=7: np.convolve(np.pad(x, k // 2, mode='edge'), np.ones(k) / k, mode='valid')
top, bot = sm(top), sm(bot)


def sample(us, vs, lo, hi):
    u = np.linspace(lo, hi, N); return [[round(float(x), 1), round(float(np.interp(x, us, vs)), 1)] for x in u]


# lower convex hull and notches
hull = cv2.convexHull(np.stack([cols, bot], 1).astype(np.float32)).reshape(-1, 2)
hull = hull[np.argsort(hull[:, 0])]
lowhull = []  # lower hull = hull vertices with the larger v for each u (image v grows downward)
for p in hull:
    while len(lowhull) >= 2 and (lowhull[-1][0] - lowhull[-2][0]) * (p[1] - lowhull[-2][1]) - (lowhull[-1][1] - lowhull[-2][1]) * (p[0] - lowhull[-2][0]) > 0: lowhull.pop()
    lowhull.append(p)
lowhull = np.array(lowhull); hv = np.interp(cols, lowhull[:, 0], lowhull[:, 1])
deep = (hv - bot) > float(a.get('--min-notch', 0.06)) * H
runs, i = [], 0
while i < len(cols):
    if deep[i]:
        j = i
        while j + 1 < len(cols) and deep[j + 1]: j += 1
        runs.append((i, j)); i = j + 1
    else: i += 1
runs = sorted(sorted(runs, key=lambda r: r[1] - r[0], reverse=True)[:2])
arches = {}
for k, (i, j) in enumerate(runs):
    if j - i < 8: continue
    x, y = cols[i:j + 1].astype(float), bot[i:j + 1]
    A = np.stack([x, y, np.ones_like(x)], 1); sol = np.linalg.lstsq(A, -(x ** 2 + y ** 2), rcond=None)[0]
    cx, cy = -sol[0] / 2, -sol[1] / 2; r = float(np.sqrt(max(cx ** 2 + cy ** 2 - sol[2], 1e-6)))
    ang = np.linspace(np.pi, 2 * np.pi, N // 2 + 3)[1:-1]  # upper arc (image v up = smaller)
    arches[f'arch_{k}'] = [[round(float(cx + r * np.cos(t)), 1), round(float(cy + r * np.sin(t)), 1)] for t in ang]

lines = {'roof': sample(cols, top, u0, u1)}
if len(runs) == 2: lo, hi = cols[runs[0][1]], cols[runs[1][0]]
else: lo, hi = u0, u1
lines['sill'] = sample(cols, bot, lo, hi)

img = cv2.imread(a['--photo']) if '--photo' in a else None
if img is not None:
    g = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), (5, 5), 0)
    E = cv2.Canny(g, 50, 150); inner = cv2.erode(M, np.ones((9, 9), np.uint8)); E = E * inner
    gy = np.abs(cv2.Sobel(g, cv2.CV_32F, 0, 1)) * (E > 0)      # horizontal-ish edges only
    hist = sm(gy.sum(1), 9); band = (np.arange(len(hist)) > v0 + 0.25 * H) & (np.arange(len(hist)) < v0 + 0.8 * H)
    r0 = int(np.argmax(np.where(band, hist, 0))); w = max(4, int(0.06 * H)); vs = []
    for u in cols:
        c = gy[max(r0 - w, 0):r0 + w + 1, u]
        vs.append(r0 - w + int(np.argmax(c)) if c.max() > 0 else r0)
    vs = np.array(sm(np.array(vs, float), 21))
    lines['beltline'] = sample(cols, vs, u0, u1)

ed = json.load(open(a['--edit'])) if '--edit' in a else {}
for nm, d in ed.items():
    pl = lines.get(nm) or arches.get(nm)
    if pl is None: sys.exit(f'--edit: no line named {nm}')
    for idx, p in d.items(): pl[int(idx)] = [float(p[0]), float(p[1])]

out = json.load(open(a['--out'])) if os.path.exists(a['--out']) else {}
out.setdefault('axis', 2)
if '--stations' in a:
    f, t, c = a['--stations'].split(','); out['stations'] = {'from': float(f), 'to': float(t), 'count': int(c)}
out.setdefault('stations', {'from': 0.0, 'to': 1.0, 'count': 12})
px, rx = float(a.get('--plane-x', 0.8)), float(a.get('--roof-x', 0.0))
L = out.setdefault('lines', {})
for nm, pl in lines.items():
    e = L.setdefault(nm, {}); e.setdefault('views', {})[view] = pl
    e.pop('x', None); e.pop('plane', None)
    if nm == 'roof': e['x'] = rx
    else: e['plane'] = {'x': px}
AR = out.setdefault('arches', {})
for nm, pl in arches.items():
    AR[nm] = {'view': view, 'points': pl, 'x': px, 'below': 'sill', 'min_gap': 0.03}
json.dump(out, open(a['--out'], 'w'), indent=1)
print(f'{a["--out"]}: view {view}  ' + '  '.join(f'{k} {len(v)} points' for k, v in {**lines, **arches}.items()))

if '--preview' in a:
    P = img.copy() if img is not None else cv2.cvtColor(M * 255, cv2.COLOR_GRAY2BGR)
    for nm, pl in {**lines, **arches}.items():
        col = {'roof': (0, 0, 255), 'sill': (255, 0, 0), 'beltline': (0, 160, 0)}.get(nm, (0, 140, 255))
        q = np.array(pl, np.int32); cv2.polylines(P, [q], False, col, 2)
        for i, p in enumerate(pl):
            cv2.circle(P, (int(p[0]), int(p[1])), 3, col, -1)
            cv2.putText(P, str(i), (int(p[0]) + 4, int(p[1]) - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.4, col, 1, cv2.LINE_AA)
    cv2.imwrite(a['--preview'], P)
