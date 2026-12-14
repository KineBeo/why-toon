"""Level order check (AC G14 ORDER): primary, then secondary, then tertiary; each level passes held-out IoU (G5) and crease (G6)
before the next level starts.

usage: python checks/levels.py --report <hero>/report.json [--levels primary,secondary,tertiary]

report.json "levels" is written by `check.sh levels <id> <version>`: one entry per level built, in build order, each with the
check line "MODEL.level.<level> iou_min=.. crease_max_px=.. PASS|FAIL". PASS when every level is there once, in order, and
every line ends in PASS. A missing level (skipped, or stopped after a FAIL) is FAIL.
"""
import json, sys

a = dict(zip(sys.argv[1::2], sys.argv[2::2]))
want = a.get('--levels', 'primary,secondary,tertiary').split(',')
d = json.load(open(a['--report']))
got = d.get('levels', [])
names = [x['level'] for x in got]
bad = []
if names != want[:len(names)]:
    bad.append(f'order {names} is not {want}')
for x in got:
    ok = x['line'].rstrip().endswith('PASS')
    print(f"MODEL.levels.{x['level']} {'PASS' if ok else 'FAIL'} ({x['line'].strip()})")
    if not ok:
        bad.append(f"{x['level']} fails")
miss = [l for l in want if l not in names]
if miss:
    bad.append(f'levels not reached: {miss}')
print(f"MODEL.levels order={'>'.join(names) or 'none'} want={'>'.join(want)} {'PASS' if not bad else 'FAIL ' + '; '.join(bad)}")
sys.exit(0 if not bad else 1)
