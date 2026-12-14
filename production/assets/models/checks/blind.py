"""Blind test (AC G13): can someone not told the object name it from the clay alone?

usage:
  python checks/blind.py --clay <hero>/clay --n 5 [--out <dir>]                     write n unlabelled stills and the prompt
  python checks/blind.py --clay <hero>/clay --answers <answers.json> --truth <words>  score the answers

Write mode: copies front, side, rear, three-quarter and frames of turntable.mp4 as still-1.png .. still-n.png (shuffled, no
object name anywhere) to --out (default $TMPDIR/blind) and writes prompt.md for a reviewer agent that is told nothing else.
Score mode: answers.json = {"stills": {"still-1.png": "<make and model guessed>", ...}, "faults": [5 faults]};
--truth = comma separated words, all of which must appear in a guess (case blind), alternatives with |, e.g. "mercedes,w115|/8|w114".
PASS when >= 80% of the stills are named right and 5 faults are listed (they go into the next round).
"""
import json, os, random, shutil, subprocess, sys

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
clay = a['--clay']
if '--answers' not in a:
    n = int(a.get('--n', 5)); out = a.get('--out', os.path.join(os.environ.get('TMPDIR', '/tmp'), 'blind'))
    os.makedirs(out, exist_ok=True)
    src = [os.path.join(clay, f + '.png') for f in ('front', 'side', 'rear', 'three-quarter') if os.path.exists(os.path.join(clay, f + '.png'))]
    t = 0
    while len(src) < n and os.path.exists(os.path.join(clay, 'turntable.mp4')):
        f = os.path.join(out, f'_turn{t}.png')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', str(0.7 + 1.3 * t), '-i', os.path.join(clay, 'turntable.mp4'), '-frames:v', '1', f], check=True)
        src.append(f); t += 1
    if len(src) < n:
        sys.exit(f'MODEL.blind only {len(src)} stills in {clay} (>= {n}) FAIL')
    random.Random(7).shuffle(src)
    for i, f in enumerate(src[:n]):
        shutil.copy(f, os.path.join(out, f'still-{i + 1}.png'))
    for f in os.listdir(out):
        if f.startswith('_turn'): os.remove(os.path.join(out, f))
    open(os.path.join(out, 'prompt.md'), 'w').write(
        f"You see {n} grey clay renders of one 3D model: " + ', '.join(f'still-{i + 1}.png' for i in range(n)) + ".\n"
        "For each still, name the real object it shows as exactly as you can (kind, make, model, era). Answer from the picture only.\n"
        "Then list the 5 biggest faults: where the model differs from the real object.\n"
        'Reply as JSON: {"stills": {"still-1.png": "<guess>", ...}, "faults": ["...", "...", "...", "...", "..."]}\n')
    print(f'MODEL.blind.stills {n} unlabelled stills and prompt.md in {out}: give them to an agent told nothing about the object')
    sys.exit(0)
A = json.load(open(a['--answers'])); truth = [w.split('|') for w in a['--truth'].lower().split(',')]
right = 0
for k, g in sorted(A['stills'].items()):
    ok = all(any(alt in g.lower() for alt in w) for w in truth); right += ok
    print(f"MODEL.blind.{k} guess={g!r} {'right' if ok else 'wrong'}")
n = len(A['stills']); pct = 100 * right / max(n, 1); nf = len(A.get('faults', []))
ok = n >= 5 and pct >= 80 and nf >= 5
print(f"MODEL.blind right={right}/{n} ({pct:.0f}% >= 80) faults={nf} (>= 5) {'PASS' if ok else 'FAIL'}")
sys.exit(0 if ok else 1)
