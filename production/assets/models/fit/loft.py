"""Write a patch cage (models/build/build.py format) for curved objects from key lines: python3 models/fit/loft.py <loft.json> <cage.json>
The method of the hand-built car cages, as data: key lines traced on the fitted photo views and lifted to 3D (beltline, shoulder,
roof edge, sill, centre line ...) run along the loft axis; at each station the lines give one cross section; neighbouring stations
are joined by Coons patches, one patch per band of lines. Only the x >= 0 half is written; build.py mirrors at x = 0.
loft.json: {"id", "frame", "levels", "params", "parts", "prims" (copied as they are, build.py format), "lofts": [{
  "name", "part", "axis": 0|1|2 (default 2, z), "facing": [x, y, z] (optional, outward normal hint),
  "lines": [{"name", "points": [[x, y, z], ...]}]   ordered across the section; each a polyline whose axis coordinate only grows;
                                                    at a station a line gives its linear interpolation (clamped at its ends),
  "stations": [a, b, ...] | {"from", "to", "count", "extra": [...]}   where cross sections are cut (add stations where the
                                                    surface turns: plan corners, arch ends; two closer than 1.5 mm are merged),
  "bands": [{"name", "from": line index, "to": line index}]   rows of patches (default one band over every line); a line where
                                                    two bands meet is a shared patch edge,
  "creaseLines": [line name, ...]   lines kept sharp (a shoulder or a beltline crease), the rest join smooth,
  "inset": [[station, d], ...]   optional plan rounding: x is pulled in by d (linear between entries; rounded nose and tail),
  "arches": [{"centre": [station, height], "radius", "below": line index, "minGap": m}]   a wheel opening: inside the arch the
                                                    lines from "below" + 1 down are squeezed between line "below" and the arch
                                                    top (never closer than minGap to line "below"; default 0.03 m)}]}"""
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
        lo = min(ya, y3 - a.get('minGap', 0.03))
        for p in sec[k + 1:]: p[up] = y3 - (y3 - p[up]) * (y3 - lo) / (y3 - yb)
    return sec


S = json.load(open(sys.argv[1]))
pts, patches, parts = {}, [], json.loads(json.dumps(S['parts']))
for L in S['lofts']:
    nm, zs, nl = L['name'], stations(L['stations']), len(L['lines'])
    g = {}; names = []
    for i, z in enumerate(zs):
        row = []
        for j, p in enumerate(section(L, z)):
            k = f'{nm}.s{i:03d}.{j}'; g[k] = [round(c, 5) for c in p]; row.append(k)
        names.append(row)
    pts[nm] = {'unit': 'm', 'src': L.get('src', 'models/fit/loft.py key lines of ' + nm), 'value': g}
    bands = L.get('bands') or [{'name': 'all', 'from': 0, 'to': nl - 1}]
    for i in range(len(zs) - 1):
        a, b = names[i], names[i + 1]
        for bd in bands:
            lo, hi = bd['from'], bd['to']; sa, sb = a[lo:hi + 1], b[lo:hi + 1]
            p = {'name': f"{nm} {bd['name']} {i}", 'part': L['part'], 'n': [hi - lo, 1],
                 'sides': [sa, [sa[-1], sb[-1]], sb[::-1], [sb[0], sa[0]]]}
            if 'facing' in L: p['facing'] = L['facing']
            patches.append(p)
        cl = parts[L['part']].setdefault('creaseLines', [])
        for ln in L.get('creaseLines', []):
            j = next(j for j, l in enumerate(L['lines']) if l['name'] == ln); cl.append([a[j], b[j]])
cage = {'id': S.get('id', 'loft-cage'), 'about': 'written by models/fit/loft.py from ' + sys.argv[1].split('/')[-1] + '; do not edit by hand',
        'frame': S['frame'], 'levels': S['levels'], 'params': S['params'], 'points': pts, 'parts': parts, 'patches': patches, 'prims': S.get('prims', [])}
json.dump(cage, open(sys.argv[2], 'w'), indent=1)
print('cage', sys.argv[2], 'lofts', len(S['lofts']), 'patches', len(patches), 'points', sum(len(p['value']) for p in pts.values()))
