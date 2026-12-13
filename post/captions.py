"""Captions from the locked word times: cues, SRT, one PNG per cue and an ffmpeg concat list for the burn-in.

python post/captions.py --film FILM --topic TOPIC.json --video PICTURE.mp4 --dur SECONDS --out DIR --params params.json
Writes DIR/captions.srt, DIR/captions.json, DIR/cap/*.png, DIR/cap/list.txt; prints stats JSON.
Every cue sits in ONE fixed caption band (params captions.band_pct: the golden short's band, kept inside the strictest cited
9:16 safe zone), never mid-screen. A cue whose box touches an on-screen label (labels.py) stays in the band and the touch is
reported (captions.json label_hits, G16 PHONE.LABELS); the caption never moves out of the band to dodge a label.
"""
import argparse, json, math, os, sys
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from labels import label_track, touches, params as label_params

def wrap(ws, C):
    """Balanced split into at most max_lines lines of <= LINE chars; None if it does not fit."""
    line = min(C['style_line_chars'], C['max_line_chars'])
    t = ' '.join(ws)
    if len(t) <= line: return [t]
    if min(C['max_lines'], C.get('style_max_lines', C['max_lines'])) < 2: return None
    best = None
    for k in range(1, len(ws)):
        a, b = ' '.join(ws[:k]), ' '.join(ws[k:])
        if len(a) <= line and len(b) <= line and (best is None or max(len(a), len(b)) < max(map(len, best))): best = [a, b]
    return best if C['max_lines'] >= 2 else None


def chunk(words, C, dur):
    """Cues by dynamic programming: every cue fits the lines and holds words of ONE spoken line (never spans two);
    cost for speed, length and breaks off punctuation. words: [{w, t0, t1, line}]."""
    n = len(words); INF = float('inf')
    nxt_t0 = lambda j: words[j]['t0'] if j < n else dur

    def cost(i, j):
        if words[i]['line'] != words[j - 1]['line']: return INF  # a cue never spans two spoken lines
        ws = [x['w'] for x in words[i:j]]
        if wrap(ws, C) is None: return INF
        end = min(nxt_t0(j), words[j - 1]['t1'] + C['gap_fill_s'])
        dur_ = max(end - words[i]['t0'], 1e-3)
        ch = len(' '.join(ws))
        c = 10.0
        c += 1000 * max(0, ch / max(nxt_t0(j) - words[i]['t0'], 1e-3) - C['max_cps'] * .97)  # speed (3 % margin for frame and millisecond rounding), using all time up to the next cue
        c += 1000 * max(0, C['min_s'] - (nxt_t0(j) - words[i]['t0']))
        c += 1000 * max(0, dur_ - C['max_s'])
        last = ws[-1][-1]
        c += 8 * sum(w[-1] in '.?!' for w in ws[:-1])  # a sentence end inside a cue
        c += 0 if last in '.?!' else 3 if last in ',;:' else 12
        return c

    best = [0.0] + [INF] * n; back = [0] * (n + 1)
    for j in range(1, n + 1):
        for i in range(max(0, j - 24), j):
            if best[i] == INF: continue
            c = best[i] + cost(i, j)
            if c < best[j]: best[j], back[j] = c, i
    cues, j = [], n
    while j > 0: cues.append(words[back[j]:j]); j = back[j]
    return cues[::-1]


def band_px(C, H):
    """The caption band [top, bottom] in px: whole pixels inside captions.band_pct."""
    b = C['band_pct']; return math.ceil(H * b['top'] / 100), math.floor(H * b['bottom'] / 100)


def outside_band(box, band):
    """True when a caption box [x0, y0, x1, y1] leaves the band (top, bottom) in px."""
    return box[1] < band[0] or box[3] > band[1]


def words_of(lines):
    return [dict(w, line=k) for k, l in enumerate(lines) for w in l['words']]


if '--self-test' in sys.argv:  # planted: two short spoken lines close together; one cue for both would read well, but must not happen
    P = json.load(open(sys.argv[sys.argv.index('--params') + 1]))
    C = {k: (x['value'] if isinstance(x, dict) and 'value' in x else x) for k, x in P['captions'].items()}
    lines = [{'words': [{'w': 'Roads', 't0': 0.0, 't1': 0.3}, {'w': 'fill.', 't0': 0.3, 't1': 0.6}]},
             {'words': [{'w': 'Cars', 't0': 0.65, 't1': 0.9}, {'w': 'come.', 't0': 0.9, 't1': 1.2}]}]
    cues = chunk(words_of(lines), C, 2.5)
    span = [[w['w'] for w in c] for c in cues if len({w['line'] for w in c}) > 1]
    print(f"SELFTEST cue-spans-two-lines: {'MISSED ' + str(span) if span else 'CAUGHT'} ({len(cues)} cues for {len(lines)} lines)")
    H = P['delivery']['height']['value']; band = band_px(C, H)  # planted: a caption forced mid-screen must be outside the band
    mid = [100, H // 2 - 20, 380, H // 2 + 20]; ok_band = outside_band(mid, band) and not outside_band([100, band[0], 380, band[1]], band)
    print(f"SELFTEST caption-mid-screen: {'CAUGHT' if ok_band else 'MISSED'} (box y {mid[1]}-{mid[3]} vs band {band[0]}-{band[1]} px)")
    caught = (0 if span else 1) + ok_band
    print(f"SELFTEST caught {caught} of 2"); sys.exit(0 if caught == 2 else 1)

ap = argparse.ArgumentParser()
ap.add_argument('--film', required=True); ap.add_argument('--topic', required=True); ap.add_argument('--video', required=True)
ap.add_argument('--dur', type=float, required=True)
ap.add_argument('--out', required=True); ap.add_argument('--params', required=True)
A = ap.parse_args()
P = json.load(open(A.params)); C = {k: (x['value'] if isinstance(x, dict) and 'value' in x else x) for k, x in P['captions'].items()}
D = {k: x['value'] for k, x in P['delivery'].items() if isinstance(x, dict) and 'value' in x}
FPS, W, H = D['fps'], D['width'], D['height']
T = json.load(open(A.topic))
words = words_of(json.load(open(os.path.join(A.film, T['words'])))['lines'])
cues = chunk(words, C, A.dur)

fq = lambda t: round(t * FPS) / FPS  # every boundary on a frame
out = []
for k, c in enumerate(cues):
    t0 = fq(c[0]['t0']); nxt = fq(cues[k + 1][0]['t0']) if k + 1 < len(cues) else fq(A.dur)
    t1 = fq(max(c[-1]['t1'], t0 + C['min_s']))
    if nxt - t1 < C['gap_fill_s']: t1 = nxt
    n = len(' '.join(x['w'] for x in c))
    if n / (t1 - t0) > C['max_cps']: t1 = max(t1, min(nxt, fq(t0 + n / C['max_cps'] + 1 / FPS)))
    t1 = min(t1, nxt)
    out.append({'t0': t0, 't1': t1, 'lines': wrap([x['w'] for x in c], C), 'text': ' '.join(x['w'] for x in c)})

# ---------- SRT ----------
def ts(s):
    ms = int(round(s * 1000)); return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
srt = '\n'.join(f"{k + 1}\n{ts(c['t0'])} --> {ts(c['t1'])}\n" + '\n'.join(c['lines']) + '\n' for k, c in enumerate(out))
open(os.path.join(A.out, 'captions.srt'), 'w', encoding='utf-8').write(srt)

# ---------- PNGs in the one caption band ----------
font_path = next(f for f in C['font_files'] if os.path.exists(f))
sz = C['safe_zone_pct']; L, R = W * sz['left'] / 100, W * (1 - sz['right'] / 100)
band = band_px(C, H); stroke = C['stroke_px']
size = C['font_px']
widest = lambda f: max(f.getlength(l) for c in out for l in c['lines'])
while widest(ImageFont.truetype(font_path, size)) + 2 * stroke > R - L and size > 10: size -= 1
font = ImageFont.truetype(font_path, size)
os.makedirs(os.path.join(A.out, 'cap'), exist_ok=True)
blank = os.path.join(A.out, 'cap', 'blank.png'); Image.new('RGBA', (W, H), (0, 0, 0, 0)).save(blank)
boxes = []
LP = label_params(P); track = label_track(A.video, W, H, LP)
asc, desc = font.getmetrics(); lh = asc + desc
for k, c in enumerate(out):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    tw = max(font.getlength(l) for l in c['lines'])
    bw, bh = tw + 2 * stroke, lh * len(c['lines']) + 2 * stroke
    x0 = (L + R - bw) / 2  # centred in the safe zone's width
    y0 = band[1] - bh  # bottom-anchored in the band: every cue's last line sits on the same baseline
    c['box'] = [math.floor(x0), math.floor(y0), math.ceil(x0 + bw), math.ceil(y0 + bh)]
    c['label_hits'] = touches(c['box'], c['t0'], c['t1'], track, LP['margin_px'])  # reported, never dodged
    for j, l in enumerate(c['lines']):
        d.text((x0 + stroke + (tw - font.getlength(l)) / 2, y0 + stroke + j * lh), l, font=font, fill=(255, 255, 255, 255),
               stroke_width=stroke, stroke_fill=(0, 0, 0, 255))
    c['png'] = os.path.join(A.out, 'cap', f'c{k:03d}.png'); im.save(c['png'])
    boxes.append(c['box'])

# concat list: blank in the gaps, each entry a whole number of frames
ent, t = [], 0.0
for c in out:
    if c['t0'] - t > 1e-6: ent.append((blank, c['t0'] - t))
    ent.append((c['png'], c['t1'] - c['t0'])); t = c['t1']
if A.dur - t > 1e-6: ent.append((blank, A.dur - t))
with open(os.path.join(A.out, 'cap', 'list.txt'), 'w') as f:
    for p, d_ in ent: f.write(f"file '{p}'\nduration {d_:.6f}\n")
    f.write(f"file '{ent[-1][0]}'\n")

zone = {'left': L, 'right': R, 'top': H * sz['top'] / 100, 'bottom': H * (1 - sz['bottom'] / 100)}
stats = {
    'count': len(out), 'font_px': size, 'font': os.path.basename(font_path),
    'max_cps': round(max(len(c['text']) / (c['t1'] - c['t0']) for c in out), 2),
    'max_line_chars': max(len(l) for c in out for l in c['lines']),
    'max_lines': max(len(c['lines']) for c in out),
    'min_s': round(min(c['t1'] - c['t0'] for c in out), 3), 'max_s': round(max(c['t1'] - c['t0'] for c in out), 3),
    'over_cps': sum(len(c['text']) / (c['t1'] - c['t0']) > C['max_cps'] for c in out),
    'under_min_s': sum(c['t1'] - c['t0'] < C['min_s'] - 1e-6 for c in out),
    'words_in': len(words), 'words_out': sum(len(c['text'].split()) for c in out),
    'text_equal': ' '.join(c['text'] for c in out) == ' '.join(w['w'] for w in words),
    'outside_safe_zone': sum(b[0] < zone['left'] or b[2] > zone['right'] or b[1] < zone['top'] or b[3] > zone['bottom'] for b in boxes),
    'safe_zone_px': {k: round(v_) for k, v_ in zone.items()},
    'outside_band': sum(outside_band(b, band) for b in boxes), 'band_px': list(band),
    'box_y_px': [min(b[1] for b in boxes), max(b[3] for b in boxes)],
    'touching_labels': sum(bool(c['label_hits']) for c in out), 'label_frames_sampled': len(track),
}
json.dump([{k: c[k] for k in ('t0', 't1', 'text', 'lines', 'box', 'label_hits')} for c in out], open(os.path.join(A.out, 'captions.json'), 'w'), indent=1)
print(json.dumps(stats))
