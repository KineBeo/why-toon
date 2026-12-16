# Shot player: notes for the orchestrator

The Creator's "Phát shot" view (`shot-player.js`, `shot-frame.html`, `shot-frame.js`, the `/creator-api/shots` route in `serve.mjs`) plays a film's previs scene live. It never edits a scene file. Below are the hooks it needs, and the scene-side changes that would make it sturdier.

## Which scene plays a shot

`FILM/production/animation/player-scenes.json` decides. The order is:

1. `?scene=<film folder>` in the Creator URL;
2. `prefer` (`previs/v3/anim-shared`) for every shot, once that folder has a `scene.js`;
3. `shots[<shot>]` (S6 is `previs/v3/world-fresh-s6`);
4. `fallback` (`previs/v3/world-pilot-all`).

The header shows "Cảnh previs diễn xuất: <folder>" so the scene is not mistaken for the Stuttgart production set.

## What the player reads from a scene (the contract today)

- `window.READY`, `window.DBG = { scene, camera, setState, CASTR, P }`, `window.WORLD_RENDER(t, st)`.
- One frame is drawn as `st = DBG.setState(x); WORLD_RENDER(x / FPS, st)`, the same two calls `renderFrame` makes, without the capture.
- Characters come from `CASTR.C[id].rig.root` and `CASTR.C[id].body.parts.loose`. Extras come from `CASTR.EX[i].d.rig.root`.
- The scene's renderer is the renderer of the first `EffectComposer` that adds a pass (the look's post chain). Light mode replaces `EffectComposer.render` of that renderer with a direct draw.
- Every GLB loaded through `GLTFLoader` is recorded. Light mode swaps in the geometry of a sibling `lod-2.glb`, matched by mesh name.

When `anim-shared/PLAYER-API.md` lands, `shot-frame.js` should switch to it. The only part to change is its "load the scene" block and `collect()`.

## Requested scene-side changes (not made here)

1. **Expose `cars` in `window.DBG`.** Today the player finds car roots by their four 0.33 m wheel cylinders. It assumes they are in scene.js build order: data.json cars first, then the cars that motion-cars.json adds. One word in scene.js (`window.DBG = { …, cars }`) would remove this guess. The player warns when the counts differ.
2. **Hard-coded `/films/why-more-road-worse-traffic/` URLs in scene.js** (`V3`, `R` in the WORLD RUN block). Because of them, a film is playable only from inside the lemo library, under its own folder name. `/creator-api/shots` returns `url: null` for a film outside the library, and the UI says so.
3. **Passed hero vehicles.** No version has passed its tester yet: taxi v007 to v011 and truck v004 to v010 are all `status: review`, and truck v011 has no status.json. So every vehicle uses the scene's own model, and S6 uses truck v004 as the scene loads it. Once a version passes, the player swaps it in:
   - if the car already carries a GLB of that asset, it swaps geometry by mesh name, which keeps the door and wheel pivots;
   - otherwise it hides the previs body and puts the model on the route point.
   This path has not run yet. The accepted status values are `pass`, `passed`, `approved`, `tester-pass`, `tested`, `ok`, or `tester: pass`. The orchestrator should confirm the status.json schema the Asset tester writes.
4. **No 2D overlays.** The player does not draw the scene's 2D overlays (flow lines, clocks, roof, BOOM, captions). They are drawn into the capture canvas inside `renderFrame` only.

## Smoke (one headless Chrome load, 16/12)

Headless Chrome on Apple M5 (ANGLE Metal), 1440x900 window, S6 in world-fresh-s6. The scene loaded in 6.7 s with no page errors. The frame found 8 characters, 14 extras, 331 car groups and 1 GLB (truck v004). The 480x854 buffer runs at pixel ratio 1.

| Mode | Frames played | FPS | ms per frame |
|---|---|---|---|
| Light (default) | 90 in 4 s | 9 | 117 |
| Light + onion skin ±3 | 15 in 3 s | 2 | 644 |
| Full look | 48 in 4 s | 4 | 224 |

**Below target: 9 FPS, not 30.** Light mode removes the post chain, but each frame is still the scene's own `setState` + `WORLD_RENDER`. `WORLD_RENDER` walks the whole scene every frame (`scene.traverse` for shadows) and runs the camera-inside assert. `setState` poses every cast member and the extras, including those not in the shot. Not split or tuned here (no browser tuning loops). The tester or the next step should time `setState` and `WORLD_RENDER` apart. Likely fixes on the player side: pose only the characters in the shot, and skip the shadow traverse when nothing changed. Both need scene hooks, which `anim-shared/PLAYER-API.md` should provide.

**331 car groups against 330 listed cars.** One extra group matches the wheel signature, so the vehicle hide buttons may be off by one after that group. Fix: request 1 (expose `cars`).

Headless Chrome is not Kai's Mac. The 100 Hz target must be measured by the tester on the real screen.
