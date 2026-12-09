# Gate proof: the v2 orchard passes, v1 and test10 fail on their own mistakes

Measured 08/12/2026 on this Mac, 480×854. Re-run all of it with `sh my-styles/why-toon/world/tools/gate-proof.sh` (about 4 min, run it in the background). Raw results: `films/why-toon-test/harvest/gate/<name>/result.json`; frames and masks beside them.

## Result

| Build | How it was measured | Checks passed | Gate |
|---|---|---|---|
| **v2 orchard, rebuilt through the engine** (`places/orchard`) | `tools/gate.mjs orchard` | **22 / 22** | **PASS** |
| v1 (`films/why-toon-test/world10`) | its delivered `out/new.mp4` + its page's STATS + its main.js (`tools/legacy.mjs`) | 6 / 22 | FAIL |
| test10 set (`world10/old`: test10's set flown on the same path) | its delivered `out/old.mp4` + STATS + main.js | 7 / 22 | FAIL |
| v2 orchard with the ink set to `#000000` (scratch copy of the engine) | `tools/gate.mjs` on the copy | 20 / 22 | FAIL (ink only) |

v1 and test10 cannot be rebuilt through the engine at all, which is the first line of defence: the engine has no ink colour to set (v1's red-brown), no AO switch (test10's AO off), no way for a place to add a light (v1's hero spotlight: `tools/lint.mjs`), and the kit only arrives counted (`env.kit`). So they are measured from what they delivered. Both fly the same camera path (`world10/path.js`), so probe 1.5 / 5 / 6.5 / 9.5 s are the same moments in all three films.

![v1 · test10 set · engine orchard at 1.5 / 5 / 6.5 / 9.5 s](../../../films/why-toon-test/harvest/key4-v1-test10-engine.jpg)

## Each past mistake, and the check that caught it

| Past mistake | Caught by | Value (bad → v2) |
|---|---|---|
| v1 too dark | brightness floors, all four probes | 35.9 / 72.9 / 87.8 / 27.6 → 39.6 / 82.4 / 100.2 / 32.9 |
| v1 grey flat middle | colour in the flight (5 s, 6.5 s) | 25.8 / 25.3 → 35.5 / 39.3 |
| v1 brown ink read red next to green | ink colour | #3d2a2c hue 354° → #352834 hue 305° |
| v1 tunnel carved into the hero crown | lens clearance | 0.276 m → 0.489 m |
| v1 shadowless spotlight on the hero | hero in the real sun (not measurable on v1); a place can no longer add a light (lint, `tools/test.mjs`) | n/m → 0.072 m |
| test10 plain blocky shapes | triangles; craft-kit shaping tools called | 0.82 M → 9.13 M; 0 → 10 |
| test10 oranges tinted salmon by dawn light | subject colour at the push-in | hue 12.7° (drift −18.4°), sat 0.62 → 29.6° (−1.5°), 0.99 |
| test10 GTAO off (glow sprites turned square) | GTAO on; the engine hides every sprite, card and glass from the AO pass by itself | off → on |
| test10 night too dark | brightness, probe 1 | 31.0 → 39.6 |
| black ink (counterfactual) | ink colour; ink on screen never black | #000000; 42.3 % of ink px below luma 12 → 9.4 % |

## Every check

| check | need | v2 orchard via engine | v1 (world10) | test10 set | orchard + black ink |
|---|---|---|---|---|---|
| brightness, probe 1 (establish, 1.5 s) | mean luma ≥ 37.6 | ✅ 39.6 | ❌ 35.9 | ❌ 31.0 | ✅ 39.5 |
| brightness, probe 2 (flight, 5 s) | mean luma ≥ 77.8 | ✅ 82.4 | ❌ 72.9 | ✅ 85.2 | ✅ 82.2 |
| brightness, probe 3 (flight, 6.5 s) | mean luma ≥ 94.6 | ✅ 100.2 | ❌ 87.8 | ✅ 113.4 | ✅ 100.1 |
| brightness, probe 4 (push, 9.5 s) | mean luma ≥ 31.4 | ✅ 32.9 | ❌ 27.6 | ✅ 129.9 | ✅ 32.6 |
| colour in the flight, probe 2 (5 s) | colourfulness ≥ 30.0 | ✅ 35.5 | ❌ 25.8 | ✅ 39.0 | ✅ 35.6 |
| colour in the flight, probe 3 (6.5 s) | colourfulness ≥ 30.0 | ✅ 39.3 | ❌ 25.3 | ✅ 35.7 | ✅ 39.3 |
| subject colour, probe 4 (9.5 s, "orange peel") | /drift/ ≤ 8°, sat ≥ 0.75 | ✅ hue 29.6° (drift -1.5°), sat 0.99 | ✅ hue 26.0° (drift -5.2°), sat 0.90 | ❌ hue 12.7° (drift -18.4°), sat 0.62 | ✅ hue 29.6° (drift -1.5°), sat 0.99 |
| ink colour (the hull material) | plum: hue 285–335°, luma ≥ 30 | ✅ #352834: hue 305°, luma 45 | ❌ #3d2a2c: hue 354°, luma 48 | ✅ #3b2233: hue 319°, luma 43 | ❌ #000000: hue 0°, luma 0 |
| ink on screen never black | ≤ 25 % | ✅ 9.4 % of 22873 ink px below luma 12 | ❌ n/m | ❌ n/m | ❌ 42.3 % of 22873 ink px below luma 12 |
| depth layers, probe 2 (5 s) | fore ≥ 0.14 · mid ≥ 0.34 · back ≥ 0.05 | ✅ fore 0.34 · mid 0.57 · back 0.09 | ❌ n/m | ❌ n/m | ✅ fore 0.34 · mid 0.57 · back 0.09 |
| depth layers, probe 3 (6.5 s) | fore ≥ 0.14 · mid ≥ 0.34 · back ≥ 0.05 | ✅ fore 0.23 · mid 0.66 · back 0.11 | ❌ n/m | ❌ n/m | ✅ fore 0.23 · mid 0.66 · back 0.11 |
| hero size at the end | ≥ 0.45 | ✅ 0.60 of frame width | ❌ n/m | ❌ n/m | ✅ 0.60 of frame width |
| triangles | ≥ 2,700,000 | ✅ 9,128,956 | ✅ 9,322,916 | ❌ 822,604 | ✅ 9,128,956 |
| prop kinds | ≥ 12 | ✅ 17 kinds, 37,839 placed | ✅ 16 kinds, 37,910 placed | ❌ n/m | ✅ 17 kinds, 37,839 placed |
| craft-kit shaping tools called | ≥ 4 | ✅ 10: sph, ell, rcone, smin, smax, surfaceNets, netsBudget, paintVerts, lathe, boxUV | ✅ 11: sph, ell, rcone, rbox, smin, smax, netsBudget, surfaceNets, paintVerts, boxUV, lathe | ❌ 0: none | ✅ 10: sph, ell, rcone, smin, smax, surfaceNets, netsBudget, paintVerts, lathe, boxUV |
| GTAO on | on | ✅ True | ✅ True | ❌ False | ✅ True |
| sun casts shadows | on | ✅ True | ✅ True | ✅ True | ✅ True |
| colliders registered | ≥ 1 | ✅ 228 | ❌ n/m | ❌ n/m | ✅ 228 |
| lens clearance from geometry | ≥ 0.3 m | ✅ 0.489 m (frame 300) | ❌ 0.276 m (frame 265) | ❌ n/m | ✅ 0.489 m (frame 300) |
| hero hangs clear of its crown | ≥ 0.05 m | ✅ 0.072 m | ❌ n/m | ❌ n/m | ✅ 0.072 m |
| hero in the real sun | sun ray clear by > 0.0 m | ✅ 0.072 m | ❌ n/m | ❌ n/m | ✅ 0.072 m |
| every spec dressing kind placed in its band | all | ✅ all placed | ❌ n/m | ❌ n/m | ✅ all placed |

n/m = not measurable: the film was not built through the engine, so it has no mask pass or report for that check. A check that cannot be measured fails.

## Limits (say them before trusting the gate)

- **Depth layers, hero size, ink on screen, hero clearance, colliders** have no real failing film behind their threshold (legacy films have no mask pass). Their floors are a fraction of v2's value (written in `tools/thresholds.json`); only the ink-on-screen one is backed by a counterfactual. Treat them as doc-level until a bad world trips or slips past them.
- **Subject colour is gated at the push-in only.** v2's own small far fruit drift −31° at 5 s (cool shadow ramp plus haze): v2 is the bar, so that is not gated. A new world should keep its subject big and lit when it matters.
- **Brightness floors come from one light curve** (night → dawn → first sun). A world with another curve (all night, noon) has no approved reference yet; `engine/spec.js` refuses any light state other than night, dawn and sun until one is measured.
- **The clearance checks trust the place's colliders.** A place that registers none fails (`colliders registered`); a place that registers too few can pass. PIPELINE.md says what must be a collider.
- **Soft blob crowns** (a v2 leftover) are not measured by any check.
