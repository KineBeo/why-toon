# Evidence for the numbers in PIPELINE.md

Run from the library root. Re-measured 2026-12-09 unless a section says it was copied.

## 1. L5 worst means (re-measured)
`node my-styles/why-toon/characters/tools/gate.mjs die-bitch --keep-going` and `... die-bitch-swap --keep-going`
```
L2   look: every cast builds with finite geometry and no empty mes built 103/103 == 0 findings, built == allpass
L5   regression: stills vs golden, worst mean pixel diff (11 still 0.348         <= 0.36         pass
L5   regression: stills vs golden, most pixels above 24 levels     0             <= 1            pass
L0 0.0s  L1 0.2s  L2 9.0s  L3 0.2s  L4 21.5s  L5 17.7s
PASS: 40/40 checks pass
---
L2   look: every cast builds with finite geometry and no empty mes built 103/103 == 0 findings, built == allpass
L5   regression: stills vs golden, worst mean pixel diff (3 stills 0.353         <= 0.36         pass
L5   regression: stills vs golden, most pixels above 24 levels     1.000         <= 1            pass
L0 0.0s  L1 0.4s  L2 9.7s  L3 0.1s  L4 17.5s  L5 15.1s
PASS: 37/37 checks pass
```
Earlier runs read 0.356 and 0.357 (PIPELINE.md); the spread between runs is rendering noise (tools/golden/noise.json: 0.35). The bar is 0.36.

## 2. Stills from characters/ against stills from staging (re-measured)
`.venv/bin/python my-styles/why-toon/characters/tools/lib/compare.py <characters stills> <staging stills> 24`, stills at 2.1, 4.6, 7.2 s
```
[{"file": "t_2.1.jpg", "mean": 0.2779761904761905, "big": 0}, {"file": "t_4.6.jpg", "mean": 0.20690053343741868, "big": 0}, {"file": "t_7.2.jpg", "mean": 0.23164357272963831, "big": 0}]
```

## 3. Film against film (control re-measured, film diff copied)
Control: the staging code rendered twice, frames at 2.1, 4.6, 7.2 s, mean absolute pixel difference (re-measured from the saved PNGs, mean of abs(a-b) over RGB):
```
2.1 s 1.54
4.6 s 1.31
7.2 s 0.99
```
Film diff (copied from characters/PHASES.md section Done-when, run of 09/12 01:33; the mp4 pair is not kept): out/die-bitch.mp4 against char-staging/ak.mp4 = 2.58, 1.59, 2.46. Against the staging build rendered now (before the mux): 1.50, 1.30, 1.80 (copied from the same run).

## 4. Census before and after
Before (copied from char-staging PHASES.md Phase 1; the pre-refactor code is not in this folder, so it cannot be re-run): 145 RULE, 38 DATA in engine code.
After (re-measured): `node my-styles/why-toon/characters/tools/census.mjs my-styles/why-toon/characters after`
```
after 2737 { RULE: 0, DATA: 382, DERIVED: 0, GEOMETRY: 1397, MATH: 958 }
```
That count covers the whole folder (parts, casts, style files). The engine-only count is the L1 row, which fails on any RULE or DATA literal in engine files:
```
L1   no style-rule number in cast, acting or props                 0             0               pass
L1   no character-specific value in engine code                    0             0               pass
L1   every threshold carries a src                                 0             0               pass
L0 0.0s  L1 0.2s  L2 9.0s  L3 0.2s  L4 21.5s  L5 17.7s
```

## 5. The 71 baseline rows (re-measured)
`node my-styles/why-toon/characters/tools/compare.mjs`
```

die-bitch: characters vs recorded baseline
PASS: no gate metric is worse than the recorded baseline
71
```
The last number is the count of rows that are same or better than tools/golden/metrics.json; 2 further rows (one look row per shot) are NEW.

## 6. Look row and mutants (re-measured)
```
CAUGHT  L2 look: every cast builds | clean built 103/103 pass | mutant built 69/103 FAIL
CAUGHT  L2 look: every cast builds | clean built 103/103 pass | mutant built 102/103 FAIL
mutation score: 64/64 caught
PASS: 96/96 matrix characters pass L0-L3 (standing idle)
```
Timings of the same run (09/12, gates and proof ran at the same time): die-bitch gate 49s, swap 43s, compare 58s, matrix-gate 31s, proof 257 s.
