#!/usr/bin/env python3
"""G12 LIGHT pixel side. Reads keyframes rendered by production/light-render.mjs (<dir>/clean/NNNN.jpg + <dir>/light.json).
  measure  --frames DIR --presets P.json [--plant face|jump SHOT]   -> json on stdout: per shot signature, mean colour, face/ring, cut jumps
  script   --before DIR --presets P.json --out colour-script.json   -> beat swatches = the before mean shifted by the beat's grade (in the file)
  refs     --frames DIR --presets P.json --refdir DIR --out refs.json -> reference signatures + sha256 of each reference image
  proof    --before DIR --after JSON --script S.json --res RES.json --out PNG [--footer TEXT]
No film words here: shots and beats come from the JSON files."""
import sys, json, hashlib, shutil, os, argparse
import numpy as np
from PIL import Image, ImageDraw, ImageFont

def srgb2lab(rgb):
    c = np.asarray(rgb, float) / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    x, y, z = (M @ c) / np.array([0.95047, 1.0, 1.08883])
    f = lambda t: np.where(t > 0.008856, np.cbrt(t), 7.787 * t + 16 / 116)
    fx, fy, fz = f(x), f(y), f(z)
    return [float(116 * fy - 16), float(500 * (fx - fy)), float(200 * (fy - fz))]

def lab2srgb(lab):
    L, a, b = lab; fy = (L + 16) / 116; fx = fy + a / 500; fz = fy - b / 200
    fi = lambda t: t ** 3 if t ** 3 > 0.008856 else (t - 16 / 116) / 7.787
    xyz = np.array([fi(fx) * 0.95047, fi(fy), fi(fz) * 1.08883])
    Mi = np.array([[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.2040, 1.0570]])
    c = Mi @ xyz; c = np.where(c > 0.0031308, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055, 12.92 * c)
    return [int(round(v)) for v in np.clip(c * 255, 0, 255)]

de76 = lambda p, q: float(np.sqrt(sum((a - b) ** 2 for a, b in zip(p, q))))
hexof = lambda rgb: '#%02x%02x%02x' % tuple(rgb)
luma = lambda im: im[..., 0] * 0.2126 + im[..., 1] * 0.7152 + im[..., 2] * 0.0722

def load(d, f): return np.asarray(Image.open(os.path.join(d, 'clean', '%04d.jpg' % f)).convert('RGB'), float)

def face_of(info, P):
    fs = [x for x in info.get('faces', []) if not x.get('occluded') and x['r'] >= P['face_rig']['min_radius_px'] and 0 <= x['x'] < 480 and 0 <= x['y'] < 854]
    return fs[0] if fs else None

def masks(h, w, face):
    yy, xx = np.mgrid[0:h, 0:w]
    if face:
        d = np.hypot(xx - face['x'], yy - face['y']); r = face['r']
        return d <= 0.8 * r, (d >= 1.3 * r) & (d <= 2.0 * r)
    box = (xx > 0.3 * w) & (xx < 0.7 * w) & (yy > 0.35 * h) & (yy < 0.65 * h)
    return box, None

def measure(fdir, P, plant=None):
    L = json.load(open(os.path.join(fdir, 'light.json'))); fr = {int(k): v for k, v in L['frames'].items()}
    fps = L.get('fps', 30)
    shots = []
    for s in P['shots']:
        f = round(s['key_t'] * fps); im = load(fdir, f); info = fr[f]; face = face_of(info, P)
        if plant and plant[0] == 'face' and plant[1] == s['shot'] and face:
            k, rg = masks(*im.shape[:2], face); Y0 = luma(im); im[k] *= 0.6 * Y0[rg].mean() / max(1.0, Y0[k].mean())   # planted shadow: the face drops to 0.6 x its ring
        key, ring = masks(*im.shape[:2], face); Y = luma(im)
        sig = srgb2lab(im[key].mean(0)); mean = srgb2lab(im.reshape(-1, 3).mean(0))
        shots.append({'shot': s['shot'], 'frame': f, 'preset': info['preset'], 'face': face, 'occluded': [x for x in info.get('faces', []) if x.get('occluded') and x['r'] >= P['face_rig']['min_radius_px']], 'key_region': 'face' if face else 'centre box',
                      'signature_lab': sig, 'mean_lab': mean, 'mean_hex': hexof(lab2srgb(mean)), 'face_luma': float(Y[key].mean()) if face else None,
                      'ring_luma': float(Y[ring].mean()) if face else None})
    cuts = []
    frames = sorted(fr)
    for i in range(len(frames) - 1):
        a, b = frames[i], frames[i + 1]
        if b == a + 1 and fr[a]['shot'] != fr[b]['shot']:
            ya, yb = luma(load(fdir, a)).mean(), luma(load(fdir, b)).mean()
            if plant and plant[0] == 'jump' and plant[1] == fr[b]['shot']: yb = min(255.0, yb * 1.3)
            cuts.append({'from': fr[a]['shot'], 'to': fr[b]['shot'], 'frames': [a, b], 'luma': [float(ya), float(yb)], 'pct': float(abs(yb - ya) / max(1, ya) * 100)})
    return {'frames_dir': fdir, 'light': L['light'], 'force': L['force'], 'shots': shots, 'cuts': cuts}

def cmd_script(a):
    P = json.load(open(a.presets)); S = json.load(open(a.out)); m = measure(a.before, P)
    by = {x['shot']: x for x in m['shots']}
    for b in S['beats']:
        labs = [by[s]['mean_lab'] for s in b['shots']]; base = list(np.mean(labs, 0))
        sw = [base[0] + b['grade']['dL'], base[1] + b['grade']['da'], base[2] + b['grade']['db']]
        b['before_lab'] = [round(v, 2) for v in base]; b['swatch_lab'] = [round(v, 2) for v in sw]; b['swatch'] = hexof(lab2srgb(sw))
    json.dump(S, open(a.out, 'w'), indent=1, ensure_ascii=False); open(a.out, 'a').write('\n')

def cmd_refs(a):
    P = json.load(open(a.presets)); m = measure(a.frames, P); os.makedirs(a.refdir, exist_ok=True); out = []
    for s in m['shots']:
        dst = os.path.join(a.refdir, '%s-%04d.jpg' % (s['shot'], s['frame'])); shutil.copyfile(os.path.join(a.frames, 'clean', '%04d.jpg' % s['frame']), dst)
        out.append({'shot': s['shot'], 'frame': s['frame'], 'preset': s['preset'], 'key_region': s['key_region'], 'signature_lab': [round(v, 2) for v in s['signature_lab']],
                    'file': os.path.relpath(dst, a.film), 'sha256': hashlib.sha256(open(dst, 'rb').read()).hexdigest()})
    json.dump({'why': 'G12 preset references: the signature (mean Lab of the key-light region: the largest readable face, else the centre box) of each shot keyframe rendered with its preset; file paths relative to the film folder', 'presets_sha256': hashlib.sha256(open(a.presets, 'rb').read()).hexdigest(), 'refs': out}, open(a.out, 'w'), indent=1)
    open(a.out, 'a').write('\n')

def font(n):
    for f in ['/System/Library/Fonts/Supplemental/Arial Unicode.ttf', '/Library/Fonts/Arial Unicode.ttf', '/System/Library/Fonts/Helvetica.ttc']:
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default()

def cmd_proof(a):
    R = json.load(open(a.res)); S = json.load(open(a.script)); P = json.load(open(a.presets))
    shots = R['shots']; tw, th = 216, 384; n = len(shots); W = n * tw + 20; H = 90 + 2 * th + 40 + 70 + 150 + 70
    img = Image.new('RGB', (W, H), (250, 248, 244)); d = ImageDraw.Draw(img); F, Fs, Fb = font(15), font(12), font(26)
    fails = [s for s in shots if s['status'] != 'PASS']; stamp = R['status']
    d.text((12, 10), 'G12 ÁNH SÁNG: hàng trên = trước, hàng dưới = sau, dải kịch bản màu bên dưới', fill=(20, 20, 20), font=Fb)
    d.text((12, 48), R['summary'], fill=(60, 60, 60), font=F)
    col = {'PASS': (20, 140, 60), 'WARN': (200, 130, 0), 'FAIL': (200, 30, 30)}[stamp]
    d.rectangle([W - 150, 8, W - 12, 44], outline=col, width=4); d.text((W - 136, 12), stamp, fill=col, font=Fb)
    for i, s in enumerate(shots):
        x = 10 + i * tw
        for row, dd in enumerate([a.before, a.after]):
            im = Image.open(os.path.join(dd, 'clean', '%04d.jpg' % s['frame'])).convert('RGB').resize((tw - 6, th - 6)); img.paste(im, (x, 90 + row * th))
            if row == 1:
                k = (tw - 6) / 480
                for o in s.get('occluded', []):
                    ox, oy, orr = o['x'] * k + x, o['y'] * k + 90 + th, o['r'] * k; d.ellipse([ox - orr, oy - orr, ox + orr, oy + orr], outline=(150, 150, 150), width=1); d.line([ox - orr, oy - orr, ox + orr, oy + orr], fill=(150, 150, 150))
            if row == 1 and s['face']:
                k = (tw - 6) / 480; fx, fy, fr_ = s['face']['x'] * k + x, s['face']['y'] * k + 90 + th, s['face']['r'] * k
                d.ellipse([fx - fr_, fy - fr_, fx + fr_, fy + fr_], outline=(255, 255, 255), width=1)
        if s['status'] != 'PASS':
            d.ellipse([x - 2, 90 + th - 4, x + tw - 4, 90 + 2 * th - 2], outline=(220, 0, 0), width=5)
        y = 90 + 2 * th + 4
        d.text((x, y), f"{s['shot']} {s['preset']}", fill=(20, 20, 20), font=Fs)
        d.text((x, y + 14), f"dE màu {s['colour_dE']:.1f} ≤ {R['limits']['COLOUR_DIFF']}", fill=(20, 20, 20) if s['colour_ok'] else (200, 30, 30), font=Fs)
        fl = ('mặt bị che, không tính' if s.get('occluded') else 'không có mặt') if s['face_luma'] is None else f"mặt {s['face_luma']:.0f} {'>' if s['face_ok'] else '<'} vòng {s['ring_luma']:.0f}"
        d.text((x, y + 28), fl, fill=(20, 20, 20) if s['face_ok'] in (True, None) else (200, 30, 30), font=Fs)
        d.text((x, y + 42), f"chữ ký dE {s['sig_dE']:.1f} ≤ {R['limits']['LIGHT_SIG_DE']}", fill=(20, 20, 20) if s['sig_ok'] else (200, 30, 30), font=Fs)
    y0 = 90 + 2 * th + 70
    d.text((12, y0), 'Kịch bản màu theo nhịp truyện (ô = màu trung bình mục tiêu của nhịp; dải nhỏ = màu đo được sau khi chiếu sáng):', fill=(20, 20, 20), font=F)
    byshot = {s['shot']: s for s in shots}
    for b in S['beats']:
        xs = [10 + [s['shot'] for s in shots].index(sh) * tw for sh in b['shots']]; x0, x1 = min(xs), max(xs) + tw - 6
        d.rectangle([x0, y0 + 24, x1, y0 + 84], fill=b['swatch']); d.text((x0 + 4, y0 + 88), b['beat'], fill=(20, 20, 20), font=Fs)
        for sh, xx in zip(b['shots'], xs): d.rectangle([xx, y0 + 70, xx + tw - 6, y0 + 84], fill=byshot[sh]['mean_hex'])
    y1 = y0 + 120
    d.text((12, y1), 'Cắt cảnh (độ sáng trung bình đổi qua mỗi cắt, giới hạn %s %% chỉ cảnh báo):' % R['limits']['CUT_LUMA_JUMP'], fill=(20, 20, 20), font=F)
    for i, c in enumerate(R['cuts']):
        d.text((12 + (i % 5) * 300, y1 + 22 + (i // 5) * 18), f"{c['from']}→{c['to']}: {c['pct']:.1f} %{'  CẢNH BÁO' if not c['ok'] else ''}", fill=(20, 20, 20) if c['ok'] else (200, 120, 0), font=Fs)
    d.text((12, H - 30), a.footer, fill=(90, 90, 90), font=Fs)
    img.save(a.out)

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); [ap.add_argument('--' + k) for k in ['frames', 'presets', 'plant', 'before', 'after', 'out', 'refdir', 'film', 'script', 'res', 'footer']]
    a = ap.parse_args()
    if a.cmd == 'measure': print(json.dumps(measure(a.frames, json.load(open(a.presets)), a.plant.split(':') if a.plant else None)))
    elif a.cmd == 'script': cmd_script(a)
    elif a.cmd == 'refs': cmd_refs(a)
    elif a.cmd == 'proof': cmd_proof(a)
