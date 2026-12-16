# Take format take-v1

One character, one shot, one `curves.json`. Played by `tools/take-player.js` (one player for every character). A take holds control-rig channels, not player code: the same file plays in the previs scene and in the Creator.

## Top level

| key | meaning |
|---|---|
| `format` | `"take-v1"` |
| `shot`, `character` | `"s6"`, `"worker-a"` |
| `frame_range` | `[first, last]` scene frames the take owns (inclusive) |
| `frame_rate` | 30 |
| `retime` | `null`, or `[[scene_frame, take_frame], ...]`: piecewise linear map from scene time to key time |
| `anchor` | the frame the points live in: `{"object": "world"}`, `{"object": "taxi"}` or `{"object": "truck", "socket": "socket-seat-driver"}` |
| `interp` | default interpolation of every track: `linear`, `spline` (Catmull-Rom) or `step` |
| `tracks` | channel keys (below) |
| `faces` | `[[frame, code, blink 0/1], ...]`, held until the next entry (step) |
| `face_tween` | `true`: the player also calls the cast's face in-betweens (`ft`) |
| `props` | prop paths and node tracks (below) |

## Keys

A key is `[frame, value]` or `[frame, value, ease]`. The ease shapes the segment that ends at that key: `lin`, `step`, `ss`, `io`, `in`, `out`, `os` (overshoot). Without an ease the take's `interp` is used. Frames are take frames (scene frames when `retime` is null).

## Tracks

| track | value | notes |
|---|---|---|
| `visible` | 0 or 1, step | the take drives the character only where 1 |
| `root` | point | the rig root (between the feet, on the floor) |
| `yaw` | radians | root yaw relative to the anchor's yaw |
| `body` | `[crouch, lean, twist, roll, chest_lean, body_squash, squash]` | the why-toon `rig.setBody` numbers |
| `head` | `[yaw, pitch, roll]` | radians, pitch + is down |
| `hand_right`, `hand_left` | point | wrist targets |
| `elbow_right`, `elbow_left` | point | optional; the arm bends through this point |
| `foot_right`, `foot_left` | point | ankle targets |
| `foot_yaw` | `[right, left]` | radians relative to the anchor's yaw |

## Points: root and socket-relative

A point is `[x, y, z]` in the anchor's frame, measured from the anchor socket (truck: +z forward, +x truck left, +y up, metres). A key may instead name another socket: `["@socket-step-r", dx, dy, dz]`. Sockets are read by name from the anchor object's `sockets.json` when the take loads, so a new truck model with the same socket names moves every point with it. A `world` anchor uses scene coordinates.

## Props

`props.<id>` is either (ids are snake_case, `barrier_1`; the player also finds the scene prop `barrier-1`)
- a prop path: `{"keys": [[frame, [x, y, z, qx, qy, qz, qw]], ...], "visible": [[frame, 0/1], ...]}`, a position and a quaternion in the take's anchor frame (a barrier, a pen, a cup); or
- a node track: `{"node": "pivot-door-l", "keys": [[frame, [qx, qy, qz, qw]], ...]}`, the local rotation of a named node of the anchor object (a door).

One prop or door belongs to one take per frame range (`barrier_1`: worker-c; `door_left`: worker-a; `door_right`: worker-d).

## Baked and authored takes

A take converted from a builder's own player is baked: every channel sampled per frame, then keys dropped where linear interpolation stays within 0.5 mm (points) or 0.001 rad. An authored take uses the same tracks with few keys, eases and `spline`.
