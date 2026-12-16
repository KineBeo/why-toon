# F4 View a clay model
Kai rotates a vehicle or hero model, picks a version, and knows whether the shape is right.

## Sub-features
Clay model with `lod1`; version select; camera buttons; turntable (off by default, T, pauses while the hand is on the model); no timecode, fps, scrub, speed or loop; status refused while an old version is shown.

## How to get to it (user POV)
Board, Models filter, click `hero/taxi` or `vehicle/car-seed-1`.

## Driving it with Playwright
`scripts/run.sh F4`. Mouse down and move on the stage frame; stillness is measured as the mean pixel difference between two snapshots.

## Gotchas
OrbitControls damping coasts about 3 s after the pointer stops, so F4.3b polls until the picture is still (up to 8 s) rather than measuring at once. The camera-kept-on-version-change part of F4.2 is not measured (no camera readout on the stage); the check only proves the version swap works and the camera buttons still act.
