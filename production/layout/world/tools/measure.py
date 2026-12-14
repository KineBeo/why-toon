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
PRE = (R.get('preset') or {}).get('values') if (R.get('light') or {}).get('state') == 'preset' else None   # a place on a day-cycle preset: its floors are the preset's own
for i, t in enumerate(probes):
    L = luma(beauty[i]).mean()
    if PRE:
        check(f'brightness, probe {i + 1} ({T["phase"][i]}, {t} s, preset {R["preset"]["name"]})', f'{L:.1f}', L >= PRE['frameLumaMin'], f'mean luma ≥ {PRE["frameLumaMin"]} (preset)', 'engine/light-presets.js frameLumaMin (STYLE.md section 3: darkest places 65-91; the approved orchard night 39.6 x 0.95)'); continue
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
    B = R.get('depthBins') or {'foreM': 6, 'midM': 30}   # the bands scale with the place's own extent (engine/spec.js depthBins); legacy films: the orchard's 6 / 30 m
    geo = m.max(2) > .5; n = max(int(geo.sum()), 1); fr = [float((m[..., c] > .5).sum()) / n for c in range(3)]
    check(f'depth layers, probe {i + 1} ({probes[i]} s, bands {B["foreM"]:g} / {B["midM"]:g} m)', 'fore {:.2f} · mid {:.2f} · back {:.2f}'.format(*fr), all(f >= T['min'][c] for c, f in enumerate(fr)),
          'fore ≥ {} · mid ≥ {} · back ≥ {}'.format(*T['min']), T['src'])

# 5b. a day place: its sky reads as day, its key is a cooler midday colour, its lead is lit (the round-1 Stuttgart places read as dusk, 3 of 3 viewers)
L = R.get('light') or {}
if L.get('state') == 'day':
    T = TH['day_sky']; seen = 0
    for i in T['probes']:
        d = img(f'p{i}_depth.png')
        if d is None: continue
        sky = d.max(2) < .5
        if sky.mean() < T['min_share']: continue
        seen += 1; c = np.median(beauty[i][sky], axis=0); h, sat, v = hsv(c[None, None]); hh = float(h[0, 0]); Y = float(luma(c[None, None])[0, 0])
        check(f'sky reads as day, probe {i + 1} ({probes[i]} s)', f'hue {hh:.0f}°, luma {Y:.0f} ({sky.mean() * 100:.0f} % of frame is sky)', T['hue'][0] <= hh <= T['hue'][1] and Y >= T['min_luma'], f'blue sky: hue {T["hue"][0]}–{T["hue"][1]}°, luma ≥ {T["min_luma"]}', T['src'])
    if not seen: rows.append(('PASS', 'sky reads as day', 'no open sky in the probe frames (an interior)', 'n/a', T['src']))
    T = TH['day_key']; hx = L.get('sunHex') or '#000000'
    r, g, b = [int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5)]; lin = lambda c: ((c + .055) / 1.055) ** 2.4 if c > .04045 else c / 12.92
    r, g, b = lin(r), lin(g), lin(b); X, Y, Z = .4124564 * r + .3575761 * g + .1804375 * b, .2126729 * r + .7151522 * g + .072175 * b, .0193339 * r + .119192 * g + .9503041 * b
    x, y = X / max(X + Y + Z, 1e-9), Y / max(X + Y + Z, 1e-9); n = (x - .332) / (.1858 - y); K = 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33
    check('midday key colour', f'{hx}: about {K:.0f} K', T['kelvin'][0] <= K <= T['kelvin'][1], f'{T["kelvin"][0]}–{T["kelvin"][1]} K', T['src'])
    T = TH['lit_lead']
    for i in T['probes']:
        a = beauty[i]; H_, W_ = a.shape[:2]; box = a[int(H_ * .35):int(H_ * .65), int(W_ * .30):int(W_ * .70)]
        c = np.where(box > .04045, ((box + .055) / 1.055) ** 2.4, box / 12.92); Yl = c @ [.2126729, .7151522, .072175]; f = np.where(Yl > .008856, np.cbrt(Yl), 7.787 * Yl + 16 / 116); Ls = float((116 * f - 16).mean())
        check(f'lead is lit, probe {i + 1} ({probes[i]} s)', f'centre-box L* {Ls:.1f}', Ls >= T['min_L'], f'centre box mean L* ≥ {T["min_L"]}', T['src'])

# 5c. a place on a day-cycle preset: the preset's numbers are in range, the hero / subject stays lit, nothing is blown to neon
if PRE:
    RG = R['preset']['ranges']; name = R['preset']['name']; T = TH['preset_light']
    bad = [f'{k} {PRE.get(k)}' for k, r in RG.items() if k in PRE and not (r['min'] <= PRE[k] <= r['max'])]
    miss = [k for k in RG if k not in PRE and k not in ('shadowHueDeg', 'shadowSat', 'keyKelvin')]
    check(f'preset "{name}": every key present and in range', 'all {} in range'.format(len(RG) - 2) if not bad and not miss else '; '.join(['out of range: ' + ', '.join(bad)] * bool(bad) + ['missing: ' + ', '.join(miss)] * bool(miss)), not bad and not miss, 'every key inside engine/light-presets.js RANGES', 'engine/light-presets.js')
    meds = []
    for i in T['probes'] + [2]:
        m = img(f'p{i}_hero.png')
        if m is None: continue
        mk = erode(m[..., 0] > .5)
        if mk.sum() >= T['min_px']: meds.append((i, float(np.median(luma(beauty[i])[mk])), int(mk.sum())))
    if not meds: check(f'hero / subject luminance, preset "{name}"', 'hero under ' + str(T['min_px']) + ' px in the push-in and late flight probes', False, f'hero mask ≥ {T["min_px"]} px', T['src'])
    else:
        worst = min(m[1] for m in meds)
        check(f'hero / subject luminance floor, preset "{name}"', ' · '.join(f'probe {i + 1}: median luma {v:.0f} ({n} px)' for i, v, n in meds), worst >= PRE['heroLumaMin'], f'median luma of the hero ≥ {PRE["heroLumaMin"]}', T['src'])
    clip = max(float((beauty[i].max(2) * 255 > T['blown_level']).mean()) for i in range(4))
    check(f'not blown to neon, preset "{name}"', f'{clip * 100:.1f} % of pixels above {T["blown_level"]} (worst probe)', clip <= PRE['clipMax'], f'≤ {PRE["clipMax"] * 100:.0f} %', T['src'])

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
if PRE and PRE['sunElevDeg'] <= TH['preset_light']['low_sun_deg']:
    rows.append(('PASS', 'hero in the real sun', f'n/a: preset "{R["preset"]["name"]}" key stands {PRE["sunElevDeg"]} deg up (at or under {TH["preset_light"]["low_sun_deg"]} deg the place\'s own parapets and cars may shade the hero; its luminance floor still applies); measured {R["heroSun"]["metres"]} m', 'n/a below the low-sun limit', TH['preset_light']['low_sun_src']))
else: rep('hero in the real sun', 'heroSun', lambda v: v['metres'] > T['hero_sun_min'], f'sun ray clear by > {T["hero_sun_min"]} m', T['hero_sun_src'], lambda v: f'{v["metres"]} m')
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
