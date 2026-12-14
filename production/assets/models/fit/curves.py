"""Triangulated crease curves: a curve traced on 2 or more photos is solved in 3D from all of them (step 5 of the hero path).

usage: python fit/curves.py --build <build dir> [--only name,name] [--preview <dir>]

Input <build>/curves2d.json (photo pixels, origin top left):
  {"curves": {name: {"start": <landmark or null>, "end": <landmark or null>, "n": <segments>, "centre": false, "score": true,
                     "traces": {<view key>: [[u, v], ...], <view key>_m: [[u, v], ...]}}}}
A trace may run either way along the curve; its two ends must be the curve's two ends. <view>_m: the trace shows the mirror curve (x -> -x).
"start"/"end" name landmarks of <build>/points3d.json (fit/ba.py): the curve is pinned to them.
"centre": true puts every point of the curve on the mirror plane x = 0.

The solve: n + 1 points; each point's projection must lie on every fit trace (distance to the traced polyline, px at 1000 px
width), the projected ends must meet the trace ends, the points are evenly spaced along the curve and bend smoothly.
Held-out traces never shape the curve; they only go into lines.json for the crease check (B2).
A curve with fit traces on fewer than 2 photos is refused (no one-view lift): it prints FAIL and is not written.
Writes <build>/curves3d.json ({curves: {name: {points, views, resid_px_mean, resid_px_max, start, end}}}) and
<build>/lines.json ({photos: {stem: {lines: {name: trace}}}}) from every trace of a curve with "score" true.
"""
import json, os, sys
import numpy as np
from scipy.optimize import least_squares

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cam import rot, from_dict  # noqa: E402

MIR = np.array([-1.0, 1, 1])


def proj(c, X):
    p = from_dict(c); R = rot(p[:3]); Xc = X @ R.T + p[3:6]; w, h = c['size']
    return np.stack([p[6] * Xc[:, 0] / Xc[:, 2] + w / 2 + p[7], p[6] * Xc[:, 1] / Xc[:, 2] + h / 2 + p[8]], 1)


def ray(c, uv):
    p = from_dict(c); R = rot(p[:3]); w, h = c['size']
    d = np.array([(uv[0] - w / 2 - p[7]) / p[6], (uv[1] - h / 2 - p[8]) / p[6], 1.0])
    return -R.T @ p[3:6], R.T @ d


def seg_dist(Q, pl):
    """distance of each point of Q to the polyline pl (both in px)"""
    A, B = pl[:-1], pl[1:]; D = B - A; L2 = (D ** 2).sum(1) + 1e-9
    t = np.clip(((Q[:, None, :] - A[None]) * D[None]).sum(2) / L2[None], 0, 1)
    C = A[None] + t[..., None] * D[None]
    return np.sqrt(((Q[:, None, :] - C) ** 2).sum(2)).min(1)


def along(pl, n):
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pl, axis=0), axis=1))]
    s = np.linspace(0, L[-1], n + 1)
    return np.stack([np.interp(s, L, pl[:, 0]), np.interp(s, L, pl[:, 1])], 1)


def solve(name, cv, cams, VW, P):
    n = int(cv.get('n', 8)); centre = bool(cv.get('centre'))
    tr = {k: np.array(v, float) for k, v in cv['traces'].items()}
    fit = {k: v for k, v in tr.items() if not VW[k.removesuffix('_m')].get('heldout')}
    photos = sorted({k.removesuffix('_m') for k in fit})
    if len(photos) < 2:
        return None, f'MODEL.curves.{name} fit photos={photos} (>= 2) refused: a curve on one photo is a plane lift FAIL'
    miss = [k for k in fit if k.removesuffix('_m') not in cams]
    if miss:
        return None, f'MODEL.curves.{name} no camera for {miss} (run fit/ba.py first) FAIL'
    ends = []
    for e in ('start', 'end'):
        nm = cv.get(e)
        if nm and nm.removesuffix('_m') not in P:
            return None, f'MODEL.curves.{name} {e} landmark {nm} not in points3d.json FAIL'
        ends.append(None if not nm else P[nm.removesuffix('_m')] * (MIR if nm.endswith('_m') else 1))
    # first guess: rays of the first fit trace at the depth between the pinned ends (or of the landmark centroid)
    k0 = sorted(fit, key=lambda k: -len(fit[k]))[0]; c0 = cams[k0.removesuffix('_m')]
    s0 = along(fit[k0], n); o, _ = ray(c0, s0[0])
    ctr = np.mean([v for v in P.values()], 0)
    dref = [np.linalg.norm((e * (MIR if k0.endswith('_m') else 1)) - o) if e is not None else np.linalg.norm(ctr - o) for e in ends]
    X0 = []
    for i, uv in enumerate(s0):
        o, d = ray(c0, uv); dist = dref[0] + (dref[1] - dref[0]) * i / n
        x = o + d / np.linalg.norm(d) * dist
        X0.append(x * (MIR if k0.endswith('_m') else 1))
    X0 = np.array(X0)
    if centre: X0[:, 0] = 0
    free = [i for i in range(n + 1) if not (i == 0 and ends[0] is not None) and not (i == n and ends[1] is not None)]

    def full(q):
        X = X0.copy()
        if ends[0] is not None: X[0] = ends[0]
        if ends[1] is not None: X[n] = ends[1]
        if centre: X[free, 1:] = q.reshape(-1, 2)
        else: X[free] = q.reshape(-1, 3)
        return X

    def res(q):
        X = full(q); r = []
        for k, pl in fit.items():
            c = cams[k.removesuffix('_m')]; sc = 1000 / c['size'][0]
            uv = proj(c, X * (MIR if k.endswith('_m') else 1))
            r.append(seg_dist(uv, pl) * sc)
            fw = np.linalg.norm(uv[[0, -1]] - pl[[0, -1]], axis=1); bw = np.linalg.norm(uv[[0, -1]] - pl[[-1, 0]], axis=1)
            r.append((fw if fw.sum() <= bw.sum() else bw) * sc)   # a trace may run either way
        seg = np.linalg.norm(np.diff(X, axis=0), axis=1)
        r.append((seg - seg.mean()) * 200)                    # 1 cm uneven spacing = 2 px
        r.append(np.linalg.norm(X[2:] - 2 * X[1:-1] + X[:-2], axis=1) * 100)   # 1 cm kink = 1 px
        return np.concatenate(r)

    q0 = X0[free][:, 1:].ravel() if centre else X0[free].ravel()
    s = least_squares(res, q0, loss='soft_l1', f_scale=3, x_scale='jac', max_nfev=4000)
    X = full(s.x); err = []
    for k, pl in fit.items():
        c = cams[k.removesuffix('_m')]; err += list(seg_dist(proj(c, X * (MIR if k.endswith('_m') else 1)), pl) * 1000 / c['size'][0])
    err = np.array(err)
    out = {'points': [[round(float(v), 5) for v in x] for x in X], 'views': sorted(fit), 'start': cv.get('start'), 'end': cv.get('end'),
           'centre': centre, 'resid_px_mean': round(float(err.mean()), 2), 'resid_px_max': round(float(err.max()), 2)}
    return out, f"MODEL.curves.{name} photos={photos} n={n} resid mean={err.mean():.2f} max={err.max():.2f} px at 1000 px {'PASS' if err.mean() <= 8 else 'FAIL'}"


def main():
    a = dict(zip(sys.argv[1::2], sys.argv[2::2])); b = a['--build']
    VW = json.load(open(f'{b}/views.json'))['views']
    cams = json.load(open(f'{b}/cams.json'))['cams']
    P = {k: np.array(v['value'], float) for k, v in json.load(open(f'{b}/points3d.json'))['points'].items()}
    C = json.load(open(f'{b}/curves2d.json'))['curves']
    only = set(a['--only'].split(',')) if a.get('--only') else None
    op = f'{b}/curves3d.json'
    out = json.load(open(op)) if only and os.path.exists(op) else {'src': 'fit/curves.py from curves2d.json', 'unit': 'm, object frame', 'curves': {}}
    bad = 0
    for name, cv in C.items():
        if only and name not in only:
            continue
        r, line = solve(name, cv, cams, VW, P); print(line)
        if r is None or 'FAIL' in line:
            bad += 1; out['curves'].pop(name, None)
        if r is not None:
            out['curves'][name] = r
    json.dump(out, open(op, 'w'), indent=1)
    lines = {}
    for name, cv in C.items():
        if not cv.get('score', True):
            continue
        for k, t in cv['traces'].items():
            lines.setdefault(VW[k.removesuffix('_m')]['stem'], {'lines': {}})['lines'][name + ('_m' if k.endswith('_m') else '')] = t
    json.dump({'about': 'crease lines for checks/silhouette.py (B2), written by fit/curves.py from curves2d.json traces', 'photos': lines}, open(f'{b}/lines.json', 'w'), indent=1)
    print(f"MODEL.curves n={len(out['curves'])} refused_or_failed={bad} {'PASS' if not bad else 'FAIL'}")
    sys.exit(0 if not bad else 1)


if __name__ == '__main__':
    main()
