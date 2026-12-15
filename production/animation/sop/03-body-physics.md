# 03 Body physics
Goal: make every contact and weight read as plausible: feet plant, balance holds, hands grip, nothing passes through anything.
Input: approved blocking or splined pass, contact set (00). Output: physics-clean publish vNNN plus plausibility report JSON. Done when: plausibility 13 checks, limb-check, cast-contacts and vehicle-check pass and the director sees no contact fault in the 480p shot-camera render.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Foot planting / foot lock
- Meaning: a foot in contact stays fixed in world space until it lifts.
- Why / novices: drift reads as skating; novices let FK hips drag the feet.
- Sub-techniques:
  - Per-foot planted vs traveling decision per frame.
  - Speed threshold to decide plant.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` foot skate (Kimodo 0.05 m / 0.2 m/s), limb-check standing foot <= 2 cm.
- Source: [Unreal, Speed Planting](https://dev.epicgames.com/documentation/en-us/unreal-engine/fix-foot-sliding-with-ik-retargeter-in-unreal-engine) "pin IK Goals in place when they should not be moving"

### K2 Micro-slips
- Meaning: tiny frame-to-frame drift of a planted foot.
- Why / novices: very visible; novices only check large slides.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` planted foot drift < 2 mm per frame.
- Source: [Cursa, balance](https://cursa.app/en/page/character-animation-starter-kit-balance-center-of-gravity-and-ground-contact) "Watch for “micro-slips”: tiny frame-to-frame drifts are very visible."

### K3 Center of gravity over base of support
- Meaning: the CoG projected down must land inside the support polygon.
- Why / novices: outside reads as falling; novices pose limbs without moving the hips.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` CoG inside support polygon on static frames.
- Source: [Cursa, balance](https://cursa.app/en/page/character-animation-starter-kit-balance-center-of-gravity-and-ground-contact) "If that vertical line lands inside the BoS, the pose reads stable."

### K4 Weight shift from the root
- Meaning: move hips/root to shift weight, keep the planted foot fixed.
- Why / novices: novices move feet instead.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` planted foot fixed during root translation.
- Source: [Cursa, balance](https://cursa.app/en/page/character-animation-starter-kit-balance-center-of-gravity-and-ground-contact) "Move the hips/root instead to create the weight shift."

### K5 IK/FK blend (plant weight)
- Meaning: blend IK for contact phases (weight 1) and animated FK when free (0), smoothly.
- Why / novices: hard switches pop; novices use one mode for all.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` no joint jump > 10 deg in one frame at a switch.
- Source: [Vulkan tutorial, foot placement](https://docs.vulkan.org/tutorial/latest/Advanced_glTF/Procedural_Animation_IK/04_foot_placement.html) "A weight of 1.0 uses full IK; 0.0 uses animation."

### K6 Surface alignment
- Meaning: rotate the contact (foot, palm) to the surface normal.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` foot sole normal within 10 deg of ground normal when planted.
- Source: [Vulkan tutorial, foot placement](https://docs.vulkan.org/tutorial/latest/Advanced_glTF/Procedural_Animation_IK/04_foot_placement.html) "rotate the foot joint to align with the smoothed terrain normal."

### K7 Penetration / floating / foot sliding (physics artifacts)
- Meaning: the three standard artifacts of generated or keyed motion.
- Why / novices: experts gate all three every frame.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` existing plausibility checks.
- Source: [PhysDiff, arXiv 2212.02500](https://arxiv.org/abs/2212.02500) "pronounced artifacts such as floating, foot sliding, and ground penetration"

### K8 Grip contact and prop aim
- Meaning: fingers close on the prop surface; the working end of a tool points at its target.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` cast-contacts grip distance, signed prop aim (held-prop tip to its target < 1 cm, angle check).
- Source: [Wikipedia, Inverse kinematics](https://en.wikipedia.org/wiki/Inverse_kinematics) "move the hand of a 3D human model to a desired position and orientation"

### K9 Constraint / space switching for props
- Meaning: a held prop is parented to the hand while held, to the world when put down, with no pop.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` prop world position continuous at switch frame (< 5 mm).
- Source: house rule (this pipeline; no external source confirmed).

### K10 Seated plausibility (vehicle and chair)
- Meaning: pelvis on the seat, spine inside the cabin, lean toward the correct side.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` vehicle-check: body inside vehicle shell, torso lean not across the next seat.
- Source: house rule (this pipeline; no external source confirmed).

### K11 Self- and body-body penetration
- Meaning: limbs not through own torso nor other characters.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` existing checks; exclude own hair and shoes as self.
- Source: house rule (this pipeline; no external source confirmed).

### K12 Joint limits and limb length
- Meaning: no hyperextension or stretching beyond rest.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` existing gates.
- Source: [Wikipedia, Inverse kinematics](https://en.wikipedia.org/wiki/Inverse_kinematics) "move within reasonable anthropomorphic limits"

### K13 Checker validation (mutation test)
- Meaning: prove the checker catches known faults by injecting them.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` 100% of injected faults detected.
- Source: [Wikipedia, Mutation testing](https://en.wikipedia.org/wiki/Mutation_testing) "Mutation testing involves making small changes to the program being tested."

## Anti-patterns, 5 or more
### A1 Prop aim wrong, hand through prop
- Held-prop tip not at its target, hand through the prop. Detect: signed prop aim + penetration 5 mm. Project note: see the film's own AC.
### A2 Driver lean across the cabin
- Left-seat driver leaned to his right over the passenger seat. Detect: vehicle-check lean side. Project note: see the film's own AC.
### A3 Barrier through torso, feet skating on locked roots
- Background characters at 15 m/s root speed with locked roots. Detect: scene SDF penetration, foot skate. Project note: see the film's own AC.
### A4 Self parts counted as scene
- Checker counted own hair and shoe as scene objects. Detect: mutation test with self-contact case. Project note: see the film's own AC.
### A5 Floating legs, 1-frame face jumps
- First take: legs floated. Detect: float/ground check. Project note: see the film's own AC.
### A6 Hard IK/FK switch pops
- Detect: per-frame joint delta at switch.
### A7 Feet moved to shift weight
- Detect: K4 check. Source: Cursa above.

## Open questions
- Proper value for micro-slip threshold at 480p review; 2 mm is a proposal.
