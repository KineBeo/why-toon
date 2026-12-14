"""G13 proof picture: a timeline strip (words, face changes, sound hits, cue accents) over the mix, offsets labelled, misses ringed red.
python g13_picture.py --measure reel-measure.json --meta picture-meta.json --words line-times.json --mix mix.wav --out g13-sync.png"""
import argparse, json, hashlib
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
for k in ['measure', 'meta', 'words', 'mix', 'out']: ap.add_argument('--' + k, required=True)
A = ap.parse_args(); M = json.load(open(A.measure)); META = json.load(open(A.meta)); W = json.load(open(A.words)); LIM = META['limits']; row = META['row']
x, sr = sf.read(A.mix, always_2d=True); x = x.mean(1); dur = len(x) / sr
fps = 30
def font(n):
    for p in ['/System/Library/Fonts/Supplemental/Arial Unicode.ttf', '/System/Library/Fonts/Supplemental/Arial.ttf', '/Library/Fonts/Arial Unicode.ttf']:
        try: return ImageFont.truetype(p, n)
        except OSError: pass
    return ImageFont.load_default()
F, FB, FS, FT = font(17), font(22), font(14), font(30)
WD, HT = 2000, 1250; im = Image.new('RGB', (WD, HT), 'white'); d = ImageDraw.Draw(im)
RED, GRN, GRY, BLK, BLU = (215, 30, 30), (20, 140, 60), (150, 150, 150), (20, 20, 20), (40, 90, 200)
ok = row['status'] == 'PASS'
d.text((30, 20), 'G13 TIẾNG KHỚP HÌNH: mặt, tiếng động, nhấn nhạc và hình có rơi đúng lúc không?', font=FT, fill=BLK)
d.rounded_rectangle((WD - 260, 15, WD - 30, 75), 10, fill=GRN if ok else RED); d.text((WD - 215, 25), row['status'], font=font(36), fill='white')
d.text((30, 62), f"Đo trên stem của lần post mới nhất. Ngưỡng: mặt ≤ {LIM['FACE_SYNC']} khung, tiếng-hình lệch đầu < {LIM['AV_START_OFFSET']} khung, tiếng động ≤ {LIM['SOUND_HIT']} s và tương quan phổ ≥ {LIM['SOUND_CLASS_CORR']}, {LIM['CUE_ACCENTS']} nhấn nhạc trong {LIM['SOUND_HIT']} s, khoảng câm ≥ {LIM['SILENT_GAP']} s chỉ cảnh báo.", font=FS, fill=GRY)

def strip(y0, t0, t1, h=330, title=''):
    X0, X1 = 150, WD - 40; tx = lambda t: X0 + (t - t0) / (t1 - t0) * (X1 - X0)
    d.text((30, y0 - 28), title, font=FB, fill=BLK)
    # rows
    R = {'wave': y0 + 40, 'words': y0 + 100, 'face': y0 + 160, 'hit': y0 + 225, 'cue': y0 + 290}
    for k, lab in [('wave', 'tiếng trộn'), ('words', 'chữ (giọng)'), ('face', 'mặt đổi'), ('hit', 'tiếng động'), ('cue', 'nhấn nhạc')]:
        d.text((30, R[k] - 10), lab, font=F, fill=BLK); d.line((X0, R[k], X1, R[k]), fill=(230, 230, 230))
    a, b = int(t0 * sr), int(t1 * sr); seg = x[a:b]; n = X1 - X0; ch = np.array_split(np.abs(seg), n)
    for i, c in enumerate(ch):
        v = float(c.max()) if len(c) else 0; d.line((X0 + i, R['wave'] - v * 28, X0 + i, R['wave'] + v * 28), fill=(170, 170, 200))
    for s in range(int(np.ceil(t0)), int(t1) + 1, 1 if t1 - t0 < 15 else 10):
        d.line((tx(s), y0 + 305, tx(s), y0 + 312), fill=GRY); d.text((tx(s) - 8, y0 + 312), f'{s}s', font=FS, fill=GRY)
    lag = M['voice']['lag_s'] or 0
    for l in W['lines']:
        for w in l['words']:
            if t0 <= w['t0'] + lag <= t1:
                d.line((tx(w['t0'] + lag), R['words'] - 12, tx(w['t0'] + lag), R['words'] + 12), fill=BLU)
                if t1 - t0 < 15: d.text((tx(w['t0'] + lag) + 2, R['words'] - 30), w['w'], font=FS, fill=BLU)
    for f in M['faces']:
        if not (t0 <= f['face_t'] <= t1): continue
        bad = f['offset_frames'] is None or abs(f['offset_frames']) > LIM['FACE_SYNC']; c = RED if bad else GRN
        X = tx(f['face_t']); d.polygon([(X, R['face'] - 12), (X + 10, R['face']), (X, R['face'] + 12), (X - 10, R['face'])], fill=c)
        if f['heard_t'] is not None: d.line((tx(f['heard_t']), R['words'], X, R['face']), fill=c, width=2)
        d.text((X + 14, R['face'] - 10), f"{f['face']} f{f['frame_on']} vs \"{f['word_text']}\": {f['offset_frames']} khung", font=F, fill=c)
        if bad: d.ellipse((X - 24, R['face'] - 24, X + 24, R['face'] + 24), outline=RED, width=4)
    for h in M['hits']:
        if not (t0 <= h['t'] <= t1): continue
        late = (not h['present']) or abs(h['offset_s']) > LIM['SOUND_HIT']; wrong = h['corr'] < LIM['SOUND_CLASS_CORR']; c = RED if late or wrong else GRN
        X = tx(h['t']); d.ellipse((X - 6, R['hit'] - 6, X + 6, R['hit'] + 6), fill=c)
        if late or wrong:
            d.ellipse((X - 18, R['hit'] - 18, X + 18, R['hit'] + 18), outline=RED, width=4)
            lab = (f"{h['class']} lệch {h['offset_s']*1000:.0f} ms" if h['present'] else f"{h['class']} mất") if late else f"{h['class']} phổ {h['corr']}"
            d.text((X - 30, R['hit'] + (20 if h['i'] % 2 else -40)), lab, font=FS, fill=RED)
    for c_ in M['cues']:
        if not (t0 <= c_['t'] <= t1): continue
        bad = abs(c_['offset_s']) > LIM['SOUND_HIT']; c = RED if bad else GRN; X = tx(c_['t'])
        d.rectangle((X - 6, R['cue'] - 10, X + 6, R['cue'] + 10), fill=c); d.text((X + 10, R['cue'] - 10), f"{c_['name']} {c_['offset_s']*1000:+.0f} ms", font=FS, fill=c)

strip(140, 0, dur, title=f'Cả phim {dur:.1f} s: xanh = đúng lúc, đỏ khoanh = trượt')
ft = M['faces'][0]['face_t'] if M['faces'] else 13
strip(540, max(0, ft - 1.5), ft + 3.5, title='Phóng to chỗ mặt đổi (S2): mặt xuất hiện trước chữ bao nhiêu khung')
y = 905; d.text((30, y), 'Kết quả từng phép đo', font=FB, fill=BLK); y += 32
for a in row['asserts']:
    c = GRN if a['status'] == 'PASS' else (RED if a['status'] == 'FAIL' else (200, 140, 0))
    d.text((30, y), a['status'], font=F, fill=c); d.text((110, y), (a['tag'].split('.')[-1] + ': ' + a['measured'])[:150], font=FS, fill=BLK); y += 22
x2, y2 = 1250, 905; d.text((x2, y2), 'Lỗi cài cố ý (mỗi lỗi phải bị bắt)', font=FB, fill=BLK); y2 += 32
for m in META['mutants']:
    d.text((x2, y2), ('BẮT ĐƯỢC' if m['caught'] else 'LỌT'), font=F, fill=GRN if m['caught'] else RED); d.text((x2 + 110, y2), f"{m['what']} → {m['must'].split('.')[-1]}", font=FS, fill=BLK); y2 += 22
d.line((30, HT - 50, WD - 30, HT - 50), fill=GRY)
d.text((30, HT - 42), f"lệnh: {META['cmd']}"[:220], font=FS, fill=GRY)
d.text((30, HT - 22), f"commit {META['commit']}   reel {META['reel']} sha256 {META['reel_sha']}…", font=FS, fill=GRY)
im.save(A.out); print(A.out)
