"""Voice-over-music measures shared by the mix (post/sound.py) and the gate (tools/checks/G15.mjs): one definition.

python post/measure.py --voice VOICE.wav --music MUSIC.wav --params post/params.json [--lines line-times.json]   prints one JSON line
python post/measure.py --self-test --params post/params.json                              planted mixes, prints SELFTEST lines
Definitions (ITU-R BS.1770-4 K-weighting, 400 ms blocks, 100 ms hop, absolute gate -70 LUFS, relative gate -10 LU):
- voice activity: 10 ms RMS of the voice over vad_threshold_dbfs, held vad_hold_s (params.json loudness.*);
- voice_over_music_db: voice integrated loudness minus music loudness over the blocks where the voice is active;
- music_between_lines_max_db: the loudest 400 ms momentary window (EBU Tech 3341 momentary; the pauses between
  lines are mostly shorter than the 3 s short-term window) of the music wholly inside a stretch between spoken lines
  (the locked line times when given: before the first line, between lines, after the last; else where the voice
  activity is off), no gate, relative to the voice integrated loudness (a swell
  between lines is not averaged away by quiet music elsewhere).
"""
import json, sys
import numpy as np
from scipy.signal import lfilter
from scipy.ndimage import uniform_filter1d

SR = 48000  # the K-weighting coefficients below are the 48 kHz ones


def kweight(x):
    x = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x)
    return lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], x)


def block_power(x, block_s=.4, hop_s=.1):
    z = kweight(x) ** 2; b, h = int(block_s * SR), int(hop_s * SR)
    c = np.concatenate([[0], np.cumsum(z)]); st = np.arange(0, len(x) - b + 1, h)
    return (c[st + b] - c[st]) / b, st, b


def lufs(x, active=None):
    """Integrated loudness; with active (0/1 per sample), only the blocks where it is mostly 1."""
    p, st, b = block_power(x)
    if active is not None:
        keep = np.array([active[s:s + b].mean() > .5 for s in st], dtype=bool); p = p[keep]
    p = p[p > 10 ** ((-70 + .691) / 10)]
    if not len(p): return -70.0
    p = p[p > p.mean() * 10 ** (-1)]
    return float(-.691 + 10 * np.log10(p.mean()))


def vad(voice, L):
    db = lambda x: 10 ** (x / 20)
    fr = int(L['vad_frame_s']['value'] * SR); rms = np.sqrt(uniform_filter1d(voice ** 2, fr))
    return (uniform_filter1d((rms > db(L['vad_threshold_dbfs']['value'])).astype(float), int(L['vad_hold_s']['value'] * SR)) > 0).astype(float)


def momentary_max(x, quiet):
    """Loudest 400 ms momentary loudness over windows that lie wholly in quiet (0/1 per sample); None if there is none."""
    p, st, b = block_power(x, .4, .1)
    keep = np.array([quiet[s:s + b].min() > .5 for s in st], dtype=bool)
    if not keep.any(): return None
    return float(-.691 + 10 * np.log10(p[keep].max() + 1e-20))


def between_lines(lines, n):
    """1 outside every spoken line [t0, t1] of the line-times file, 0 inside."""
    q = np.ones(n)
    for l in lines: q[int(l['t0'] * SR):int(l['t1'] * SR)] = 0
    return q


def measure(voice, music, L, active=None, quiet=None):
    active = vad(voice, L) if active is None else active
    vI, mI = lufs(voice), lufs(music, active)
    st = momentary_max(music, 1 - active if quiet is None else quiet)
    return {'voice_lufs': round(vI, 2), 'music_lufs_under_voice': round(mI, 2), 'voice_over_music_db': round(vI - mI, 2),
            'music_between_lines_max_lufs': None if st is None else round(st, 2),
            'music_between_lines_max_db': None if st is None else round(st - vI, 2),
            'voice_active_pct': round(float(active.mean() * 100), 1)}


def verdict(m, L):
    return {'voice_over_music': m['voice_over_music_db'] >= L['voice_over_music_db']['value'],
            'between_lines': m['music_between_lines_max_db'] is not None and m['music_between_lines_max_db'] <= L['music_between_lines_max_db']['value']}


def self_test(L):
    """Planted mixes on a 24 s timeline: speech 3 s on, 3 s off. Each plant must fail the measure it targets."""
    rng = np.random.default_rng(7); n = 24 * SR; t = np.arange(n) / SR
    mid = (((t % 6) >= 3) & ((t % 6) < 4.5)).astype(float)
    on = ((t % 6) < 1.5).astype(float)  # a quarter of the time speaking: quiet music between lines weighs heavily in an ungated level
    voice = rng.standard_normal(n) * .1 * on
    tone = np.sin(2 * np.pi * 220 * t)
    db = lambda x: 10 ** (x / 20)
    vI = lufs(voice)
    lvl = lambda target, x: x * db(target - lufs(x))  # x scaled to target LUFS
    under = lambda gap: lvl(vI - gap, tone)
    plants = [
        ('control', under(18) * on + under(14) * (1 - on), {'voice_over_music': True, 'between_lines': True}),
        # 8 LU under the voice while it speaks, 18 LU under between lines: the ungated music level (the old G15 measure)
        # reads about 13 LU and passes; the voice-gated measure reads 8 and fails
        ('masked-under-voice', under(8) * on + under(18) * (1 - on), {'voice_over_music': False}),
        # quiet under the voice, a swell louder than the voice between lines: the voice-gated measure alone misses it
        # (the swell sits in the middle of each pause, so the blocks the voice-gated measure keeps do not hear it)
        ('swell-between-lines', under(18) * on + under(14) * (1 - on) * (1 - mid) + lvl(vI + 3, tone) * mid, {'voice_over_music': True, 'between_lines': False}),
    ]
    caught = 0
    for name, music, want in plants:
        m = measure(voice, music, L); v = verdict(m, L)
        ok = all(v[k] == x for k, x in want.items()); caught += ok
        print(f"SELFTEST {name}: {'CAUGHT' if ok else 'MISSED'} want {want} got {v} {json.dumps(m)} (ungated gap, the old G15 measure: {lufs(voice) - lufs(music):.2f} LU)")
    print(f'SELFTEST caught {caught} of {len(plants)}')
    return caught == len(plants)


def load(path):
    import soundfile as sf
    from scipy.signal import resample_poly
    x, sr = sf.read(path, dtype='float64', always_2d=True); x = x.mean(1)
    return resample_poly(x, SR, sr) if sr != SR else x


if __name__ == '__main__':
    a = sys.argv; arg = lambda k: a[a.index(k) + 1]
    L = json.load(open(arg('--params')))['loudness']
    if '--self-test' in a: sys.exit(0 if self_test(L) else 1)
    v, m = load(arg('--voice')), load(arg('--music')); k = min(len(v), len(m))
    lines = json.load(open(arg('--lines')))['lines'] if '--lines' in a else None
    r = measure(v[:k], m[:k], L, quiet=None if lines is None else between_lines(lines, k)); r['pass'] = verdict(r, L)
    print(json.dumps(r))
