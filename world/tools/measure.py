"""tools/measure.py — measure a gate folder against tools/thresholds.json and print PASS / FAIL per check.
python measure.py <gate-dir> [--json]
A gate folder holds report.json and, for each probe i, p{i}_beauty.png and the masks p{i}_subject / hero / ink / depth.png
(made by gate.mjs), plus end_hero.png. A legacy folder (tools/legacy.mjs) has the beauty frames and a partial report only:
a check with nothing to measure FAILS as "not measurable (not built through the engine)".
Every threshold and its source (a measurement on v2, v1 or test10) is in thresholds.json, next to its number."""
import sys, os, json
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
TH = json.load(open(os.path.join(HERE, 'thresholds.json')))
D = sys.argv[1]
R = json.load(open(os.path.join(D, 'report.json')))
ok_all, rows = True, []

def img(f):
    p = os.path.join(D, f)
    return np.asarray(Image.open(p).convert('RGB')).astype(float) / 255 if os.path.exists(p) else None
def luma(a): return (a @ [.299, .587, .114]) * 255
def hsv(a):
    mx, mn = a.max(2), a.min(2); d = mx - mn + 1e-9; r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, (mx - mn) / np.maximum(mx, 1e-6), mx
def erode(m):   # one pixel in: keeps mask pixels whose 4 neighbours are in the mask (no edge blending with the background)
    e = m.copy(); e[1:] &= m[:-1]; e[:-1] &= m[1:]; e[:, 1:] &= m[:, :-1]; e[:, :-1] &= m[:, 1:]; return e
def hue_of(hexs):
    r, g, b = (int(hexs[i:i + 2], 16) / 255 for i in (1, 3, 5)); a = np.array([[[r, g, b]]]); h, s, v = hsv(a); return float(h[0, 0]), float(s[0, 0]), float(luma(a)[0, 0])
def check(name, value, ok, need, why):
    global ok_all
    ok_all &= bool(ok)
    rows.append((('PASS' if ok else 'FAIL'), name, value, need, why))
def missing(name, need, why): check(name, 'not measurable (not built through the engine)', False, need, why)

probes = R.get('probes', [1.5, 5, 6.5, 9.5])
beauty = [img(f'p{i}_beauty.png') for i in range(4)]

# 1. brightness floor per camera phase (v1 was too dark: 36 / 73 / 88 / 28)
T = TH['luma_floor']
for i, t in enumerate(probes):
    L = luma(beauty[i]).mean()
    check(f'brightness, probe {i + 1} ({T["phase"][i]}, {t} s)', f'{L:.1f}', L >= T['min'][i], f'mean luma ≥ {T["min"][i]}', T['src'])

# 2. no grey flat middle: colourfulness (Hasler–Süsstrunk) in the flight
T = TH['colourful_flight']
for i in (1, 2):
    a = beauty[i]; rg = a[..., 0] - a[..., 1]; yb = .5 * (a[..., 0] + a[..., 1]) - a[..., 2]
    C = (np.hypot(rg.std(), yb.std()) + .3 * np.hypot(rg.mean(), yb.mean())) * 255
    check(f'colour in the flight, probe {i + 1} ({probes[i]} s)', f'{C:.1f}', C >= T['min'], f'colourfulness ≥ {T["min"]}', T['src'])

# 3. subject colour stays its own (test10's oranges went salmon-pink at dawn)
T = TH['subject_hue']
subj = R.get('subjects') or TH['legacy_subjects']
h0, s0, _ = hue_of(subj[0]['hex'])
for i in T['probes']:
    a = beauty[i]; m = img(f'p{i}_subject.png')
    if m is not None:
        mask = erode(m[..., 0] > .5)
    else:   # legacy: no mask pass; key the subject by colour (warm, saturated, lit), the way a viewer finds it
        h, s, v = hsv(a); hh = np.where(h > 180, h - 360, h); mask = (hh > h0 - 40) & (hh < h0 + 30) & (s > .45) & (v > .35)
    n = int(mask.sum())
    if n < T['min_px']:
        check(f'subject colour, probe {i + 1}', f'{n} px of subject', False, f'≥ {T["min_px"]} subject px in frame', T['src']); continue
    h, s, v = hsv(a); hm = np.median(((h[mask] - h0 + 180) % 360) - 180); sm = np.median(s[mask])
    check(f'subject colour, probe {i + 1} ({probes[i]} s, "{subj[0]["name"]}")', f'hue {h0 + hm:.1f}° (drift {hm:+.1f}°), sat {sm:.2f}',
          abs(hm) <= T['max_drift'] and sm >= T['min_sat'], f'|drift| ≤ {T["max_drift"]}°, sat ≥ {T["min_sat"]}', T['src'])

# 4. ink never black, never red: the ink colour itself, and the ink pixels on screen
T = TH['ink']
ink = R.get('ink')
if ink:
    hh, _, L = hue_of(ink)
    check('ink colour (the hull material)', f'{ink}: hue {hh:.0f}°, luma {L:.0f}', T['hue'][0] <= hh <= T['hue'][1] and L >= T['min_luma'],
          f'plum: hue {T["hue"][0]}–{T["hue"][1]}°, luma ≥ {T["min_luma"]}', T['src'])
else: missing('ink colour (the hull material)', 'plum', T['src'])
inkpx = []
for i in range(4):
    m = img(f'p{i}_ink.png')
    if m is not None: inkpx.append(luma(beauty[i])[m[..., 0] > .5])
if inkpx:
    v = np.concatenate(inkpx); dark = float((v < T['black_luma']).mean())
    check('ink on screen never black', f'{dark * 100:.1f} % of {v.size} ink px below luma {T["black_luma"]}', dark <= T['max_black_frac'], f'≤ {T["max_black_frac"] * 100:.0f} %', T['src_screen'])
else: missing('ink on screen never black', 'ink mask', T['src_screen'])

# 5. depth layers: fore, mid and back each hold a share of the ground-level frame (aerial perspective needs all three)
T = TH['depth_layers']
for i in T['probes']:
    m = img(f'p{i}_depth.png')
    if m is None: missing(f'depth layers, probe {i + 1}', 'depth mask', T['src']); continue
    geo = m.max(2) > .5; n = max(int(geo.sum()), 1); fr = [float((m[..., c] > .5).sum()) / n for c in range(3)]
    check(f'depth layers, probe {i + 1} ({probes[i]} s)', 'fore {:.2f} · mid {:.2f} · back {:.2f}'.format(*fr), all(f >= T['min'][c] for c, f in enumerate(fr)),
          'fore ≥ {} · mid ≥ {} · back ≥ {}'.format(*T['min']), T['src'])

# 6. the hero shown big at the end
T = TH['hero_end']
m = img('end_hero.png')
if m is None: missing('hero size at the end', f'≥ {T["min_width"]} of frame width', T['src'])
else:
    on = m[..., 0] > .5; cols = np.where(on.any(0))[0]; w = (cols[-1] - cols[0] + 1) / on.shape[1] if cols.size else 0
    check('hero size at the end', f'{w:.2f} of frame width', w >= T['min_width'], f'≥ {T["min_width"]}', T['src'])

# 7. report checks: density, dressing, kit, light, clearances
T = TH['report']
def rep(name, key, test, need, why, fmt=lambda v: v):
    v = R.get(key)
    if v is None: missing(name, need, why)
    else: check(name, fmt(v), test(v), need, why)
rep('triangles', 'tris', lambda v: v >= T['tris_min'], f'≥ {T["tris_min"]:,}', T['tris_src'], lambda v: f'{v:,}')
rep('prop kinds', 'props', lambda v: len(v) >= T['kinds_min'], f'≥ {T["kinds_min"]}', T['kinds_src'], lambda v: f'{len(v)} kinds, {sum(v.values()):,} placed')
rep('craft-kit shaping tools called', 'shaping', lambda v: len(v) >= T['shaping_min'], f'≥ {T["shaping_min"]}', T['shaping_src'], lambda v: f'{len(v)}: {", ".join(v) or "none"}')
rep('GTAO on', 'ao', lambda v: v is True, 'on', T['ao_src'])
rep('sun casts shadows', 'sunShadow', lambda v: v is True, 'on', T['shadow_src'])
rep('colliders registered', 'colliders', lambda v: v >= T['colliders_min'], f'≥ {T["colliders_min"]}', T['colliders_src'])
rep('lens clearance from geometry', 'camClear', lambda v: v['metres'] >= T['cam_clear_min'], f'≥ {T["cam_clear_min"]} m', T['cam_clear_src'], lambda v: f'{v["metres"]} m (frame {v.get("frame")})')
rep('hero hangs clear of its crown', 'heroClear', lambda v: v['metres'] >= T['hero_clear_min'], f'≥ {T["hero_clear_min"]} m', T['hero_clear_src'], lambda v: f'{v["metres"]} m')
rep('hero in the real sun', 'heroSun', lambda v: v['metres'] > T['hero_sun_min'], f'sun ray clear by > {T["hero_sun_min"]} m', T['hero_sun_src'], lambda v: f'{v["metres"]} m')
B, spec_bands = R.get('bands'), R.get('specBands')
if B and spec_bands:
    gaps = [f'{b}: {k}' for b, ks in spec_bands.items() for k in ks if not B.get(b, {}).get(k)]
    check('every spec dressing kind placed in its band', 'all placed' if not gaps else 'missing ' + '; '.join(gaps), not gaps, 'all', T['bands_src'])
else: missing('every spec dressing kind placed in its band', 'all', T['bands_src'])

w = max(len(r[1]) for r in rows)
print(f'gate: {D}')
for st, name, val, need, why in rows: print(f'  {st}  {name:<{w}}  {val}   [need {need}]')
fails = [r for r in rows if r[0] == 'FAIL']
print(f'RESULT: {"PASS" if ok_all else "FAIL"} ({len(rows) - len(fails)}/{len(rows)} checks pass)')
if '--json' in sys.argv: json.dump([dict(zip(('status', 'check', 'value', 'need', 'source'), r)) for r in rows], open(os.path.join(D, 'result.json'), 'w'), indent=1, ensure_ascii=False)
sys.exit(0 if ok_all else 1)
