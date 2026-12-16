# Review (Capability 1) handoff, branch creator-review-ux

Builder output, not yet tested by the separate tester. Capability 2 (character building) code in `app.js` is untouched; only the shared chrome around it changed (one header, one theme button).

## What changed per feature

| Feature | Change |
|---|---|
| F1 overview | One header for every tab (Review, Shots, Characters, `?` help, theme). Progress `x/36 reviewed` with a 4-colour bar and an approved count. Shot chips `s6 0/6` in natural order (s2 before s10). Cards grouped by shot under sticky headers, coloured status border, poster (clay render for models, a frame captured the first time a take is opened, initials before that), step in words, who and when, the Retake note on the card, `NEW` when the version changed since the last decision. Filters and the open card live in the URL (reload, back and forward work). Empty filter says so and offers Show all. A failed catalog shows a blocking banner with Retry; the mock data is gone. Narrow screens scroll the columns sideways. |
| F2 status | One main way: the status buttons (or keys 1 to 4) in the viewer, each change with a 5 s Undo toast. Drag stays as the second way and drops anywhere on a column, with a message when dropped outside or on the same column. Retake needs a note (button disabled until there is text, the server refuses an empty one), shows a `n / 2000` counter, and can start with `frame N:`. Esc closes only the top layer: help, then the note, then the viewer. Keys no longer reach the Creator behind the board (before, typing `r` or `e` in the note randomised or exported a character). `by` is the reviewer name set in the help panel (default `kai`) or `agent` through the API. |
| F3 take | The stage iframe sits between the top bar and the transport, so nothing is covered. The camera frames the cast and held props over the whole take (or the first frame when the character travels far), never the vehicle. Front, Side, 3/4, Top, Frame buttons (F frames, C cycles). Ghost vehicle on by default for takes with a vehicle (V). Timecode `frame n / N  m:ss.cc  shot f` matches the scrub. Speed 0.1× to 2× works (measured 15 frames in 2 s at 0.25×). Prev and next inside the filter with `n / N`, Auto-next after Approved or Retake. Loading spinner with elapsed seconds, error panel with Retry and Back. |
| F4 model | No frame transport, timecode or fps. Turntable is off by default (T) and pauses while the director orbits. Status buttons refuse to act while an older version is shown (the status file belongs to the latest version). |
| F5 legacy | The timecode no longer reads a 500 ms old frame (the `-1:-29.-24` bug). The legacy scene frames the character with an orbit camera and takes the same speed, loop and view calls. A missing scene shows the error panel with the reason. |
| F6 shot player | Opens as the Shots tab under the shared header; closing it returns to the board. Labels are English. Frame readout uses the same `frame n / N  time  shot f` format. |

## Perf (headless Chrome on Metal, 1600x900; the headless clock caps at 60 Hz)

| Take | Before: draws per second, ms per draw | After |
|---|---|---|
| S2 taxidriver | 60 while playing and 60 while paused, 1.53 ms | 30 while playing (one per new frame), 0 while paused, 1.01 ms |
| S6 worker-a | 60 / 60, 1.09 ms | 30 / 0, 1.29 ms |
| S9 braess | 60 / 60, 0.94 ms | 30 / 0, 1.50 ms |

The picture is the same: the take is 30 fps, so drawing the same pose again added nothing. On a 100 Hz screen the old loop drew 100 times a second. Board first paint went from 1755 ms to about 250 ms (it no longer waits for the Creator to boot). Opening a card removes the old iframe, and static files now revalidate by ETag.

Not fixed: legacy takes cost about 54 ms per draw (18 fps) in the S3 scene because the whole previs world is evaluated each frame (`shot-frame.js` draw: `G.setState` plus `WORLD_RENDER`). That needs a scene-side change.

## Not done

- No version compare (A/B) for takes, no loop in/out marks, no notes pinned on the timeline.
- Posters for takes appear only after the take was opened once on that browser (stored in localStorage).
- Undo writes a second `status.json`; a Retake already appended to the dailies `notes.json` stays there.
- Shot player layout and controls are unchanged apart from labels, placement and the frame readout.

See `AX.md` for the agent API and test ids.
