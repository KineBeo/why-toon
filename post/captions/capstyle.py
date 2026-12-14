"""Caption rules of the golden short: the signed values, drawing one cue, and the checks (cue text and burned pixels).

python post/capstyle.py --check --reel REEL.mp4 --picture PICTURE.mp4 --captions captions.json --srt captions.srt --topic TOPIC.json --params params.json
python post/capstyle.py --mutants --topic TOPIC.json --params params.json [--out DIR]
--check prints JSON: per rule (band, words, lines, chars, font, style) the cues that break it, measured on the cue text and on
the burned pixels (reel frame minus the picture frame under it, at each cue's middle frame).
--mutants plants four faults (mid-screen, 5-word cue, two-line cue, boxed cue) on a picture frame and a clean control; each fault
must FAIL its rule and the control must PASS every rule. Exit 0 only when all are caught.
"""
import argparse, json, math, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import binary_dilation, binary_fill_holes, binary_opening


def load(topic_file, params_file):
    """(P, C, G): params, caption params (values), signed golden rules {band, words, lines, chars, font, style} from the oracle additions."""
    P = json.load(open(params_file))
    C = {k: (x['value'] if isinstance(x, dict) and 'value' in x else x) for k, x in P['captions'].items()}
    T = json.load(open(topic_file))
    # topic data folder: <topics>/<slug>/ beside a core topics/<slug>.json, or the film's pipeline/topic/ beside its topic.json (AC-13 move A)
    base = os.path.dirname(os.path.abspath(topic_file))
    add = next((f for f in (os.path.join(base, *d, 'oracle.additions.json') for d in ([T['topic']], ['pipeline', 'topic'])) if os.path.exists(f)),
               os.path.join(base, T['topic'], 'oracle.additions.json'))
    rows = {r['id']: r for r in json.load(open(add))['thresholds']}
    G = {}
    for k, rid in C['oracle_rows'].items():
        r = rows[rid]
        if not r.get('source'): raise SystemExit(f'{rid} has no source in {add}')
        G[k] = r['value']
    return P, C, G


def geometry(P, C, G):
    W, H = P['delivery']['width']['value'], P['delivery']['height']['value']
    band = (math.ceil(H * G['band'][0] / 100), math.floor(H * G['band'][1] / 100))
    sz = C['safe_zone_pct']
    return W, H, band, (W * sz['left'] / 100, W * (1 - sz['right'] / 100)), round(H * G['font'] / 100)


def font_for(C, size):
    return ImageFont.truetype(next(f for f in C['font_files'] if os.path.exists(f)), size)


def size_of(lines, font, C):
    """(bw, bh): the box of one cue, outline included."""
    s = C['stroke_px']; asc, desc = font.getmetrics()
    return max(font.getlength(l) for l in lines) + 2 * s, (asc + desc) * len(lines) + 2 * s


def draw(lines, font, C, W, H, band, LR, y_centre=None, boxed=False, at=None):
    """One cue as an RGBA layer: white bold text, dark outline (fill_rgb, stroke_rgb), no box, centred in the safe width and in the band,
    or with its box's top-left at `at` (the dodge spot captions.py picks). y_centre and boxed exist only for the planted faults."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); s = C['stroke_px']
    asc, desc = font.getmetrics(); lh = asc + desc
    tw = max(font.getlength(l) for l in lines); bw, bh = tw + 2 * s, lh * len(lines) + 2 * s
    x0 = (LR[0] + LR[1] - bw) / 2
    y0 = ((band[0] + band[1]) / 2 if y_centre is None else y_centre) - bh / 2
    if at is not None: x0, y0 = at
    box = [math.floor(x0), math.floor(y0), math.ceil(x0 + bw), math.ceil(y0 + bh)]
    if boxed: d.rectangle([box[0] - 10, box[1] - 6, box[2] + 10, box[3] + 6], fill=(0, 0, 0, 200))
    for j, l in enumerate(lines):
        d.text((x0 + s + (tw - font.getlength(l)) / 2, y0 + s + j * lh), l, font=font, fill=(*C.get('fill_rgb', (255, 255, 255)), 255), stroke_width=s, stroke_fill=(*C.get('stroke_rgb', (0, 0, 0)), 255))
    return im, box


def cue_faults(cue, G, band):
    """Rules on one cue's text and box: words, lines, chars, band. cue: {text, lines, box}."""
    n = len(cue['text'].split()); f = {}
    if not G['words'][0] <= n <= G['words'][1]: f['words'] = n
    if len(cue['lines']) > G['lines']: f['lines'] = len(cue['lines'])
    if max(len(l) for l in cue['lines']) > G['chars']: f['chars'] = max(len(l) for l in cue['lines'])
    b = cue.get('box')
    if not b or b[1] < band[0] or b[3] > band[1]: f['band'] = b
    return f


def pixel_measure(reel, pic, C, H):
    """Burned caption measured from pixels: ink = reel minus picture. Returns {ink, y0, y1, lines, glyph_pct, outline_frac, far_frac}."""
    S = C['style_check']; r = reel.astype(np.int32); p = pic.astype(np.int32)
    ink = binary_opening(np.abs(r - p).max(-1) >= S['diff_min'], np.ones((S['open_px'], S['open_px']), bool))  # drops 1-2 px codec edge noise
    if ink.sum() < S['min_ink_px']: return {'ink': int(ink.sum())}
    # glyph fill = white reel pixels enclosed by caption ink: on a sunlit pavement (#67 'This time,', picture ~(250,235,200)) the warm-white
    # fill differs from the picture by < diff_min, so 'white & ink' lost a third of the glyphs and their outline read as a box (far 0.22)
    white = binary_fill_holes(ink) & (r.min(-1) >= S['white_min'])
    lum = (r[..., 0] * 299 + r[..., 1] * 587 + r[..., 2] * 114) // 1000
    dark = ink & (lum <= S['dark_lum_max'])
    near = binary_dilation(white, iterations=C['stroke_px'] + S['near_px'])
    if not white.any(): return {'ink': int(ink.sum()), 'white_px': 0}
    rows = np.where(white.any(1))[0]; clusters = []
    for y in rows:
        if clusters and y - clusters[-1][1] <= S['line_gap_rows']: clusters[-1][1] = y
        else: clusters.append([y, y])
    em = max((b - a + 1 for a, b in clusters), default=0)
    lines = sum(b - a + 1 >= 0.4 * em for a, b in clusters)
    return {'ink': int(ink.sum()), 'y0': int(rows[0]) - C['stroke_px'], 'y1': int(rows[-1]) + 1 + C['stroke_px'],  # glyph rows + outline: a saturated colour shifted by the colour conversion is ink but never white
            'lines': int(lines),
            'glyph_pct': round(100 * em / H, 2), 'outline_frac': round(float(dark.sum() / ink.sum()), 3),
            'far_frac': round(float((ink & ~near).sum() / ink.sum()), 3), 'white_px': int(white.sum())}


def pixel_faults(m, G, C, band):
    """Rules on the burned pixels: band (ink rows), lines, font (white glyph height), style (white fill, dark outline, no box)."""
    S = C['style_check']; f = {}
    if 'y0' not in m: return {'missing': m['ink']}
    if m['y0'] < band[0] or m['y1'] > band[1]: f['band'] = [m['y0'], m['y1']]
    if m['lines'] > G['lines']: f['lines'] = m['lines']
    if m['glyph_pct'] > G['font'] * (1 + S['font_tol']): f['font'] = m['glyph_pct']
    if m['white_px'] == 0 or m['outline_frac'] < S['outline_frac_min'] or m['far_frac'] > S['far_frac_max']:
        f['style'] = {k: m[k] for k in ('white_px', 'outline_frac', 'far_frac')}
    return f


def frames_at(video, idx, W, H):
    """RGB frames of video at frame numbers idx (sorted), one streamed ffmpeg pass (a select expression of 100+ terms fails)."""
    want, n, fs = set(idx), W * H * 3, []
    pr = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', video, '-vf', f'scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    k = 0
    while len(fs) < len(want):
        buf = pr.stdout.read(n)
        if len(buf) < n: break
        if k in want: fs.append(np.frombuffer(buf, np.uint8).reshape(H, W, 3))
        k += 1
    pr.stdout.close(); pr.kill(); pr.wait()
    return np.stack(fs) if fs else np.zeros((0, H, W, 3), np.uint8)


def check(A, P, C, G):
    W, H, band, LR, _ = geometry(P, C, G); FPS = P['delivery']['fps']['value']
    cues = json.load(open(A.captions))
    text = [cue_faults(c, G, band) for c in cues]
    idx = sorted({min(int(round((c['t0'] + c['t1']) / 2 * FPS)), 10 ** 9) for c in cues})
    R, Pc = frames_at(A.reel, idx, W, H), frames_at(A.picture, idx, W, H)
    at = {i: k for k, i in enumerate(idx)}
    px = []
    for c in cues:
        k = at[int(round((c['t0'] + c['t1']) / 2 * FPS))]
        if k >= min(len(R), len(Pc)): px.append(({'ink': 0}, {'missing': 'frame not decoded'})); continue
        m = pixel_measure(R[k], Pc[k], C, H); px.append((m, pixel_faults(m, G, C, band)))
    rules = {}
    for rule in ('band', 'words', 'lines', 'chars', 'font', 'style', 'missing'):
        bad = [{'i': i + 1, 't0': c['t0'], 'text': c['text'], 'text_fault': text[i].get(rule), 'pixel_fault': px[i][1].get(rule)}
               for i, c in enumerate(cues) if rule in text[i] or rule in px[i][1]]
        rules[rule] = bad
    glyph = [m['glyph_pct'] for m, _ in px if 'glyph_pct' in m]
    return {'cues': len(cues), 'sampled': sum('y0' in m for m, _ in px), 'band_px': list(band), 'font_px': round(H * G['font'] / 100),
            'glyph_pct_max': max(glyph, default=None), 'glyph_pct_median': float(np.median(glyph)) if glyph else None,
            'outline_frac_min': min((m['outline_frac'] for m, _ in px if 'y0' in m), default=None),
            'far_frac_max': max((m['far_frac'] for m, _ in px if 'y0' in m), default=None),
            'ink_y': [min((m['y0'] for m, _ in px if 'y0' in m), default=None), max((m['y1'] for m, _ in px if 'y0' in m), default=None)],
            'rules': rules, 'signed': G}


def mutants(A, P, C, G):
    """Four planted faults on a textured frame, plus a clean control. Each fault must FAIL its rule; the control none."""
    W, H, band, LR, size = geometry(P, C, G); font = font_for(C, size)
    rng = np.random.default_rng(7)
    yy, xx = np.mgrid[0:H, 0:W]
    pic = np.stack([(xx * 255 // W), (yy * 200 // H + 30), np.full((H, W), 120)], -1).astype(np.int16)
    pic = np.clip(pic + rng.integers(-12, 13, pic.shape), 0, 255).astype(np.uint8)
    cases = [('control', ['more roads'], {}, set()),
             ('mid-screen', ['more roads'], {'y_centre': H / 2}, {'band'}),
             ('five-word cue', ['more roads mean more cars'], {}, {'words', 'chars'}),
             ('two-line cue', ['more', 'roads'], {}, {'lines'}),
             ('boxed cue', ['more roads'], {'boxed': True}, {'style'})]
    res, caught, frames = [], 0, []
    for name, lines, kw, want in cases:
        layer, box = draw(lines, font, C, W, H, band, LR, **kw)
        reel = Image.alpha_composite(Image.fromarray(pic).convert('RGBA'), layer).convert('RGB')
        frames.append((name, reel))
        tf = cue_faults({'text': ' '.join(lines), 'lines': lines, 'box': box}, G, band)
        m = pixel_measure(np.asarray(reel), pic, C, H); pf = pixel_faults(m, G, C, band)
        got = set(tf) | set(pf); ok = (got == set()) if not want else want <= got
        caught += ok
        res.append({'case': name, 'want_fail': sorted(want), 'failed': sorted(got), 'text_faults': tf, 'pixel_faults': pf, 'measure': m, 'ok': ok})
        print(f"MUTANT {name}: {'CAUGHT' if ok and want else 'CLEAN' if ok else 'MISSED'} failed={sorted(got)} want={sorted(want) or 'none'}")
    if A.out:
        os.makedirs(A.out, exist_ok=True)
        sheet = Image.new('RGB', (W * len(frames), H), 'white')
        for k, (_, im) in enumerate(frames): sheet.paste(im, (k * W, 0))
        sheet.save(os.path.join(A.out, 'mutant-frames.png'))
        json.dump(res, open(os.path.join(A.out, 'mutants.json'), 'w'), indent=1)
    print(f'MUTANTS caught {caught} of {len(cases)}')
    return caught == len(cases)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true'); ap.add_argument('--mutants', action='store_true')
    ap.add_argument('--reel'); ap.add_argument('--picture'); ap.add_argument('--captions'); ap.add_argument('--srt')
    ap.add_argument('--topic', required=True); ap.add_argument('--params', required=True); ap.add_argument('--out')
    A = ap.parse_args(); P, C, G = load(A.topic, A.params)
    if A.mutants: raise SystemExit(0 if mutants(A, P, C, G) else 1)
    print(json.dumps(check(A, P, C, G)))
