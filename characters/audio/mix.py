import json, os, re, sys
import numpy as np, soundfile as sf
from scipy.signal import resample_poly, fftconvolve
HERE = os.path.dirname(os.path.abspath(__file__))
CHAR = os.path.dirname(HERE)
LIB = HERE
while not os.path.isdir(os.path.join(LIB, 'core', 'audio')): LIB = os.path.dirname(LIB)
sys.path.insert(0, os.path.join(LIB, 'core', 'audio'))
OUT = os.environ.get('GATE_OUT') or (lambda c: os.path.join(LIB, os.environ.get(c['env']) or c['outDir']['value']))(json.load(open(os.path.join(CHAR, 'tools', 'paths.json'))))
from sfx import SR, t_, noise, bp, lp, hp, norm, env_exp, whoosh, click, clack, thump, ding, add, limit, compress

DUR = 10.0
W = json.load(open(os.path.join(CHAR, 'voice', 'words.json'))); M = W['marks']
A = json.load(open(os.path.join(CHAR, 'acting', 'die-bitch.json')))
def T(v):
    if isinstance(v, (int, float)): return float(v)
    m = re.match(r'^([A-Za-z]+)([+-][\d.]+)?$', v); return M[m.group(1)] + (float(m.group(2)) if m.group(2) else 0)
EV = [dict(e, t=T(e['t'])) for e in A['events']]
ev = lambda k: [e for e in EV if e['type'] == k]
burst = ev('burst')[0]; SHOTS = [burst['t'] + i / burst['rate'] for i in range(burst['rounds'])]
N = int(DUR * SR); tt = t_(DUR); r = np.random.default_rng(11)
voice, fx, amb = (np.zeros((N, 2)) for _ in range(3))
rms = lambda x: np.sqrt(np.mean(x ** 2) + 1e-12)
def wav(p):
    a, sr = sf.read(p); a = a if a.ndim == 1 else a.mean(1)
    return resample_poly(a, SR, sr) if sr != SR else a

v = wav(os.path.join(CHAR, 'voice', W['take'] + '.wav'))
v = np.tanh(v / np.abs(v).max() * 2.2) / np.tanh(2.2); v = compress(v, .3, 3.0) ; v = norm(hp(v, 90))
add(voice, v, W['offset'], 1.0, -0.05)

air = lp(noise(DUR), 900) * .25 + bp(noise(DUR), 3000, 9000) * .05
air *= .8 + .2 * np.sin(2 * np.pi * .17 * tt)
amb[:, 0] = air; amb[:, 1] = np.roll(air, 300)
def chirp(f0=3200, n=3, gap=.09):
    out = np.zeros(int((n * gap + .2) * SR))
    for k in range(n):
        d = .07; x = t_(d); f = f0 * (1 + .35 * np.sin(np.pi * x / d)) * (1 + .05 * k)
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * x / d) ** 2; i = int(k * gap * SR); out[i:i + len(s)] += s
    return out
for at, f0, pan in [(0.35, 3400, .6), (1.05, 2900, -.5), (2.4, 3600, .7), (3.5, 3100, -.6), (9.55, 3300, .5)]:
    add(amb, chirp(f0, 2 + int(r.random() * 3)), at, .05, pan)
def flutter(d=.9):
    x = t_(d); n = bp(noise(d), 300, 2500); return norm(n * (np.abs(np.sin(2 * np.pi * 9 * x)) ** 3) * np.exp(-x / .5))
add(fx, flutter(), SHOTS[0] + .08, .16, .5); add(fx, flutter(1.1), SHOTS[0] + .2, .12, -.6)

def rustle(d=.45):
    x = t_(d); n = bp(noise(d), 1500, 7000) * (.6 + .4 * np.abs(np.sin(2 * np.pi * 23 * x))); return norm(n * np.sin(np.pi * x / d) ** .6)
add(fx, rustle(), ev('rustle')[0]['t'], .3, -.8)
add(fx, rustle(.3), ev('rustle')[0]['t'] + .5, .14, -.85)

for at, d, g in [(1.64, .34, .11), (3.18, .3, .1), (M['Die'] - .2, .24, .07), (M['tch'] + .34, .34, .1), (8.32, .3, .09)]:
    add(fx, whoosh(d), at, g, 0)
add(fx, click(.7, 1), ev('pop')[0]['t'], .08, 0)

def cloth(d=.25):
    x = t_(d); return norm(bp(noise(d), 500, 4000) * np.sin(np.pi * x / d))
add(fx, cloth(.3), 2.96, .14, 0); add(fx, cloth(.22), ev('raise')[0]['t'] - .1, .16, -.1)
add(fx, clack(.7), ev('raise')[0]['t'] + .02, .22, -.15)
def metal(f=1.0, d=.12):
    x = t_(d); return norm(hp(noise(d), 1500) * env_exp(d, .006) + sum(a * np.sin(2 * np.pi * q * f * x) * env_exp(d, tau) for q, a, tau in [(1850, .7, .03), (3100, .5, .02), (5200, .3, .012), (620, .4, .02)]))
add(fx, metal(1.0), ev('rack')[0]['t'], .38, -.1); add(fx, metal(1.25, .16), ev('rackRelease')[0]['t'], .46, -.1)

def shot(k):
    d = .55; x = t_(d); g = np.random.default_rng(100 + k)
    crack = hp(g.standard_normal(len(x)), 2500) * np.exp(-x / .004)
    body = bp(g.standard_normal(len(x)), 180, 2400) * np.exp(-x / .045) * 1.3
    low = np.sin(2 * np.pi * (70 + 8 * g.random()) * x * (1 - .5 * x)) * np.exp(-x / .07) * 1.1
    tail = lp(g.standard_normal(len(x)), 600) * np.exp(-x / .18) * .35
    act = np.zeros(len(x)); m = metal(1.4 + .1 * g.random(), .05); i = int(.03 * SR); act[i:i + len(m)] += m * .25
    return np.tanh(norm(crack * .9 + body + low + tail + act) * 1.6)
gun = np.zeros((N, 2))
for k, ts in enumerate(SHOTS): add(gun, shot(k), ts, .9 * (.92 + .08 * r.random()), -.35 + .05 * (r.random() - .5))
ir = np.exp(-t_(1.6) / .45) * r.standard_normal(int(1.6 * SR)) * .02; ir = lp(ir, 3500)
echo = np.stack([fftconvolve(gun[:, c], ir)[:N] for c in (0, 1)], 1)
fx += gun + np.roll(echo, int(.06 * SR), 0) * .9
def tink(f=1.0):
    d = .25; x = t_(d); return norm(sum(a * np.sin(2 * np.pi * q * f * x) * env_exp(d, tau) for q, a, tau in [(4200, 1, .05), (6900, .6, .03), (9800, .4, .02), (2700, .3, .04)]) + hp(noise(d), 5000) * env_exp(d, .003) * .5)
for k, ts in enumerate(SHOTS):
    hit = ts + .55 + .12 * r.random(); add(fx, tink(.9 + .25 * r.random()), hit, .07, .45 + .3 * r.random()); add(fx, tink(1.1 + .2 * r.random()), hit + .14 + .05 * r.random(), .035, .5)
add(fx, rustle(1.4), SHOTS[0] + .5, .07, -.7); add(fx, rustle(1.0), SHOTS[-1] + .3, .05, -.6)
for e in ev('click'): add(fx, click(1.3, 1) * .8 + np.pad(click(.8, 1), (int(.012 * SR), 0))[:len(click())] * .5, e['t'], .32, -.25)
ring = np.sin(2 * np.pi * 6100 * t_(2.4)) * np.minimum(1, t_(2.4) / .05) * np.exp(-t_(2.4) / .9)
add(fx, ring, SHOTS[-1] + .14, .012, 0)

sw = t_(DUR); swell = (np.sin(2 * np.pi * 55 * sw) * .6 + np.sin(2 * np.pi * 82.4 * sw) * .4) * np.clip((sw - 1.7) / 2.4, 0, 1) * (sw < SHOTS[0])
swell = lp(swell, 300) * .5; amb[:, 0] += swell; amb[:, 1] += swell

add(fx, norm(bp(noise(.06), 1200, 6000) * env_exp(.06, .01)), 9.32, .1, .05)

voice *= .9 / np.abs(voice).max()
mix = voice + fx * .95 + amb * .55
mix = np.stack([limit(mix[:, 0], .945), limit(mix[:, 1], .945)], 1)
os.makedirs(OUT, exist_ok=True)
sf.write(os.path.join(OUT, 'mix.wav'), mix.astype(np.float32), SR)
print(f'mix.wav {DUR}s; first round {SHOTS[0]:.3f}s, last {SHOTS[-1]:.3f}s; line at {W["offset"]}s; marks {M}')
