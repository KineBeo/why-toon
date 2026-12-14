"""Sound for a reel: sound table, room tone, temp music, ducking, mix, stems.

python post/sound.py --film FILM --topic TOPIC.json --core CORE --dur SECONDS --out DIR --params params.json
Writes DIR/mix.wav, DIR/stems/{voice,music,sfx}.wav (float32, mono, 48 kHz; the stems sum to the mix),
DIR/sound-table.json, DIR/music-cues.json, and prints a JSON summary on stdout.
Every film word comes from the film's data files; every level from params.json, the per-stem peak bands from the
topic's oracle.additions.json (Kai 13/12 mix-track-levels: VO_PEAK, SFX_PEAK, MUSIC_PEAK).
Level order: (1) stem gains: music and sfx hits scaled so each stem peaks at its aim inside its band; the voice is
peak-limited at its aim and its gain searched so the sum lands on the loudness target; (2) master: one gain curve
(make-up to the target, then a true-peak limiter at the ceiling) on every stem alike. The stems are written after (2), so
their peaks are measured at final level (definition: post/measure.py).
"""
import argparse, json, os, sys, zlib
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly
from scipy.ndimage import minimum_filter1d, uniform_filter1d

ap = argparse.ArgumentParser()
ap.add_argument('--film', required=True); ap.add_argument('--core', required=True); ap.add_argument('--topic', required=True)
ap.add_argument('--dur', type=float, required=True); ap.add_argument('--out', required=True)
ap.add_argument('--params', required=True); ap.add_argument('--ceiling', type=float, help='override limiter ceiling dBTP')
A = ap.parse_args()
sys.path.insert(0, os.path.join(A.core, 'audio'))
import sfx as S  # core/audio/sfx.py
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sound_plan as SP  # post/sound_plan.py

P = json.load(open(A.params)); L = P['loudness']
v = lambda k: L[k]['value']
SR = S.SR
N = int(round(A.dur * SR))
db = lambda x: 10 ** (x / 20)
T = json.load(open(A.topic))
# topic data folder: <topics>/<slug>/ beside a core topics/<slug>.json, or the film's pipeline/topic/ beside its topic.json (AC-13 move A)
ADD = next((f for f in (os.path.join(os.path.dirname(os.path.abspath(A.topic)), *d, 'oracle.additions.json') for d in ([T['topic']], ['pipeline', 'topic'])) if os.path.exists(f)),
           os.path.join(os.path.dirname(os.path.abspath(A.topic)), T['topic'], 'oracle.additions.json'))
fp = lambda k: os.path.join(A.film, T[P['inputs'][k]['value']])  # film paths live in the topic file
PLAN = json.load(open(os.path.join(A.film, T['sound_plan']))) if T.get('sound_plan') else {}  # optional timed sound plan (post/sound_plan.py)


# ---------- measurement: one definition with the gate (post/measure.py, ITU-R BS.1770-4, mono) ----------
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import measure as MS  # post/measure.py
from measure import lufs, peak_db
BANDS = MS.stem_bands(MS.load_additions(ADD), P)
AIM = {k: hi - v('stem_peak_under_top_db')[k] for k, (lo, hi) in BANDS.items()}
assert MS.SR == SR, f'measure.py K-weighting is for {MS.SR} Hz, sfx runs at {SR} Hz'


def peak_os(x):  # 4x oversampled peak per input sample
    o = np.abs(resample_poly(x, 4, 1))[:len(x) * 4]
    return o.reshape(-1, 4).max(1)


def true_peak_db(x): return float(20 * np.log10(peak_os(x).max() + 1e-12))


# ---------- inputs ----------
beats = json.load(open(fp('beats')))
words = json.load(open(fp('words')))
line_t0 = {l['id']: l['t0'] for l in words['lines']}


def load_mono(path):
    x, sr = sf.read(path, dtype='float64', always_2d=True); x = x.mean(1)
    if sr != SR: x = resample_poly(x, SR, sr)
    return x


def fit(x, n): return np.pad(x, (0, max(0, n - len(x))))[:n]


voice = fit(load_mono(fp('voice')), N)
voice = S.hp(voice, v('voice_hp_hz'))
_pk = np.abs(voice).max()
voice = S.compress(voice / _pk, thr=db(v('voice_comp_thr_db')), ratio=v('voice_comp_ratio')) * _pk  # tames transients before the shared limiter

# voice activity: RMS over vad_threshold_dbfs, held vad_hold_s (params.json)
active = MS.vad(voice, L)


def pick(rules, text, key, default):
    t = text.lower()
    for r in rules:
        if any(w in t for w in r['words']): return r[key]
    return default


# ---------- sound effect classes (recipes of core sfx) ----------
def horn(d=.45):
    t = S.t_(d); x = np.sign(np.sin(2 * np.pi * 415 * t)) * .5 + np.sign(np.sin(2 * np.pi * 520 * t)) * .5
    e = np.minimum(1, t / .01) * np.minimum(1, (d - t) / .05)
    return S.norm(S.lp(x, 2500) * e)


def laugh():
    out = np.zeros(int(.7 * SR))
    for k, f in enumerate([520, 480, 450, 400]):
        d = .11; t = S.t_(d); g = S.bp(S.noise(d), f * 1.5, f * 4) * .4 + np.sin(2 * np.pi * f * t) * .6
        g *= np.sin(np.pi * t / d) ** 2; s = int(k * .16 * SR); out[s:s + len(g)] += g
    return S.norm(out)


def brake():
    d = .55; t = S.t_(d); sq = S.bp(S.noise(d), 2200, 3400, 3) * np.minimum(1, t / .03) * np.exp(-t / .25)
    return S.norm(sq + np.pad(S.thump(.7, 60), (int(.4 * SR), 0))[:len(sq)])


CLASSES = {
    'boom': lambda: S.ignite(), 'brake': brake, 'laugh': laugh,
    'tick': lambda: S.norm(S.step() + .6 * S.click(1.2)[:len(S.step())]),
    'paper': lambda: S.norm(S.hp(S.whoosh(.22), 1500)),
    'jam': lambda: S.norm(np.pad(horn(), (0, int(.8 * SR))) + .5 * fit(S.rumble(1.25), int(1.25 * SR))),
    'whoosh': lambda: S.whoosh(.24), 'ding': lambda: S.ding(), 'pop': lambda: S.pop(),  # whoosh 0.24 s: onset within 80 ms of the beat (factor F4 SFX gate)
}


def faded(x, fi=.003, fo=.02):
    x = x.copy(); a, b = int(fi * SR), int(fo * SR)
    x[:a] *= np.linspace(0, 1, a); x[-b:] *= np.linspace(1, 0, b); return x


# ---------- room tone per place ----------
def tone(kind, d, seed):
    rng = np.random.default_rng(seed); n = int(round(d * SR)); t = np.arange(n) / SR
    w = rng.standard_normal(n)
    if kind == 'interior':
        x = S.lp(np.cumsum(w) - np.linspace(0, np.cumsum(w)[-1], n), 300) * .02 + S.bp(w, 80, 400) * .3 \
            + .05 * np.sin(2 * np.pi * 100 * t)
    elif kind == 'overhead':
        x = S.hp(S.lp(w, 2000), 300)
    elif kind == 'water':
        x = S.bp(w, 300, 3000) * (1 + .4 * np.sin(2 * np.pi * .27 * t) + .2 * np.sin(2 * np.pi * .71 * t))
    else:
        b = np.cumsum(w); b -= np.linspace(b[0], b[-1], n)
        x = S.hp(S.lp(b, 500), 30) / (np.abs(b).max() + 1e-9) + S.lp(w, 800) * .05 * (1 + .8 * np.sin(2 * np.pi * .09 * t) ** 8)
    x = x - x.mean(); return x * (db(v('room_tone_dbfs_rms')) / (np.sqrt((x ** 2).mean()) + 1e-12))


xf = int(v('cut_crossfade_s') * SR)
eq_in = np.sin(np.linspace(0, np.pi / 2, xf)); eq_out = np.cos(np.linspace(0, np.pi / 2, xf))
RT = P['room_tones']
room = np.zeros(N); cuts = []
for i, s in enumerate(beats):
    a = int(round(s['t0'] * SR)); b = N if i == len(beats) - 1 else int(round(s['t1'] * SR))
    a0, b1 = max(0, a - xf // 2), min(N, b + xf // 2)
    kind = pick(RT['rules'], s['place'], 'tone', RT['default'])
    x = tone(kind, (b1 - a0) / SR + .01, zlib.crc32(s['place'].encode()))[:b1 - a0]
    if a0 > 0: x[:xf] *= eq_in[:len(x[:xf])]
    if b1 < N: x[-xf:] *= eq_out
    room[a0:b1] += x
    s['_tone'] = kind
    if i: cuts.append(s['t0'])
for bd in PLAN.get('beds', []):
    a, b = int(round(bd['t0'] * SR)), min(N, int(round(bd['t1'] * SR)))
    x = SP.bed(bd['kind'], (b - a) / SR, zlib.crc32(f"{bd['kind']}{bd['t0']}".encode())) * db(v('room_tone_dbfs_rms') + bd.get('gain_db', 0))
    fd = int(bd.get('fade', v('cut_crossfade_s')) * SR)
    if a > 0: x[:fd] *= np.sin(np.linspace(0, np.pi / 2, fd))[:len(x[:fd])]
    if b < N: x[-fd:] *= np.cos(np.linspace(0, np.pi / 2, fd))
    room[a:b] += x

# ---------- hits, one per action beat ----------
SC = P['sound_classes']
hits_buf = np.zeros(N); table = []; hit_list = []
for s in beats:
    for sb in s.get('subBeats', []):
        if not sb.get('main', True): continue
        cls = pick(SC['rules'], sb['does'], 'class', SC['default'])
        ov = next((o for o in PLAN.get('hit_overrides', []) if abs(o['t'] - sb['t']) < .01), None)
        if ov: hit_list.append({**ov, 'shot': s['id'], 'does': sb['does'], 'beat_t': sb['t']}); continue
        x = faded(CLASSES[cls]())
        env = uniform_filter1d(np.abs(x), int(.005 * SR)); pk = int(np.argmax(env > .5 * env.max()))  # onset lands on the beat
        x = x / (np.abs(x).max() + 1e-12)  # every hit at one peak; the stem gain below sets the level
        st = int(round(sb['t'] * SR)) - pk
        if st < 0: x = x[-st:]; st = 0
        e = min(N, st + len(x)); hits_buf[st:e] += x[:e - st]
        table.append({'shot': s['id'], 't': sb['t'], 'does': sb['does'], 'class': cls, 'onset_offset_s': round(pk / SR, 4), 'len_s': round(len(x) / SR, 3)})
shot_at = lambda t: next((s['id'] for s in beats[::-1] if t >= s['t0']), beats[0]['id'])
for h in hit_list + [{**h, 'shot': shot_at(h['t']), 'does': h.get('does', 'plan: ' + h['class'])} for h in PLAN.get('hits', [])]:
    at = h.get('at', h['t'])
    x = faded(SP.hit(h['class'], h.get('seed', int(at * 1000)), h.get('len')))
    env = uniform_filter1d(np.abs(x), int(.005 * SR)); pk = int(np.argmax(env > .5 * env.max()))
    x = x / (np.abs(x).max() + 1e-12) * db(h.get('gain_db', 0))
    st = int(round(at * SR)) - pk
    if st < 0: x = x[-st:]; st = 0
    e = min(N, st + len(x)); hits_buf[st:e] += x[:e - st]
    table.append({'shot': h['shot'], 't': round(at, 3), 'beat_t': h.get('beat_t'), 'does': h['does'], 'class': h['class'], 'onset_offset_s': round(pk / SR, 4), 'len_s': round(len(x) / SR, 3), 'gain_db': h.get('gain_db', 0)})
table.sort(key=lambda r: r['t'])
hits_buf *= db(AIM['sfx']) / (peak_os(room + hits_buf).max() + 1e-12)  # stem gain: room tone stays at its own level
sfx_stem = room + hits_buf
if PLAN.get('loop_seam_s'):  # the reel loops: the bed fades out on the last frame and in on the first, no step at the seam
    k = int(PLAN['loop_seam_s'] * SR); sfx_stem[:k] *= np.sin(np.linspace(0, np.pi / 2, k)); sfx_stem[-k:] *= np.cos(np.linspace(0, np.pi / 2, k))

# ---------- temp music conformed to the cues ----------
mus = load_mono(fp('music')); cues = [] if PLAN.get('score') else json.load(open(fp('music_cues')))
old = [c['t'] for c in cues]; new = [line_t0.get(c['line'], c['t']) for c in cues]
if old and old[0] > 0: old = [0.0] + old; new = [0.0] + new
mx = int(v('music_loop_crossfade_s') * SR)
lin = np.linspace(0, np.pi / 2, mx); lin_in, lin_out = np.sin(lin), np.cos(lin)


def loop_fill(src, n):
    out = src.copy()
    while len(out) < n + mx:
        out[-mx:] = out[-mx:] * lin_out + src[:mx] * lin_in; out = np.concatenate([out, src[mx:]])
    return out[:n + mx]


music = np.zeros(N + mx)
for i in range(len(old) if not PLAN.get('score') else 0):
    oa = int(old[i] * SR); ob = int(old[i + 1] * SR) if i + 1 < len(old) else len(mus)
    na = int(new[i] * SR); nb = int(new[i + 1] * SR) if i + 1 < len(new) else N
    src = mus[oa:ob]
    if len(src) < 2 * mx + SR:  # too short to loop: borrow the section before, or read on for the head
        src = mus[int(old[i - 1] * SR):ob] if i else mus[oa:oa + nb - na + 2 * mx + SR]
    seg = loop_fill(src, nb - na)
    if i: seg[:mx] *= lin_in
    seg[-mx:] *= lin_out
    a = max(0, na - mx // 2); music[a:a + len(seg)] += seg[:len(music) - a]
music = music[:N]
if PLAN.get('score'):  # generated score; with loop the tail folds onto the head (end flows into start)
    music = SP.score(PLAN['score'], N, PLAN['score'].get('loop', False))
else:
    music[-int(.5 * SR):] *= np.linspace(1, 0, int(.5 * SR))  # tail fade on the reel's last frame
for t in new[len(new) - len(cues):]:  # accent on each cue
    acc = faded(S.norm(S.thump(1, 55) + .3 * fit(S.ding(), len(S.thump(1, 55))))) * db(-v('music_accent_under_peak_db')) * np.abs(music).max()
    st = int(t * SR); e = min(N, st + len(acc)); music[st:e] += acc[:e - st]
cue_out = [{'name': c['name'], 'line': c['line'], 't': round(line_t0.get(c['line'], c['t']), 3)} for c in cues]

# duck under the voice
d_att, d_rel = v('duck_attack_s'), v('duck_release_s')
target = active.copy(); g = np.empty(N); e = 0.0
ka, kr = np.exp(-1 / (d_att * SR)), np.exp(-1 / (d_rel * SR))
for i in range(0, N, 48):  # 1 ms control rate
    a = target[i]; k = ka if a > e else kr; e = k * e + (1 - k) * a; g[i:i + 48] = e
duck = db(-v('duck_db') * g)
music = music * duck
music *= db(AIM['music'] - peak_db(music))  # stem gain: music peak at its aim


# voice: peak-limited at its aim, gain searched so the stem sum lands on the loudness target
def limit(x, ceil_db):
    w = int(.005 * SR); req = np.minimum(1, db(ceil_db) / np.maximum(peak_os(x), 1e-12))
    return x * uniform_filter1d(minimum_filter1d(req, 2 * w + 1), w)


v0 = voice; gv = v('integrated_lufs') - lufs(v0)
for it in range(10):
    voice = limit(v0 * db(gv), AIM['voice'])
    err = v('integrated_lufs') - lufs(voice + music + sfx_stem)
    if abs(err) < .03: break
    gv += err
voice_gr_db = float(gv - (peak_db(voice) - peak_db(v0)))  # how far the voice limiter pulled the loudest voice peak down

# ---------- mix, loudness, limiter (one gain curve on every stem) ----------
stems = {'voice': voice, 'music': music, 'sfx': sfx_stem}
pre = voice + music + sfx_stem
CEIL = A.ceiling if A.ceiling is not None else v('limiter_ceiling_dbtp'); ceil = db(CEIL); w = int(.005 * SR)
gain = np.ones(N) * db(v('integrated_lufs') - lufs(pre))
for it in range(6):
    y = pre * gain
    req = np.minimum(1, ceil / np.maximum(peak_os(y), 1e-12))
    lim = uniform_filter1d(minimum_filter1d(req, 2 * w + 1), w)
    y2 = y * lim
    err = v('integrated_lufs') - lufs(y2)
    if abs(err) < .05 and true_peak_db(y2) <= CEIL + .05: gain = gain * lim; break
    gain = gain * db(err)
else:
    gain = gain * lim
mix = pre * gain
os.makedirs(os.path.join(A.out, 'stems'), exist_ok=True)
for k, x in stems.items(): sf.write(os.path.join(A.out, 'stems', k + '.wav'), (x * gain).astype(np.float32), SR, subtype='FLOAT')
sf.write(os.path.join(A.out, 'mix.wav'), mix.astype(np.float32), SR, subtype='FLOAT')

# ---------- self-measures ----------
vs, ms = stems['voice'] * gain, stems['music'] * gain
vm = MS.measure(vs, ms, L, quiet=MS.between_lines(words['lines'], N))  # the same numbers G15 measures on the written stems
resid = mix.astype(np.float32) - sum((x * gain).astype(np.float32) for x in stems.values())
d1 = np.abs(np.diff(mix))
cut_clicks = []
for t in cuts:
    c = int(t * SR); loc = d1[max(0, c - 240):c + 240].max(); ref = np.median(d1[max(0, c - 4800):c + 4800]) + 1e-12
    cut_clicks.append({'t': t, 'max_step': float(loc), 'step_over_median': float(loc / ref)})
summary = {
    'integrated_lufs': round(lufs(mix), 2), 'true_peak_dbtp': round(true_peak_db(mix), 2),
    **{k: vm[k] for k in ('voice_lufs', 'music_lufs_under_voice', 'voice_over_music_db', 'music_between_lines_max_lufs', 'music_between_lines_max_db')},
    'stem_null_dbfs': round(float(20 * np.log10(np.abs(resid).max() + 1e-20)), 1),
    'limiter_max_gr_db': round(float(-20 * np.log10(lim.min())), 2), 'limiter_max_gr_t': round(float(np.argmin(lim) / SR), 3),
    'limiter_gr_over_3db_pct': round(float((lim < db(-3)).mean() * 100), 3),
    'voice_limiter_max_gr_db': round(voice_gr_db, 2),
    'stem_peaks_dbfs': {k: round(peak_db(x * gain), 2) for k, x in stems.items()}, 'stem_bands_db': BANDS, 'stem_aims_db': AIM,
    'hits': len(table), 'beats': len(beats), 'room_tones': [{'shot': s['id'], 'place': s['place'], 'tone': s['_tone']} for s in beats],
    'music_cues': cue_out, 'cut_clicks': cut_clicks, 'samples': N,
}
json.dump({'hits': table, 'room_tones': summary['room_tones']}, open(os.path.join(A.out, 'sound-table.json'), 'w'), indent=1)
json.dump(cue_out, open(os.path.join(A.out, 'music-cues.json'), 'w'), indent=1)
print(json.dumps(summary))
