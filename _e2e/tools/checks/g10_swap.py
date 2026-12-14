# G10 SWAP-GROUND pixels: per asset box, mean |RGB| difference between the swap render and the block render of the same frame,
# and the proof picture. Called by tools/checks/G10.mjs.
#   measure --swap DIR --block DIR --probe light.json      -> JSON on stdout
#   proof --res g10-result.json --out PNG --footer TEXT
#   sheet --swap DIR --probe light.json --out PNG          -> one crop per asset kind for Kai
import sys, json, argparse
import numpy as np
from PIL import Image, ImageDraw, ImageFont

def font(n):
    for f in ['/System/Library/Fonts/Supplemental/Arial Unicode.ttf', '/Library/Fonts/Arial Unicode.ttf', '/System/Library/Fonts/Helvetica.ttc']:
        try: return ImageFont.truetype(f, n)
        except Exception: pass
    return ImageFont.load_default()

def img(d, f): return np.asarray(Image.open(f'{d}/clean/{int(f):04d}.jpg').convert('RGB')).astype(np.float32)

def measure(a):
    P = json.load(open(a.probe)); out = []
    for f, v in P['frames'].items():
        s, b = img(a.swap, f), img(a.block, f)
        for x in v['swap']['assets']:
            x0, y0, x1, y1 = [int(round(t)) for t in x['box']]
            if x1 - x0 < 2 or y1 - y0 < 2: continue
            out.append({ 'frame': int(f), 'shot': v['shot'], 'id': x['id'], 'group': x['group'], 'kind': x['kind'], 'box': x['box'],
                         'diff': float(np.abs(s[y0:y1, x0:x1] - b[y0:y1, x0:x1]).mean()), 'px': (x1 - x0) * (y1 - y0) })
    json.dump(out, sys.stdout)

def proof(a):
    R = json.load(open(a.res)); fr = R['frames']; W, CW, CH = 4 * 2 * 240 + 5 * 12, 240, 427
    H = 150 + CH + 60 + 70
    im = Image.new('RGB', (W, H), (250, 248, 244)); d = ImageDraw.Draw(im); Fb, F, Fs = font(26), font(15), font(11)
    d.text((12, 10), 'G10 THAY KHỐI XÁM: trái = khối xám, phải = asset thật, cùng khung, cùng ánh sáng', fill=(20, 20, 20), font=Fb)
    y = 46
    for line in R['lines']: d.text((12, y), line, fill=(60, 60, 60), font=F); y += 19
    st = R['status']; col = {'PASS': (30, 140, 60), 'WARN': (200, 130, 0), 'FAIL': (200, 30, 30)}[st]
    d.rectangle([W - 190, 10, W - 12, 64], outline=col, width=4); d.text((W - 172, 18), st, fill=col, font=font(34))
    x = 12
    for f in fr:
        for side in ['block', 'swap']:
            t = Image.open(f"{R['dirs'][side]}/clean/{int(f['frame']):04d}.jpg").convert('RGB').resize((CW, CH)); dd = ImageDraw.Draw(t); k = CW / 480
            if side == 'swap':
                for x_ in f['assets']:
                    b = [v * k for v in x_['box']]; dd.rectangle(b, outline=(40, 200, 255), width=1)
                    if b[3] - b[1] > 14: dd.text((b[0] + 2, b[1] + 1), x_['group'].replace('far-block-', 'far ')[:10], fill=(40, 200, 255), font=Fs)
            for flt in f['faults']:
                b = [v * k for v in flt['box']]; cx, cy, r = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, max(14, (b[2] - b[0]) / 2 + 6, (b[3] - b[1]) / 2 + 6)
                if side == 'swap': dd.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(230, 20, 20), width=3); dd.text((b[0], b[3] + 2), flt['what'], fill=(230, 20, 20), font=Fs)
            im.paste(t, (x, 150)); d.text((x, 150 + CH + 4), f"{f['shot']} khung {f['frame']} {'khối xám' if side == 'block' else 'thật'}", fill=(20, 20, 20), font=F)
            x += CW + (12 if side == 'swap' else 2)
        x += 0
    d.text((12, H - 60), a.footer, fill=(90, 90, 90), font=Fs)
    im.save(a.out)

def sheet(a):
    P = json.load(open(a.probe)); best = {}
    for f, v in P['frames'].items():
        for x in v['swap']['assets']:
            k = 'lawn' if x['kind'] == 'ground' else 'road-paint' if x['kind'] == 'mark' else 'town-house' if x['variant'] == 'house' else 'far building ' + x['variant']
            b = x['box']; area = (b[2] - b[0]) * (b[3] - b[1])
            if k == 'road-paint': area = -abs(area - 2500)
            if k not in best or area > best[k][0]: best[k] = (area, f, b)
    keys = sorted(best); T = 300; im = Image.new('RGB', (len(keys) * (T + 10) + 10, T + 80), (250, 248, 244)); d = ImageDraw.Draw(im)
    d.text((10, 8), 'G10 asset thật trong khung shot (bản render 480x854): anh duyệt kiểu dáng', fill=(20, 20, 20), font=font(20))
    for i, k in enumerate(keys):
        _, f, b = best[k]; src = Image.open(f'{a.swap}/clean/{int(f):04d}.jpg').convert('RGB')
        cx, cy, s = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, max(60, b[2] - b[0], b[3] - b[1]) * 1.15; s = min(s, 470)
        crop = src.crop((int(max(0, cx - s / 2)), int(max(0, cy - s / 2)), int(min(480, cx + s / 2)), int(min(854, cy + s / 2)))).resize((T, T))
        im.paste(crop, (10 + i * (T + 10), 40)); d.text((10 + i * (T + 10), T + 46), f'{k}  (khung {f})', fill=(20, 20, 20), font=font(15))
    im.save(a.out)

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('cmd'); [p.add_argument('--' + k) for k in ['swap', 'block', 'probe', 'res', 'out', 'footer']]
    a = p.parse_args(); {'measure': measure, 'proof': proof, 'sheet': sheet}[a.cmd](a)
