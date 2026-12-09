import json, sys
from PIL import Image, ImageDraw
spec = json.load(open(sys.argv[1]))
cells, cols, cw = spec['cells'], spec['cols'], spec['cellWidth']
im0 = Image.open(cells[0]['file']); ch = cw * im0.height // im0.width
bar, head = 26, 34 if spec.get('title') else 0
rows = (len(cells) + cols - 1) // cols
S = Image.new('RGB', (cols * cw, head + rows * (ch + bar)), (22, 22, 26)); d = ImageDraw.Draw(S)
if head: d.text((10, 10), spec['title'], fill=(235, 235, 235))
for k, c in enumerate(cells):
    x, y = (k % cols) * cw, head + (k // cols) * (ch + bar)
    S.paste(Image.open(c['file']).convert('RGB').resize((cw, ch)), (x, y + bar))
    d.text((x + 6, y + 7), c['label'], fill=(230, 230, 230))
S.save(sys.argv[2], quality=90); print(sys.argv[2], S.size)
