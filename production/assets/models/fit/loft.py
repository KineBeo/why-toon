"""Write a patch cage (models/build/build.py format) for curved objects from key lines: python3 models/fit/loft.py <loft.json> <cage.json>
The method of the hand-built car cages, as data: key lines traced on the fitted photo views and lifted to 3D (beltline, shoulder,
roof edge, sill, centre line ...) run along the loft axis; at each station the lines give one cross section; neighbouring stations
are joined by Coons patches, one patch per band of lines. Only the x >= 0 half is written; build.py mirrors at x = 0.
All keys are snake_case. loft.json: {"id", "frame", "levels", "params", "parts", "prims" (copied as they are, build.py format), "lofts": [{
  "name", "part", "axis": 0|1|2 (default 2, z), "facing": [x, y, z] (optional, outward normal hint),
  "lines": [{"name", "points": [[x, y, z], ...]}]   ordered across the section; each a polyline whose axis coordinate only grows;
                                                    at a station a line gives its linear interpolation (clamped at its ends),
  "stations": [a, b, ...] | {"from", "to", "count", "extra": [...]}   where cross sections are cut (add stations where the
                                                    surface turns: plan corners, arch ends; two closer than 1.5 mm are merged),
  "bands": [{"name", "from": line index, "to": line index}]   rows of patches (default one band over every line); a line where
                                                    two bands meet is a shared patch edge,
  "crease_lines": [line name, ...]   lines kept sharp (a shoulder or a beltline crease), the rest join smooth,
  "inset": [[station, d], ...]   optional plan rounding: x is pulled in by d (linear between entries; rounded nose and tail),
  "caps": ["start", "end"]   close the open ends: at the first / last station one quad patch (part of the same part) fills the
                                                    section against the x = 0 plane. The first and last line of the section must
                                                    lie on x = 0 (roof centre line, underside centre line; at least 3 lines).
                                                    The patch runs from the section (first line to the middle line, middle
                                                    line to last line) to the centre line on x = 0, so that after the mirror the
                                                    shell is closed (0 non-manifold edges). Point names: <name>_cap<start|end>_<k>,
  "arches": [{"centre": [station, height], "radius", "below": line index, "min_gap": m}]   a wheel opening: inside the arch the
                                                    lines from "below" + 1 down are squeezed between line "below" and the arch
                                                    top (never closer than min_gap to line "below"; default 0.03 m)}]}
Point names of a station: <name>_s<station 000>_<line index> ("-" and "." in name become "_").
Box plus loft (a truck: box cargo box, curved cab): one loft.json, each curved part its own loft with its own part and "caps",
box parts as "prims" (build.py prim format, copied to the cage unchanged; their points go in "points" of loft.json under a
name of their own and are copied too), or a slab from fit/slab.py merged into the cage. Minimal example:
  {"id": "truck", "frame": {"x": "left", "y": "up", "z": "forward"}, "levels": ["primary"], "params": {"subsurf": 2},
   "parts": {"cab": {"level": "primary"}, "cargo": {"level": "primary"}},
   "points": {"cargo": {"unit": "m", "value": {"c0": [0, 0, -2], "c1": [1, 0, -2], ...}}},
   "prims": [{"name": "cargo box", "part": "cargo", "type": "box", "points": ["c0", "c1", ...]}],
   "lofts": [{"name": "cab", "part": "cab", "caps": ["start", "end"], "stations": {"from": 0, "to": 1, "count": 5},
              "lines": [{"name": "roof", "points": [[0, 2.0, 0], [0, 2.0, 1]]}, {"name": "side", "points": [[0.8, 1.5, 0], [0.9, 1.5, 1]]},
                        {"name": "sill", "points": [[0, 0.5, 0], [0, 0.5, 1]]}]}]}
Top-level "points" of loft.json are copied to the cage as they are (the prim format of build.py decides its fields)."""
import json, math, sys


def interp(pl, s, ax):
    pl = sorted(pl, key=lambda p: p[ax])
    if s <= pl[0][ax]: return list(pl[0])
    for p, q in zip(pl, pl[1:]):
        if s <= q[ax]:
            t = (s - p[ax]) / ((q[ax] - p[ax]) or 1)
            return [p[i] + (q[i] - p[i]) * t for i in range(3)]
    return list(pl[-1])


def lerp1(tab, s):
    if not tab: return 0.0
    tab = sorted(tab)
    if s <= tab[0][0]: return tab[0][1]
    for (a, x), (b, y) in zip(tab, tab[1:]):
        if s <= b: return x + (y - x) * (s - a) / ((b - a) or 1)
    return tab[-1][1]


def stations(st):
    if isinstance(st, dict):
        f, t, n = st['from'], st['to'], st['count']
        zs = [f + (t - f) * i / (n - 1) for i in range(n)] + [z for z in st.get('extra', []) if min(f, t) <= z <= max(f, t)]
    else:
        zs = list(st)
    zs = sorted(set(round(z, 5) for z in zs))
    return [z for i, z in enumerate(zs) if i == 0 or z - zs[i - 1] > 0.0015]


def section(L, s):
    ax = L.get('axis', 2); up = 1 if ax != 1 else 2; side = 0
    sec = [interp(l['points'], s, ax) for l in L['lines']]
    d = lerp1(L.get('inset', []), s)
    for p in sec: p[side] = max(0.0, p[side] - d) if p[side] > 0 else p[side]
    for a in L.get('arches', []):
        c, h = a['centre']; r = a['radius']; k = a['below']
        if abs(s - c) >= r: continue
        ya = h + math.sqrt(r * r - (s - c) ** 2)
        y3, yb = sec[k][up], sec[-1][up]
        if ya <= yb or y3 <= yb: continue
        lo = min(ya, y3 - a.get('min_gap', 0.03))
        for p in sec[k + 1:]: p[up] = y3 - (y3 - p[up]) * (y3 - lo) / (y3 - yb)
    return sec


def nm(x): return x.replace('-', '_').replace('.', '_')


def lerp3(a, b, t): return [round(a[i] + (b[i] - a[i]) * t, 5) for i in range(3)]


def cap(L, sec, g, names, lname, which, part):
    """one quad patch closing the section sec (list of 3D points, first and last on x = 0) against the centre line x = 0"""
    nl = len(sec)
    if nl < 3: sys.exit(f'{L["name"]}: caps need at least 3 lines')
    for e in (sec[0], sec[-1]):
        if abs(e[0]) > 1e-4: sys.exit(f'{L["name"]}: first and last line must lie on x = 0 for caps (x = {e[0]})')
    m = (nl - 1) // 2; a, b = m, nl - 1 - m
    T, B = names[0], names[-1]
    cn = [f'{lname}_cap{which}_{k}' for k in range(a + b + 1)]   # centre line from B (0) to T (a + b)
    for k, c in enumerate(cn): g[c] = lerp3(sec[-1], sec[0], k / (a + b))
    cn[0], cn[-1] = B, T
    p = {'name': f'{L["name"]} cap {which}', 'part': part, 'n': [a, b], 'sides': [names[:m + 1], names[m:], cn[:a + 1], cn[a:]]}
    return p


S = json.load(open(sys.argv[1]))
pts, patches, parts = {}, [], json.loads(json.dumps(S['parts']))
for L in S['lofts']:
    nm_, zs, nl = L['name'], stations(L['stations']), len(L['lines'])
    lname = nm(nm_)
    g = {}; names = []; secs = []
    for i, z in enumerate(zs):
        row = []; sec = section(L, z); secs.append(sec)
        for j, p in enumerate(sec):
            k = f'{lname}_s{i:03d}_{j}'; g[k] = [round(c, 5) for c in p]; row.append(k)
        names.append(row)
    bands = L.get('bands') or [{'name': 'all', 'from': 0, 'to': nl - 1}]
    for i in range(len(zs) - 1):
        a, b = names[i], names[i + 1]
        for bd in bands:
            lo, hi = bd['from'], bd['to']; sa, sb = a[lo:hi + 1], b[lo:hi + 1]
            p = {'name': f"{nm_} {bd['name']} {i}", 'part': L['part'], 'n': [hi - lo, 1],
                 'sides': [sa, [sa[-1], sb[-1]], sb[::-1], [sb[0], sa[0]]]}
            if 'facing' in L: p['facing'] = L['facing']
            patches.append(p)
        cl = parts[L['part']].setdefault('crease_lines', [])
        for ln in L.get('crease_lines', []):
            j = next(j for j, l in enumerate(L['lines']) if l['name'] == ln); cl.append([a[j], b[j]])
    for which in L.get('caps', []):
        i = 0 if which == 'start' else len(zs) - 1
        p = cap(L, secs[i], g, names[i], lname, which, L['part'])
        p['facing'] = [(-1 if which == 'start' else 1) * (k == L.get('axis', 2)) for k in range(3)]  # outward along the axis
        patches.append(p)
    pts[nm_] = {'unit': 'm', 'src': L.get('src', 'models/fit/loft.py key lines of ' + nm_), 'value': g}
for k, v in S.get('points', {}).items(): pts[k] = v
cage = {'id': S.get('id', 'loft-cage'), 'about': 'written by models/fit/loft.py from ' + sys.argv[1].split('/')[-1] + '; do not edit by hand',
        'frame': S['frame'], 'levels': S['levels'], 'params': S['params'], 'points': pts, 'parts': parts, 'patches': patches, 'prims': S.get('prims', [])}
json.dump(cage, open(sys.argv[2], 'w'), indent=1)
print('cage', sys.argv[2], 'lofts', len(S['lofts']), 'patches', len(patches), 'points', sum(len(p['value']) for p in pts.values()))
