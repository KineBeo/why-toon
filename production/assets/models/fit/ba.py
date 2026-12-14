"""Bundle adjustment: every fit camera and every landmark solved in one least-squares run (step 4 of the hero path, AC G2).

usage: python fit/ba.py --build <build dir> [--report] [--max-mean-px 3] [--init-from <cams.json>] [--preview <dir>]

Reads <build>/views.json and <build>/landmarks.json (fit/landmarks.py has the format). Unknowns: per fit view a rotation, a
position and a focal length (principal point at the photo centre); per landmark x, y, z (y, z only for a "centre" landmark on
x = 0). A pick named <name>_m is the same landmark mirrored (x -> -x). "fixed3d" points (wheel hubs from a cited wheelbase and
track) pin scale and origin; "priors" ({"name.axis": {"value", "sigma"}}) pull one coordinate softly. "shared_focal": true ties the fit cameras' focal
lengths within 5 % (one camera and lens for the whole set, e.g. one sale listing): a flat side view alone cannot tell distance from zoom.
Held-out views never shape the points: after the joint run each held-out camera is solved alone with the points frozen.
Writes <build>/cams.json (the format build.py and the checks read) and <build>/points3d.json ({points: {name: {value, views}}}).
Prints the reprojection mean in px at 1000 px photo width (fit views, then held-out views) and MODEL.ba ... PASS|FAIL;
PASS needs the joint run's mean (fit views) <= --max-mean-px. The held-out mean is shown so a bad held-out camera is seen.
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.optimize import least_squares

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cam import rot, r2v, look, cam_dict, from_dict  # noqa: E402

MIR = np.array([-1.0, 1, 1])


def base(n):
    return n[:-2] if n.endswith('_m') else n


def proj(c, X, size):
    R = rot(c[:3]); Xc = X @ R.T + c[3:6]
    z = np.where(np.abs(Xc[:, 2]) < 1e-6, 1e-6, Xc[:, 2])
    return np.stack([c[6] * Xc[:, 0] / z + size[0] / 2, c[6] * Xc[:, 1] / z + size[1] / 2], 1)


def front(c, X):
    """0 when every point is at least 0.5 m in front of the camera and the focal length is positive, else a steep penalty"""
    R = rot(c[:3]); z = (X @ R.T + c[3:6])[:, 2]
    return np.concatenate([np.maximum(0, 0.5 - z) * 1000, [max(0.0, 100 - c[6]) * 1000]])


def main():
    a = dict(zip(sys.argv[1::2], sys.argv[2::2])); report = '--report' in sys.argv
    if '--report' in a: a.pop('--report')
    b = a['--build']; lim = float(a.get('--max-mean-px', 3))
    L = json.load(open(f'{b}/landmarks.json')); VW = json.load(open(f'{b}/views.json'))['views']
    fixed = {k: np.array(v['value'], float) for k, v in L.get('fixed3d', {}).items()}
    centre = set(L.get('centre', []))
    views = {k: v for k, v in L['views'].items() if v['pts']}
    fitv = [k for k in views if not VW[k].get('heldout')]; held = [k for k in views if VW[k].get('heldout')]
    size = {k: Image.open(f"{b}/{VW[k]['img']}").size for k in views}
    seen = {}
    for k in fitv:
        for n in views[k]['pts']: seen.setdefault(base(n), set()).add(k)
    one = sorted(n for n, ks in seen.items() if len(ks) < 2 and n not in fixed)
    if one: print(f'MODEL.ba left out (on fewer than 2 fit photos, depth unknown): {one}')
    names = sorted(n for n, ks in seen.items() if len(ks) >= 2 and n not in fixed)
    init = json.load(open(a['--init-from']))['cams'] if a.get('--init-from') else {}

    def cam0(k):
        if k in init: return from_dict(init[k])[:7]
        it = views[k].get('init') or sys.exit(f'MODEL.ba view {k}: no "init" [[eye], [target], [up], f] in landmarks.json and no --init-from FAIL')
        return look(it[0], it[1], np.array(it[2], float), it[3])[:7]

    def obs(k, P):
        pts = views[k]['pts']; ks = [n for n in pts if base(n) in P]
        X = np.array([P[base(n)] * (MIR if n.endswith('_m') else 1) for n in ks]).reshape(-1, 3)
        return ks, X, np.array([pts[n] for n in ks], float).reshape(-1, 2)

    def unpack(p):
        P, i = {}, 0
        for n in names:
            if n in centre: P[n] = np.array([0, p[i], p[i + 1]]); i += 2
            else: P[n] = p[i:i + 3]; i += 3
        P.update(fixed); C = {}
        for k in fitv: C[k] = p[i:i + 7]; i += 7
        return P, C

    def resid(p):
        P, C = unpack(p); r = []
        for k in fitv:
            ks, X, uv = obs(k, P); r.append(((proj(C[k], X, size[k]) - uv) * 1000 / size[k][0]).ravel()); r.append(front(C[k], X))
        if L.get('shared_focal'):   # one camera and lens for the whole set (one sale listing): focal lengths tied within 5 %
            # tied to the median, not the mean: one side-on camera can run off to a telephoto (f -> inf), and a mean follows it
            fs = np.array([C[k][6] for k in fitv]); m = np.median(fs); r.append((fs - m) / (0.05 * m) * 3)
        for key, pr in L.get('priors', {}).items():
            n, ax = key.split('.')
            if n in P: r.append(np.array([(P[n]['xyz'.index(ax)] - pr['value']) / pr['sigma']]))
        return np.concatenate(r)

    # first guess of each landmark: the mean of the rays at the depth of the fixed points from the first fit camera that sees it
    C0 = {k: cam0(k) for k in fitv}
    g = L.get('guess', {}); p0 = []
    ctr = np.mean(list(fixed.values()), 0) if fixed else np.zeros(3)
    for n in names:
        x = np.array(g.get(n, ctr + np.array([0.3 if n not in centre else 0, 0.3, 0])), float)
        p0 += list(x[1:]) if n in centre else list(x)
    # each camera first placed alone on the guessed points (resection), so the joint run starts near the answer
    Pg, _ = unpack(np.array(p0 + [0.0] * 7 * len(fitv), float))
    for k in fitv:
        if k in init: continue
        ks, X, uv = obs(k, Pg)
        if len(ks) >= 4:
            C0[k] = least_squares(lambda c: np.concatenate([((proj(c, X, size[k]) - uv) * 1000 / size[k][0]).ravel(), front(c, X)]), C0[k], x_scale='jac', max_nfev=5000).x
    for k in fitv: p0 += list(C0[k])
    p0 = np.array(p0, float)
    sol = least_squares(resid, p0, loss='soft_l1', f_scale=4, x_scale='jac', max_nfev=40000)
    P, C = unpack(sol.x)
    # held-out cameras: resection with the points frozen
    for k in held:
        ks, X, uv = obs(k, P)
        if len(ks) < 4:
            sys.exit(f'MODEL.ba held-out view {k}: {len(ks)} known landmarks (>= 4 to place its camera) FAIL')
        s = least_squares(lambda c: np.concatenate([((proj(c, X, size[k]) - uv) * 1000 / size[k][0]).ravel(), front(c, X)]), cam0(k), loss='soft_l1', f_scale=4, x_scale='jac', max_nfev=20000)
        C[k] = s.x
    per = {}; lines = []
    for k in fitv + held:
        ks, X, uv = obs(k, P); e = np.linalg.norm(proj(C[k], X, size[k]) - uv, axis=1) * 1000 / size[k][0]
        per[k] = e
        for n, x in zip(ks, e): lines.append((k, n, x))
    fit_e = np.concatenate([per[k] for k in fitv]); held_e = np.concatenate([per[k] for k in held]) if held else np.zeros(0)
    out = {'cams': {}, 'src': 'fit/ba.py: bundle adjustment of landmarks.json', 'reproj_px_at_1000': {}}
    for k in fitv + held:
        c = np.concatenate([C[k], [0, 0]]); out['cams'][k] = cam_dict(c, size[k])
        out['reproj_px_at_1000'][k] = {'mean': round(float(per[k].mean()), 3), 'max': round(float(per[k].max()), 3), 'heldout': k in held}
    json.dump(out, open(f'{b}/cams.json', 'w'), indent=1)
    seen = {}
    for k in views:
        for n in views[k]['pts']: seen.setdefault(base(n), set()).add(k)
    pts = {n: {'value': [round(float(x), 5) for x in P[n]], 'views': sorted(seen.get(n, ())), 'fixed': n in fixed} for n in sorted(P)}
    json.dump({'src': 'fit/ba.py', 'unit': 'm, object frame', 'points': pts}, open(f'{b}/points3d.json', 'w'), indent=1)
    if report:
        for k, n, x in sorted(lines, key=lambda t: -t[2])[:12]:
            print(f'  worst {k} {n} {x:.2f} px')
        for k in fitv + held:
            c = out['cams'][k]; print(f"  cam {k}{' (held out)' if k in held else ''} eye {np.round(c['eye'], 2).tolist()} f {round(c['f'])} mean {per[k].mean():.2f} px max {per[k].max():.2f} px")
    if a.get('--preview'):   # picks (green) and where the solved points land (red), one picture per view
        from PIL import ImageDraw
        os.makedirs(a['--preview'], exist_ok=True)
        for k in fitv + held:
            ks, X, uv = obs(k, P); pr = proj(C[k], X, size[k]); im = Image.open(f"{b}/{VW[k]['img']}").convert('RGB'); d = ImageDraw.Draw(im)
            for n, (x, y), (u, v) in zip(ks, uv, pr):
                d.line([(x, y), (u, v)], fill=(255, 0, 0), width=2); d.ellipse([x - 3, y - 3, x + 3, y + 3], outline=(0, 200, 0), width=2); d.text((x + 5, y + 3), n, fill=(0, 120, 0))
            im.save(f"{a['--preview']}/ba-{k}.png")
    ok = sol.success and fit_e.mean() <= lim   # the gate is the one joint run (AC G2); held-out resection is printed, never gates
    print(f"MODEL.ba cams={len(fitv)}+{len(held)} held out, landmarks={len(names)}, one run status={sol.status} nfev={sol.nfev}, "
          f"reproj mean fit={fit_e.mean():.2f} px at 1000 px width (<= {lim}), heldout resection={held_e.mean() if len(held_e) else float('nan'):.2f} px max={max(fit_e.max(), held_e.max() if len(held_e) else 0):.2f} {'PASS' if ok else 'FAIL'}")
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
