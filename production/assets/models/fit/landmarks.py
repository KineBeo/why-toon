"""Landmark picks: the same named points marked on every photo that shows them (step 3 of the hero path).

usage:
  python fit/landmarks.py check    --build <build dir> [--preview <dir>]
  python fit/landmarks.py coverage --build <build dir>

Input <build>/landmarks.json (photo pixels, origin top left, the photo named by <build>/views.json):
  {"centre": [names on the mirror plane x = 0],
   "fixed3d": {name: {"value": [x, y, z], "unit": "m", "src": "..."}},     scale and origin (wheel hubs from a cited wheelbase)
   "regions": {region: {"points": [names], "dir": [x, y, z]}},             dir = outward direction of the region, for coverage
   "views": {view key: {"pts": {name: [u, v], name_m: [u, v]}, "init": [[eye], [target], [up], f]}}}
A name ending in _m is the mirror point (x -> -x) of the same landmark: one more ray on the same 3D point,
but a landmark and its mirror on the same photo still count as one photo.

check:    every landmark is seen on 2 or more fit photos (held-out photos never shape a point; a mirror pick on the same
          photo counts as one photo). Prints MODEL.landmarks ... PASS|FAIL (AC G1).
          --preview writes one numbered picture per view (default $TMPDIR/landmarks).
coverage: every region whose points are seen on fewer than 2 photos, with the camera angle that would show it (AC G10).
"""
import json, os, sys
import numpy as np

AXES = [((1, 0, 0), 'left side (+x)'), ((-1, 0, 0), 'right side (-x)'), ((0, 0, 1), 'front'), ((0, 0, -1), 'rear'), ((0, 1, 0), 'top')]


def base(n):
    return n[:-2] if n.endswith('_m') else n


def load(b):
    L = json.load(open(os.path.join(b, 'landmarks.json')))
    V = json.load(open(os.path.join(b, 'views.json')))['views']
    unknown = [k for k in L['views'] if k not in V]
    if unknown:
        sys.exit(f'MODEL.landmarks views {unknown} are not in views.json FAIL')
    return L, V


def seen(L, views=None):
    s = {}
    for k, v in L['views'].items():
        if views is not None and k not in views:
            continue
        for n in v['pts']:
            s.setdefault(base(n), set()).add(k)   # distinct photos: a mirror pick on the same photo is not a second photo
    return s


def angle_for(d):
    d = np.array(d, float); d /= np.linalg.norm(d) + 1e-9
    parts = [name for ax, name in AXES if np.dot(ax, d) > 0.35]
    return ' + '.join(parts) or 'any'


def preview(b, L, V, out):
    from PIL import Image, ImageDraw
    os.makedirs(out, exist_ok=True)
    names = sorted({base(n) for v in L['views'].values() for n in v['pts']})
    num = {n: i + 1 for i, n in enumerate(names)}
    for k, v in L['views'].items():
        im = Image.open(os.path.join(b, V[k]['img'])).convert('RGB'); d = ImageDraw.Draw(im)
        for n, (x, y) in v['pts'].items():
            c = (255, 60, 60) if n.endswith('_m') else (40, 220, 40)
            d.ellipse([x - 4, y - 4, x + 4, y + 4], outline=c, width=2); d.text((x + 6, y - 6), str(num[base(n)]) + ('m' if n.endswith('_m') else ''), fill=c)
        im.save(os.path.join(out, f'landmarks-{k}.png'))
    json.dump(num, open(os.path.join(out, 'landmarks-numbers.json'), 'w'), indent=1)
    print(f'MODEL.landmarks.preview {out} ({len(L["views"])} views, numbers in landmarks-numbers.json)')


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ('check', 'coverage'):
        sys.exit(__doc__)
    mode = sys.argv[1]; a = dict(zip(sys.argv[2::2], sys.argv[3::2])); b = a['--build']
    L, V = load(b)
    fixed = set(L.get('fixed3d', {}))
    S = seen(L, {k for k in L['views'] if not V[k].get('heldout')})   # only fit photos triangulate: held-out picks place held-out cameras
    if mode == 'check':
        one = sorted(n for n, s in S.items() if len(s) < 2 and n not in fixed)
        for n in one:
            print(f'MODEL.landmarks.{n} photos={sorted(S[n])} (>= 2) FAIL')
        bad_centre = [n for n in L.get('centre', []) for k, v in L['views'].items() if n + '_m' in v['pts']]
        if bad_centre:
            print(f'MODEL.landmarks centre points picked as mirrors: {sorted(set(bad_centre))} FAIL')
        ok = not one and not bad_centre and len(S) > 0
        print(f"MODEL.landmarks n={len(S)} picks={sum(len(v['pts']) for v in L['views'].values())} views={len(L['views'])} seen_on_1={len(one)} {'PASS' if ok else 'FAIL'}")
        preview(b, L, V, a.get('--preview', os.path.join(os.environ.get('TMPDIR', '/tmp'), 'landmarks')))
        sys.exit(0 if ok else 1)
    R = L.get('regions', {})
    if not R:
        print('MODEL.coverage no regions in landmarks.json FAIL'); sys.exit(1)
    P = {}
    pp = os.path.join(b, 'points3d.json')
    if os.path.exists(pp):
        P = {k: np.array(v['value']) for k, v in json.load(open(pp))['points'].items()}
    weak = []
    for r, spec in R.items():
        n = min((len(S.get(p, ())) if p not in fixed else 2) for p in spec['points'])
        if n < 2:
            d = spec.get('dir')
            if d is None and P:
                c = np.mean([P[p] for p in spec['points'] if p in P], 0); d = c - np.array([0, c[1] * 0.5, 0])
            weak.append(r)
            print(f"MODEL.coverage.{r} photos={n} (>= 2) take a photo from: {angle_for(d) if d is not None else 'unknown (no dir)'} FAIL")
    print(f"MODEL.coverage regions={len(R)} under_2_photos={len(weak)} {'PASS' if not weak else 'FAIL'}")
    sys.exit(0 if not weak else 1)


if __name__ == '__main__':
    main()
