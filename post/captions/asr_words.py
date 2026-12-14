"""Words heard: a second ASR (not the one that made the word times) transcribes the mix; the share of the locked words it hears.

python post/asr_words.py --audio MIX.wav --words line-times.json --params post/params.json [--out heard.json]
Prints one JSON line: {model, ref_words, heard_words, matched, pct, misses}. Model: params.json loudness.asr_model (faster-whisper,
local cache only: it never downloads). Words are compared lower case, punctuation dropped, hyphens split; matched = the words of
the locked text that a difflib alignment finds in the transcript.
"""
import argparse, difflib, json, re, sys

ap = argparse.ArgumentParser()
ap.add_argument('--audio', required=True); ap.add_argument('--words', required=True); ap.add_argument('--params', required=True); ap.add_argument('--out')
A = ap.parse_args()
model_name = json.load(open(A.params))['loudness']['asr_model']['value']
norm = lambda s: [w for w in re.split(r'[\s\-–—]+', re.sub(r"[^\w\s\-–—']", ' ', s.lower()).replace("'", '')) if w]
ref = [w for l in json.load(open(A.words))['lines'] for x in l['words'] for w in norm(x['w'])]
try:
    from faster_whisper import WhisperModel
    m = WhisperModel(model_name, device='cpu', compute_type='int8', local_files_only=True)
except Exception as e:
    print(json.dumps({'model': model_name, 'blocked': f'{type(e).__name__}: {str(e)[:200]}'})); sys.exit(3)
segs, _ = m.transcribe(A.audio, language='en', beam_size=5, vad_filter=False)
hyp = [w for s in segs for w in norm(s.text)]
sm = difflib.SequenceMatcher(a=ref, b=hyp, autojunk=False)
matched = sum(b.size for b in sm.get_matching_blocks())
misses = [' '.join(ref[i1:i2]) + ' -> ' + ' '.join(hyp[j1:j2]) for op, i1, i2, j1, j2 in sm.get_opcodes() if op in ('replace', 'delete')]
r = {'model': 'faster-whisper ' + model_name, 'ref_words': len(ref), 'heard_words': len(hyp), 'matched': matched, 'pct': round(100 * matched / max(1, len(ref)), 2), 'misses': misses}
if A.out: json.dump({**r, 'transcript': ' '.join(hyp)}, open(A.out, 'w'), indent=1)
print(json.dumps(r))
