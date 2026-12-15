# 05 Face
Goal: give each speaking or reacting character a face performance that matches the voice and the thought. Input: approved spline body pass, voice WAV with word/phoneme timings, face texture set (mouth chart, eyes, brows). Output: face track per character in the character animation file (texture swaps plus tweens), vNNN publish. Done when: face reads with audio muted, sync holds at half speed, no 1-frame face jumps, the director approves the daily.

## Keywords (top-10% practice), 10 or more, ranked by impact
### K1 Acting first, mouth second
- Meaning: key the expression and the thought, then fit the mouth into it.
- Why experts / novices: a face moving with the dialog sells it more than a mouth; novices do phoneme-by-phoneme mouth on a blank face.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye`.
- Source: [Lip Sync Animation: Matching Mouths to Dialogue (Figma)](https://www.figma.com/resource-library/lip-sync-animation/), "a face that moves with the dialog sells the audio better than a mouth alone."
### K2 Visemes, not phonemes
- Meaning: group sounds that look the same into a small set of mouth shapes.
- Why experts / novices: many phonemes look identical; novices make one shape per sound.
- Sub-techniques: a mouth chart of 8 to 10 textures (rest, MBP, AI, E, O, U/W, FV, L/th, CDGKNSTXYZ); map phoneme timings to it.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` face.viseme_set: every phoneme maps to a chart entry; unmapped = fail.
- Source: [Lip Sync Animation: Matching Mouths to Dialogue (Figma)](https://www.figma.com/resource-library/lip-sync-animation/), "a smaller group of mouth shapes called visemes".
### K3 Viseme set size and blending
- Meaning: a standard set (Meta uses 15) interpolated over time.
- Why experts / novices: a fixed set keeps sync consistent; novices draw ad hoc mouths.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` chart count logged in face config.
- Source: [Viseme Reference (Meta)](https://developers.meta.com/horizon/documentation/unreal/audio-ovrlipsync-viseme-reference/), "Over time these visemes are interpolated to simulate natural mouth motion."
### K4 Do not animate every syllable
- Meaning: hit the accents and shapes that sell the line; drop the rest.
- Why experts / novices: fewer, clearer shapes read better; novices flap the mouth every frame.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` face.mouth_rate: no more than ~1 mouth change per 2 frames at 30 fps (calibrate).
- Source: [Lip Sync Animation Tips (Pluralsight)](https://www.pluralsight.com/resources/blog/software-development/proven-tips-animating-believable-lip-sync), "Don't animate every syllable".
### K5 Closed-mouth shapes (M, B, P) held
- Meaning: lips must fully close on M/B/P for a couple of frames.
- Why experts / novices: these cannot be blended over; novices skip them and the line goes mushy.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` face.mbp_hold: closed texture for >= 2 frames at each M/B/P.
- Source: [Lip Sync Animation Tips (Pluralsight)](https://www.pluralsight.com/resources/blog/software-development/proven-tips-animating-believable-lip-sync), "hold them for a couple frames, and pop open to the next mouth shape".
### K6 Lead the audio by 1 to 2 frames
- Meaning: open the jaw/mouth slightly before the sound is heard.
- Why experts / novices: the eye reads image before sound; novices align exactly and it feels late.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` face.lead_frames in params.json = 1 or 2.
- Source: [Lip Sync Animation Tips (Pluralsight)](https://www.pluralsight.com/resources/blog/software-development/proven-tips-animating-believable-lip-sync), "offset the jaw opening one to two frames before the audio is actually heard".
### K7 Small jaw, mirror reference
- Meaning: film yourself saying the line; the jaw moves less than you think.
- Why experts / novices: reference keeps it honest; novices over-open.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye`.
- Source: [Lip Sync Animation Tips (Pluralsight)](https://www.pluralsight.com/resources/blog/software-development/proven-tips-animating-believable-lip-sync), "you'll be surprised how little the jaw actually moves".
### K8 Face in-betweens for texture swaps
- Meaning: on 2D-texture faces, add transition textures or short tweens between expressions instead of hard cuts.
- Why experts / novices: hard swaps pop; novices jump from neutral to big expression in one frame.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` face.pop: no expression change bigger than one chart step within 1 frame unless marked "snap".
- Source: [Viseme Reference (Meta)](https://developers.meta.com/horizon/documentation/unreal/audio-ovrlipsync-viseme-reference/) (interpolation between visemes) as the nearest verified; our project: C3 golden.
### K9 Blinks
- Meaning: blinks timed to thought changes and head turns, not on a metronome.
- Why experts / novices: a blink marks a new thought; novices blink at fixed intervals or never.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` face.blink_gap: no two blinks closer than 1 s, no stretch above 6 s while on camera (calibrate).
- Source: [Flex Your Facial Animation Muscles (Game Developer)](https://www.gamedeveloper.com/programming/flex-your-facial-animation-muscles), "add some eye blinks, perhaps some eye shifts".
### K10 Eye darts (eye shifts)
- Meaning: small fast eye moves between focus points, held a few frames.
- Why experts / novices: they show thinking; novices leave eyes locked.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `measurable` plausibility eyeline while writing + face.dart_count >= 1 per 3 s of close-up.
- Source: [Flex Your Facial Animation Muscles (Game Developer)](https://www.gamedeveloper.com/programming/flex-your-facial-animation-muscles), "add some eye blinks, perhaps some eye shifts".
### K11 Brows carry emotion
- Meaning: brows lead the expression change and accent stressed words.
- Why experts / novices: brows read at small sizes; novices leave brows static.
- Project note: where this applies is set by the film's own AC (character, shot, file).
- Check: `eye`.
- Source: [Flex Your Facial Animation Muscles (Game Developer)](https://www.gamedeveloper.com/programming/flex-your-facial-animation-muscles), "Brows raise up and arch, upper eyelids raise, jaw drops."

## Anti-patterns, 5 or more
### A1 Face jumps for one frame
- A face texture swap lands one frame early or late and flashes; detect with face.pop. Project note: see the film's own AC.
### A2 Mouth flapping every syllable
- Busy and unreadable; detect with face.mouth_rate. Source: [Lip Sync Animation Tips (Pluralsight)](https://www.pluralsight.com/resources/blog/software-development/proven-tips-animating-believable-lip-sync).
### A3 Missing M/B/P closes
- Line reads mushy; detect with face.mbp_hold.
### A4 Mouth only, dead face
- No brows, no eyes: reads as a puppet; detect by eye (face changes per beat count).
### A5 Metronome blinks or no blinks
- Robotic; detect with face.blink_gap variance.
### A6 Sync exactly on the audio frame
- Feels late; detect with face.lead_frames.

## Open questions
- Do we have phoneme timings from the TTS tool, or do we need a forced aligner?
- Mouth chart size per character: 8 or 10 textures?
