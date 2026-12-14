import json, os, re, sys
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__))
CHAR = os.path.dirname(HERE)
LIB = HERE
while not os.path.isdir(os.path.join(LIB, 'core', 'audio')): LIB = os.path.dirname(LIB)
sys.path.insert(0, os.path.join(LIB, 'core', 'audio'))
OUT = os.environ.get('GATE_OUT') or (lambda c: os.path.join(LIB, os.environ.get(c['env']) or c['outDir']['value']))(json.load(open(os.path.join(CHAR, 'tools', 'paths.json'))))
from sfx import SR, t_, noise, bp, lp, hp, norm, env_exp, whoosh, thump, add, limit

DUR = 10.0
M = json.load(open(os.path.join(CHAR, 'voice', 'drive-drift.json')))['marks']
A = json.load(open(os.path.join(CHAR, 'acting', 'drive-drift.json')))
def T(v):
    if isinstance(v, (int, float)): return float(v)
    m = re.match(r'^([A-Za-z]+)([+-][\d.]+)?$', v); return M[m.group(1)] + (float(m.group(2)) if m.group(2) else 0)
EV = {e['type']: T(e['t']) for e in A['events']}
N = int(DUR * SR); tt = t_(DUR); r = np.random.default_rng(21)
fx, amb, eng = (np.zeros((N, 2)) for _ in range(3))

def rpm_at(x):
    k = [(0, 1000), (EV['rev'] - .02, 1000), (EV['rev'] + .14, 5600), (EV['rev'] + .75, 1100), (EV['launch'] - .05, 1600), (EV['launch'] + .15, 4300),
         (EV['launch'] + 1.0, 7600), (EV['launch'] + 1.12, 5200), (EV['flick'] - .1, 7400), (EV['flick'] + .3, 8200), (EV['catch'] - .2, 7700),
         (EV['catch'] + .2, 6300), (M['cruise'], 6900), (DUR, 7300)]
    return np.interp(x, [a for a, _ in k], [b for _, b in k])
def engine():
    rpm = rpm_at(tt); f0 = rpm / 60 * 6
    ph = 2 * np.pi * np.cumsum(f0) / SR
    tone = sum(a * np.sin(h * ph + .3 * h) for h, a in [(.5, .5), (1, 1), (1.5, .35), (2, .45), (3, .22), (4, .12)])
    grit = bp(noise(DUR), 200, 2500) * (.25 + .4 * (rpm > 3000))
    x = np.tanh((tone + grit * .6) * 1.4)
    load = np.clip((rpm - 1000) / 7000, 0, 1)
    return lp(x, 2600) * (.35 + .65 * load)
e = engine(); eng[:, 0] = e; eng[:, 1] = np.roll(e, 90)

def blip(d=.35):
    x = t_(d); return norm(lp(noise(d), 1800) * env_exp(d, .07) + np.sin(2 * np.pi * 95 * x) * env_exp(d, .09))
def chirp(d=.22, f=2300):
    x = t_(d); return norm(np.sin(2 * np.pi * f * x * (1 + .15 * x)) * env_exp(d, .07) + bp(noise(d), 1500, 5000) * env_exp(d, .04) * .7)
def screech(d):
    x = t_(d); wob = 1 + .03 * np.sin(2 * np.pi * 7 * x)
    tone = np.sin(2 * np.pi * np.cumsum(1050 * wob) / SR) * .7 + np.sin(2 * np.pi * np.cumsum(2150 * wob) / SR) * .35
    hiss = bp(noise(d), 900, 4500) * .8
    env = np.minimum(1, (d - x) / .35) * (.75 + .25 * np.sin(2 * np.pi * 3.1 * x) ** 2)
    return norm((tone + hiss) * env)
def thunk(v=1.0):
    return thump(v, 60)
def bite():
    d = .3; x = t_(d); return norm(np.sin(2 * np.pi * 1700 * x) * env_exp(d, .05) + bp(noise(d), 1200, 4000) * env_exp(d, .03))

add(fx, blip(), EV['rev'], .55, .1)
add(fx, chirp(), EV['launch'], .5, -.2); add(fx, thunk(), EV['launch'], .4, 0)
dur = EV['catch'] - EV['flick'] + .25
add(fx, screech(dur), EV['flick'], .55, -.3)
add(fx, bite(), EV['catch'], .5, -.2); add(fx, thunk(.8), EV['catch'], .35, 0)
add(fx, whoosh(.5), EV['flick'] - .55, .18, .4)
air = lp(noise(DUR), 700) * .2 + bp(noise(DUR), 2500, 8000) * .03
amb[:, 0] = air; amb[:, 1] = np.roll(air, 400)

mix = eng * .34 + fx + amb * .4
mix = np.stack([limit(mix[:, 0], .945), limit(mix[:, 1], .945)], 1)
os.makedirs(OUT, exist_ok=True)
sf.write(os.path.join(OUT, 'mix.wav'), mix.astype(np.float32), SR)
print(f'mix.wav {DUR}s; events {EV}')
