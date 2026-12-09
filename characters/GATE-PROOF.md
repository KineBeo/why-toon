# Character gate: mutation proof

Every check was run on a clean input and on a copy with one seeded fault (a mutant). A check counts only if it passes on the clean input and fails on its mutant. Mutation score: **113/113 mutants caught**.

Run it again: `node my-styles/why-toon/characters/tools/proof.mjs [layer or check name]` from the library root (about 12 minutes; the browser layers take most of it).

"clean (bar override)" marks a check that fails on the approved Dutch shot for a real reason (listed in the report); its clean input is the Dutch shot with the bar loosened to Dutch's own measured value, and its mutant must still fail that loosened bar.

| shot | layer | check | bar | seeded fault (mutant) | clean | mutant | caught |
|---|---|---|---|---|---|---|---|
| die-bitch | L0 | unknown track, field, part or palette names | 0 | track "lean" misspelt "leen" | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | wrong units or types | 0 | a yaw key written in degrees (52 instead of 0.9) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | keys out of time order | 0 | a yaw key at 1.0 s after one at 1.95 s | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | face code without a decal | 0 | face code R16 typed R99 | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | face code without a decal | 0 | the baby face shape given eyes 3 x the adult size (range 0.7 to 1.4) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | face code without a decal | 0 | one blink texture of the cast face shape deleted (faces/tex/adult/R22_b.png) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | face code without a decal | 0 | the cast names a face shape that does not exist ("giant") | 0 pass | 16 FAIL | yes |
| die-bitch | L0 | unknown track, field, part or palette names | 0 | the adult archetype default hair names a palette colour that does not exist ("hair-purple") | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | time names a voice mark | 0 | time "Die-0.03" typed "Dye-0.03" | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | socket or contact names a point | 0 | support hand told to hold "guardd" | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | unknown track, field, part or palette names | 0 | the cast names a shirt part that does not exist ("camoo") | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | unknown track, field, part or palette names | 0 | the cast names a palette colour that does not exist ("bandana-purple") | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | socket or contact names a point | 0 | a part attaches to a rig socket that does not exist ("tail") | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | wrong units or types | 0 | the die-bitch clip no longer lists the adult body type (composition) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | wrong units or types | 0 | the AK needs a body 1.7 m tall, the cast is 1.65 m (composition) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | prop without declared size | 0 | prop loses its realSize | 0 pass | 1 FAIL | yes |
| die-bitch | L1 | no style-rule number | 0 | a tolerance of 0.05 written into a contact | 0 pass | 1 FAIL | yes |
| die-bitch | L1 | no character-specific value in engine | 0 | Dutch's camo green #6f7a4a pasted into toon.js | 0 pass | 1 FAIL | yes |
| die-bitch | L1 | every threshold carries a src | 0 | src deleted from the footSkate threshold | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | wrong units or types | 0 | an adult cast with headSize 1.5 (Kai found this one slipped through) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | wrong units or types | 0 | a 1.5 x bigger head declared as an adult (proportion override above the adult range) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | wrong units or types | 0 | the unit deleted from a style rule | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | wrong units or types | 0 | a style rule moved outside its own range (breathing period 9 s against range 2-6) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | wrong units or types | 0 | an outline weight moved outside its range (head thickMeshUnits 0.5 against 0.0625-0.25) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | wrong units or types | 0 | a part size moved outside its range (boot soleHeight 0.2 m against 0.009-0.036) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | wrong units or types | 0 | a head or torso shape value moved outside its range (torso profileTaper 0.6 against 0.05-0.3) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | unknown track, field, part or palette names | 0 | the cast overrides a boot size to a value outside the part range (soleHeight 0.2 against 0.009-0.036) | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | unknown track, field, part or palette names | 0 | the cast names an archetype that does not exist ("giant") | 0 pass | 1 FAIL | yes |
| die-bitch | L0 | unknown track, field, part or palette names | 0 | the archetype chain loops (adult extends child) | 0 pass | 2 FAIL | yes |
| die-bitch | L0 | unknown track, field, part or palette names | 0 | a style rule name misspelt in style/acting.json ("periodSec") | 0 pass | 1 FAIL | yes |
| die-bitch | L1 | no character-specific value in engine | 0 | the leg proportion 0.46 written into rig.js instead of read from the style | 0 pass | 1 FAIL | yes |
| die-bitch | L1 | every threshold carries a src | 0 | the guards line deleted from the footSkate threshold | 0 pass | 1 FAIL | yes |
| die-bitch | L2 | contacts: hand stays on its prop point | <= 0.01 m | grip socket moved 5 cm | 6.3e-16 m pass | 0.0500 m FAIL | yes |
| die-bitch | L2 | reach: arm no longer | <= 1.2 | support hand sent 1.6 arm lengths from the shoulder | 0.9591x pass (bar override) | 1.63x FAIL | yes |
| die-bitch | L2 | reach: leg no longer | <= 1.05 | stance spread 2.9 hip widths, 0.6 m stagger | 1.02x pass (bar override) | 1.10x FAIL | yes |
| die-bitch | L2 | contacts: planted foot on the ground | <= 0.01 m | a 10 cm hop inside a planted interval | 0 m pass | 0.0700 m FAIL | yes |
| die-bitch | L2 | foot skating | <= 0.015 m | stagger changed 0.24 m inside a planted interval | 0.0098 m pass | 0.1191 m FAIL | yes |
| die-bitch | L2 | joint limits | <= 0.5 deg | head turned 2.0 rad (115 deg) on the neck | 0 deg pass | 34.59 deg FAIL | yes |
| die-bitch | L2 | pops: joint angular speed | <= 380 deg/s | torso leans 0.9 rad in one frame at 1.0 s, no snap | 302 deg/s pass | 1546 deg/s FAIL | yes |
| die-bitch | L2 | pops: elbow swing | <= 2.2 arm/s | gun hand jumps 0.7 arm lengths in one frame at 1.0 s | 1.72 arm/s pass | 11.12 arm/s FAIL | yes |
| die-bitch | L2 | volume: sx*sy*sz stays 1 | <= 0.005 | head squash 1.3 without volume kept (scale 1,s,1) | 3.3e-16 pass | 0.1800 FAIL | yes |
| die-bitch | L2 | interpenetration: deepest capsule overlap | <= 0.06 m | gun pulled into the belly (hand 0.4 arm lengths below and 0.05 ahead of the shoulder) | 7.8e-4 m pass (bar override) | 0.0716 m FAIL | yes |
| die-bitch | L2 | interpenetration: prop above ground | <= 0 m | gun hand 2 arm lengths below the shoulder with the barrel aimed down | 0 m pass | 0.5996 m FAIL | yes |
| die-bitch | L2 | floating point | == 0 | staging spot 1e6 m away | 0 pass | 6000 FAIL | yes |
| die-bitch | L2 | camera: head inside the safe frame | >= 0.95 | every camera key aimed 1.4 m to the side | 1.00 pass | 0 FAIL | yes |
| die-bitch | L2 | camera: whips last | == 0 | a snap whip of 3 frames (2.95 to 3.05 s) | 0 pass (bar override) | 1.00 FAIL | yes |
| die-bitch | L2 | camera: face decal faces the camera | <= 60 deg | camera swung round to look at the back of the head | 36.02 deg pass | 168 deg FAIL | yes |
| die-bitch | L2 | event timing: tied event | <= 1 frame | burst 3 frames late (tch+0.27) | 0 frames pass | 3.00 frames FAIL | yes |
| die-bitch | L2 | event timing: voice marks rise | == 0 | marks "bitch" and "end" swapped | 0 pass | 2.00 FAIL | yes |
| die-bitch | L2 | prop scale | <= 0.02 | declared size 0.97 m for a 0.877 m gun (prop 10 % off) | 0.0176 pass | 0.0800 FAIL | yes |
| die-bitch | L2 | look: every cast builds | == 0 findings, built == all | chest rig part loses its vestScale size, so the vest lathe is NaN (the review F2 fault: L0-L3 never built the look) | built 103/103 pass | built 69/103 FAIL | yes |
| die-bitch | L2 | look: every cast builds | == 0 findings, built == all | a cast file naming an archetype that does not exist, checked with L2 only (it must not pass unbuilt) | built 103/103 pass | built 102/103 FAIL | yes |
| die-bitch | L3 | retarget | == 0 | support-hand point 20 cm farther out: short arms cannot reach it | 0 pass (bar override) | 2.00 FAIL | yes |
| die-bitch | L3 | retarget | == 0 | the adult armScale range widened to 0.6 (L3 samples every corner of the range, so short arms are tried) | 0 pass (bar override) | 16.00 FAIL | yes |
| die-bitch | L3 | time scaling | <= 1e-9 s | burst time typed as a number (4.79) instead of tch+0.17 | 0 s pass | 0.5000 s FAIL | yes |
| die-bitch | L4 | render probe: no empty or black frame | >= 45 | the composer render call removed | 73.416 pass | 0 FAIL | yes |
| die-bitch | L4 | render probe: frame has contrast | >= 33 | canvas contrast filter 0.05 | 44.068 pass | 2.233 FAIL | yes |
| die-bitch | L4 | render probe: subject mask share | >= 0.13 | camera 30 m away on every key | 0.183 pass | 0.000 FAIL | yes |
| die-bitch | L4 | render probe: shadow-side ink | >= 1.5 | ink hull thickness the same on both sides | 1.926 pass | 1.026 FAIL | yes |
| die-bitch | L4 | audio: integrated loudness | -14 +/- 1 | a delivered film whose audio skipped the master, 6 LU too quiet (-20 LUFS) | -14.000 LUFS pass | -18.400 LUFS FAIL | yes |
| die-bitch | L4 | audio: true peak | <= -1 | a delivered film mastered to a -0.1 dB ceiling instead of the limiter | -1.700 dBFS pass (bar override) | 0.100 dBFS FAIL | yes |
| die-bitch | L4 | audio: every sound onset | <= 1 frame | rack sound 3 frames late | 0.527 frames pass | 1.711 frames FAIL | yes |
| drive-drift | L0 | wrong units or types | 0 | a baby put in the Aventador: its seated reach does not fit the wheel and pedals (composition) | 0 pass | 4 FAIL | yes |
| drive-drift | L2 | contacts: hand stays on its prop point | <= 0.01 m | right hand sent to the left grip of the steering wheel | 0 m pass | 0.3400 m FAIL | yes |
| drive-drift | L2 | mount: hip joints sit on the mount socket | <= 0.01 m | the engine stops pinning the hips to the seat (root at the socket, hips at standing height) | 6.2e-14 m pass | 0.7819 m FAIL | yes |
| drive-drift | L2 | interpenetration: body capsules vs prop solids | <= 0.01 m | seat socket lowered 12 cm: the body sinks into the car floor | 0 m pass | 0.0940 m FAIL | yes |
| drive-drift | L2 | vehicle: every tyre touches the road | <= 0.01 m | front-left hub raised 6 cm: that tyre floats | 7.6e-4 m, checked 300 frames x 4 wheels pass | 0.0607 m, checked 300 frames x 4 wheels FAIL | yes |
| drive-drift | L2 | vehicle: wheel spin times radius | <= 0.01 m/frame | the engine spins the wheels at half of v/r | 2.5e-6 m, checked 299 frames x 4 wheels pass | 0.3167 m, checked 299 frames x 4 wheels FAIL | yes |
| drive-drift | L2 | vehicle: drift slip angle inside | <= 0 deg | slip peak 0.9 rad (52 deg) against the declared 25-40 deg | 0 deg, checked 246 frames pass | 11.57 deg, checked 246 frames FAIL | yes |
| drive-drift | L2 | camera: prop centre inside the safe frame | >= 0.95 | every drive camera key aimed 6 m to the side of the car | 1.00 pass | 0 FAIL | yes |
| drive-drift | L2 | camera: prop whole inside the frame | >= 0.8 | every drive camera key pulled in to 40 % of its distance: the car is cropped on most frames | 0.8100 pass | 0 FAIL | yes |
| drive-drift | L2 | vehicle: every tyre touches the road | <= 0.01 m | propMotion removed from the vehicle shot: no frame carries a moving car, so nothing is checked | 7.6e-4 m, checked 300 frames x 4 wheels pass | 0 m, checked 0 frames x 0 wheels FAIL | yes |
| drive-drift | L2 | vehicle: wheel spin times radius | <= 0.01 m/frame | propMotion removed from the vehicle shot: no frame carries a moving car, so nothing is checked | 2.5e-6 m, checked 299 frames x 4 wheels pass | 0 m, checked 0 frames x 0 wheels FAIL | yes |
| drive-drift | L2 | vehicle: drift slip angle inside | <= 0 deg | propMotion removed from the vehicle shot: no frame carries a moving car, so nothing is checked | 0 deg, checked 246 frames pass | 0 deg, checked 0 frames FAIL | yes |
| drive-drift | L2 | vehicle: longitudinal acceleration | <= 1.2 g | launch to 18.5 m/s in 0.8 s (about 2.4 g) against the style maximum 1.2 g | 0.9573 g, checked 296 frames pass | 2.36 g, checked 296 frames FAIL | yes |
| drive-drift | L2 | vehicle: every tyre touches the road | <= 0.01 m | the rear tyre mesh sculpted 4 cm smaller than its rig radius (geometry, not the rig, sinks the check) | 7.6e-4 m, checked 300 frames x 4 wheels pass | 0.0407 m, checked 300 frames x 4 wheels FAIL | yes |
| drive-drift | L4 | audio: every sound onset | <= 1 frame | tyre screech 3 frames after the flick | 0.089 frames pass | 2.974 frames FAIL | yes |
| axe-chop | L0 | wrong units or types | 0 | a baby given the felling axe (composition: the axe is for adult and elder only) | 0 pass | 3 FAIL | yes |
| axe-chop | L2 | fell: both hands on the axe handle mesh | <= 0.035 m | lead-hand grip socket moved 8 cm off the handle sideways (the hand follows the socket, the mesh does not) | 0.0124 m, checked 497 hand-frames pass | 0.0653 m, checked 497 hand-frames FAIL | yes |
| axe-chop | L2 | fell: axe blade edge meets the notch apex | <= 0.025 m | tree moved 15 cm toward the chopper | 0.0137 m, checked 4 impacts x 124 edge vertices pass | 0.1563 m, checked 4 impacts x 124 edge vertices FAIL | yes |
| axe-chop | L2 | foot skating: planted foot drift | <= 0.015 m | stance stagger changed to 30 cm in the middle of the second swing | 0 m pass | 0.1000 m FAIL | yes |
| axe-chop | L2 | fell: notch depth (from the band mesh) never decreases | <= 0.001 m, deepenings == 4 impacts | notch key at the third impact set to 2 cm, below the 6 cm of the second | 0 m drop, checked 315 frames, 4 deepenings to 11.0 cm pass | 0.0058 m drop, checked 315 frames, 17 deepenings to 11.0 cm FAIL | yes |
| axe-chop | L2 | fell: crown tilt (mesh top vs hinge) rises every frame | <= 0.0005 rad, reaches the ground | the engine reverses gravity once the tree passes 0.3 rad: the crown swings back up | 0 rad back, checked 59 frames, peak 89.1 deg pass | 0.0205 rad back, checked 125 frames, peak 19.9 deg FAIL | yes |
| axe-chop | L2 | fell: falling crown never sinks into the ground | <= 0.02 m | the crown crush no longer holds the leaves on the leaf bed: the squashed crown sinks into the ground | 0 m, checked 315 frames x 1641 crown vertices pass | 0.9465 m, checked 315 frames x 1641 crown vertices FAIL | yes |
| axe-chop | L2 | fell: a felled body ends at rest in its declared pose | <= 20 deg, still <= 0.2 deg | the landing capped at 0.9 rad (52 deg): the tree stays propped on its crown | 2.5 deg, moves 0.00 deg over the last 15 frames pass | 35.7 deg, moves 0.00 deg over the last 15 frames FAIL | yes |
| axe-chop | L2 | fell: the felled body bounces the declared number | == 1, 0.4-1.6 x expected | the engine drops the bounce: the trunk stops dead at its rest angle | 1 bounces, rise 2.62 deg = 0.67 x expected 3.92 deg pass | 0 bounces, rise 0.00 deg = 0.00 x expected 3.92 deg FAIL | yes |
| axe-chop | L4 | visibility: subject not hidden by the scene | >= 0.9 of frames at >= 0.7 | a 1.2 x 2.4 m grey box stands halfway between the camera and Hollis on every frame | 1.000 of 63 frames, least 0.797 at f200 pass | 0 of 63 frames, least 0 at f40 FAIL | yes |
| axe-chop | L4 | audio: every sound onset | <= 1 frame | the creak 3 frames after its creak event | 0.088 frames pass | 2.211 frames FAIL | yes |
| axe-chop | L2 | fell: crown touches the ground within 1 frame | <= 1 frame | land mark 0.1 s (3 frames) after the crown reaches the ground | 0.2300 frames, touch f248 pass | 2.7700 frames, touch f248 FAIL | yes |
| axe-chop | L2 | fell: the tree falls away from the chopper | >= 0.7 | tree turned 180 deg: the notch faces away and the crown falls toward the chopper | 0.9905 pass | -0.9905 FAIL | yes |
| axe-chop | L2 | fell: the tree (standing or falling) never cuts into the character | <= 0.01 m | tree moved 0.9 m toward the chopper: the trunk stands in his body | 0 m, checked 15750 capsule points pass | 0.4479 m, checked 15750 capsule points FAIL | yes |
| axe-chop | L2 | camera: chopper and the tree | >= 0.6 | every chop camera key pulled in to half its distance | 0.6571, checked 315 frames x 21 points pass | 0, checked 315 frames x 21 points FAIL | yes |
| axe-chop | L2 | fell: a felled world prop is checked | >= 1 tree | worldProps removed from the shot: no tree is built, so nothing is checked | checked 1 trees pass | checked 0 trees FAIL | yes |
| axe-chop | L4 | audio: every sound onset | <= 1 frame | axe thunk and chips 3 frames after every impact | 0.088 frames pass | 2.917 frames FAIL | yes |
| drive-drift | CAR | M1 clearcoat on the rendered paint | >= 0.01, strips >= 2 | clearcoat switched off in the design | 0.2276 pass | 0.0000 FAIL | yes |
| drive-drift | CAR | S1 silhouette IoU vs blueprint | >= 0.95 | the roof line traced 12 % low (side profile top x 0.88) | 0.9586 pass | 0.8545 FAIL | yes |
| drive-drift | CAR | S6 panel gaps on the rendered close-up | >= 2 | every panel gap filled (gap strokes removed from the design) | 11.6491 pass | 0.0000 FAIL | yes |
| drive-drift | CAR | R2 numbers of the design with unit and src | == 0 | a bare number added to the wing (no unit, no src) | 0.0000 pass | 1.0000 FAIL | yes |
| drive-drift | CAR | R2 numbers of the design with unit and src | == 0 | a material number left under a blanket measured:false header (no leaf of its own) | 0.0000 pass | 1.0000 FAIL | yes |
| drive-drift | CAR | C3 paint variants: mesh hash equals the base | == 0 | the Verde paint variant also stretches the wing | 0.0000 pass | 1.0000 FAIL | yes |
| drive-drift | CAR | R5 one wheel size | <= 0.002 | the tyre mesh mounted 4 cm off the hub centre | 0.0000 pass | 0.0400 FAIL | yes |
| drive-drift | CAR | R5 rig json hub vs built tyre mesh centre | <= 0.002 | wheelbase edited in the design without regenerating the rig spec | 0.0000 pass | 0.0500 FAIL | yes |
| drive-drift | CAR | R5 arch opening in the skin mesh vs built tyre | <= 0.02 | the arches cut 8 cm higher than the tyre needs | 0.0008 pass | 0.0800 FAIL | yes |
| drive-drift | CAR | R3 variant files extend the base | <= 10 | the Nero variant copied out as a full file that no longer extends the base | 8.0000 pass | 12.0000 FAIL | yes |
| drive-drift | CAR | S9 clean mesh | == 0 | the end caps of the body left open | 0.0000 pass | 360 FAIL | yes |
| drive-drift | CAR | S2 sizes from the mesh vs the cited sizes | <= 0.01 | the cited length typed 5.0 m (the mesh stays 4.78 m) | 0.0064 pass | 0.0455 FAIL | yes |
| drive-drift | CAR | S5 large panels: shading normal step | <= 2 | every 5th shading normal of the body tipped 0.15 up (a shading streak across the panels) | 0.6373 pass | 3.2840 FAIL | yes |
| drive-drift | CAR | S7 details at the wide shot | == 0 | engine-cover spine made 5 mm (under 1 px at the wide shot) | 0.0000 pass | 4.0000 FAIL | yes |
| drive-drift | CAR | S8 triangles of the whole car | <= 150000 | loft rings tripled (900 rings, over the 150k budget) | 114756 pass | 329492 FAIL | yes |
| drive-drift | CAR | R4 size variants: worst size error | <= 0.005, ground <= 0.01 m | the 1.1x variant keeps the tyres at base size (tyres added to scaleKeep) | 0.0000 pass | 0.0909 FAIL | yes |
| drive-drift | CAR | R6 pure build: two builds of one design | == 0 | the loft jitters each point by a random 0.1 mm (impure build) | 0.0000 pass | 1.0000 FAIL | yes |
| die-bitch | L5 | regression: stills vs golden, worst mean | <= 0.36 | bandana red turned blue in the cast file | 0.353 pass | 8.478 FAIL | yes |
| die-bitch | L5 | regression: stills vs golden, most pixels | <= 1 | bandana red turned blue in the cast file | 0 pass | 32249.000 FAIL | yes |
