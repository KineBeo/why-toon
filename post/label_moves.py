"""Where each on-screen label (badge, sign) that a caption touches should move: the label moves, never the caption.

python post/label_moves.py --captions captions.json --film FILM --topic TOPIC.json --params params.json --out label-moves.json
Reads the label hits post/captions.py stored per cue, groups them by cue and label, names the shot (topic beatsheet) and the frame
range, and suggests the label box moved straight up until its bottom clears the caption band by labels.margin_px. The picture side
(production) applies the move; this file is the hook it reads.
"""
import argparse, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from capstyle import load, geometry

ap = argparse.ArgumentParser()
for k in ('captions', 'film', 'topic', 'params', 'out'): ap.add_argument('--' + k, required=True)
A = ap.parse_args()
P, C, G = load(A.topic, A.params)
W, H, band, _, _ = geometry(P, C, G); FPS = P['delivery']['fps']['value']; margin = P['labels']['margin_px']['value']
T = json.load(open(A.topic)); shots = json.load(open(os.path.join(A.film, T['beatsheet'])))
shot_at = lambda t: next((s['id'] for s in shots if s['t0'] <= t < s['t1']), shots[-1]['id'])
moves = []
for i, c in enumerate(json.load(open(A.captions))):
    groups = []  # one group per label: hits whose boxes overlap the group's union
    for t, *b in c['label_hits']:
        g = next((g for g in groups if b[0] < g['box'][2] and b[2] > g['box'][0] and b[1] < g['box'][3] and b[3] > g['box'][1]), None)
        if g is None: groups.append({'box': list(b), 't': [t, t]})
        else: g['box'] = [min(g['box'][0], b[0]), min(g['box'][1], b[1]), max(g['box'][2], b[2]), max(g['box'][3], b[3])]; g['t'] = [min(g['t'][0], t), max(g['t'][1], t)]
    for g in groups:
        x0, y0, x1, y1 = g['box']; dy = (band[0] - margin) - y1
        new = [x0, y0 + dy, x1, y1 + dy]
        moves.append({'cue': i + 1, 'caption': c['text'], 'caption_box': c['box'], 'shot': shot_at(g['t'][0]),
                      'frames': [round(g['t'][0] * FPS), round(g['t'][1] * FPS)], 'seconds': g['t'],
                      'label_box': g['box'], 'move_dy_px': dy, 'new_box': new,
                      'new_box_pct': [round(100 * v / (W if k % 2 == 0 else H), 1) for k, v in enumerate(new)],
                      'fits_frame': new[1] >= 0})
out = {'why': 'labels a caption touches; the label moves up out of the caption band, the caption stays (Kai 13/12 captions-follow-golden)',
       'band_px': list(band), 'margin_px': margin, 'frame_px': [W, H], 'labels': len(moves), 'cues': len({m['cue'] for m in moves}),
       'shots': sorted({m['shot'] for m in moves}), 'moves': moves}
json.dump(out, open(A.out, 'w'), indent=1)
print(json.dumps({k: out[k] for k in ('labels', 'cues', 'shots')}))
