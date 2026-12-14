"""The first rough model for the camera fit: a box from the object's size dims.
usage: python models/fit/rough.py --object build/object.json --out $TMPDIR/rough.obj
Reads checks.size.dims length (axis 2), width (axis 0) and height (axis 1) in metres; the box stands on y = 0, centred at x = 0
and z = 0 (object frame: x left, y up, z forward). Fit every camera on it with fit/fitsil.py, then refit on the built cage
(build.py --obj) with --init-from after each rebuild."""
import json, sys

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
D = json.load(open(a['--object']))['checks']['size']['dims']
L, W, H = (D[k]['value'] for k in ('length', 'width', 'height'))
V = [(x * W / 2, y * H, z * L / 2) for x in (-1, 1) for y in (0, 1) for z in (-1, 1)]
F = [(1, 2, 4, 3), (5, 7, 8, 6), (1, 5, 6, 2), (3, 4, 8, 7), (1, 3, 7, 5), (2, 6, 8, 4)]
with open(a['--out'], 'w') as f:
    f.write(''.join(f'v {x:.4f} {y:.4f} {z:.4f}\n' for x, y, z in V) + ''.join('f ' + ' '.join(map(str, q)) + '\n' for q in F))
print('rough box', a['--out'], f'length {L} width {W} height {H}')
