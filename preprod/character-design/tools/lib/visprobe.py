import json, sys
import numpy as np
from PIL import Image

folder, frames, thr = sys.argv[1], json.loads(sys.argv[2]), int(sys.argv[3])
img = lambda f, k: np.asarray(Image.open(f'{folder}/{f}_{k}.png').convert('RGB')).astype(int)
diff = lambda a, b: np.abs(a - b).max(2) > thr
out = []
for f in frames:
    full, none = img(f, 'all'), img(f, 'none')
    alone = diff(img(f, 'subjectOnly'), none)
    seen = diff(full, img(f, 'noSubject')) & alone
    rows = np.nonzero(alone.any(1))[0]
    face = diff(img(f, 'faceOnly'), none)
    face_seen = diff(full, img(f, 'noFace')) & face
    out.append(dict(f=f, alone=int(alone.sum()), seen=int(seen.sum()), height=float((rows[-1] - rows[0] + 1) / alone.shape[0]) if len(rows) else 0.0,
                    face=int(face.sum()), face_seen=int(face_seen.sum())))
print(json.dumps(out))
