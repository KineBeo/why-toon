"""G13 SYNC measurements on the post lane's stems (read only). Prints one JSON object on stdout.

python g13_measure.py --spec SPEC.json
SPEC: {stems:{voice,music,sfx}, mix, voice_ref, words, hits:[{t,class,onset_offset_s,len_s}], cues:[{name,t}],
       faces:[{frame_on, line, word, ...}], fps, sound_py, core_audio, k:{...measure params...}, mutant: null|{name,...}, work: DIR}
A mutant (voice-shift, voice-silence, sfx-drop, sfx-swap, sfx-noise, cue-move) is applied to an in-memory copy of the stems or lists, never to the files.
"""
import argparse, json, os, sys
import numpy as np
import soundfile as sf
from scipy.ndimage import uniform_filter1d
from scipy.signal import fftconvolve, resample_poly

ap = argparse.ArgumentParser(); ap.add_argument('--spec', required=True)
SP = json.load(open(ap.parse_args().spec)); K = SP['k']
sys.path.insert(0, SP['core_audio'])
import sfx as S  # core/audio/sfx.py
SR = S.SR


def load(p):
    x, sr = sf.read(p, dtype='float64', always_2d=True); x = x.mean(1)
    return resample_poly(x, SR, sr) if sr != SR else x


def class_recipes():
    """The post lane's class recipes, taken from its sound.py (one definition, no copy)."""
    src = open(SP['sound_py']).read()
    a = src.index('# ---------- sound effect classes'); b = src.index('# ---------- room tone')
    g = {'np': np, 'S': S, 'SR': SR, 'fit': lambda x, n: np.pad(x, (0, max(0, n - len(x))))[:n]}
    exec(src[a:b], g)
    return g['CLASSES'], g['faded']


CLASSES, faded = class_recipes()
stems = {k: load(v) for k, v in SP['stems'].items()}
hits = [dict(h) for h in SP['hits']]; cues = [dict(c) for c in SP['cues']]
M = SP.get('mutant') or {}
env = lambda x, w=.005: uniform_filter1d(np.abs(x), max(1, int(w * SR)))
rng = np.random.default_rng(7)

# ---------- mutants (in memory) ----------
if M.get('name') == 'voice-shift':
    n = int(round(M['frames'] / SP['fps'] * SR)); v = stems['voice']; stems['voice'] = np.concatenate([np.zeros(n), v[:len(v) - n]])
elif M.get('name') == 'voice-silence':
    stems['voice'] = np.zeros_like(stems['voice'])
elif M.get('name') in ('sfx-drop', 'sfx-swap', 'sfx-noise'):
    h = hits[M['hit']]; x = stems['sfx']; a = int(round((h['t'] - h['onset_offset_s']) * SR)); b = a + int(h['len_s'] * SR)
    bg = np.sqrt(np.mean(x[a - int(.4 * SR):a - int(.1 * SR)] ** 2)) + 1e-9
    pk = np.abs(x[a:b]).max()
    if M['name'] == 'sfx-drop':
        x[a:b] = rng.standard_normal(b - a) * bg  # the hit is gone, room-tone level noise stays
    else:
        y = faded(CLASSES[M['as']]()) if M['name'] == 'sfx-swap' else rng.standard_normal(b - a)
        e = env(y); on = int(np.argmax(e > .5 * e.max()))
        y = y * (pk / (np.abs(y).max() + 1e-12)); st = int(round(h['t'] * SR)) - on
        x[a:b] = rng.standard_normal(b - a) * bg; e2 = min(len(x), st + len(y)); x[st:e2] += y[:e2 - st]
elif M.get('name') == 'cue-move':
    cues[M['cue']]['t'] = round(cues[M['cue']]['t'] + M['s'], 3)

# ---------- voice offset: lag of the voice stem against the locked take ----------
ref = load(SP['voice_ref'])[:len(stems['voice'])]; v = stems['voice'][:len(ref)]
ds = 8; r8, v8 = ref[::ds], v[::ds]  # 6 kHz is enough for a lag at 1/6 ms
c = fftconvolve(v8, r8[::-1], mode='full'); mid = len(r8) - 1; W = int(K['VOICE_LAG_MAX_S'] * SR / ds)
seg = c[mid - W:mid + W + 1]; den = np.sqrt((v8 ** 2).sum() * (r8 ** 2).sum()) + 1e-12
lag_i = int(np.argmax(seg)) - W; vcorr = float(seg.max() / den)
voice_found = vcorr >= K['VOICE_XCORR_MIN']
lag = lag_i * ds / SR if voice_found else None

words = json.load(open(SP['words'])); W_ = {l['id']: l['words'] for l in words['lines']}
fps = SP['fps']; faces = []
for f in SP['faces']:
    if f.get('frame_on') is None:  # the render's schedule for this face was not found (lookup_error): unmeasured, the face assert fails on it
        faces.append({**f, 'word_text': None, 'word_t': None, 'heard_t': None, 'face_t': None, 'offset_frames': None}); continue
    w = min((x_ for x_ in W_[f['line']] if x_['w'].strip('.,!?').lower() == f['word'].lower()), key=lambda x_: abs(x_['t0'] - f['word_t0']))
    heard = w['t0'] + lag if lag is not None else None
    faces.append({**f, 'word_text': w['w'], 'word_t': w['t0'], 'heard_t': heard, 'face_t': f['frame_on'] / fps,
                  'offset_frames': None if heard is None else round((f['frame_on'] / fps - heard) * fps, 2)})


# ---------- sound hits: onset on the sfx stem near each beat, class by spectrum ----------
NFFT, HOP = 1024, 480  # 21 ms window, 10 ms hop


def onset_i(x): e = env(x); return int(np.argmax(e > .5 * e.max()))


def spec(x, L):
    """dB spectrogram, K['BANDS'] log bands x L seconds, SPEC_FLOOR_DB floor under its own peak; x starts HIT_PRE_S before the onset."""
    N = int(L * SR); x = np.pad(x, (0, max(0, N + NFFT - len(x))))[:N + NFFT]
    fr = np.lib.stride_tricks.sliding_window_view(x, NFFT)[::HOP] * np.hanning(NFFT); p = np.abs(np.fft.rfft(fr, axis=1)) ** 2
    f = np.fft.rfftfreq(NFFT, 1 / SR); ed = np.geomspace(K['BAND_LO_HZ'], K['BAND_HI_HZ'], int(K['BANDS']) + 1)
    e = 10 * np.log10(np.stack([p[:, (f >= a) & (f < b)].sum(1) for a, b in zip(ed[:-1], ed[1:])], 1) + 1e-12)
    return np.maximum(e, e.max() - K['SPEC_FLOOR_DB']).ravel()


def corr(a, b): a = a - a.mean(); b = b - b.mean(); return float((a * b).sum() / (np.sqrt((a * a).sum() * (b * b).sum()) + 1e-12))


pre = int(K['HIT_PRE_S'] * SR)
MASK_DB = K['SPEC_FLOOR_DB'] / 2  # a class cell counts as sounding within half the spectrogram floor of the class's own peak
# every class recipe draws random noise and phases: the reference is NDRAW draws, so a hit is judged on its class, not on one noise draw.
# The draws are seeded (core sfx's generator reset here), so a mutant that drew a class first does not change them. The class match (REFS)
# and the onset search (EREF, RON) use these same NDRAW draws: the onset is matched on their mean envelope.
NDRAW = 8
S._rng = np.random.default_rng(7)
def cut(y): return y[max(0, onset_i(y) - pre):]
REFS = {k_: [cut(faded(f_())) for _ in range(NDRAW)] for k_, f_ in CLASSES.items()}
def mean_env(rs): n = max(len(r_) for r_ in rs); return np.mean([np.pad(env(r_), (0, n - len(r_))) for r_ in rs], 0)
EREF = {k_: mean_env(rs) for k_, rs in REFS.items()}
RON = {k_: min(pre, int(np.argmax(e_ > .5 * e_.max()))) for k_, e_ in EREF.items()}  # onset index inside the cut references (mean envelope)
x = stems['sfx']; E = env(x); res = []
for i, h in enumerate(hits):
    t = h['t']; a0 = t - h['onset_offset_s']  # where the scripted hit starts
    pa, pb = int((a0 - K['HIT_BG_S'] - .01) * SR), int((a0 - .01) * SR)
    bg = np.median(E[max(0, pa):max(1, pb)]) + 1e-12
    a = int((t - K['HIT_SEARCH_S']) * SR); b = int((t + K['HIT_SEARCH_S']) * SR); w = E[a:b]; peak = w.max()
    present = peak / bg >= K['HIT_PRESENT_RATIO']
    pk = int(np.argmax(w)); thr = bg + .5 * (peak - bg)
    quiet = np.nonzero(w[:pk] <= bg * K['HIT_QUIET_RATIO'])[0]; q = quiet[-1] + 1 if len(quiet) else 0  # after the last quiet point: a decaying tail before it is not the onset
    # onset by the class's own envelope (matched filter): a laugh of four syllables starts at its first syllable, not at the loudest one
    er = EREF[h['class']][:int(h['len_s'] * SR) + pre]; er = er - er.mean()
    ww = E[a:b + len(er)]; xc = np.correlate(ww - ww.mean(), er, mode='valid')[:b - a]
    on = (a + int(np.argmax(xc)) + RON[h['class']]) / SR if present else None
    L = min(max(h['len_s'], K['HIT_SPEC_MIN_S']), K['HIT_SPEC_S']) + K['HIT_PRE_S']  # the class's own length: a short tick is not judged on the room tone after it
    s0 = int(round(t * SR)) - pre; n_ = int(L * SR) + NFFT; seg = x[s0:s0 + n_]; sp = spec(seg, L)
    ia = int(a0 * SR); room = np.pad(x[max(0, ia - n_):ia], (0, max(0, n_ - ia)))  # the room tone just before the hit
    amp = np.abs(seg).max()
    def expect(r_):  # the class sample at the measured level, over this place's room tone
        r_ = np.pad(r_, (0, max(0, n_ - len(r_))))[:n_]; return r_ * amp / (np.abs(r_).max() + 1e-12) + room[:n_]
    # judged only on the time slices where the class sample itself has sound: a 50 ms tick in a 0.1 s window is not judged on room tone
    def masked(k_, rs):
        pure = np.mean([spec(np.pad(r_, (0, max(0, n_ - len(r_))))[:n_], L) for r_ in rs], 0).reshape(-1, int(K['BANDS']))
        m_ = np.repeat((pure.max(1) > pure.max() - MASK_DB)[:, None], pure.shape[1], 1).ravel()  # the time slices where the class sounds, all bands
        return corr(sp[m_], np.mean([spec(expect(r_), L) for r_ in rs], 0)[m_])
    cs = {k_: masked(k_, rs) for k_, rs in REFS.items()}; best = max(cs, key=cs.get)
    res.append({'i': i, 't': t, 'class': h['class'], 'does': h.get('does', ''), 'present': bool(present), 'ratio': round(float(peak / bg), 1),
                'onset': None if on is None else round(on, 4), 'offset_s': None if on is None else round(on - t, 4),
                'corr': round(cs[h['class']], 3), 'best_class': best, 'best_corr': round(cs[best], 3)})

# ---------- cue accents: strongest low-band onset near each cue on the music stem ----------
lo = S.lp(stems['music'], K['ACCENT_LP_HZ'], 4); el = env(lo, .01); dif = np.diff(el, prepend=el[0])
acc = []
for c_ in cues:
    a = int(max(0, c_['t'] - K['CUE_SEARCH_S']) * SR); b = int((c_['t'] + K['CUE_SEARCH_S']) * SR)
    k = a + int(np.argmax(dif[a:b])); acc.append({**c_, 'onset': round(k / SR, 4), 'offset_s': round(k / SR - c_['t'], 4)})

# ---------- silent gaps in the mix ----------
mix = load(SP['mix']); fr = int(.01 * SR); rms = np.sqrt(uniform_filter1d(mix ** 2, fr)[::fr]); sil = 20 * np.log10(rms + 1e-12) < K['SILENT_DBFS']
gaps = []; st = None
for j, s in enumerate(np.append(sil, False)):
    if s and st is None: st = j
    if not s and st is not None:
        if (j - st) * .01 >= K['GAP_MIN_REPORT_S']: gaps.append({'t0': round(st * .01, 2), 't1': round(j * .01, 2), 's': round((j - st) * .01, 2)})
        st = None

json.dump({'voice': {'lag_s': lag, 'xcorr': round(vcorr, 3), 'found': bool(voice_found)}, 'faces': faces, 'hits': res, 'cues': acc, 'gaps': gaps,
           'mix_s': round(len(mix) / SR, 3), 'mutant': M or None}, sys.stdout)
