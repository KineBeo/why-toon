import json, numpy as np
from PIL import Image, ImageDraw


def rot(r):
    th = np.linalg.norm(r)
    if th < 1e-12: return np.eye(3)
    k = r / th; K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + np.sin(th) * K + (1 - np.cos(th)) * K @ K


def r2v(R):
    th = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))
    if th < 1e-9: return np.zeros(3)
    return th / (2 * np.sin(th)) * np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]])


def look(eye, tg, up, f):
    eye = np.array(eye, float); fw = np.array(tg, float) - eye; fw /= np.linalg.norm(fw)
    r = np.cross(fw, up); r /= np.linalg.norm(r); u = np.cross(r, fw)
    R = np.stack([r, -u, fw])
    return np.array(list(r2v(R)) + list(-R @ eye) + [f, 0, 0])


def proj(p, X, size):
    R = rot(p[:3]); Xc = np.atleast_2d(X) @ R.T + p[3:6]
    return np.stack([p[6] * Xc[:, 0] / Xc[:, 2] + size[0] / 2 + p[7], p[6] * Xc[:, 1] / Xc[:, 2] + size[1] / 2 + p[8]], 1)


def cam_dict(p, size):
    R = rot(p[:3])
    return {'R': R.tolist(), 't': p[3:6].tolist(), 'f': float(p[6]), 'cx': float(p[7]), 'cy': float(p[8]), 'size': list(size), 'eye': (-R.T @ p[3:6]).tolist()}


def from_dict(c):
    return np.array(list(r2v(np.array(c['R']))) + list(c['t']) + [c['f'], c.get('cx', 0), c.get('cy', 0)])


def points3d(blend, views):
    J = json.load(open(blend))
    P = {k: np.array(v, float) for g in J['points'].values() for k, v in g['value'].items()}
    P.update({k: np.array(v['value'], float) for k, v in json.load(open(views))['fixed3d'].items()})
    return P


def landmarks(view, P):
    ks = [k for k in view['pts'] if k.replace('_m', '') in P]
    X = np.array([P[k.replace('_m', '')] * (np.array([-1, 1, 1]) if k.endswith('_m') else 1) for k in ks]).reshape(-1, 3)
    return ks, X, np.array([view['pts'][k] for k in ks], float).reshape(-1, 2)


def load_obj(p):
    V, F = [], []
    for ln in open(p):
        if ln.startswith('v '): V.append([float(x) for x in ln.split()[1:4]])
        elif ln.startswith('f '):
            ids = [int(x.split('/')[0]) - 1 for x in ln.split()[1:]]
            for i in range(1, len(ids) - 1): F.append([ids[0], ids[i], ids[i + 1]])
    return np.array(V), np.array(F)


def raster(p, V, F, size):
    uv = proj(p, V, size)
    im = Image.new('L', size, 0); d = ImageDraw.Draw(im)
    for f in F: d.polygon([tuple(uv[i]) for i in f], fill=255)
    return np.asarray(im) > 127
