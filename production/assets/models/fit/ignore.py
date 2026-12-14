"""Ignore regions for a part the model does not have (a roof sign, a mirror the cage leaves out): project its box into each
fitted view and add the box's outline to that view's ignore mask, so no check scores those pixels.
usage: python models/fit/ignore.py --build build --cams build/cams.json --box '[[x0, y0, z0], [x1, y1, z1]]' [--pad 4]
The box is in the object frame (metres; x left, y up, z forward). Every view in build/views.json with a camera in cams.json
gets the convex hull of the 8 projected corners (grown by --pad pixels) OR-ed into build/ignore-<stem>.png."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.spatial import ConvexHull
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cam import proj, from_dict

a = dict(zip(sys.argv[1::2], sys.argv[2::2])); B = a['--build']; pad = float(a.get('--pad', 4))
lo, hi = json.loads(a['--box']); C = json.load(open(a['--cams']))['cams']
X = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])], float)
for k, v in json.load(open(f'{B}/views.json'))['views'].items():
    if k not in C: continue
    c = C[k]; size = tuple(c['size']); uv = proj(from_dict(c), X, size); h = uv[ConvexHull(uv).vertices]
    h = h + pad * (h - h.mean(0)) / np.maximum(np.linalg.norm(h - h.mean(0), axis=1, keepdims=True), 1e-9)
    f = f"{B}/ignore-{v['stem']}.png"
    m = Image.open(f).convert('L') if os.path.exists(f) else Image.new('L', size, 0)
    ImageDraw.Draw(m).polygon([tuple(p) for p in h], fill=255); m.save(f)
    print('ignore', k, f, f'{(np.asarray(m) > 127).mean():.4f} of the frame')
