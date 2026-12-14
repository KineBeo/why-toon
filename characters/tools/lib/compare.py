import json, os, sys
import numpy as np
from PIL import Image
a, b, big = sys.argv[1], sys.argv[2], int(sys.argv[3])
out = []
for f in sorted(os.listdir(a)):
    x = np.asarray(Image.open(os.path.join(a, f))).astype(int)
    p = os.path.join(b, f)
    if not os.path.exists(p):
        out.append(dict(file=f, mean=999.0, big=10 ** 9)); continue
    y = np.asarray(Image.open(p)).astype(int)
    d = np.abs(x - y)
    out.append(dict(file=f, mean=float(d.mean()), big=int((d.max(2) > big).sum())))
print(json.dumps(out))
