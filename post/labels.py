"""On-screen labels (badges, clock tags, signs) measured from the picture: white strokes next to a dark or saturated fill.

python post/labels.py --video PICTURE.mp4 --params params.json --captions captions.json
Prints JSON: per caption cue, the label boxes its box (grown by the margin) touches in the frames it is on screen.
captions.py imports label_track() and touches() to place each cue where it touches no label.
"""
import argparse, json, subprocess
import numpy as np
from scipy.ndimage import maximum_filter, label, find_objects, binary_dilation


def params(P):
    return {k: x['value'] for k, x in P['labels'].items() if isinstance(x, dict) and 'value' in x}


def label_track(video, W, H, LP):
    """[(t, [[x0, y0, x1, y1], ...]), ...] at LP['sample_fps'] frames per second of the picture."""
    fps = LP['sample_fps']
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-vf', f'fps={fps},scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         capture_output=True, check=True).stdout
    n = len(raw) // (W * H * 3); track = []
    frames = np.frombuffer(raw, np.uint8)[:n * W * H * 3].reshape(n, H, W, 3)
    k = 2 * LP['stroke_radius_px'] + 1
    for i, a in enumerate(frames):
        a = a.astype(np.int16); lum = (a[..., 0] * 299 + a[..., 1] * 587 + a[..., 2] * 114) // 1000
        m = maximum_filter(a.min(-1) >= LP['white_min'], size=k) & maximum_filter(lum <= LP['fill_lum_max'], size=k)
        lab, _ = label(binary_dilation(m, iterations=LP['grow_px']))
        boxes = [[s[1].start, s[0].start, s[1].stop, s[0].stop] for s in find_objects(lab) if m[s].sum() >= LP['min_stroke_px']]
        track.append((i / fps, boxes))
    return track


def touches(box, t0, t1, track, margin):
    """Label boxes that the caption box, grown by margin px, overlaps in any sampled frame between t0 and t1."""
    x0, y0, x1, y1 = box[0] - margin, box[1] - margin, box[2] + margin, box[3] + margin
    hits = []
    for t, boxes in track:
        if t0 - 1e-6 <= t <= t1 + 1e-6:
            hits += [[round(t, 2)] + b for b in boxes if b[0] < x1 and b[2] > x0 and b[1] < y1 and b[3] > y0]
    return hits


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--video', required=True); ap.add_argument('--params', required=True); ap.add_argument('--captions', required=True)
    A = ap.parse_args()
    P = json.load(open(A.params)); LP = params(P)
    W, H = P['delivery']['width']['value'], P['delivery']['height']['value']
    track = label_track(A.video, W, H, LP)
    cues = json.load(open(A.captions))
    rows = [{'i': i + 1, 't0': c['t0'], 't1': c['t1'], 'box': c['box'], 'hits': touches(c['box'], c['t0'], c['t1'], track, LP['margin_px'])} for i, c in enumerate(cues)]
    print(json.dumps({'frames_sampled': len(track), 'frames_with_labels': sum(bool(b) for _, b in track), 'cues': len(rows),
                      'touching': [r for r in rows if r['hits']], 'margin_px': LP['margin_px']}))
