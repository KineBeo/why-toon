"""Optional sound plan for post/sound.py: timed hits, ambience beds and a generated score, read from the film's plan file
(topic key `sound_plan`). Every time and level comes from the plan; this module holds only generic recipes (no film words).

Plan keys (all optional):
  hit_overrides: [{t, class, at?, len?}]  replace the beat hit at time t: `class` recipe, placed with its onset at `at` (default t)
  hits:          [{t, class, gain_db?, len?, seed?}]  extra hits, onset on t
  beds:          [{t0, t1, kind, gain_db?, fade?}]    ambience beds (kinds in BEDS)
  score:         {bpm, sections: [{t0, t1, mood}], loop: true}   generated music (moods in MOODS)
"""
import numpy as np
import sfx as S  # core/audio/sfx.py
import pluck as PL  # core/audio/pluck.py

SR = S.SR
db = lambda x: 10 ** (x / 20)


def fit(x, n): return np.pad(x, (0, max(0, n - len(x))))[:n]


def env_ad(n, a=.005, r=.05):
    t = np.arange(n) / SR; d = n / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.clip((d - t) / max(r, 1e-4), 0, 1)


# ---------- hit recipes: onset (first strong sample) at sample ~0 ----------
def brake(d=.65, seed=0):
    """tyre squeal from the first sample for d s (pitch sliding down as the car slows), then a body clunk at d"""
    rng = np.random.default_rng(seed); t = S.t_(d)
    f0 = 2900 + 300 * rng.random(); f = f0 - 900 * (t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = np.sin(ph) * (1 + .3 * np.sin(2 * np.pi * 37 * t)) + .35 * np.sin(2 * ph)
    sq = (.55 * tone + .45 * S.bp(S.noise(d), 1800, 4200, 3)) * np.minimum(1, t / .012) * (1 - .55 * t / d)
    sq[-int(.04 * SR):] *= np.linspace(1, 0, int(.04 * SR))
    cl = .7 * S.norm(S.thump(1, 75)); ck = S.norm(S.clack(.6))[:len(cl)]; cl[:len(ck)] += .25 * ck
    out = np.zeros(len(sq) + len(cl)); out[:len(sq)] += sq; out[len(sq):len(sq) + len(cl)] += cl
    return S.norm(out)


def horn(d=.45, f1=415, f2=520, bright=2500):
    t = S.t_(d); x = np.sign(np.sin(2 * np.pi * f1 * t)) * .5 + np.sign(np.sin(2 * np.pi * f2 * t)) * .5
    return S.norm(S.lp(x, bright) * np.minimum(1, t / .01) * np.minimum(1, (d - t) / .05))


def jam_a(seed=0):  # two-tone horn over an engine rumble
    return S.norm(np.pad(horn(), (0, int(.8 * SR))) + .5 * fit(S.rumble(1.25), int(1.25 * SR)))


def jam_b(seed=1):  # two short low honks, then idling engines
    h = horn(.18, 330, 392, 1800); g = np.zeros(int(.3 * SR)); x = np.concatenate([h, g[:int(.08 * SR)], h])
    idle = fit(S.rumble(1.4), int(1.4 * SR)) * (1 + .35 * np.sin(2 * np.pi * 9 * S.t_(1.4)))
    return S.norm(np.pad(x, (0, len(idle) - len(x))) + .6 * idle)


def beep(seed=0):  # small car's single beep (the bubble gag)
    return horn(.22, 610, 760, 4000)


def flash(seed=0):  # bright crack of the blast flash
    t = S.t_(.25); x = S.hp(S.noise(.25), 2500) * np.exp(-t / .03) + .5 * np.sin(2 * np.pi * 1800 * t) * np.exp(-t / .02)
    return S.norm(x)


def boom(seed=0):  # deep blast: ignite + sub thump + long rumble tail
    ig = S.norm(S.ignite()); th = S.norm(S.thump(1, 45)); ru = S.norm(S.rumble(2.2)) * np.exp(-S.t_(2.2) / .9)
    n = max(len(ig), len(th), len(ru)); return S.norm(fit(ig, n) + .9 * fit(th, n) + .6 * fit(ru, n))


def debris(d=1.3, seed=0):  # patter of small chunks landing, thinning out
    rng = np.random.default_rng(seed); out = np.zeros(int(d * SR) + SR // 4)
    for k in range(34):
        u = rng.random() ** 1.7; st = int(u * d * SR); c = S.norm(S.clack(.7 + .9 * rng.random() if k % 3 else .5 + .3 * rng.random()))
        out[st:st + len(c)] += c[:len(out) - st] * (1 - .6 * u) * (.4 + .6 * rng.random())
    return S.norm(out)


def dust(d=1.4, seed=0):  # wide dust whoosh of the blast wave
    t = S.t_(d); x = (S.lp(S.brown(d), 1200) + .4 * S.bp(S.noise(d), 300, 2000)) * np.exp(-t / (d / 2.5))
    return S.norm(x * np.minimum(1, t / .015))


def whizz(seed=0):  # a car passing close: fast attack, falling pitch, tail
    d = .9; t = S.t_(d); rng = np.random.default_rng(seed)
    x = S.bp(S.noise(d), 250, 1800) * np.exp(-t / .3) * np.minimum(1, t / .03) + .3 * np.sin(2 * np.pi * np.cumsum(140 - 50 * t / d) / SR) * np.exp(-t / .35)
    return S.norm(x)


def chirp(seed=0):  # one bird call accent
    rng = np.random.default_rng(seed); out = np.zeros(int(.5 * SR))
    for j in range(3):
        cd = .07; ct = np.arange(int(cd * SR)) / SR; f0 = 3600 + 600 * rng.random()
        c = np.sin(2 * np.pi * np.cumsum(f0 + 900 * np.sin(2 * np.pi * 22 * ct)) / SR) * np.minimum(1, ct / .004) * (1 - ct / cd)
        a = int(j * .11 * SR); out[a:a + len(c)] += c
    return S.norm(out)


def step(seed=0, soft=False):  # one footstep (hard floor or pavement)
    x = S.norm(S.step()); return S.lp(x, 2200) if soft else x


def toot(seed=0): return horn(.12, 470, 590, 3000)


def squeak(seed=0):  # marker / pen tick for desk work
    return S.norm(S.step() + .6 * S.click(1.2)[:len(S.step())])


HITS = {'brake': brake, 'jam_a': jam_a, 'jam_b': jam_b, 'beep': beep, 'flash': flash, 'boom': boom, 'debris': debris,
        'dust': dust, 'step': step, 'step_soft': lambda seed=0: step(seed, True), 'toot': toot,
        'whoosh': lambda seed=0: S.whoosh(.24), 'whizz': whizz, 'chirp': chirp, 'ding': lambda seed=0: S.ding(), 'tick': squeak,
        'paper': lambda seed=0: S.norm(S.hp(S.whoosh(.22), 1500)), 'pop': lambda seed=0: S.pop()}


def hit(cls, seed=0, length=None):
    f = HITS[cls]
    if length is not None and cls in ('brake', 'debris', 'dust'): return f(length, seed=seed)
    return f(seed=seed)


# ---------- ambience beds (unit RMS, the plan sets the level) ----------
def _pink(n, rng):
    w = rng.standard_normal(n); f = np.fft.rfft(w); k = np.arange(len(f)); k[0] = 1; return np.fft.irfft(f / np.sqrt(k), n)


def bed(kind, d, seed):
    rng = np.random.default_rng(seed); n = int(round(d * SR)); t = np.arange(n) / SR; x = np.zeros(n)
    if kind in ('traffic', 'traffic_jam'):
        x += S.lp(_pink(n, rng), 700) * 2.0  # far city roar
        if kind == 'traffic':  # cars passing near: noise swells every 1.2-3 s
            p = rng.uniform(0, 1.5)
            while p < d:
                L = rng.uniform(1.2, 2.2); a = int(p * SR); m = min(n - a, int(L * SR))
                if m > 10: tt = np.arange(m) / SR; sw = np.exp(-((tt - L / 2) / (L / 5)) ** 2); x[a:a + m] += S.bp(rng.standard_normal(m), 150, 2500) * sw * rng.uniform(1.5, 3.5)
                p += rng.uniform(1.2, 3.0)
        else:  # idling engines: low throb, a few far horns
            x += S.lp(rng.standard_normal(n), 160) * (1 + .4 * np.sin(2 * np.pi * 11 * t)) * 3
            for p in rng.uniform(0, d, int(d / 3)):
                h = horn(.25, 380 + 80 * rng.random(), 470 + 90 * rng.random(), 1500) * .25; a = int(p * SR); x[a:a + len(h)] += h[:n - a]
    elif kind == 'water':
        x += S.bp(rng.standard_normal(n), 300, 3000) * (1 + .4 * np.sin(2 * np.pi * .27 * t) + .2 * np.sin(2 * np.pi * .71 * t))
    elif kind == 'birds':
        for p in np.cumsum(rng.uniform(.5, 2.2, int(d) + 4)):
            if p >= d: break
            for j in range(rng.integers(2, 5)):
                cd = rng.uniform(.05, .12); ct = np.arange(int(cd * SR)) / SR; f0 = rng.uniform(2800, 4800)
                c = np.sin(2 * np.pi * np.cumsum(f0 + 900 * np.sin(2 * np.pi * rng.uniform(15, 30) * ct)) / SR) * np.sin(np.pi * ct / cd) ** 2
                a = int((p + j * rng.uniform(.08, .16)) * SR); x[a:a + len(c)] += c[:max(0, n - a)] * 2
    elif kind == 'flags':  # flag cloth flapping in gusts
        g = np.clip(S.lp(rng.standard_normal(n), 1.5) * 40, 0, None)
        fl = S.bp(rng.standard_normal(n), 400, 2500) * (.5 + .5 * np.abs(np.sin(2 * np.pi * 6.5 * t + 3 * np.sin(2 * np.pi * .3 * t))))
        x += fl * g
    elif kind == 'cafe':  # murmur and the odd cup clink
        x += S.bp(_pink(n, rng), 200, 1500) * (1 + .3 * S.lp(rng.standard_normal(n), 3) * 8)
        for p in rng.uniform(0, d, int(d / 1.3)):
            c = S.norm(S.ding()) * .35; c = c[:int(.25 * SR)] * np.exp(-np.arange(min(len(c), int(.25 * SR))) / (.05 * SR)); a = int(p * SR); x[a:a + len(c)] += c[:max(0, n - a)] * 6
    elif kind == 'hall':  # indoor air and far murmur
        x += S.lp(_pink(n, rng), 400) + .3 * S.bp(rng.standard_normal(n), 200, 800)
    x = x - x.mean(); return x / (np.sqrt((x ** 2).mean()) + 1e-12)


# ---------- generated score ----------
CH = {'C': [48, 52, 55, 60, 64], 'Am': [45, 52, 57, 60, 64], 'F': [41, 48, 53, 57, 60], 'G': [43, 50, 55, 59, 62],
      'Dm': [38, 50, 53, 57, 62], 'E': [40, 52, 56, 59, 64], 'Em': [40, 52, 55, 59, 64]}
MOODS = {  # chords per bar, arpeggio instrument, notes per beat, bass style, pad level
    'calm': dict(prog=['C', 'Am', 'F', 'G'], inst='nylon_guitar', sub=1, bass='half', pad=.0, vel=.45),
    'curious': dict(prog=['C', 'G', 'Am', 'F'], inst='nylon_guitar', sub=2, bass='half', pad=.0, vel=.5, top='kalimba'),
    'tension': dict(prog=['Am', 'Am', 'F', 'E'], inst='upright_bass_pizz', sub=2, bass='eighth', pad=.5, vel=.55, top='kalimba'),
    'suspense': dict(prog=['Dm', 'E', 'Dm', 'E'], inst='harp', sub=2, bass='eighth', pad=.8, vel=.5),
    'release': dict(prog=['F', 'G', 'C', 'C'], inst='harp', sub=2, bass='half', pad=.2, vel=.55, top='music_box'),
    'light': dict(prog=['C', 'Am', 'F', 'G'], inst='nylon_guitar', sub=2, bass='half', pad=.0, vel=.5, top='music_box'),
    'rest': None,
}


def _pad(midis, d, seed):  # soft detuned saw pad, lowpassed
    t = S.t_(d); x = np.zeros(len(t)); rng = np.random.default_rng(seed)
    for m in midis:
        for det in (-.08, .08):
            f = 440 * 2 ** ((m + det - 69) / 12); x += 2 * ((t * f + rng.random()) % 1) - 1
    return S.lp(x, 900) * env_ad(len(t), .4, .6) / len(midis)


def score(plan, n, loop=True):
    bpm = plan.get('bpm', 96); beat = 60 / bpm; bar = 4 * beat
    out = np.zeros(n + 6 * SR)
    def put(x, t, g=1.0):
        a = int(t * SR); m = min(len(x), len(out) - a)
        if m > 0: out[a:a + m] += x[:m] * g
    k = 0
    for si, sec in enumerate(plan['sections']):
        M = MOODS[sec['mood']]
        if M is None: continue
        t0, t1 = sec['t0'], sec['t1']; nb = int(np.ceil((t1 - t0) / bar - 1e-6))
        for b in range(nb):
            tb = t0 + b * bar
            if tb >= t1 - .05: break
            ch = CH[M['prog'][b % len(M['prog'])]]
            end = min(t1, tb + bar)
            # bass
            if M['bass'] == 'half':
                for i in range(2):
                    tt = tb + i * 2 * beat
                    if tt < end: put(PL.pluck('upright_bass_pizz', int(ch[0]), min(2 * beat, end - tt) + .3, vel=M['vel']), tt, .9)
            else:
                for i in range(8):
                    tt = tb + i * beat / 2
                    if tt < end: put(PL.pluck('upright_bass_pizz', int(ch[0] + (12 if i % 4 == 3 else 0)), .4, vel=M['vel'] * (1.1 if i % 2 == 0 else .8)), tt, .8)
            # arpeggio
            pat = [1, 2, 3, 2, 4, 3, 2, 3]; step_t = beat / M['sub']
            for i in range(int(4 * M['sub'])):
                tt = tb + i * step_t
                if tt >= end - .02: break
                note = ch[pat[i % len(pat)]] + (12 if M['inst'] == 'upright_bass_pizz' else 0)
                inst = M['inst'] if M['inst'] != 'upright_bass_pizz' else 'nylon_guitar'
                put(PL.pluck(inst, int(note), 1.2, vel=M['vel'] * (1 if i % M['sub'] == 0 else .75)), tt, .55)
            # top melody: one note on beat 1 and 3
            if M.get('top'):
                for i in (0, 2):
                    tt = tb + i * beat
                    if tt < end - .05: put(PL.pluck(M['top'], int(ch[3 if (b + i) % 2 else 4] + 12), 1.0, vel=M['vel'] * .8), tt, .35)
            if M['pad']: put(_pad(ch[:4], min(bar, end - tb) + .3, k), tb, .5 * M['pad'])
            k += 1
        # section edge: short fade so the next mood starts clean
    y = out[:n].copy()
    if loop:  # the tail past the last frame folds onto the head, so the end flows into the start
        tail = out[n:n + 4 * SR]; y[:len(tail)] += tail
    y = S.compress(S.norm(y), thr=plan.get('comp_thr', .08), ratio=plan.get('comp_ratio', 8), att=.002, rel=.2)  # pluck transients tamed: a bed, not a lead
    y = S.limit(S.norm(y) * db(plan.get('limit_push_db', 12)), ceil=.9, look=.005)  # lookahead limiter: crest down so the bed is heard under the duck
    g = np.zeros(n)  # section levels (gain_db): the arc of the story, 0.5 s ramps between sections
    for sec in plan['sections']: g[int(sec['t0'] * SR):int(sec['t1'] * SR)] = sec.get('gain_db', 0)
    g = np.convolve(np.pad(g, SR // 4, mode='edge'), np.ones(SR // 2) / (SR // 2), 'same')[SR // 4:SR // 4 + n]
    return S.norm(y * db(g))
