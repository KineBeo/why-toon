"""tools/boards.py — measure a sample board folder against tools/thresholds.json and print PASS / FAIL per row; --compose writes the board jpg.
python boards.py materials <dir> [--json]    <dir> holds m_<preset>_<angle>.png (beauty) and mk_<preset>_<angle>.png (id masks; R = id x 10, G 255 = ink hull) and meta.json
python boards.py bgprops <dir> [--json]      <dir> holds street_beauty.png, street_gray.png, mk_<kind>.png ... and meta.json (see tools/boards.mjs)
Every bar is in thresholds.json next to the measurement it came from."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
TH = json.load(open(os.path.join(HERE, 'thresholds.json')))
kind, D = sys.argv[1], sys.argv[2]
JS = '--json' in sys.argv
META = json.load(open(os.path.join(D, 'meta.json')))
rows, ok_all = [], True
def check(name, value, ok, need, why):
    global ok_all; ok_all &= bool(ok); rows.append(dict(result='PASS' if ok else 'FAIL', name=name, value=value, need=need, why=why))
def img(f): return np.asarray(Image.open(os.path.join(D, f)).convert('RGB')).astype(float)
def luma(a): return a @ [.299, .587, .114]
def erode(m, n=1):
    for _ in range(n):
        e = m.copy(); e[1:] &= m[:-1]; e[:-1] &= m[1:]; e[:, 1:] &= m[:, :-1]; e[:, :-1] &= m[:, 1:]; m = e
    return m
def otsu(v):
    h, edges = np.histogram(v, bins=64, range=(0, 255)); p = h / h.sum(); w = np.cumsum(p); mu = np.cumsum(p * (edges[:-1] + 2)); mt = mu[-1]
    s = (mt * w - mu) ** 2 / np.maximum(w * (1 - w), 1e-9); return edges[int(np.argmax(s)) + 1]

if kind == 'materials':
    T = TH['material_band']; res = []
    for f in sorted(x for x in os.listdir(D) if x.startswith('m_')):
        tag = f[2:-4]; A = luma(img(f)); M = img('mk_' + tag + '.png')
        for o in META['objects']:
            body = (np.abs(M[..., 0] - o['id'] * 10) < 4) & (M[..., 1] < 100); body = erode(body, 2)
            if body.sum() < 400: continue
            L = A[body]; spread = np.percentile(L, 92) - np.percentile(L, 8)
            if spread < T['min_spread']: res.append(dict(tag=tag, **{k: o[k] for k in ('material', 'shape')}, band=False, fragments=0, edge=0.0, spec_share=0.0)); continue
            thr = otsu(L); dark = body & (A < thr)
            lab, n = ndi.label(dark, structure=np.ones((3, 3))); sizes = ndi.sum(dark, lab, range(1, n + 1)) if n else np.array([])
            frags = int((sizes >= T['min_fragment_px']).sum()); small = float(sizes[sizes < T['min_fragment_px']].sum() / max(dark.sum(), 1)) if n else 0.0
            edge = int(((dark[1:] != dark[:-1]) & body[1:] & body[:-1]).sum() + ((dark[:, 1:] != dark[:, :-1]) & body[:, 1:] & body[:, :-1]).sum())
            res.append(dict(tag=tag, material=o['material'], shape=o['shape'], band=True, fragments=frags, edge=round(edge / np.sqrt(body.sum()), 2), spec_share=round(small, 3)))
    worst_f = max(r['fragments'] for r in res); worst_e = max(r['edge'] for r in res); worst_s = max(r['spec_share'] for r in res)
    wf = max(res, key=lambda r: r['fragments']); we = max(res, key=lambda r: r['edge'])
    check('shadow band: fragments per object', f"{worst_f} (worst: {wf['material']} {wf['shape']} {wf['tag']})", worst_f <= T['max_fragments'], f"≤ {T['max_fragments']}", T['src_fragments'])
    check('shadow band: edge length per object', f"{worst_e} (worst: {we['material']} {we['shape']} {we['tag']})", worst_e <= T['max_edge'], f"≤ {T['max_edge']}", T['src_edge'])
    check('shadow band: speck share', f"{worst_s:.3f}", worst_s <= T['max_speck_share'], f"≤ {T['max_speck_share']}", T['src_speck'])
    check('objects measured', f"{len(res)} of {META['expect']}", len(res) >= META['expect'] * 0.9, f"≥ 90 % of {META['expect']}", 'every material x shape x angle x preset must be visible and measured')
    OUT = dict(board='materials', measures=res, worst=dict(fragments=worst_f, edge=worst_e, spec_share=worst_s))
    if '--compose' in sys.argv:
        pre = META['presets']; ang = META['angles']; tw, th = 540, 720
        B = Image.new('RGB', (tw * len(ang), th * len(pre) + 70), '#f3efe6'); d = ImageDraw.Draw(B)
        try: ft = ImageFont.truetype(os.path.join(HERE, '../fonts/Baloo2.ttf'), 30)
        except Exception: ft = None
        for j, p in enumerate(pre):
            for i, a in enumerate(ang): B.paste(Image.open(os.path.join(D, f'm_{p}_{a}.png')).convert('RGB').resize((tw, th), Image.LANCZOS), (i * tw, 70 + j * th)); d.text((i * tw + 14, 70 + j * th + 8), f'{p} {a} deg', fill='#352834', font=ft)
        d.text((14, 16), 'Material board: car paint, cloth, glass, stone  x  sphere, rounded box, car panel  x  turntable 0 / 90 / 180 / 270  x  noon, golden', fill='#352834', font=ft)
        B.convert('RGB').save(os.path.join(D, 'board.jpg'), quality=90)
elif kind == 'bgprops':
    T = TH['bgprops']; G = luma(img('street_beauty.png')); H, W = G.shape; Image.fromarray(G.astype(np.uint8)).save(os.path.join(D, 'street_gray.png'))
    def sal_map(a):   # centre-surround luma contrast (difference of Gaussians, T['dog']) (a plain intensity channel of the Itti-Koch saliency model), 0-1
        s = np.zeros_like(a)
        for c, sr in T['dog']: s += ndi.gaussian_filter(a, c) - ndi.gaussian_filter(a, sr)
        return np.abs(s) / len(T['dog']) / 255
    S = sal_map(G); out = {}
    def inst(f):
        m = img(f)[..., 0] > 128; lab, n = ndi.label(m); res = []
        for i in range(1, n + 1):
            r = lab == i; a = int(r.sum())
            if a < T['min_px']: continue
            b = erode(r, 1)
            if b.sum() < 20: continue
            ring = ndi.binary_dilation(r, iterations=T['ring_px']) & ~ndi.binary_dilation(r, iterations=2) & ~m
            ys, xs = np.nonzero(r); touches = bool(ys.min() == 0 or xs.min() == 0 or ys.max() == H - 1 or xs.max() == W - 1)
            res.append(dict(px=a, sal=float(np.percentile(S[b], 90)), mass=float(S[ndi.binary_dilation(r, iterations=2)].sum()), contrast=float(abs(G[b].mean() - G[ring].mean()) / 255) if ring.sum() else 0.0, cut=touches, cx=int(xs.mean()), cy=int(ys.mean())))
        return res
    hero = inst('mk_hero.png'); assert hero, 'no hero pixels in the street frame'
    hs = max(h['sal'] for h in hero); hc = max(h['contrast'] for h in hero); hm = sum(h['mass'] for h in hero)
    per = {}
    for k in META['kinds']:
        r = [x for x in inst(f'mk_{k}.png') if not x['cut']]
        if r: per[k] = dict(n=len(r), sal=max(x['sal'] for x in r), mass=max(x['mass'] for x in r), contrast=max(x['contrast'] for x in r), px=max(x['px'] for x in r))
    worst = max(per.items(), key=lambda kv: kv[1]['sal'] / hs)
    check('B/W test: prop saliency vs hero', f"{worst[1]['sal'] / hs:.2f} x hero (worst: {worst[0]})", worst[1]['sal'] <= T['max_ratio'] * hs, f"every prop ≤ {T['max_ratio']} x hero", T['src_ratio'])
    wm = max(per.items(), key=lambda kv: kv[1]['mass'] / hm)
    check('B/W test: prop attention mass vs hero', f"{wm[1]['mass'] / hm:.3f} x hero (worst: {wm[0]})", wm[1]['mass'] <= T['max_mass_ratio'] * hm, f"every prop ≤ {T['max_mass_ratio']} x hero", T['src_mass'])
    check('kit kinds measured in the street', f"{len(per)} of {len(META['kinds'])}", len(per) >= T['min_kinds_seen'], f"≥ {T['min_kinds_seen']}", 'a prop that never reaches the frame measures nothing')
    cs = META['cost']
    nv = META['naive']
    check('instanced draw calls per frame', f"{cs['calls']} in all, {cs['calls_kit_extra']} from the kit for {META['instances']} instances of {len(META['kinds'])} kinds (one mesh per prop: {nv['calls_kit_extra']}); {cs['msWith']} ms/frame with the kit, {cs['msWithout']} without (software GL)", cs['calls'] <= T['max_calls'] and cs['calls_kit_extra'] <= T['max_kit_calls'], f"frame ≤ {T['max_calls']}, kit share ≤ {T['max_kit_calls']}", T['src_calls'])
    if '--compose' in sys.argv:
        try: ft = ImageFont.truetype(os.path.join(HERE, '../fonts/Baloo2.ttf'), 26)
        except Exception: ft = None
        K = Image.open(os.path.join(D, 'kit_sheet.png')).convert('RGB'); d = ImageDraw.Draw(K); d.text((16, 12), 'Background props kit: lamp, bin, sign post, bollard, bench, advertising column, kerb (real sizes, 3 instances of each)', fill='#352834', font=ft); K.save(os.path.join(D, 'kit.jpg'), quality=90)
        g = np.clip(G, 0, 255).astype(np.uint8); sal = np.clip(S / max(S.max(), 1e-6) * 255 * 1.4, 0, 255).astype(np.uint8)
        A = Image.fromarray(g).convert('RGB'); B2 = Image.fromarray(sal).convert('RGB'); C = Image.new('RGB', (W * 2, H + 60), '#f3efe6'); C.paste(A, (0, 60)); C.paste(B2, (W, 60)); d = ImageDraw.Draw(C)
        d.text((10, 14), f"grayscale street: hero taxi saliency {hs:.3f}; worst prop {worst[0]} {worst[1]['sal'] / hs:.2f} x hero (bar {T['max_ratio']})", fill='#352834', font=ft)
        d.text((W + 10, 14), 'saliency map (centre-surround luma contrast)', fill='#352834', font=ft)
        for k, v in per.items():
            for r in inst(f'mk_{k}.png'):
                if not r['cut']: d.text((r['cx'] - 10, 60 + r['cy'] - 8), f"{k} {r['sal'] / hs:.2f}", fill='#d02020', font=ft)
        for r in hero: d.text((r['cx'] - 10, 60 + r['cy'] - 8), 'HERO 1.00', fill='#1a60d0', font=ft)
        C.save(os.path.join(D, 'bw-test.jpg'), quality=90)
    OUT = dict(board='bgprops', cost=META['cost'], costNaive=META['naive'], kitSheet=META.get('kitSheet'), hero=dict(sal=hs, mass=hm, contrast=hc, px=max(h['px'] for h in hero)), props=per)
if JS:
    print(json.dumps(dict(ok=bool(ok_all), rows=rows, **OUT), indent=1))
else:
    for r in rows: print(f"{r['result']}  {r['name']}: {r['value']}  (need {r['need']})")
    print('RESULT: ' + ('PASS' if ok_all else 'FAIL') + f' ({sum(r["result"] == "PASS" for r in rows)}/{len(rows)})')
sys.exit(0 if ok_all else 1)
