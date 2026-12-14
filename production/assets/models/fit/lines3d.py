"""Key lines in 3D from 2D traces: python3 models/fit/lines3d.py --lines build/lines2d.json --cams build/cams.json --out build/loft.json
  [--template build/loft-template.json] [--mirror 1] [--box xmin,xmax,ymin,ymax]
Lifts pixel polylines traced on fitted photos (cams.json from fit/fitcam.py or fit/fitsil.py) to 3D polylines and writes them into
the loft.json that fit/loft.py reads. Prints the reprojection error of every line in every view, and the mean over all.
lines2d.json, in photo pixels:
  {"axis": 2,                                   the loft axis (z = length, as in loft.py)
   "stations": {"from": z0, "to": z1, "count": n},   where each line gets a 3D point (a line may narrow it with "range": [a, b])
   "lines": {"<name>": {"views": {"<view>": [[u, v], ...], "<view>_m": [[u, v], ...]},
                        "range": [a, b], "x": 0.0 (optional: fix the side coordinate, e.g. a centre line),
                        "plane": {"x": 0.86} (optional: one view only, lift each pixel onto this plane)}},
   "arches": {"<name>": {"view": "<view>", "points": [[u, v], ...], "x": 0.84, "below": "<line name>", "min_gap": 0.03}},
   "sections": {"<name>": {"view": "<view>", "points": [[u, v], ...], "at": z}}}
A view key ending in _m is a trace of the mirrored side (x -> -x), as in fitcam.py; with --mirror 1 every 3D point is kept at x >= 0.
Method: at each station the axis coordinate is fixed and the two others are solved by least squares so that the projected point lies
on the traced polyline in every view (distance to the polyline). Start from the best point of a coarse grid over --box.
Two views whose rays are not parallel fix both coordinates; one view fixes only one, so a one-view line needs "plane" or "x".
Arches: the traced pixels are lifted onto the plane x = "x" and a circle is fitted (least squares) in (axis, height): centre, radius.
Sections: the traced pixels are lifted onto the plane axis = "at" (reference only; loft.py does not read them).
The template, if given, holds id, frame, levels, params, parts, prims and lofts[] with name, part, stations, bands, crease_lines,
inset and "line_order" (line names across the section); its "arches" entries may name a traced arch by "from". Without a template,
one loft "body" lists the lines in file order."""
import json, sys, numpy as np
from scipy.optimize import least_squares

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from cam import rot

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
L2 = json.load(open(a['--lines'])); CAMS = json.load(open(a['--cams']))['cams']
AX = L2.get('axis', 2); UP = 1 if AX != 1 else 2; SIDE = 0
mirror = a.get('--mirror', '0') == '1'
box = [float(v) for v in a.get('--box', '-1.2,1.2,0,2').split(',')]


def P(view, X):
    c = CAMS[view.removesuffix('_m')]; X = np.atleast_2d(np.array(X, float)).copy()
    if view.endswith('_m'): X[:, 0] *= -1
    Xc = X @ np.array(c['r']).T + np.array(c['t'])
    return np.stack([c['f'] * Xc[:, 0] / Xc[:, 2] + c['size'][0] / 2 + c.get('cx', 0), c['f'] * Xc[:, 1] / Xc[:, 2] + c['size'][1] / 2 + c.get('cy', 0)], 1)


def ray(view, uv):
    c = CAMS[view.removesuffix('_m')]; R = np.array(c['r']); t = np.array(c['t'])
    d = np.array([(uv[0] - c['size'][0] / 2 - c.get('cx', 0)) / c['f'], (uv[1] - c['size'][1] / 2 - c.get('cy', 0)) / c['f'], 1.0])
    o, d = -R.T @ t, R.T @ d
    if view.endswith('_m'): o, d = o * [-1, 1, 1], d * [-1, 1, 1]
    return o, d


def lift(view, pts, k, val):
    out = []
    for uv in pts:
        o, d = ray(view, uv); s = (val - o[k]) / d[k]; out.append(o + s * d)
    return np.array(out)


def seg_dist(q, pl):
    """distance of each point q (n, 2) to the polyline pl (m, 2)"""
    A, B = pl[:-1], pl[1:]; AB = B - A; L = (AB ** 2).sum(1) + 1e-12
    t = np.clip(((q[:, None] - A) * AB).sum(-1) / L, 0, 1)
    return np.linalg.norm(q[:, None] - (A + t[..., None] * AB), axis=-1).min(1)


st = L2['stations']; ZS = np.linspace(st['from'], st['to'], st['count'])
lines3d, report = {}, []
for name, ln in L2['lines'].items():
    views = {v: np.array(p, float) for v, p in ln['views'].items()}
    lo, hi = ln.get('range', [min(ZS), max(ZS)]); zs = ZS[(ZS >= lo - 1e-9) & (ZS <= hi + 1e-9)]
    if 'plane' in ln:
        (k, val), = ln['plane'].items(); k = 'xyz'.index(k); v, = views
        Q = lift(v, views[v], k, val); Q = Q[np.argsort(Q[:, AX])]
        zs = zs[(zs >= Q[0, AX]) & (zs <= Q[-1, AX])]
        pts = np.stack([np.interp(zs, Q[:, AX], Q[:, i]) for i in range(3)], 1)
    else:
        free = [i for i in range(3) if i != AX and not (i == SIDE and 'x' in ln)]
        if len(views) < 2 and len(free) > 1: sys.exit(f'{name}: one view fixes one coordinate only; add a view, "x" or "plane"')
        g1, g2 = np.meshgrid(np.linspace(box[0], box[1], 49), np.linspace(box[2], box[3], 49)); grid = np.stack([g1.ravel(), g2.ravel()], 1)
        pts = []
        for z in zs:
            def X(q):
                p = np.zeros((len(np.atleast_2d(q)), 3)); p[:, AX] = z
                if 'x' in ln: p[:, SIDE] = ln['x']
                for j, i in enumerate(free): p[:, i] = np.atleast_2d(q)[:, j if len(free) > 1 else 0]
                return p
            def res(q): return np.array([seg_dist(P(v, X(q)), pl)[0] for v, pl in views.items()])
            G = grid if len(free) == 2 else np.linspace(*(box[:2] if free[0] == SIDE else box[2:]), 97)[:, None]
            cost = sum(seg_dist(P(v, X(G)), pl) ** 2 for v, pl in views.items())
            q = least_squares(res, G[int(np.argmin(cost))], x_scale=0.05, method='lm' if len(views) >= len(free) else 'trf').x
            p = X(q)[0]
            if mirror: p[SIDE] = abs(p[SIDE])
            pts.append(p)
        pts = np.array(pts)
    lines3d[name] = pts
    for v, pl in views.items():
        proj = P(v, pts); d_st = seg_dist(proj, pl)  # station points to the trace
        d_tr = seg_dist(pl, proj) if len(proj) > 1 else d_st  # trace vertices to the projected 3D line, those past its ends left out
        if len(proj) > 1:
            ends = np.minimum(np.linalg.norm(pl - proj[0], axis=1), np.linalg.norm(pl - proj[-1], axis=1))
            d_tr = d_tr[ends > d_tr + 1e-6] if (ends > d_tr + 1e-6).any() else d_st
        e = float(max(d_st.mean(), d_tr.mean())); report.append(e)
        print(f'{name:16s} view {v:6s} stations {len(pts):3d}  reprojection mean {e:6.2f} px  max {max(d_st.max(), d_tr.max()):6.2f} px')

arches = {}
for name, ar in L2.get('arches', {}).items():
    Q = lift(ar['view'], np.array(ar['points'], float), SIDE, ar['x']); s, y = Q[:, AX], Q[:, UP]
    c = least_squares(lambda q: np.hypot(s - q[0], y - q[1]) - q[2], [s.mean(), y.min(), (s.max() - s.min()) / 2]).x
    arches[name] = {'centre': [round(float(c[0]), 5), round(float(c[1]), 5)], 'radius': round(float(abs(c[2])), 5), 'below': ar.get('below'), 'min_gap': ar.get('min_gap', 0.03),
                    'fit_rms_m': round(float(np.sqrt(((np.hypot(s - c[0], y - c[1]) - abs(c[2])) ** 2).mean())), 5)}
    print(f'arch {name}: centre {arches[name]["centre"]} radius {arches[name]["radius"]} m, circle fit rms {arches[name]["fit_rms_m"]} m')
sections = {n: lift(sc['view'], np.array(sc['points'], float), AX, sc['at']).round(5).tolist() for n, sc in L2.get('sections', {}).items()}

T = json.load(open(a['--template'])) if '--template' in a else {
    'id': 'loft-cage', 'frame': {'x': 'left', 'y': 'up', 'z': 'forward'}, 'levels': ['primary'], 'params': {'subsurf': 2},
    'parts': {'body': {'level': 'primary'}}, 'prims': [], 'lofts': [{'name': 'body', 'part': 'body', 'axis': AX, 'stations': st, 'line_order': list(lines3d), 'arches': [{'from': n} for n in arches]}]}
for lf in T['lofts']:
    order = lf.pop('line_order', list(lines3d))
    lf['lines'] = [{'name': n, 'points': lines3d[n].round(5).tolist(), 'src': f'fit/lines3d.py from {a["--lines"].split("/")[-1]}'} for n in order]
    lf.setdefault('axis', AX); lf.setdefault('stations', st)
    for ar in lf.get('arches', []):
        if 'from' in ar:
            t = arches[ar.pop('from')]; ar.update({'centre': t['centre'], 'radius': t['radius'], 'min_gap': ar.get('min_gap', t['min_gap'])})
            if isinstance(ar.get('below'), str) or ar.get('below') is None: ar['below'] = order.index(ar.get('below') or t['below'])
    if sections: lf['sections'] = sections
json.dump(T, open(a['--out'], 'w'), indent=1)
print(f'loft {a["--out"]}: {len(lines3d)} lines, {len(arches)} arches, {len(sections)} sections; reprojection mean over all {np.mean(report):.2f} px')
