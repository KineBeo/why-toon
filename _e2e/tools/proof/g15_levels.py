"""G15 proof picture: per-stem peak vs Kai's band, and the loudness gauge, before vs after, side by side.

python tools/proof/g15_levels.py --before levels.json post-report.json --after levels.json post-report.json --lufs-band -15 -13 --tp-max -1 --footer "..." --out g15-levels.png
levels.json: post/measure.py --levels output. Bands come from it (oracle.additions via measure.py)."""
import argparse, json
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument('--before', nargs=3, required=True, metavar=('LEVELS', 'REPORT', 'LABEL'))
ap.add_argument('--after', nargs=3, required=True, metavar=('LEVELS', 'REPORT', 'LABEL'))
ap.add_argument('--lufs-band', nargs=2, type=float, required=True); ap.add_argument('--tp-max', type=float, required=True)
ap.add_argument('--footer', required=True); ap.add_argument('--out', required=True)
A = ap.parse_args()
FN = '/System/Library/Fonts/Supplemental/Arial.ttf'; FB = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
f = lambda n, b=False: ImageFont.truetype(FB if b else FN, n)
W, H = 1500, 1010
im = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(im)
d.text((30, 20), 'G15 Âm thanh: mức đỉnh từng track theo dải Kai chọn (13/12) + độ to cả bài', font=f(30, True), fill='black')
d.text((30, 60), 'Mỗi cột là một track. Vùng xanh = dải Kai cho phép. Vạch đen = đỉnh đo được (dBFS, ở mức cuối cùng). Vòng đỏ = lệch dải.', font=f(18), fill='#333')
NAMES = {'voice': 'Giọng', 'sfx': 'Hiệu ứng', 'music': 'Nhạc'}
TOP, BOT = 0.0, -36.0


def panel(x0, levels, report, label):
    lv = json.load(open(levels)); rp = json.load(open(report))['loudness']
    I, TP = rp['delivered']['integrated_lufs'], rp['delivered']['true_peak_dbtp']
    y0, y1 = 170, 700
    yy = lambda v: y0 + (TOP - v) / (TOP - BOT) * (y1 - y0)
    d.text((x0, 100), label, font=f(24, True), fill='black')
    for v in range(0, -37, -6):
        d.line([(x0 + 40, yy(v)), (x0 + 600, yy(v))], fill='#e6e6e6'); d.text((x0, yy(v) - 9), f'{v}', font=f(15), fill='#666')
    fails = 0
    for i, k in enumerate(['voice', 'sfx', 'music']):
        cx = x0 + 120 + i * 170; lo, hi = lv['bands_db'][k]; pk = lv['peaks_dbfs'][k]; ok = lv['in_band'][k]; fails += not ok
        d.rectangle([cx - 45, yy(hi), cx + 45, yy(lo)], fill='#bfe8c4', outline='#2e8b3d')
        pc = max(min(pk, TOP + 3), BOT)
        d.rectangle([cx - 20, yy(pc), cx + 20, y1], fill='#9aa7b8')
        d.line([(cx - 55, yy(pc)), (cx + 55, yy(pc))], fill='black', width=4)
        d.text((cx - 50, y1 + 10), NAMES[k], font=f(20, True), fill='black')
        d.text((cx - 50, y1 + 36), f'đo {pk:+.1f}', font=f(18), fill='black')
        d.text((cx - 50, y1 + 60), f'dải {lo:g}..{hi:g}', font=f(18), fill='#2e8b3d')
        if not ok: d.ellipse([cx - 70, yy(pc) - 30, cx + 70, yy(pc) + 30], outline='red', width=5)
    # loudness gauge
    gy = 845; ga, gb = -20.0, -8.0; gx = lambda v: x0 + 40 + (v - ga) / (gb - ga) * 560
    lo, hi = A.lufs_band
    d.text((x0, gy - 40), 'Độ to cả bài (LUFS)', font=f(18, True), fill='black')
    d.rectangle([gx(ga), gy, gx(gb), gy + 26], fill='#eee', outline='#999'); d.rectangle([gx(lo), gy, gx(hi), gy + 26], fill='#bfe8c4', outline='#2e8b3d')
    d.line([(gx(I), gy - 8), (gx(I), gy + 34)], fill='black', width=4)
    lok = lo <= I <= hi and TP <= A.tp_max; fails += not lok
    if not lok: d.ellipse([gx(I) - 30, gy - 18, gx(I) + 30, gy + 44], outline='red', width=5)
    d.text((x0 + 40, gy + 34), f'{I} LUFS (dải {lo:g}..{hi:g}), true peak {TP} dBTP (≤ {A.tp_max:g})', font=f(17), fill='black')
    st, col = ('ĐẠT', '#1f7a2e') if fails == 0 else (f'TRƯỢT {fails}', '#c62828')
    d.rounded_rectangle([x0 + 430, 92, x0 + 610, 140], 8, outline=col, width=4); d.text((x0 + 445, 98), st, font=f(28, True), fill=col)


panel(30, *A.before); d.line([(745, 100), (745, 900)], fill='#ccc', width=2); panel(780, *A.after)
for i, ln in enumerate(A.footer.split(' | ')): d.text((30, 925 + i * 18), ln, font=f(14), fill='#444')
im.save(A.out); print(A.out)
