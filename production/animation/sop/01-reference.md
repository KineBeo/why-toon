# 01 Reference
Goal: decide the performance before animating: what the character thinks, which beats, which poses, on what timing.
Input: turnover package (00), audio, script. Output: reference/ folder with video takes, thumbnail sheet, beat sheet (frame numbers), chosen take note. Done when: a beat sheet lists every beat with frame, intent and key pose thumbnail, and the chosen take is approved.

## Keywords (top-10% practice), 10 or more, ranked by impact

### K1 Video reference (shoot yourself)
- Meaning: film several acted takes of the shot to find natural choices and timing.
- Why / novices: experts find timing and weight they would not invent; novices animate from imagination and get generic motion.
- Sub-techniques:
  - Shoot from the shot camera angle.
  - Several takes, pick per beat, cut a reference edit.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` reference/ has >=3 takes and a chosen take id.
- Source: [Gnomon Workshop](https://thegnomonworkshop.com/workshops/character-animation-and-video-reference) "Video reference is the secret ingredient to great animation."

### K2 Reference is a guide, not a trace
- Meaning: use reference to understand and fix timing, not to copy frame by frame.
- Why / novices: copying gives floaty, realistic, unstylized motion; experts push poses for the toon style.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye`.
- Source: [Pluralsight](https://www.pluralsight.com/resources/blog/software-development/dos-donts-using-reference-animation) "copying from a source, frame-by-frame, can be a hindrance."

### K3 Edit your reference to the core message
- Meaning: drop movements that do not serve the beat even if they look good.
- Why / novices: novices keep every fidget, the shot becomes noisy.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye`; `measurable` ~1 key pose per second (the golden take).
- Source: [Gnomon Workshop](https://thegnomonworkshop.com/workshops/character-animation-and-video-reference) "you must sacrifice visually appealing movements if they don't support the core message."

### K4 Thumbnails
- Meaning: small quick drawings of the storytelling poses before touching keys.
- Why / novices: cheap to change; novices pose in 3D directly and lock in weak poses.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` one thumbnail per beat in the beat sheet.
- Source: [Willamette pose-to-pose lab](https://people.willamette.edu/~gorr/classes/ids252/labs/lab6/poseToPose.htm) "Sketch out on paper your blocking (story-telling) key poses"

### K5 Subtext and character psychology
- Meaning: what the character thinks and wants under the words drives gestures.
- Why / novices: novices act the words ("indicating"); experts act the thought.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye`; beat sheet has a "thinks" column filled per beat.
- Source: [Gnomon Workshop](https://thegnomonworkshop.com/workshops/character-animation-and-video-reference) "the vast majority of communication happens through body language and tone."

### K6 Beat sheet / dialogue breakdown
- Meaning: split audio into beats (change of thought), mark frames and accents.
- Why / novices: gives the key pose timing; novices key on every word.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` beats.json with frame ranges covering the shot, no gaps.
- Source: house rule (this pipeline; no external source confirmed).

### K7 Planning before animation
- Meaning: plan fully before keys.
- Why / novices: rushed shots get redone.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` status gate: blocking cannot start without reference approved.
- Source: [Gnomon Workshop](https://thegnomonworkshop.com/workshops/character-animation-and-video-reference) "It's really important not to rush into the animation."

### K8 Acting choices (alternatives)
- Meaning: try two or three distinct readings and choose one.
- Why / novices: the first idea is usually the cliche.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye` (the director picks).
- Source: house rule (this pipeline; no external source confirmed).

### K9 Mixing reference with invention
- Meaning: blend reference with your own creative pushes.
- Why / novices: pure reference is dull, pure invention is implausible.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye`.
- Source: [Pluralsight](https://www.pluralsight.com/resources/blog/software-development/dos-donts-using-reference-animation) "Try using a good mixture of reference and your own creativity."

### K10 Use reference to diagnose
- Meaning: when timing or pose looks wrong, go back to reference to find why.
- Why / novices: novices tweak curves blindly.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye`.
- Source: [Pluralsight](https://www.pluralsight.com/resources/blog/software-development/dos-donts-using-reference-animation) "try to use your reference to pinpoint the problem."

### K11 Golden reference / contrast pair
- Meaning: one approved shot sets the bar; each new take is compared to it.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` key poses per second and pacing ratio within +/-20% of the golden take.
- Source: house rule (this pipeline; no external source confirmed).

## Anti-patterns, 5 or more
### A1 No reference, acting from imagination
- Generic, mechanical motion. Detect: K1 gate.
### A2 Rotoscoping reference
- Frame-by-frame copy, floaty and unstylized. Detect: eye. Source: Pluralsight above.
### A3 Acting the words, not the thought
- Gesture on every word. Detect: beats per second > 2 (eye).
### A4 Starting keys before the plan is approved
- Project note: see the film's own AC.
### A5 Previs pose as the acting
- Additive offsets on the previs pose = no acting choice made; stiff. Project note: see the film's own AC.
### A6 Too many beats
- Busy, no holds; fails ~1 pose/sec of the golden take. Detect: K11.

## Open questions
- Who acts the video reference for a code-only pipeline (the director, stock footage, or motion libraries)?
