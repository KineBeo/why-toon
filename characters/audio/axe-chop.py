import json, os, re, sys
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__))
CHAR = os.path.dirname(HERE)
LIB = HERE
while not os.path.isdir(os.path.join(LIB, 'core', 'audio')): LIB = os.path.dirname(LIB)
sys.path.insert(0, os.path.join(LIB, 'core', 'audio'))
OUT = os.environ.get('GATE_OUT') or (lambda c: os.path.join(LIB, os.environ.get(c['env']) or c['outDir']['value']))(json.load(open(os.path.join(CHAR, 'tools', 'paths.json'))))
from sfx import SR, t_, noise, bp, lp, hp, norm, env_exp, whoosh, thump, crash, rumble, add, limit, compress

SHOT = json.load(open(os.path.join(CHAR, 'shots', 'axe-chop.json')))
DUR = SHOT['clip']['duration']
M = json.load(open(os.path.join(CHAR, 'voice', 'axe-chop.json')))['marks']
A = json.load(open(os.path.join(CHAR, 'acting', 'axe-chop.json')))
TREE = json.load(open(os.path.join(CHAR, SHOT['worldProps'][0]['prop'])))
FELL = SHOT['worldProps'][0]['fell']
def T(v):
    if isinstance(v, (int, float)): return float(v)
    m = re.match(r'^([A-Za-z]+)([+-][\d.]+)?$', v); return M[m.group(1)] + (float(m.group(2)) if m.group(2) else 0)
EVS = [(e['type'], T(e['t'])) for e in A['events']]
EV = lambda k: [t for ty, t in EVS if ty == k]

def landings():
    F = TREE['fall']; g, contact, rest, dt = 9.81 / F['comM'], F['landRad'], F['restRad'], FELL['stepS']
    a, w, n, out = 0.0, FELL['startSpeed'], 1, []
    while n * dt < FELL['untilS'] and len(out) <= FELL['bounces']:
        w += g * np.sin(a) * dt
        if a >= contact: w -= FELL['crushDrag'] * w * dt
        a += w * dt
        if a >= rest: a = rest; out.append(T(FELL['fallAt']) + n * dt); w = -FELL['restitution'] * w
        n += 1
    return out

N = int(DUR * SR); r = np.random.default_rng(23)
fx, amb = np.zeros((N, 2)), np.zeros((N, 2))

def chop(v=1.0):
    d = .45; x = t_(d)
    knock = np.sin(2 * np.pi * 210 * x * (1 - .25 * x)) * env_exp(d, .045) + np.sin(2 * np.pi * 520 * x) * env_exp(d, .018) * .5
    crack = bp(noise(d), 1400, 6000) * env_exp(d, .008) * 1.4
    body = np.zeros(len(x)); th = thump(.7, 85); body[:len(th)] = th[:len(x)]
    return norm(knock + crack + body * .6) * v
def chips(v=1.0):
    d = .5; out = np.zeros(int(d * SR))
    for k in range(9):
        s = int((.04 + r.random() * .38) * SR); c = bp(noise(.03), 2500 + r.random() * 2500, 9000) * env_exp(.03, .006); out[s:s + len(c)] += c[:len(out) - s] * (.3 + .5 * r.random())
    return norm(out) * v
def groan(d):
    x = t_(d); f0 = 55 * (1 + .25 * x / d) * (1 + .04 * np.sin(2 * np.pi * 5.5 * x))
    saw = 2 * ((np.cumsum(f0) / SR) % 1) - 1
    flutter = .55 + .45 * np.abs(np.sin(2 * np.pi * (11 + 9 * x / d) * x)) ** 2
    return norm(bp(saw, 250, 2200) * flutter * np.minimum(1, x / .02) * np.minimum(1, (d - x) / .15))
def creak(d=.7):
    x = t_(d); out = np.zeros(len(x)); t, k = 0.0, 0
    while t < d - .02:
        s = int(t * SR); p = np.exp(-np.arange(int(.012 * SR)) / (.002 * SR)) * (1.0 if k == 0 else .45 + .35 * r.random()); out[s:s + len(p)] += p[:len(out) - s]
        t += .028 - .016 * (t / d) + .004 * r.random(); k += 1
    body = bp(out, 380, 2600) + .4 * bp(out, 900, 4000)
    return norm(body * np.minimum(1, (d - x) / .1))
def snap():
    d = .25; return norm(bp(noise(d), 800, 7000) * env_exp(d, .012) + np.sin(2 * np.pi * 160 * t_(d)) * env_exp(d, .05) * .6)
def rustle(d, v=1.0):
    x = t_(d); return norm(bp(noise(d), 1800, 7500) * (.4 + .6 * np.abs(np.sin(2 * np.pi * 6 * x))) * np.sin(np.pi * x / d) ** 1.5) * v
def birds(d):
    out = np.zeros(int(d * SR)); t = .3
    while t < d - .4:
        n = int(2 + r.random() * 3); f = 2600 + r.random() * 1400
        for k in range(n):
            x = t_(.07); c = np.sin(2 * np.pi * f * (1 + .25 * x / .07) * x) * np.sin(np.pi * x / .07) ** 2; s = int((t + k * .11) * SR); out[s:s + len(c)] += c[:max(0, len(out) - s)]
        t += 1.2 + r.random() * 1.8
    return out

for i, t in enumerate(EV('swing')): add(fx, whoosh(.3), t - .05, .16, .35)
for i, t in enumerate(EV('impact')):
    add(fx, chop(1.0 - .05 * i), t, .62, -.1); add(fx, chips(), t + .01, .12, -.25)
    add(fx, rustle(.6), t + .06, .08, .3)
c = EV('creak')[0]; f = EV('fall')[0]; hit = EV('land')[0]; L = landings()
add(fx, creak(f - c + .1), c, .5, 0); add(fx, snap(), f, .5, 0); add(fx, groan(hit - f + .3), f + .02, .3, .1)
add(fx, rustle(hit - f, .7), f + .2, .1, .3)
add(fx, crash(1.0), hit, .55, .35); add(fx, rumble(1.2), hit, .5, .35); add(fx, rustle(1.5), hit + .05, .16, .4)
add(fx, thump(1.0, 55), L[0], .45, .35)
for b in L[1:]: add(fx, thump(.5, 65), b, .3, .35); add(fx, rustle(.9, .6), b, .12, .35)
air = lp(noise(DUR), 500) * .12 + bp(noise(DUR), 3000, 8000) * .02
amb[:, 0] = air + birds(DUR) * .05; amb[:, 1] = np.roll(air, 300) + np.roll(birds(DUR), 9000) * .04

fx = np.stack([compress(fx[:, 0], .04, 12.0), compress(fx[:, 1], .04, 12.0)], 1)
mix = fx + amb * 1.4
mix = np.stack([limit(mix[:, 0], .945), limit(mix[:, 1], .945)], 1)
os.makedirs(OUT, exist_ok=True)
sf.write(os.path.join(OUT, 'mix.wav'), mix.astype(np.float32), SR)
print(f'mix.wav {DUR}s; impacts {EV("impact")}, creak {c}, fall {f}, crown hits {hit}, trunk rests {L}')
