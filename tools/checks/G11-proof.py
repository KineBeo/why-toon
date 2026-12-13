"""G11 proof picture: per item the frames, the right answer, each seed's pick (green right / red wrong), the score vs the limit,
the control score, frame-0 luma, and the mutants caught. usage: python3 G11-proof.py <run-dir with blind.json> <out.png> <commit>"""
import json, sys, hashlib, os
from PIL import Image, ImageDraw, ImageFont

run, out, commit = sys.argv[1], sys.argv[2], sys.argv[3]
B = json.load(open(os.path.join(run, 'blind.json')))
R = B['real']['m']
def font(n):
    for f in ['/System/Library/Fonts/Supplemental/Arial Unicode.ttf', '/Library/Fonts/Arial Unicode.ttf', '/System/Library/Fonts/Helvetica.ttc']:
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default()
F, Fs, Fb = font(20), font(16), font(34)
GREEN, RED, INK = (30, 150, 60), (210, 40, 40), (20, 20, 20)
lim = [a for a in B['real']['asserts']]
items = R['main']['per'][0]['rows']; ctl = R['control']['per']
TH = 150; W = 1900; rowh = TH + 20
H = 230 + rowh * len(items) + 260
im = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(im)
status = B['real']['status']
d.text((30, 20), 'G11 TẮT TIẾNG VẪN HIỂU: người đọc mù chọn đúng nghĩa từng nhịp chỉ nhìn khung hình', fill=INK, font=Fb)
pass_lim = [a for a in lim if 'BLIND.SCORE' in a][0]; ctl_lim = [a for a in lim if 'CONTROL' in a][0]; l0 = [a for a in lim if 'FRAME0' in a][0]
d.text((30, 70), f"Điểm đúng: {R['main']['pct']} %   (cần ≥ {pass_lim.split('| ≥ ')[-1]})      Đối chứng bỏ đạo cụ: {R['control']['pct']} %   (phải {ctl_lim.split('| ')[-1]})      Khung 0 sáng: {R['luma0']} %  ({l0.split('| ')[-1]})", fill=INK, font=F)
d.text((30, 100), 'Mỗi dòng: khung hình người đọc thấy | đáp án đúng | 3 lượt đọc (xanh = đúng, đỏ = sai) | 3 lượt đọc bản bỏ đạo cụ', fill=INK, font=Fs)
st_col = GREEN if status == 'PASS' else RED
d.rectangle((W - 260, 15, W - 30, 85), outline=st_col, width=6); d.text((W - 230, 25), status, fill=st_col, font=Fb)
y = 140
for k, it in enumerate(items):
    img = Image.open(it['img']); img.thumbnail((620, TH)); im.paste(img, (30, y))
    ci = Image.open(ctl[0]['rows'][k]['img']); ci.thumbnail((420, TH)); im.paste(ci, (1460, y))
    d.text((670, y), f"{it['key']}  đúng = {it['right']}", fill=INK, font=F)
    x = 670
    for p in R['main']['per']:
        r = p['rows'][k]; c = GREEN if r['ok'] else RED
        d.rectangle((x, y + 40, x + 110, y + 90), fill=c); d.text((x + 10, y + 52), f"seed{p['seed']}: {r['pick'] or '-'}", fill='white', font=Fs); x += 120
        if not r['ok']: d.ellipse((30 - 6, y - 6, 30 + img.width + 6, y + img.height + 6), outline=RED, width=4)
    x = 1060; d.text((x, y), 'bỏ đạo cụ:', fill=INK, font=Fs)
    for p in ctl:
        r = p['rows'][k]; c = GREEN if r['ok'] else RED
        d.rectangle((x, y + 40, x + 120, y + 90), outline=c, width=4); d.text((x + 8, y + 52), f"seed{p['seed']}: {r['pick'] or '-'}", fill=c, font=Fs); x += 130
    y += rowh
d.text((30, y + 10), 'Lỗi cài sẵn (mutant) phải bị bắt:', fill=INK, font=F)
for i, (tag, name) in enumerate([('m-shuffle', 'xáo thứ tự khung → điểm phải dưới ngưỡng'), ('m-black0', 'khung 0 đen → FRAME0 phải FAIL'), ('m-control-same', 'đối chứng không bỏ đạo cụ → CONTROL phải FAIL')]):
    m = B.get(tag)
    if not m: continue
    c = GREEN if m.get('caught') else RED
    d.text((50, y + 45 + 30 * i), f"{'BẮT ĐƯỢC' if m.get('caught') else 'LỌT'}  {name}   (điểm {m['m']['main']['pct']} %, đối chứng {m['m']['control']['pct']} %, khung 0 {m['m']['luma0']} %)", fill=c, font=F)
sha = hashlib.sha256(open(B['reel'], 'rb').read()).hexdigest()[:16]
d.text((30, H - 60), f"lệnh: node tools/checks/G11.mjs --film $FILM --out $FILM/e2e-out/b20/run --mutants   |  commit {commit}  |  reel sha256 {sha}…  |  {os.path.basename(B['reel'])}", fill=(90, 90, 90), font=Fs)
im.save(out); print(out)
