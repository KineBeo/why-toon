"""Captions from the locked word times, as the golden short shows them: one line of 1-3 words, white bold, black outline, no box,
in one fixed band (the signed CAPTION_* rows of the topic's oracle additions; post/capstyle.py holds the rules and the drawing).

python post/captions.py --film FILM --topic TOPIC.json --video PICTURE.mp4 --dur SECONDS --out DIR --params params.json
Writes DIR/captions.srt, DIR/captions.json, DIR/cap/*.png, DIR/cap/list.txt; prints stats JSON.
Each cue shows for its own words' time (first word start to last word end; a gap under gap_fill_s to the next cue is closed).
A cue never holds words of two spoken lines. A cue whose centred box would touch an on-screen label or face (labels.py) steps aside
inside the band and the safe width (dodge); what still touches is reported (captions.json label_hits, label-moves.json).
"""
import argparse, json, math, os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from labels import label_track, frames_track, touches, params as label_params
from capstyle import load, geometry, font_for, draw, cue_faults, size_of


def fits(ws, G):
    t = ' '.join(ws); return G['words'][0] <= len(ws) <= G['words'][1] and (len(t) <= G['chars'] or len(ws) == 1)


def chunk(words, G):
    """Cues by dynamic programming: 1-3 words, one line of at most CAPTION_CHARS_MAX chars (a longer single word stands alone),
    words of ONE spoken line; cost prefers breaks on punctuation and 2-3 word cues. words: [{w, t0, t1, line}]."""
    n = len(words); INF = float('inf')

    def cost(i, j):
        if words[i]['line'] != words[j - 1]['line']: return INF  # a cue never spans two spoken lines
        ws = [x['w'] for x in words[i:j]]
        if not fits(ws, G): return INF
        c = 10.0 + (4 if len(ws) == 1 else 0)
        c += 8 * sum(w[-1] in '.?!,;:' for w in ws[:-1])  # punctuation inside a cue
        last = ws[-1][-1]
        return c + (0 if last in '.?!' else 2 if last in ',;:' else 6)

    best = [0.0] + [INF] * n; back = [0] * (n + 1)
    for j in range(1, n + 1):
        for i in range(max(0, j - G['words'][1]), j):
            if best[i] == INF: continue
            c = best[i] + cost(i, j)
            if c < best[j]: best[j], back[j] = c, i
    cues, j = [], n
    while j > 0: cues.append(words[back[j]:j]); j = back[j]
    return cues[::-1]


def dodge(text, t0, t1, font, C, band, LR, track):
    """Top-left of the cue box: the spot inside the band and the safe width, nearest the centre, whose box (grown by dodge.margin_px)
    touches no label or face sampled while the cue is on screen. No clear spot: the one touching the fewest. Returns (x0, y0, hits)."""
    bw, bh = size_of([text], font, C); D = C['dodge']; m = D['margin_px']
    cx, cy = (LR[0] + LR[1] - bw) / 2, (band[0] + band[1]) / 2 - bh / 2
    xs = sorted({cx, LR[0], LR[1] - bw} | {LR[0] + k * D['x_step_px'] for k in range(int((LR[1] - bw - LR[0]) // D['x_step_px']) + 1)}, key=lambda x: abs(x - cx))
    ys = sorted({cy, float(band[0]), band[1] - bh}, key=lambda y: abs(y - cy))
    best = None
    for y in ys:
        for x in xs:
            box = [math.floor(x), math.floor(y), math.ceil(x + bw), math.ceil(y + bh)]
            h = touches(box, t0, t1, track, m)
            key = (len(h), abs(x - cx) + 3 * abs(y - cy))
            if best is None or key < best[0]: best = (key, x, y, h)
            if not h: break
        if best[0][0] == 0: break
    return best[1], best[2], best[3]


def words_of(lines):
    return [dict(w, line=k) for k, l in enumerate(lines) for w in l['words']]


def arg(k):
    return sys.argv[sys.argv.index(k) + 1]


if '--self-test' in sys.argv:  # planted: two short spoken lines close together; one cue for both would read well, but must not happen
    P, C, G = load(arg('--topic'), arg('--params'))
    lines = [{'words': [{'w': 'Roads', 't0': 0.0, 't1': 0.3}, {'w': 'fill.', 't0': 0.3, 't1': 0.6}]},
             {'words': [{'w': 'Cars', 't0': 0.65, 't1': 0.9}, {'w': 'come.', 't0': 0.9, 't1': 1.2}]}]
    cues = chunk(words_of(lines), G)
    span = [[w['w'] for w in c] for c in cues if len({w['line'] for w in c}) > 1]
    print(f"SELFTEST cue-spans-two-lines: {'MISSED ' + str(span) if span else 'CAUGHT'} ({len(cues)} cues for {len(lines)} lines)")
    long_ = [{'w': w, 't0': k * .2, 't1': k * .2 + .2, 'line': 0} for k, w in enumerate('more roads mean more cars on every road'.split())]
    big = [c for c in chunk(long_, G) if not fits([x['w'] for x in c], G)]
    print(f"SELFTEST no-cue-over-3-words-or-15-chars: {'MISSED ' + str(big) if big else 'CAUGHT'}")
    W, H, band, LR, size = geometry(P, C, G); font = font_for(C, size)  # planted: a minute badge sits on the band's centre for the cue
    badge = [int(W / 2 - 50), band[0] - 10, int(W / 2 + 50), band[1] + 10]
    x, y, hits = dodge('roads.', 1.0, 2.0, font, C, band, LR, [(1.5, [badge])])
    bw, bh = size_of(['roads.'], font, C); inside = LR[0] - 1 <= x and x + bw <= LR[1] + 1 and band[0] <= y and y + bh <= band[1]
    ok3 = not hits and inside
    print(f"SELFTEST dodge-a-badge-in-the-band: {'CAUGHT' if ok3 else 'MISSED'} (box at {round(x)},{round(y)}, {len(hits)} hits, inside band and safe width: {inside})")
    caught = (0 if span else 1) + (0 if big else 1) + ok3
    print(f"SELFTEST caught {caught} of 3"); sys.exit(0 if caught == 3 else 1)

ap = argparse.ArgumentParser()
ap.add_argument('--film', required=True); ap.add_argument('--topic', required=True); ap.add_argument('--video', required=True)
ap.add_argument('--frames', help='light-render folder of the picture: labels and faces read from its frames instead of the video')
ap.add_argument('--dur', type=float, required=True)
ap.add_argument('--out', required=True); ap.add_argument('--params', required=True)
A = ap.parse_args()
P, C, G = load(A.topic, A.params)
FPS = P['delivery']['fps']['value']
W, H, band, LR, size = geometry(P, C, G)
T = json.load(open(A.topic))
words = words_of(json.load(open(os.path.join(A.film, T['words'])))['lines'])
cues = chunk(words, G)

fq = lambda t: round(t * FPS) / FPS  # every boundary on a frame
out = []
for k, c in enumerate(cues):
    t0 = fq(c[0]['t0']); nxt = fq(cues[k + 1][0]['t0']) if k + 1 < len(cues) else fq(A.dur)
    t1 = fq(c[-1]['t1'])
    if nxt - t1 < C['gap_fill_s']: t1 = nxt
    t1 = max(min(t1, nxt), t0 + 1 / FPS)
    text = ' '.join(x['w'] for x in c)
    out.append({'t0': t0, 't1': t1, 'lines': [text], 'text': text, 'line': c[0]['line']})

# ---------- SRT ----------
def ts(s):
    ms = int(round(s * 1000)); return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
srt = '\n'.join(f"{k + 1}\n{ts(c['t0'])} --> {ts(c['t1'])}\n" + '\n'.join(c['lines']) + '\n' for k, c in enumerate(out))
open(os.path.join(A.out, 'captions.srt'), 'w', encoding='utf-8').write(srt)

# ---------- PNGs in the one caption band ----------
font = font_for(C, size)
shrunk = max(font.getlength(c['text']) for c in out) + 2 * C['stroke_px'] > LR[1] - LR[0]  # reported; 15 chars fit at 3.5 % em
os.makedirs(os.path.join(A.out, 'cap'), exist_ok=True)
blank = os.path.join(A.out, 'cap', 'blank.png'); Image.new('RGBA', (W, H), (0, 0, 0, 0)).save(blank)
LP = label_params(P); track = frames_track(A.frames, W, H, LP, FPS) if A.frames else label_track(A.video, W, H, LP)
for k, c in enumerate(out):
    x0, y0, _ = dodge(c['text'], c['t0'], c['t1'], font, C, band, LR, track)  # the caption steps aside inside its band (item 54)
    im, c['box'] = draw(c['lines'], font, C, W, H, band, LR, at=(x0, y0))
    c['label_hits'] = touches(c['box'], c['t0'], c['t1'], track, LP['margin_px'])  # what still touches after the dodge
    c['png'] = os.path.join(A.out, 'cap', f'c{k:03d}.png'); im.save(c['png'])

# concat list: blank in the gaps, each entry a whole number of frames
ent, t = [], 0.0
for c in out:
    if c['t0'] - t > 1e-6: ent.append((blank, c['t0'] - t))
    ent.append((c['png'], c['t1'] - c['t0'])); t = c['t1']
if A.dur - t > 1e-6: ent.append((blank, A.dur - t))
with open(os.path.join(A.out, 'cap', 'list.txt'), 'w') as f:
    for p, d_ in ent: f.write(f"file '{p}'\nduration {d_:.6f}\n")
    f.write(f"file '{ent[-1][0]}'\n")

boxes = [c['box'] for c in out]
stats = {
    'count': len(out), 'font_px': size, 'font_over_width': shrunk, 'band_px': list(band),
    'words_per_cue': [min(len(c['text'].split()) for c in out), max(len(c['text'].split()) for c in out)],
    'max_chars': max(len(c['text']) for c in out), 'max_lines': max(len(c['lines']) for c in out),
    'min_s': round(min(c['t1'] - c['t0'] for c in out), 3), 'max_s': round(max(c['t1'] - c['t0'] for c in out), 3),
    'words_in': len(words), 'words_out': sum(len(c['text'].split()) for c in out),
    'text_equal': ' '.join(c['text'] for c in out) == ' '.join(w['w'] for w in words),
    'rule_faults': sum(bool(cue_faults(c, G, band)) for c in out),
    'outside_band': sum(b[1] < band[0] or b[3] > band[1] for b in boxes),
    'box_y_px': [min(b[1] for b in boxes), max(b[3] for b in boxes)],
    'touching_labels': sum(bool(c['label_hits']) for c in out), 'label_frames_sampled': len(track),
}
json.dump([{k: c[k] for k in ('t0', 't1', 'text', 'lines', 'line', 'box', 'label_hits')} for c in out], open(os.path.join(A.out, 'captions.json'), 'w'), indent=1)
print(json.dumps(stats))
