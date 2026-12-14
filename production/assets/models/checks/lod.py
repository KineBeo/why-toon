"""Levels of detail of a delivered glb (models/build/lods.sh writes them): nodes <name>-lod-0, -lod-1, -lod-2.
usage: python3 models/checks/lod.py --glb <model.glb> --oracle <oracle.json> --params <params.json> --out <json>
 levels  = the glb has >= 3 lod nodes and each holds meshes;
 tris    = LOD 0 <= oracle TRIS and every next level has fewer triangles;
 pop     = at each switch (LOD k -> k+1) the object is drawn twice, flat grey head-light shading, orthographic, at the size
           params lod_switch_px[k] gives (bounding sphere diameter in px on a frame of params lod_frame_px), from 2 directions
           (front three-quarter and side); mean absolute grey difference over the whole frame <= params lod_pop.
Prints MODEL.lod lines; the last one is the verdict."""
import sys, json, struct
import numpy as np
from PIL import Image, ImageDraw

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
TH = {t['id']: t for t in json.load(open(a['--oracle']))['thresholds']}
PR = json.load(open(a['--params']))
pv = lambda k: PR[k]['value']
b = open(a['--glb'], 'rb').read()
n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); BIN = b[20 + n + 8:]
CT = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def acc(i):
    A = J['accessors'][i]; bv = J['bufferViews'][A['bufferView']]; nc = NC[A['type']]; dt = np.dtype('<' + CT[A['componentType']])
    st = bv.get('byteStride', dt.itemsize * nc); off = bv.get('byteOffset', 0) + A.get('byteOffset', 0)
    raw = np.frombuffer(BIN, np.uint8, count=st * (A['count'] - 1) + dt.itemsize * nc, offset=off)
    return np.stack([np.frombuffer(raw[j * st:j * st + dt.itemsize * nc].tobytes(), dt) for j in range(A['count'])]) if st != dt.itemsize * nc \
        else np.frombuffer(raw.tobytes(), dt).reshape(-1, nc)


def mat(nd):
    if 'matrix' in nd: return np.array(nd['matrix']).reshape(4, 4).T
    x, y, z, w = nd.get('rotation', [0, 0, 0, 1])
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(nd.get('scale', [1, 1, 1]))
    M = np.eye(4); M[:3, :3] = R; M[:3, 3] = nd.get('translation', [0, 0, 0]); return M


def tris_of(i, M, out):
    nd = J['nodes'][i]; M = M @ mat(nd)
    if 'mesh' in nd:
        for pr in J['meshes'][nd['mesh']]['primitives']:
            P = acc(pr['attributes']['POSITION']).astype(float); P = P @ M[:3, :3].T + M[:3, 3]
            I = acc(pr['indices']).ravel() if 'indices' in pr else np.arange(len(P))
            out.append(P[I.reshape(-1, 3)])
    for c in nd.get('children', []): tris_of(c, M, out)
    return out


lods = {}
for i, nd in enumerate(J['nodes']):
    nm = nd.get('name', '')
    if '-lod-' in nm and nm.rsplit('-lod-', 1)[1].isdigit() and 'mesh' not in nd:
        T = tris_of(i, np.eye(4), []); lods[int(nm.rsplit('-lod-', 1)[1])] = np.concatenate(T) if T else np.zeros((0, 3, 3))
ks = sorted(lods); res = {'check': 'lod', 'levels': len(ks), 'tris': {k: int(len(lods[k])) for k in ks}, 'pops': {}}
ok = len(ks) >= 3 and all(len(lods[k]) for k in ks)
print(f"MODEL.lod.levels n={len(ks)} (>= 3) {'PASS' if ok else 'FAIL'}")
if ok:
    t = [len(lods[k]) for k in ks]; tp = t[0] <= TH['TRIS']['value'] and all(x > y for x, y in zip(t, t[1:])); ok = tp
    print(f"MODEL.lod.tris {' > '.join(map(str, t))} lod0 <= {TH['TRIS']['value']} {'PASS' if tp else 'FAIL'}")
    W, H = pv('lod_frame_px'); lim = pv('lod_pop')
    allp = np.concatenate([lods[k].reshape(-1, 3) for k in ks]); c = (allp.min(0) + allp.max(0)) / 2; rad = np.linalg.norm(allp - c, axis=1).max()

    def draw(T, d, px):
        f = np.array(d, float); f /= np.linalg.norm(f); r = np.cross([0, 1, 0], f); r /= np.linalg.norm(r); u = np.cross(f, r)
        s = px / (2 * rad); Q = T - c; x = Q @ r * s + W / 2; y = -(Q @ u) * s + H / 2; z = Q @ f
        nrm = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); nl = np.linalg.norm(nrm, axis=1) + 1e-12
        g = (60 + 195 * np.abs(nrm @ f) / nl).astype(int)
        im = Image.new('L', (W, H), 0); D = ImageDraw.Draw(im)
        for j in np.argsort(z.mean(1)):   # far to near: the eye sits on +f, so a larger z is nearer
            D.polygon([(x[j, 0], y[j, 0]), (x[j, 1], y[j, 1]), (x[j, 2], y[j, 2])], fill=int(g[j]))
        return np.asarray(im).astype(float)

    for k, px in zip(ks, pv('lod_switch_px')):
        if k + 1 not in lods: break
        for dn, d in (('three-quarter', [1, 0.5, 1]), ('side', [1, 0.15, 0])):
            p = float(np.abs(draw(lods[k], d, px) - draw(lods[k + 1], d, px)).mean())
            pp = p <= lim; ok = ok and pp; res['pops'][f'{k}-{k + 1} {dn}'] = round(p, 3)
            print(f"MODEL.lod.pop lod{k}->lod{k + 1} {dn} size={px}px mean_grey_diff={p:.3f} (<= {lim}) {'PASS' if pp else 'FAIL'}")
res['pass'] = bool(ok)
print(f"MODEL.lod {'PASS' if ok else 'FAIL'}")
json.dump(res, open(a['--out'], 'w'), indent=1)
