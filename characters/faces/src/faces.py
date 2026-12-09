"""Why Toon face decals, Ricks-Clips face grammar (measured in FACE-GUIDE.md).

The decal is a planar front projection of the head: 512 x 512 px covers the head's full
diameter (1 px = D/512), centre (256, 256), y down. Every number below is a measured ratio
of the head diameter times 512. Every mark is a filled brush shape (thick middle, tapered
round ends) in one flat near-black ink, except whites, tongue, blush, sweat and tears.
"""
import json
import math
import os

D = 512
C = 256

INK = '#0b080a'
WHITE = '#ffffff'
TONGUE = '#e2707c'
BLUSH = '#f4a9b4'
WATER = '#8fd2f2'


def of_head(fraction):
    return round(fraction * D)


SHAPE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'style', 'face.json')


def shape_values(name):
    shapes = json.load(open(SHAPE_FILE))['shapes']
    chain = []
    while name is not None:
        if name not in shapes or name in chain:
            raise KeyError(f'face shape {name} does not exist or its chain loops')
        chain.insert(0, name); name = shapes[name].get('extends')
    out = {}
    for n in chain:
        for k, leaf in shapes[n]['params'].items():
            out[k] = leaf['value']
    return out


def use_shape(name):
    global EYE_DX, EYE_Y, EYE_S, PUP_RX, PUP_RY, LID_W, LID_T, LID_TOP, RING_R, RING_SW, RING_PUP, ARC_W, ARC_H
    global SLIT_W, SLIT_T, BROW_L, BROW_MID, BROW_END, BROW_Y, MOUTH_Y, MOUTH_S, LINE, BLUSH_X, BLUSH_Y
    v = shape_values(name)
    EYE_S = v['eyeSize']
    EYE_DX = of_head(v['eyeSpacing'] / 2)
    EYE_Y = C - of_head(v['eyeHeight'])
    PUP_RX, PUP_RY = of_head(0.094 / 2 * EYE_S), of_head(0.130 / 2 * EYE_S)
    LID_W, LID_T = of_head(0.191 * EYE_S), of_head(0.026)
    LID_TOP = EYE_Y - round(29 * EYE_S)
    RING_R, RING_SW, RING_PUP = round(54 * EYE_S), 13.5, 17.5 * EYE_S
    ARC_W, ARC_H = of_head(0.180 * EYE_S), of_head(0.077 * EYE_S)
    SLIT_W, SLIT_T = of_head(0.187 * EYE_S), of_head(0.033)
    BROW_L, BROW_MID = of_head(v['browLength']), of_head(v['browThickness'])
    BROW_END = of_head(v['browThickness'] * (0.020 / 0.043))
    BROW_Y = C - of_head(v['browHeight'])
    MOUTH_Y = C + of_head(v['mouthHeight'])
    MOUTH_S = v['mouthSize']
    LINE = of_head(0.026)
    BLUSH_X, BLUSH_Y = EYE_DX + 41, MOUTH_Y - 48


use_shape('adult')
assert (EYE_DX, EYE_Y, PUP_RX, PUP_RY, LID_W, LID_T, ARC_W, ARC_H, SLIT_W, SLIT_T, BROW_L, BROW_MID, BROW_END, LINE) == (
    67, 254, 24, 33, 98, 13, 92, 39, 96, 17, 91, 22, 10, 13)
assert (LID_TOP, RING_R, BROW_Y, MOUTH_Y, BLUSH_X, BLUSH_Y) == (225, 54, 170, 348, 108, 300)

LEFT, RIGHT = -1, 1
SIDES = (LEFT, RIGHT)


def f(v):
    s = f'{v:.1f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def qbez(p0, c, p1, n=36):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0],
             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]) for t in (i / n for i in range(n + 1))]


def spline(pts, n=10):
    """Catmull-Rom through pts"""
    out = []
    P = [pts[0]] + list(pts) + [pts[-1]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
                                    + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in (0, 1)))
    out.append(pts[-1])
    return out


def brush(pts, w0, wm, w1, peak=0.5, color=INK):
    """A brush stroke along pts: width w0 at the start, wm at `peak` (0..1 of length), w1 at the end,
    round ends. Returned as one filled path."""
    L = [0.0]
    for a, b in zip(pts, pts[1:]):
        L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    tot = L[-1] or 1
    left, right = [], []
    for i, p in enumerate(pts):
        t = L[i] / tot
        if t <= peak:
            w = w0 + (wm - w0) * math.sin(math.pi / 2 * (t / peak if peak else 1))
        else:
            w = w1 + (wm - w1) * math.sin(math.pi / 2 * ((1 - t) / (1 - peak)))
        a = pts[max(i - 1, 0)]; b = pts[min(i + 1, len(pts) - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]; n = math.hypot(dx, dy) or 1
        nx, ny = -dy / n, dx / n
        left.append((p[0] + nx * w / 2, p[1] + ny * w / 2)); right.append((p[0] - nx * w / 2, p[1] - ny * w / 2))
    r0, r1 = w0 / 2, w1 / 2
    d = f'M{f(left[0][0])},{f(left[0][1])} ' + ' '.join(f'L{f(x)},{f(y)}' for x, y in left[1:])
    d += f' A{f(r1)},{f(r1)} 0 0 1 {f(right[-1][0])},{f(right[-1][1])} '
    d += ' '.join(f'L{f(x)},{f(y)}' for x, y in reversed(right[:-1]))
    d += f' A{f(r0)},{f(r0)} 0 0 1 {f(left[0][0])},{f(left[0][1])} Z'
    return f'<path d="{d}" fill="{color}"/>'


def ell(cx, cy, rx, ry, fill=INK, stroke=None, sw=LINE, rot=0):
    s = f' stroke="{stroke}" stroke-width="{f(sw)}"' if stroke else ''
    r = f' transform="rotate({f(rot)} {f(cx)} {f(cy)})"' if rot else ''
    return f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(rx)}" ry="{f(ry)}" fill="{fill}"{s}{r}/>'


def poly(pts):
    return 'M' + ' L'.join(f'{f(x)},{f(y)}' for x, y in pts) + ' Z'


class Doc:
    def __init__(self):
        self.defs, self.body, self.n = [], [], 0

    def clip(self, d):
        self.n += 1
        self.defs.append(f'<clipPath id="c{self.n}"><path d="{d}"/></clipPath>')
        return f'c{self.n}'

    def add(self, s):
        self.body.append(s)

    def svg(self):
        return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{D}" height="{D}" viewBox="0 0 {D} {D}">'
                f'<defs>{"".join(self.defs)}</defs>{"".join(self.body)}</svg>')


def ex(side):
    return C + side * EYE_DX



def eye_lidded(doc, side, drop=0, tilt=0, gx=0, gy=0, low=None):
    """the signature eye: an ink oval cut by a heavy flat lid bar. drop = lid lower (px),
    tilt = inner end of the lid lower (px; negative = outer end lower). low = lower lid cut (px from bottom)."""
    x = ex(side)
    pcx, pcy = x + gx, EYE_Y - 4 + gy
    ly = LID_TOP + LID_T / 2 + drop
    xi, xo = x - side * LID_W / 2, x + side * LID_W / 2
    yi, yo = ly + tilt / 2, ly - tilt / 2
    yat = lambda xx: yi + (yo - yi) * (xx - xi) / (xo - xi)
    bot = 420 if low is None else pcy + PUP_RY - low
    cut = [(x - 70, yat(x - 70) - 1), (x + 70, yat(x + 70) - 1), (x + 70, bot), (x - 70, bot)]
    cid = doc.clip(poly(cut))
    doc.add(f'<g clip-path="url(#{cid})">{ell(pcx, pcy, PUP_RX, PUP_RY)}</g>')
    doc.add(brush([(xo, yo), (xi, yi)], 11, 14, 11, 0.5))
    if low is not None:
        lyb = pcy + PUP_RY - low
        doc.add(brush([(x - 30, lyb + 2), (x + 30, lyb + 2)], 6, 8, 6))


def eye_plain(doc, side, gx=0, gy=0, s=1.0):
    doc.add(ell(ex(side) + gx, EYE_Y + gy, PUP_RX * s, PUP_RY * s))


def eye_ring(doc, side, gx=0, gy=0, pup=None, r=None, dy=0):
    x, y = ex(side), EYE_Y + dy
    pup = RING_PUP if pup is None else pup * EYE_S
    r = RING_R if r is None else r
    doc.add(ell(x, y, r, r, WHITE, INK, RING_SW))
    doc.add(ell(x + gx, y + gy, pup, pup))


def eye_arc(doc, side, dy=10):
    x, y = ex(side), EYE_Y + dy
    doc.add(brush(qbez((x - ARC_W / 2, y + ARC_H / 2), (x, y - ARC_H * 1.5), (x + ARC_W / 2, y + ARC_H / 2)), 9, 15, 9))


def eye_shut(doc, side, dy=0):
    x, y = ex(side), EYE_Y + dy
    doc.add(brush(qbez((x - 44 * EYE_S, y - 4), (x, y + 18), (x + 44 * EYE_S, y - 4)), 9, 14, 9))


def eye_squeeze(doc, side):
    """> < : the chevron points to the centre line"""
    x = ex(side)
    tip = (x - side * 28 * EYE_S, EYE_Y)
    doc.add(brush([(x + side * 30 * EYE_S, EYE_Y - 26 * EYE_S), tip, (x + side * 30 * EYE_S, EYE_Y + 26 * EYE_S)], 9, 15, 9))


def eye_slit(doc, side, tilt=0, dy=0, w=None):
    x, y = ex(side), EYE_Y + dy
    w = SLIT_W if w is None else w
    doc.add(brush([(x + side * w / 2, y - tilt / 2), (x - side * w / 2, y + tilt / 2)], 12, SLIT_T, 12))


def eye_cry(doc, side):
    """squeezed shut, sad: an arc bowing up, ends down"""
    x, y = ex(side), EYE_Y + 6
    doc.add(brush(qbez((x - 42 * EYE_S, y + 12), (x - side * 8, y - 24), (x + 42 * EYE_S, y + 12)), 9, 15, 9))



def brow(doc, side, dy=0, inner=0, arch=6, length=None, dx=0):
    """dy: raise (negative = up). inner: inner end lower by px (V when > 0, worried when < 0).
    arch: middle raised by px."""
    x = ex(side) + dx
    y = BROW_Y + dy
    length = BROW_L if length is None else length
    xi, xo = x - side * length / 2, x + side * length / 2
    yi, yo = y + inner / 2, y - inner / 2
    mid = ((xi + xo) / 2, (yi + yo) / 2 - 2 * arch)
    doc.add(brush(qbez((xi, yi), mid, (xo, yo)), BROW_END + 2, BROW_MID, BROW_END - 1, 0.42))



def mouth(fn):
    def run(doc, *a, **k):
        n = len(doc.body)
        fn(doc, *a, **k)
        if MOUTH_S != 1:
            inner = ''.join(doc.body[n:]); del doc.body[n:]
            doc.add(f'<g transform="translate({f(C)} {f(MOUTH_Y)}) scale({f(MOUTH_S)}) translate({f(-C)} {f(-MOUTH_Y)})">{inner}</g>')
    return run


@mouth
def m_dash(doc, w=58, t=20, dx=0, dy=0, tilt=0):
    x, y = C + dx, MOUTH_Y + dy
    doc.add(brush([(x - w / 2, y + tilt / 2), (x + w / 2, y - tilt / 2)], 6, t, 6))


@mouth
def m_smirk(doc, side=RIGHT, dx=10, dy=0, w=62):
    """a crescent rising to one side (the reference's most common talking-head mouth)"""
    x, y = C + dx, MOUTH_Y + dy
    a, b = (x - side * w / 2, y + 2), (x + side * w / 2, y - 14)
    doc.add(brush(qbez(a, (x - side * 4, y + 16), b), 6, 17, 5, 0.45))


@mouth
def m_smile(doc, w=80, h=30, dx=0, dy=0, t=15):
    x, y = C + dx, MOUTH_Y + dy
    doc.add(brush(qbez((x - w / 2, y - h / 2), (x, y + h * 1.5), (x + w / 2, y - h / 2)), 7, t, 7))


@mouth
def m_frown(doc, w=70, h=22, dx=0, dy=6, t=14):
    x, y = C + dx, MOUTH_Y + dy
    doc.add(brush(qbez((x - w / 2, y + h / 2), (x, y - h * 1.5), (x + w / 2, y + h / 2)), 7, t, 7))


@mouth
def m_wavy(doc, w=104, dx=0, dy=0, amp=9):
    x, y = C + dx, MOUTH_Y + dy
    k = w / 2
    pts = spline([(x - k, y + amp * 0.2), (x - k * 0.62, y + amp), (x - k * 0.25, y + amp * 0.1), (x, y - amp * 0.9),
                  (x + k * 0.25, y + amp * 0.1), (x + k * 0.62, y + amp), (x + k, y + amp * 0.2)], 8)
    doc.add(brush(pts, 6, 14, 6))


@mouth
def m_o(doc, rx=17, ry=21, dx=0, dy=0):
    doc.add(ell(C + dx, MOUTH_Y + dy, rx, ry))


MOUTH_IN = '#5c1d2a'


def _lips(doc, top, bot, wt=(4, 9, 4), wb=(5, 17, 5), corner=0):
    """top: left corner -> right corner along the top lip; bot: right corner -> left corner along the bottom lip.
    Two strokes; the bottom one runs a little past each corner. corner > 0 adds a tick at each corner (cheeks)."""
    doc.add(brush(top, *wt, 0.5))
    ext = lambda a, b, k: (b[0] + (b[0] - a[0]) * k, b[1] + (b[1] - a[1]) * k)
    bb = [ext(bot[1], bot[0], 0.35)] + list(bot) + [ext(bot[-2], bot[-1], 0.35)]
    doc.add(brush(bb, *wb, 0.55))
    if corner:
        for p, s in ((top[0], LEFT), (top[-1], RIGHT)):
            doc.add(brush(qbez((p[0] + s * 2, p[1] + 2), (p[0] + s * 10, p[1] - corner * 0.4), (p[0] + s * 8, p[1] - corner), 8), 6, 7, 2, 0.3))


def _inside(doc, top, bot, fill=MOUTH_IN):
    d = poly(list(top) + list(bot))
    doc.add(f'<path d="{d}" fill="{fill}"/>')
    return doc.clip(d)


def _teeth_stroke(doc, cid, curve, dy, w=22):
    """the teeth: one white tapered stroke just inside a lip, following it"""
    pts = [(x, y + dy) for x, y in curve]
    doc.add(f'<g clip-path="url(#{cid})">{brush(pts, 5, w, 5, 0.5, WHITE)}</g>')


def _tongue(doc, cid, x, y, w, h):
    """a drawn hump (two arches meeting in a dip) with a light tint below it"""
    c = spline([(x - w / 2, y + h * 0.9), (x - w * 0.28, y), (x, y + h * 0.28), (x + w * 0.28, y), (x + w / 2, y + h * 0.9)], 8)
    tint = poly(c + [(x + w / 2, y + 3 * h), (x - w / 2, y + 3 * h)])
    doc.add(f'<g clip-path="url(#{cid})"><path d="{tint}" fill="{TONGUE}" opacity="0.55"/>{brush(c, 2, 6, 2, 0.5)}</g>')


def _mouth_curves(x, y, w, h, top_arch, bottom='round', n=24):
    l, r = (x - w / 2, y - h * 0.3), (x + w / 2, y - h * 0.3)
    top = qbez(l, (x, y - h * 0.3 - 2 * top_arch), r, n)
    if bottom == 'round':
        bot = spline([r, (x + w * 0.4, y + h * 0.42), (x, y + h * 0.72), (x - w * 0.4, y + h * 0.42), l], 8)
    else:
        bot = qbez(r, (x, y + 2 * h - h * 0.3), l, n)
    return top, bot


@mouth
def m_talk(doc, w=150, t=40, dx=-8, dy=0):
    """deadpan talk: a flat open slot drawn as two lips, dark inside, no teeth"""
    x, y = C + dx, MOUTH_Y + dy
    top = qbez((x - w / 2, y - 2), (x, y - t * 0.55), (x + w / 2, y - 2), 24)
    bot = qbez((x + w / 2, y - 2), (x, y + t * 0.75), (x - w / 2, y - 2), 24)
    _inside(doc, top, bot); _lips(doc, top, bot, (3, 8, 3), (4, 15, 4))


@mouth
def m_grin(doc, w=178, h=69, dx=0, dy=-6, teeth=1, lift=22, tongue=True):
    """toothy grin: a crescent; one teeth stroke under the top lip, a tongue curve at the bottom, cheek ticks"""
    x, y = C + dx, MOUTH_Y + dy
    l, r = (x - w / 2, y - lift), (x + w / 2, y - lift)
    top = qbez(l, (x, y + 6), r, 28)
    bot = qbez(r, (x, y + 2 * h - lift), l, 28)
    cid = _inside(doc, top, bot)
    if teeth: _teeth_stroke(doc, cid, top[2:-2], 10, 22)
    if tongue: _tongue(doc, cid, x + 6, y + h * 0.55, w * 0.42, h * 0.25)
    _lips(doc, top, bot, (4, 9, 4), (5, 17, 5), corner=16)


@mouth
def m_open(doc, w=140, h=96, dx=0, dy=8, top_arch=-6, tongue=True, teeth=1, bottom_teeth=0):
    """open mouth (laugh, yell, cry, talk 'ah'): two lip strokes round a dark inside, one top teeth stroke, an optional
    bottom teeth stroke, a tongue curve"""
    x, y = C + dx, MOUTH_Y + dy
    top, bot = _mouth_curves(x, y, w, h, top_arch)
    cid = _inside(doc, top, bot)
    if tongue: _tongue(doc, cid, x + 6, y + h * 0.42, w * 0.55, h * 0.16)
    if teeth: _teeth_stroke(doc, cid, top[2:-2], 10, 24)
    if bottom_teeth: _teeth_stroke(doc, cid, [(px, py) for px, py in reversed(bot[3:-3])], -9, 16)
    _lips(doc, top, bot, (4, 9, 4), (5, 18, 5))


@mouth
def m_box(doc, w=104, h=70, dx=0, dy=0, cols=4, rows=2, tilt=0):
    """clenched teeth (scared, strain, 'ch'): a wide drawn mouth, white inside, one wavy seam stroke and one short
    gap stroke, two lip strokes (no box, no grid)"""
    x, y = C + dx, MOUTH_Y + dy
    a = math.radians(tilt)
    rot = lambda p: (x + (p[0] - x) * math.cos(a) - (p[1] - y) * math.sin(a), y + (p[0] - x) * math.sin(a) + (p[1] - y) * math.cos(a))
    l, r = (x - w / 2, y), (x + w / 2, y)
    top = [rot(p) for p in spline([l, (x - w * 0.3, y - h * 0.5), (x + w * 0.05, y - h * 0.46), (x + w * 0.34, y - h * 0.5), r], 8)]
    bot = [rot(p) for p in spline([r, (x + w * 0.3, y + h * 0.5), (x - w * 0.05, y + h * 0.46), (x - w * 0.32, y + h * 0.48), l], 8)]
    cid = _inside(doc, top, bot, WHITE)
    seam = [rot(p) for p in spline([(x - w * 0.5, y + 2), (x - w * 0.2, y - 3), (x + w * 0.12, y + 3), (x + w * 0.5, y - 1)], 8)]
    doc.add(f'<g clip-path="url(#{cid})">{brush(seam, 2, 6, 2)}{brush([rot((x + w * 0.08, y - h * 0.45)), rot((x + w * 0.1, y + h * 0.45))], 2, 4.5, 2)}</g>')
    _lips(doc, top, bot, (5, 11, 5), (6, 15, 6))


@mouth
def m_tongue(doc, dx=10, dy=-4):
    """small open mouth with the tongue hanging out (drawn: an outline stroke and a centre crease)"""
    x, y = C + dx, MOUTH_Y + dy
    tg = spline([(x - 24, y + 2), (x - 23, y + 40), (x - 10, y + 70), (x + 10, y + 70), (x + 24, y + 42), (x + 26, y + 2)], 8)
    doc.add(f'<path d="{poly(tg)}" fill="{TONGUE}" opacity="0.6"/>')
    doc.add(brush(qbez((x - 34, y - 6), (x, y - 16), (x + 34, y - 6), 16), 4, 9, 4))
    doc.add(brush(tg, 4, 9, 4))
    doc.add(brush([(x + 1, y + 14), (x + 1, y + 50)], 2, 5, 2))




def sweat(doc, x=410, y=150, s=1.0):
    d = (f'M{f(x)},{f(y - 34 * s)} C{f(x + 8 * s)},{f(y - 14 * s)} {f(x + 20 * s)},{f(y - 2 * s)} {f(x + 20 * s)},{f(y + 12 * s)} '
         f'A{f(20 * s)},{f(20 * s)} 0 0 1 {f(x - 20 * s)},{f(y + 12 * s)} C{f(x - 20 * s)},{f(y - 2 * s)} {f(x - 8 * s)},{f(y - 14 * s)} {f(x)},{f(y - 34 * s)} Z')
    doc.add(f'<path d="{d}" fill="{WATER}" stroke="{INK}" stroke-width="7" stroke-linejoin="round"/>')
    doc.add(ell(x - 7 * s, y + 10 * s, 4 * s, 6 * s, WHITE))


def blush(doc, dy=0):
    for s in SIDES:
        doc.add(ell(C + s * BLUSH_X, BLUSH_Y + dy, 30, 15, BLUSH))


def tears(doc):
    for s in SIDES:
        x = ex(s) + s * 8
        d = f'M{f(x - 13)},{f(EYE_Y + 22)} L{f(x - 15)},{f(EYE_Y + 120)} Q{f(x)},{f(EYE_Y + 140)} {f(x + 15)},{f(EYE_Y + 120)} L{f(x + 13)},{f(EYE_Y + 22)} Z'
        doc.add(f'<path d="{d}" fill="{WATER}" stroke="{INK}" stroke-width="7" stroke-linejoin="round"/>')


def vein(doc, x=388, y=128):
    for a in range(4):
        ang = math.radians(45 + 90 * a)
        cx, cy = x + 16 * math.cos(ang), y + 16 * math.sin(ang)
        p0 = (cx + 12 * math.cos(ang + 1.9), cy + 12 * math.sin(ang + 1.9))
        p1 = (cx + 12 * math.cos(ang - 1.9), cy + 12 * math.sin(ang - 1.9))
        doc.add(brush(qbez(p0, (x, y), p1, 12), 5, 9, 5, color='#c83a3a'))



def E(fn):
    def run(blink=False):
        d = Doc(); fn(d, blink); return d.svg()
    return run


def _eyes(d, blink, fn, *a, **k):
    for s in SIDES:
        if blink: eye_shut(d, s)
        else: fn(d, s, *a, **k)


@E
def deadpan(d, b):
    _eyes(d, b, eye_lidded, drop=4)
    brow(d, LEFT, dy=6, inner=2, arch=3); brow(d, RIGHT, dy=2, inner=0, arch=4)
    m_dash(d, w=50, t=18, dx=-4)


@E
def neutral(d, b):
    _eyes(d, b, eye_plain)
    brow(d, LEFT, arch=6); brow(d, RIGHT, dy=-4, arch=6)
    m_dash(d, w=46, t=16, dx=2)


@E
def smile(d, b):
    _eyes(d, b, eye_arc)
    brow(d, LEFT, dy=-6, inner=-4, arch=8); brow(d, RIGHT, dy=-8, inner=-4, arch=8)
    m_smile(d, w=78, h=28, dy=4)
    blush(d)


@E
def grin(d, b):
    _eyes(d, b, eye_plain, gy=-2)
    brow(d, LEFT, dy=-10, arch=8); brow(d, RIGHT, dy=-12, arch=8)
    m_grin(d)


@E
def laugh(d, b):
    for s in SIDES: eye_arc(d, s, dy=2)
    brow(d, LEFT, dy=-16, inner=-6, arch=10); brow(d, RIGHT, dy=-18, inner=-6, arch=10)
    m_open(d, w=150, h=100, top_arch=-8, teeth=5)
    blush(d, dy=-4)


@E
def smug(d, b):
    if b: _eyes(d, b, eye_lidded)
    else:
        eye_lidded(d, LEFT, drop=8, gx=6); eye_lidded(d, RIGHT, drop=4, gx=6)
    brow(d, LEFT, dy=10, inner=4, arch=2); brow(d, RIGHT, dy=-14, inner=10, arch=9)
    m_smirk(d, side=RIGHT, dx=18)


@E
def surprised(d, b):
    _eyes(d, b, eye_ring)
    brow(d, LEFT, dy=-30, arch=10); brow(d, RIGHT, dy=-34, arch=10)
    m_o(d, 16, 20, dy=6)


@E
def shocked(d, b):
    _eyes(d, b, eye_ring, pup=9)
    brow(d, LEFT, dy=-40, inner=-6, arch=12); brow(d, RIGHT, dy=-42, inner=-6, arch=12)
    m_o(d, 30, 44, dy=18)


@E
def scared(d, b):
    if b: _eyes(d, b, eye_ring)
    else:
        eye_ring(d, LEFT, gx=-14, pup=13); eye_ring(d, RIGHT, gx=-14, pup=13)
    brow(d, LEFT, dy=-26, inner=-18, arch=4); brow(d, RIGHT, dy=-28, inner=-18, arch=4)
    m_box(d, w=100, h=62, dy=14)
    sweat(d)


@E
def worried(d, b):
    _eyes(d, b, eye_plain, gy=4, s=0.85)
    brow(d, LEFT, dy=-12, inner=-18, arch=2); brow(d, RIGHT, dy=-14, inner=-20, arch=2)
    m_wavy(d, w=96, dy=6)
    sweat(d, s=0.9)


@E
def sad(d, b):
    _eyes(d, b, eye_lidded, drop=10, tilt=-14, gy=4)
    brow(d, LEFT, dy=-4, inner=-20, arch=0); brow(d, RIGHT, dy=-6, inner=-20, arch=0)
    m_frown(d, w=62, h=18, dy=8)


@E
def crying(d, b):
    for s in SIDES: eye_cry(d, s)
    brow(d, LEFT, dy=-10, inner=-24, arch=0); brow(d, RIGHT, dy=-12, inner=-24, arch=0)
    m_open(d, w=118, h=84, top_arch=10, teeth=0, dy=14)
    tears(d)


@E
def angry(d, b):
    _eyes(d, b, eye_lidded, drop=8, tilt=16)
    brow(d, LEFT, dy=18, inner=26, arch=-2); brow(d, RIGHT, dy=16, inner=26, arch=-2)
    m_frown(d, w=58, h=14, dy=10, t=15)


@E
def yelling(d, b):
    for s in SIDES: eye_squeeze(d, s)
    brow(d, LEFT, dy=10, inner=30, arch=-2); brow(d, RIGHT, dy=8, inner=30, arch=-2)
    m_open(d, w=150, h=110, top_arch=12, teeth=4, bottom_teeth=3, dy=14)
    vein(d)


@E
def suspicious(d, b):
    if b: _eyes(d, b, eye_lidded)
    else:
        eye_lidded(d, LEFT, drop=16, tilt=4, gx=14, low=10); eye_lidded(d, RIGHT, drop=12, tilt=2, gx=14, low=10)
    brow(d, LEFT, dy=16, inner=12, arch=0); brow(d, RIGHT, dy=-6, inner=-4, arch=6)
    m_dash(d, w=40, t=15, dx=26, tilt=6)


@E
def bored(d, b):
    _eyes(d, b, eye_slit, dy=4)
    brow(d, LEFT, dy=22, inner=0, arch=1); brow(d, RIGHT, dy=20, inner=2, arch=1)
    m_dash(d, w=44, t=15, dx=-6, dy=4)


@E
def embarrassed(d, b):
    _eyes(d, b, eye_plain, gx=-10, gy=8, s=0.85)
    brow(d, LEFT, dy=-10, inner=-16, arch=3); brow(d, RIGHT, dy=-10, inner=-14, arch=3)
    m_wavy(d, w=70, dx=-6, dy=4, amp=6)
    blush(d); sweat(d, x=404, y=156, s=0.8)


@E
def determined(d, b):
    _eyes(d, b, eye_lidded, drop=2, tilt=8)
    brow(d, LEFT, dy=12, inner=18, arch=0); brow(d, RIGHT, dy=10, inner=18, arch=0)
    m_frown(d, w=64, h=8, dy=6, t=14)


@E
def manic(d, b):
    _eyes(d, b, eye_ring)
    brow(d, LEFT, dy=-24, arch=6); brow(d, RIGHT, dy=-26, arch=6)
    m_grin(d, w=168, h=60, lift=18)


@E
def deadtalk(d, b):
    _eyes(d, b, eye_lidded, drop=4)
    brow(d, LEFT, dy=4, inner=2, arch=3); brow(d, RIGHT, dy=-4, inner=6, arch=4)
    m_talk(d)


@E
def goofy(d, b):
    if b: _eyes(d, b, eye_ring)
    else:
        eye_ring(d, LEFT, gx=16, gy=-10); eye_ring(d, RIGHT, gx=-14, gy=8)
    brow(d, LEFT, dy=-12, inner=-6, arch=6); brow(d, RIGHT, dy=-20, inner=4, arch=6)
    m_tongue(d)


@E
def strain(d, b):
    for s in SIDES: eye_squeeze(d, s)
    brow(d, LEFT, dy=12, inner=24, arch=0); brow(d, RIGHT, dy=10, inner=24, arch=0)
    m_box(d, w=104, h=66, dy=6)



def _mean(d, b):
    _eyes(d, b, eye_lidded, drop=8, tilt=16)
    brow(d, LEFT, dy=16, inner=28, arch=-2); brow(d, RIGHT, dy=14, inner=28, arch=-2)


@E
def talk_a(d, b):
    _mean(d, b)
    m_open(d, w=132, h=118, top_arch=10, teeth=1, dy=16, dx=-6)


@E
def talk_i(d, b):
    _mean(d, b)
    m_open(d, w=150, h=64, top_arch=4, teeth=1, bottom_teeth=1, tongue=False, dy=6, dx=-4)


@mouth
def m_bilabial(doc):
    x, y = C - 6, MOUTH_Y + 4
    doc.add(brush(qbez((x - 52, y + 2), (x, y - 8), (x + 52, y + 2), 20), 5, 18, 5))
    doc.add(brush(qbez((x - 26, y + 16), (x, y + 24), (x + 26, y + 16), 12), 3, 7, 3))


@E
def talk_b(d, b):
    _mean(d, b)
    m_bilabial(d)


@E
def talk_ch(d, b):
    _mean(d, b)
    m_box(d, w=124, h=56, dy=10, dx=-4, tilt=-3)


@E
def fire(d, b):
    for s in SIDES: eye_squeeze(d, s)
    brow(d, LEFT, dy=12, inner=30, arch=-2); brow(d, RIGHT, dy=10, inner=30, arch=-2)
    m_open(d, w=156, h=104, top_arch=14, teeth=1, bottom_teeth=1, dy=14, tongue=False)
    vein(d)


@E
def fire2(d, b):
    _eyes(d, b, eye_ring, pup=11)
    brow(d, LEFT, dy=6, inner=26, arch=0); brow(d, RIGHT, dy=4, inner=26, arch=0)
    m_grin(d, w=176, h=64, lift=20)


@E
def hmm(d, b):
    _eyes(d, b, eye_plain, gy=14, s=0.8)
    brow(d, LEFT, dy=-6, inner=-10, arch=3); brow(d, RIGHT, dy=-10, inner=-12, arch=3)
    m_o(d, 12, 13, dx=8, dy=8)


EXPRESSIONS = [
    ('R01', 'deadpan', 'Deadpan', deadpan),
    ('R02', 'neutral', 'Neutral', neutral),
    ('R03', 'smile', 'Smile', smile),
    ('R04', 'grin', 'Grin', grin),
    ('R05', 'laugh', 'Laugh', laugh),
    ('R06', 'smug', 'Smug', smug),
    ('R07', 'surprised', 'Surprised', surprised),
    ('R08', 'shocked', 'Shocked', shocked),
    ('R09', 'scared', 'Scared', scared),
    ('R10', 'worried', 'Worried', worried),
    ('R11', 'sad', 'Sad', sad),
    ('R12', 'crying', 'Crying', crying),
    ('R13', 'angry', 'Angry', angry),
    ('R14', 'yelling', 'Yelling', yelling),
    ('R15', 'suspicious', 'Suspicious', suspicious),
    ('R16', 'bored', 'Bored', bored),
    ('R17', 'embarrassed', 'Embarrassed', embarrassed),
    ('R18', 'determined', 'Determined', determined),
    ('R19', 'manic', 'Manic grin', manic),
    ('R20', 'deadtalk', 'Deadpan talk', deadtalk),
    ('R21', 'goofy', 'Goofy (tongue)', goofy),
    ('R22', 'strain', 'Strain', strain),
    ('T01', 'talk_a', 'Talk A (Di-)', talk_a),
    ('T02', 'talk_i', 'Talk I (-ie, -i-)', talk_i),
    ('T03', 'talk_b', 'Talk B (b-)', talk_b),
    ('T04', 'talk_ch', 'Talk CH (-tch)', talk_ch),
    ('F01', 'fire', 'Fire (yell)', fire),
    ('F02', 'fire2', 'Fire (manic)', fire2),
    ('F03', 'hmm', 'Empty click', hmm),
]
