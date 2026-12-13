"""On-screen labels (badges, clock tags, signs) measured from the picture: white strokes next to a dark or saturated fill;
with --frames (a light-render folder) also the visible faces of light.json.

python post/labels.py --video PICTURE.mp4 --params params.json --captions captions.json
python post/labels.py --frames LIGHT_RENDER_DIR --params params.json --captions captions.json
python post/labels.py --self-test --params params.json   (planted frames: full-frame bright region and a bright deck with glints = no label, badge = one label)
Prints JSON: per caption cue, the label boxes its box (grown by the margin) touches in the frames it is on screen.
captions.py imports label_track() and touches() to report each cue that touches a label (the cue stays in its band).
"""
import argparse, json, subprocess
import numpy as np
from scipy.ndimage import maximum_filter, label, find_objects, binary_dilation


def params(P):
    return {k: x['value'] for k, x in P['labels'].items() if isinstance(x, dict) and 'value' in x}


def badge_like(box, W, H, LP):
    """A label is a badge: a small box (at most max_box_frac of the frame) of badge proportions (aspect_min..aspect_max).
    A frame-sized bright region next to dark (a hard cut from black, a sky over a dark street) has strokes but is no badge."""
    w, h = box[2] - box[0], box[3] - box[1]
    return w * h <= LP['max_box_frac'] * W * H and LP['aspect_min'] <= w / max(h, 1) <= LP['aspect_max']


def label_boxes(a, LP):
    """Label boxes [x0, y0, x1, y1] in one RGB frame: white strokes next to a dark fill, joined, then kept only when badge-like."""
    H, W = a.shape[:2]; k = 2 * LP['stroke_radius_px'] + 1
    a = a.astype(np.int32); lum = (a[..., 0] * 299 + a[..., 1] * 587 + a[..., 2] * 114) // 1000
    # luma in int32 (int16 overflowed at 255 x 587 and turned half of every frame into 'fill'). Dark fill, or a saturated green one (the
    # green minute badge, luma 114); not red/orange (the S1 rug next to its cream stripes; the red badge is dark enough) nor blue (sky, water)
    fill = (lum <= LP['fill_lum_max']) | ((a.max(-1) - a.min(-1) >= LP['fill_sat_min']) & (a.argmax(-1) == 1))
    m = maximum_filter(a.min(-1) >= LP['white_min'], size=k) & maximum_filter(fill, size=k)
    lab, _ = label(binary_dilation(m, iterations=LP['grow_px']))
    area = lambda s: (s[0].stop - s[0].start) * (s[1].stop - s[1].start)
    boxes = [[s[1].start, s[0].start, s[1].stop, s[0].stop] for s in find_objects(lab)
             if m[s].sum() >= LP['min_stroke_px'] and fill[s].sum() >= LP['fill_frac_min'] * area(s)]
    return [b for b in boxes if badge_like(b, W, H, LP)]


def self_test(LP, W, H):
    """Planted frames. Caught when the full-frame bright region on a dark frame gives no label and the badge gives one."""
    c = 0
    cut = np.zeros((H, W, 3), np.uint8); cut[:int(H * 0.87)] = 235  # the B12 68.0 s frame: 480x746 lit above a dark band
    got = label_boxes(cut, LP); ok = not got; c += ok
    print(f"SELFTEST full-frame-bright-region: {'CAUGHT (no label)' if ok else 'MISSED ' + str(got)}")
    badge = np.full((H, W, 3), 150, np.uint8); x0, y0 = W // 3, H // 5
    badge[y0:y0 + 70, x0:x0 + 130] = (216, 38, 28)  # red badge fill (#d8261c, luma ~90)
    for j in range(6): badge[y0 + 20:y0 + 50, x0 + 15 + j * 18:x0 + 21 + j * 18] = 250  # six white letter strokes
    got = label_boxes(badge, LP); ok = len(got) == 1 and got[0][0] <= x0 + 15 and got[0][2] >= x0 + 111; c += ok
    print(f"SELFTEST real-badge: {'CAUGHT ' + str(got) if ok else 'MISSED ' + str(got)}")
    deck = np.full((H, W, 3), (236, 214, 178), np.uint8)  # sunlit cream deck (luma 216) with white glints: no label; int16 luma read it as fill
    for j in range(8): deck[300 + 8 * j:304 + 8 * j, 60:180] = 255
    got = label_boxes(deck, LP); ok = not got; c += ok
    print(f"SELFTEST bright-deck-glints: {'CAUGHT (no label)' if ok else 'MISSED ' + str(got)}")
    print(f'SELFTEST caught {c} of 3'); return c == 3


def label_track(video, W, H, LP):
    """[(t, [[x0, y0, x1, y1], ...]), ...] at LP['sample_fps'] frames per second of the picture."""
    fps = LP['sample_fps']
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-vf', f'fps={fps},scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         capture_output=True, check=True).stdout
    n = len(raw) // (W * H * 3); track = []
    frames = np.frombuffer(raw, np.uint8)[:n * W * H * 3].reshape(n, H, W, 3)
    for i, a in enumerate(frames):
        track.append((i / fps, label_boxes(a, LP)))
    return track


def frames_track(d, W, H, LP, fps):
    """The same track from a light-render folder (d/clean/NNNN.jpg, d/light.json): only the frames rendered, plus every visible face
    (light.json faces, not occluded, radius face_min_r_px..face_max_r_px) as a box [x-r, y-r, x+r, y+r] tagged 'face'."""
    import glob, os
    from PIL import Image
    L = json.load(open(os.path.join(d, 'light.json')))['frames'] if os.path.exists(os.path.join(d, 'light.json')) else {}
    track = []
    for f in sorted(glob.glob(os.path.join(d, 'clean', '*.jpg'))):
        n = int(os.path.basename(f)[:-4]); a = np.asarray(Image.open(f).convert('RGB').resize((W, H)))
        g = LP['margin_px']  # a face box is the head's circle box shrunk by the margin: a caption may sit right under a chin, never on the face
        faces = [[round(q['x'] - q['r']) + g, round(q['y'] - q['r']) + g, round(q['x'] + q['r']) - g, round(q['y'] + q['r']) - g, 'face']
                 for q in L.get(str(n), {}).get('faces', []) if not q['occluded'] and LP['face_min_r_px'] <= q['r'] <= LP['face_max_r_px']]
        track.append((n / fps, label_boxes(a, LP) + faces))
    return track


def touches(box, t0, t1, track, margin):
    """Label boxes that the caption box, grown by margin px, overlaps in any sampled frame between t0 and t1."""
    x0, y0, x1, y1 = box[0] - margin, box[1] - margin, box[2] + margin, box[3] + margin
    hits = []
    for t, boxes in track:
        if t0 - 1e-6 <= t <= t1 + 1e-6:
            hits += [[round(t, 2)] + list(b) for b in boxes if b[0] < x1 and b[2] > x0 and b[1] < y1 and b[3] > y0]
    return hits


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--video'); ap.add_argument('--frames'); ap.add_argument('--params', required=True); ap.add_argument('--captions'); ap.add_argument('--self-test', action='store_true')
    A = ap.parse_args()
    P = json.load(open(A.params)); LP = params(P)
    W, H = P['delivery']['width']['value'], P['delivery']['height']['value']
    if A.self_test: raise SystemExit(0 if self_test(LP, W, H) else 1)
    if not ((A.video or A.frames) and A.captions): ap.error('--video or --frames, and --captions, are required')
    track = frames_track(A.frames, W, H, LP, P['delivery']['fps']['value']) if A.frames else label_track(A.video, W, H, LP)
    cues = json.load(open(A.captions))
    rows = [{'i': i + 1, 't0': c['t0'], 't1': c['t1'], 'box': c['box'], 'hits': touches(c['box'], c['t0'], c['t1'], track, LP['margin_px'])} for i, c in enumerate(cues)]
    print(json.dumps({'frames_sampled': len(track), 'frames_with_labels': sum(bool(b) for _, b in track), 'cues': len(rows),
                      'touching': [r for r in rows if r['hits']], 'margin_px': LP['margin_px'],
                      'touching_faces': sum(any(len(h) > 5 for h in r['hits']) for r in rows), 'source': 'frames' if A.frames else 'video'}))
