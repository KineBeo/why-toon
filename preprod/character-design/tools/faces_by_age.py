import os, json
from PIL import Image, ImageDraw, ImageFont
CHAR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FACES = os.path.join(CHAR, 'faces')
AV = '/System/Library/Fonts/Avenir Next.ttc'; MONO = '/System/Library/Fonts/SFNSMono.ttf'
font = lambda s, i=2: ImageFont.truetype(AV, s, index=i); mono = lambda s: ImageFont.truetype(MONO, s)
INK, PAPER, MUTE = '#2a1726', '#faf8f4', '#7d7069'
man = {it['key']: it for it in json.load(open(os.path.join(FACES, 'manifest.json')))['items']}
SHAPES = list(json.load(open(os.path.join(CHAR, 'style', 'face.json')))['shapes'])
COLS = [('neutral', ''), ('smile', ''), ('yelling', ''), ('talk_a', ''), ('angry', ''), ('surprised', ''), ('neutral', '_b'), ('crying', '')]
LABEL = {('neutral', '_b'): 'eyes-shut (blink of neutral)'}
D, GAP, PAD, LEFT = 210, 22, 50, 130
W = PAD * 2 + LEFT + len(COLS) * (D + GAP)
RH = D + 70
H = 190 + len(SHAPES) * RH + 20
im = Image.new('RGB', (W, H), PAPER); d = ImageDraw.Draw(im)
d.text((PAD, 44), 'WHY TOON · FACE SHAPE BY AGE', font=font(24), fill=INK)
d.text((PAD, 80), 'Same 8 expressions, one face shape per row: adult, baby, elder', font=font(40), fill=INK)
d.line((PAD, 150, W - PAD, 150), fill=INK, width=3)
for r, shape in enumerate(SHAPES):
    y = 170 + r * RH
    d.text((PAD, y + D // 2 - 14), shape, font=font(34), fill=INK)
    for c, (key, sfx) in enumerate(COLS):
        x = PAD + LEFT + c * (D + GAP); it = man[key]
        disc = Image.new('RGBA', (D, D), (0, 0, 0, 0)); dd = ImageDraw.Draw(disc)
        dd.ellipse((3, 3, D - 4, D - 4), fill='#ffffff', outline=INK, width=5)
        dec = Image.open(os.path.join(FACES, 'tex', shape, it['code'] + sfx + '.png')).convert('RGBA').resize((D - 16, D - 16), Image.LANCZOS)
        disc.alpha_composite(dec, (8, 8)); im.paste(disc, (x, y), disc)
        d.text((x, y + D + 6), f"{shape} · {it['code']}{sfx}", font=mono(15), fill=INK)
        d.text((x, y + D + 28), LABEL.get((key, sfx), it['name']), font=font(17), fill=MUTE)
out = os.path.join(CHAR, 'faces-by-age.jpg'); im.save(out, quality=90); print(out, im.size)
