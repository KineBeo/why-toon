# PLAYER-API: playing take-v1 shots in the Creator shot player

`take-player.js` is one ES module with no film paths. It turns take-v1 files (`../TAKE-FORMAT.md`) into poses on why-toon rigs. The Creator gives it the film root, the cast and the scene objects.

## 1. Build the cast from a shot manifest

```js
import { makeTakePlayer } from '<core>/production/animation/tools/take-player.js';
const FILM = '<film root URL>/';                       // a parameter, never baked in
const J = p => fetch(new URL(p, FILM)).then(r => r.json());
const cur = await J(`production/animation/assembly/${shot}/current.json`);          // { "version": "v001" }
const man = await J(`production/animation/assembly/${shot}/${cur.version}/manifest.json`);
const TP = makeTakePlayer({
  THREE,
  anchor:  name => name === 'truck' ? truckGroup : name === 'taxi' ? taxiGroup : null,   // vehicle root groups (route transform)
  sockets: name => name === 'truck' ? truckSockets : null,                               // the vehicle's sockets.json
  prop:    id   => props[id] || null,                                                    // scene prop ids; take keys are snake_case (barrier_1 -> 'barrier-1' is tried too)
  node:    (anchorName, nodeName) => truckModel.getObjectByName(nodeName),               // door pivots: 'pivot-door-l', 'pivot-door-r'
});
for (const L of man.layers) if (L.format === 'take-v1') TP.add(await J(L.path));
```

`man.layers[]` is one entry per character in the shot: `character`, `cast` (the Creator cast file), `step`, `version`, `path`, `sha256`, `format` (`take-v1` or `legacy`). Build each cast with why-toon `engine/dress.js` from `L.cast`, as today. A `legacy` layer is not playable by this player; leave that character in its rest pose or hide it.

The cast object the player needs per character is `{ rig, body, ft? }`: `rig` and `body` from `dress()`, `ft` only if you use face in-betweens.

## 2. Step a frame

```js
function frame(f) {                                    // scene frame, 30 fps
  for (const id of TP.inShot(f, shot)) TP.pose(id, cast[id], f, shot);   // only characters whose take covers f
  TP.poseProps(f);                                     // props and door nodes of those takes
}
```

- `TP.pose(id, castMember, f, shot)` calls `rig.setBody`, `rig.setLimbs`, rebuilds the arm curves through the elbow points, `body.update`, and sets the face. It returns the sample (`root`, `yaw`, `body`, `head`, `hands`, `feet`, `face`) or `null`.
- `TP.poseProps(f)` places each take's props in its anchor frame and turns the door nodes. Call it after the vehicles are placed for frame `f`: points in the truck or taxi frame follow the vehicle's current transform.
- Vehicles are not in takes. Place `truckGroup` and `taxiGroup` from the film's vehicle paths before `frame(f)`.

## 3. Hooks for speed (the Creator runs at 9 FPS today)

| hook | use |
|---|---|
| `TP.inShot(f, shot)` | the list of characters to pose. Hide every other cast member once per shot change (`rig.root.visible = false`), and skip them every frame. |
| `TP.takeAt(id, f, shot)` | the take that owns `id` at `f`, or `null`; check it before you touch a character |
| `TP.sample(take, f)` | numbers only, no rig calls; for scrubbing previews, probes, or posing a proxy |
| `TP.overlay(id, f)` | background passers: keyed weights for the procedural walker (`swing_scale`, `look.w`, `phone.hand`, `phone.head`); the walker code stays in the scene |
| `TP.evalKeys(keys, f, interp)` | the key evaluator alone |

- The player never touches lights, materials, `castShadow` or the shadow map. Set `castShadow` once when the cast is built, and the shadow camera once per shot. Do not rebuild them per frame.
- `body.update` rebuilds the four limb tubes; that is the main per-character cost. Pose only `inShot` characters, and pose only when `f` changes.
- The player is stateless in `f`: any frame gives the same pose when played alone, so scrubbing and skipping frames are safe.

## 4. Sockets and vehicles

A truck take stores points from its seat socket in the truck frame. A new truck model with the same socket names (`socket-seat-driver`, `socket-seat-right-1..3`, `socket-seat-bed-1`, `socket-step-l/-r`) moves every point with it; pass its `sockets.json` to `sockets`. Socket lookup: `TP.takes.get(id)[0].anchor` names the socket a take hangs from.
