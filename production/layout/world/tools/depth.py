"""tools/depth.py — compose the depth breakdown from tools/depth.mjs output.
python depth.py <work-dir> <out-dir> <place> [<place> ...]
For each place: <out-dir>/<place>.jpg = the still | the same still with FG / MG / BG tinted | the legend with the objects named per layer;
<out-dir>/phone-test.jpg = every still at 360 px wide side by side; <out-dir>/depth.json = share of pixels per layer and the objects per layer.
Layer = the gate's own depth bins (engine/spec.js depthBins: fractions of the place's extent, data in engine/constants.js DEPTH_BANDS)."""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, OUT, PLACES = sys.argv[1], sys.argv[2], sys.argv[3:]
os.makedirs(OUT, exist_ok=True)
TINT = {'FG': (255, 70, 60), 'MG': (60, 200, 90), 'BG': (70, 110, 255)}   # R, G, B channels of the gate's depth mask
NAMES = {'FG': 'FOREGROUND', 'MG': 'MIDGROUND', 'BG': 'BACKGROUND'}
def font(n, bold=False):
    for f in ('/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf', '/System/Library/Fonts/Helvetica.ttc'):
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default()
res, stills = {}, []
for place in PLACES:
    d = os.path.join(W, place); meta = json.load(open(os.path.join(d, 'meta.json')))
    beauty = Image.open(os.path.join(d, 'beauty.png')).convert('RGB'); a = np.asarray(beauty).astype(float)
    dm = np.asarray(Image.open(os.path.join(d, 'depth.png')).convert('RGB')) > 127
    layer = {'FG': dm[..., 0], 'MG': dm[..., 1] & ~dm[..., 0], 'BG': dm[..., 2] & ~dm[..., 0] & ~dm[..., 1]}
    geo = dm.any(2); n = max(int(geo.sum()), 1)
    share = {k: float(m.sum()) / n for k, m in layer.items()}
    # tinted copy: the still dimmed to grey, each layer washed with its colour
    g = a @ [.299, .587, .114]; tint = np.stack([g * .55] * 3, 2)
    for k, m in layer.items(): tint[m] = tint[m] * .45 + np.array(TINT[k]) * .55 + 0
    tint = Image.fromarray(np.clip(tint, 0, 255).astype(np.uint8))
    # objects per layer: each kind's own pixels counted in the three layers
    kinds = {}
    for i, k in enumerate(meta['kinds']):
        km = np.asarray(Image.open(os.path.join(d, f'k{i}.png')).convert('RGB'))[..., 0] > 127
        c = {L: int((km & layer[L]).sum()) for L in layer}
        if sum(c.values()): kinds[k] = c
    objs = {L: [] for L in layer}
    for k, c in kinds.items():
        tot = sum(c.values())
        for L in layer:
            if c[L] and c[L] / n >= .004 or (c[L] and c[L] == max(c.values()) and c[L] / n >= .002): objs[L].append((k, c[L] / n))
    for L in objs: objs[L].sort(key=lambda x: -x[1])
    B = meta['depthBins']
    rng = {'FG': f'0 - {B["foreM"]:g} m', 'MG': f'{B["foreM"]:g} - {B["midM"]:g} m', 'BG': f'beyond {B["midM"]:g} m'}
    res[place] = {'t': meta['t'], 'bins_m': {'fore': B['foreM'], 'mid': B['midM'], 'extent': B['extentM'], 'fractions': B['fractions']}, 'sky_share_of_frame': round(1 - geo.mean(), 3),
                  'share_of_geometry': {k: round(v, 3) for k, v in share.items()}, 'objects': {L: [{'kind': k, 'share_of_geometry': round(s, 3)} for k, s in objs[L]] for L in objs},
                  'declared_band_of_each_kind': {k: b for b, ks in meta['bands'].items() for k in ks}, 'band_range_m': rng}
    # the image: still | tinted | legend
    Wd, H = 480, 854; pw = 520; im = Image.new('RGB', (Wd * 2 + pw, H + 56), (24, 24, 28)); dr = ImageDraw.Draw(im)
    im.paste(beauty, (0, 56)); im.paste(tint, (Wd, 56))
    dr.text((14, 12), f'{place.upper()}  ·  THE STILL', font=font(20, True), fill=(235, 235, 235)); dr.text((Wd + 14, 12), 'FG / MG / BG', font=font(20, True), fill=(235, 235, 235))
    x0, y = Wd * 2 + 24, 66; dr.text((x0, 12), f'DEPTH LAYERS AT {meta["t"]:g} S (THE GATE\'S OWN BINS)', font=font(18, True), fill=(235, 235, 235))
    for L in ('FG', 'MG', 'BG'):
        dr.rectangle([x0, y, x0 + 26, y + 26], fill=TINT[L]); dr.text((x0 + 38, y - 2), f'{L}  {NAMES[L]}', font=font(22, True), fill=TINT[L])
        dr.text((x0 + 38, y + 26), f'{rng[L]}  ·  {share[L] * 100:.0f} % OF NON-SKY PIXELS', font=font(15), fill=(200, 200, 205)); y += 62
        for k, s in objs[L][:9]:
            dr.text((x0 + 12, y), f'{k.upper()}', font=font(15), fill=(230, 230, 232)); dr.text((x0 + pw - 100, y), f'{s * 100:.1f} %', font=font(15), fill=(150, 150, 158)); y += 21
        if not objs[L]: dr.text((x0 + 12, y), 'NO NAMED OBJECT ABOVE 0.4 %', font=font(15), fill=(150, 150, 158)); y += 21
        y += 22
    dr.text((x0, H + 56 - 34), f'SKY: {res[place]["sky_share_of_frame"] * 100:.0f} % OF THE FRAME (NOT COUNTED)', font=font(14), fill=(150, 150, 158))
    im.convert('RGB').save(os.path.join(OUT, f'{place}.jpg'), quality=90)
    stills.append((place, beauty))
# the phone test: every still at 360 px wide, side by side
h = int(854 * 360 / 480); P = Image.new('RGB', (360 * len(stills) + 12 * (len(stills) - 1), h + 34), (24, 24, 28)); dr = ImageDraw.Draw(P)
for i, (p, b) in enumerate(stills):
    x = i * 372; P.paste(b.resize((360, h), Image.LANCZOS), (x, 34)); dr.text((x + 6, 8), p.upper(), font=font(16, True), fill=(235, 235, 235))
P.save(os.path.join(OUT, 'phone-test.jpg'), quality=90)
json.dump(res, open(os.path.join(OUT, 'depth.json'), 'w'), indent=1)
for p, r in res.items(): print(p, r['share_of_geometry'], 'sky', r['sky_share_of_frame'])
