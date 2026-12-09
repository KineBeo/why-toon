# Why Toon · 为什么卡通 — Style Prompt

Made from a blank page; techniques from Paper Pop-up Book (paper-popup) in Lemo-Opuscar, with the face and mouth drawing of Sci-Fi Sitcom Toon (scifi-toon) and the mechanism cutaway of Color-Coded Mechanism (precise-mechanism). Sets and props are built with the user's own studio-reel kit.
Default size: 1080×1920, 30 fps.

> One calm, friendly narrator tells one paradox story in under a minute. A real-feeling 3D world is built for it, and drawn 2.5D characters act out every sentence at its own word: an odd act, the doubters laughing, an escalation, a reversal, then "You see" and a cutaway of the real mechanism.
> References (grammar only): narrated paradox shorts on vertical video platforms (one storyteller, everyday thing × counter-intuitive result, a mechanism revealed in the last third). Borrow the grammar, never their characters, sets, stories, frames or wording; never name a channel in a film or a doc.

## 1. Essence, and what it is not

A **narrated story**, not a lecture: one calm, friendly, conversational voice tells what happened, with contractions and short sentences. Every topic passes the **paradox filter**: an everyday or familiar thing with a counter-intuitive result (gaps make a railroad safe, oil calms a storm, a warning sign doubles the crashes). The story grammar is fixed:

1. **The hook is the first sentence** (5–21 words), finished **before 3 s**, over one tense picture of the act already happening. No intro, no question, no greeting.
2. **One lead** (a person, or "you") does the odd thing, often with a rule he keeps to himself.
3. **Doubters**: a crowd, a boss, a court, a newspaper laughs or mocks, with one quoted line.
4. **Three or more escalating events in one world**; the doubters seem right at first.
5. **A late reversal**, before the explanation.
6. **"You see"** opens the real explanation in the last third: 1–3 sentences with an everyday comparison (blowing on soup, a hairpin turn at 60).
7. **A funny concrete detail** and **a real number**.
8. **The last sentence is short** (5–19 words) and lands on the film's biggest image; most call back an earlier word.

One law of the picture: **every sentence happens on screen at its word.** Whatever the line says (he pours, the ball drops, the crowd laughs), someone does it, in frame, as the word is spoken. Watched muted, the film still tells its story.

Length 39–65 s, 122–236 words, about 3.5 words a second. 1080×1920 at 30 fps.

Not a lecture or an explainer (no title cards, charts, bullet lists or stickers), not a dialogue sitcom (one narrator, at most one or two quoted lines per film), not a paper or tabletop look (no book, no paper edges, no desk), not anime, not a kids' cartoon (dry, deadpan humour).

## 2. Materials & rendering

Two layers, one image: **a 3D world** and **2.5D actors** standing in it.

- **The world is 3D and believable** (approved by the user on its 10 s world film, `world/`): real sizes in metres from a reference sheet of the real place (`world/REF.md` is the model), real proportions, era-right materials, dense dressing in three bands (fore, mid, back) that tells what happened there (a coiled hose, a thermometer under 0 °C, a full crate), practical lights. Everything is sculpted in code with the craft kit: SDF trunks and limbs, canopies of many small clumped masses plus painted leaf cards with brown edges, fruit with a peel texture (pores, navel), boards with grain and chipped ends, frost and wet patches on the ground. It is painted, not photographed: a hand-painted toon ramp, cool shadows, a **plum** ink outline (brown reads red next to green) plus an inner-crease ink pass, GTAO contact shadows, mist and fog so rows fade with distance (aerial perspective), foreground pieces passing close to the lens (parallax). Light is a real sun with shadows that moves with the time of day (night → dawn → first warm sun), rim light on frosted leaves, backlit leaf cards; the hero prop may use real glass (refraction). Subjects keep their own colour: a dawn tint goes on the sky and background, never on the fruit. Brightness: night stays night; the approved film measured mean luma 40 (night), 82–100 (dawn), 33 (close under the canopy). Cost at 480×854: about 0.09 s a frame.
- **Places keep their geography**: a place is built once and the camera returns to the same layout (the door is still left of the bench).
- **Props are real objects at real size**: a hero prop has a lip, a handle, a label, wear. It is held, used or shown big; props never just lie on the floor beside a character. Labels, posters, newspapers and signs print the words the narrator says.
- **The actors** (under revision with the user: a study of the reference found lit 3D toon puppets, see the film folder `char-re/FINDINGS.md`) **are 2.5D**: each character is drawn (Canvas2D) on a flat card placed in the 3D world, at real height, turned to the camera, with posable parts (head, torso, arms, legs, hands) solved per frame and three views (front, three-quarter, side) swapped on turns. Each card casts its own cut-out shadow into the set and takes the set's light tint. Line: near-black purple ink, **thicker on the side away from the key light (~2:1)**, a light boil (~0.6 px, 3 drawings). Tone: three steps (lit, mid, shadow) plus a thin bounce on faces; shadows **cool and saturated**.
- **Faces**: big white eyes, small pupils, heavy lids for the default deadpan. Parametric mouths (open, width, curl, skew) with teeth and tongue; mouths get big (a shout fills ~30 % of the face width). Brows carry the emotion. (Drawing from scifi-toon `chars.js`.)
- **Cast**: silhouettes read in solid black; every character carries 3–5 readable costume marks that say the job and the era. Every role the story names exists on screen, animals and creatures included.
- **Extras**: every wide shot of a peopled place has background people who move and react (guards at a table, a queue, workers), calmer than the lead, never covering a face.
- **Effects are matter in the world**: paint, smoke, dust, splinters, cracks, sparks have volume, cast light and stay in the set. Cartoon symbols on characters (sweat drops, steam from the ears, "Z z") are allowed; text stickers are not.

## 3. Colour logic

- **One palette per place**: 3–5 colours plus **one or two strong accents**, changing clearly between neighbouring places (hue and value), so a new place reads from colour alone.
- **Colour also follows the feeling**: calm cool light at the start, a hotter accent as it escalates, a glow at the climax (a red vein light, a warning lamp), back to cool for "You see".
- **Light follows the place**: day is bright, night is truly dark. Shot brightness varies widely (mean luma about 104–129, darkest places 65–91, brightest ~170). Faces stay readable everywhere: a dark place keeps a lit face.
- **Shadows are cool**; highlights may be warm. Median pixel saturation ~0.45: rich, never neon.
- Line colour and eye white never change.

## 4. Type & subtitles

- **Subtitles**: one spoken word at a time (sometimes two), burnt in from the voice timing, starting about half a frame before the word. Baloo 2 ExtraBold ~72 px (ascenders ~53 px at 1080 wide), white with a ~7 px black outline, centred, **top edge at 69 % of the frame height** (y ≈ 1322). Cut in at final size (no pop), keep trailing punctuation, no ALL-CAPS or colour emphasis.
- **No other screen text**: no title cards, stickers, floating labels or end cards. Every other word is printed on something in the world, in a period-right face.
- Keep faces and the action out of the subtitle band (about y 1250–1420).

## 5. Motion quality

- Render at 30 fps. Actors' drawings, mouths, blinks and boil change on twos (15 a second); camera, props and effects move on ones.
- **Few big moves, then long holds**: a big move lasts 12–15 frames and travels about two head widths; then the pose holds (up to ~3 s) while only the face and the boil live.
- **Key poses with anticipation, exaggeration, follow-through**: crouch before the throw, overshoot on the landing (decaying ~20 % squash), a slow start into a big move (~7 % of the travel in its first eighth). Hands really hold and use objects.
- **An expression per line**, and faces ramp, never toggle: 4–5 drawings while the body works (frown, squint, worried mouth, open mouth, teeth). Acting while doing.
- **Lip-sync from audio** on quoted lines; the narrator has no face.
- Nervous jitter (3–6 px, trembling pupils) grows with panic. Extras idle (breathing, a glance, a sip) and react to the lead.
- About one effect event per 10 s, as matter in the world.

## 6. Camera grammar

A vocabulary, not a route. One persistent 3D world per act; the camera **flies through it** instead of cutting.

| Move | What it expresses | Can serve |
|---|---|---|
| Continuous flight between two actions in one place | the story keeps happening in one world | a walk to the door; the crowd, then the lead |
| Push through an object until it fills the frame, out the other side | a change of place or time without a cut | into the jar, out at the palace; into the newspaper, out in the street |
| An effect as the wipe | the event itself carries us on | a smoke cloud, a paint splash, a wave |
| Push-in on the lead | the odd act, the rule he keeps to himself | the hook; the secret rule |
| Pan across the doubters' faces | the mockery, one face at a time | the court laughs; the crew jeers |
| Insert of the hero object, big (≈15 % of the film) | the absurd detail, the funny number | the paint can label; the stopwatch |
| High top-down view (≈11 %) | scale: how far it spread | every jail in the country; the whole canyon |
| Low angle (≈7 %, rare) | the lead's moment of power | the last bet; the reversal |
| Cutaway of the mechanism (see §8) | "You see": how it really works | the pendulum inside the jar |

Rules: eye level or slightly high by default, characters big in frame, a 2.5D card never seen edge-on (the camera stays within ±60° of its facing, or the actor turns). A new framing about every 1.2–2 s comes from the camera moving, not from cuts: **about one hard cut in the whole film**. No shot-reverse-shot, no dissolves. Composition stays above the subtitle band.

## 7. Sound palette

- **Narrator**: one calm, friendly, conversational storyteller voice, ~3.5 words a second, short natural pauses (median ~160 ms). Quoted lines may be acted by another voice or by the narrator.
- **Score**: one of three moods per film: **eerie** (default; always under the reveal), sad, upbeat (never on a dark punchline). The bed stays only ~11 dB under the voice, with bass under the pauses and air (5–14 kHz: shakers, whooshes) in the gaps; it **drops 6–7 dB on the payoff** line.
- **Effects**: about 10 non-speech sounds per 10 s, each tied to an action on screen (a clang, a pour, a creak, a crowd laugh, a whoosh on a camera push); room tone per place.
- Master −14 LUFS, true peak ≤ −1.5 dBFS. The film ends 0.05–0.3 s after the last word.

## 8. Native moves

A menu: use the ones your story needs.

- **The laughing crowd.** The doubters laugh in a pan across their faces, each face a different reaction. *Fits content like:* an inventor at court; a new hire's odd method; a town that mocks a warning.
- **"You see" cutaway.** The camera pushes into the object and the mechanism runs inside it, truthfully, each part in its own flat colour and the part that matters in the accent (techniques from Color-Coded Mechanism). *Fits content like:* a pendulum in a jar; oil on a wave; a rail expanding in the sun.
- **The motif prop.** The word the narrator repeats is an object seen at least three times (a stopwatch for "15 minutes"). *Fits content like:* a deadline; a count; a rule.
- **Scale from above.** The camera rises to a high top-down view to show how far it spread. *Fits content like:* every jail in the country; every railroad copying it; a whole city switching.
- **The last word lands.** The final sentence's last word hits the biggest image of the film, and the film ends within 0.3 s. *Fits content like:* the palace in rubble; the train rolling on; the hand sliding over cash.
- **The set says the line.** A poster, a label or a headline in the world prints the exact words the narrator says. *Fits content like:* a recipe on a paint can; a newspaper nickname; a warning sign.

## 9. Pitfalls of the medium

- A line with nobody doing it on screen breaks the style's one law. Every line needs a who-does-what-to-whom-on-which-word entry before it is drawn.
- **Repeats**: the same face, move or camera angle in three or more shots (or a third of them) reads as a tic. Vary them across the film.
- **Breaks between frames**: a prop or person that pops in or out for one frame, a size that snaps at a join, a body that slides while its feet stay planted, a prop that jitters in the hand. Play every join frame by frame.
- **Wrong size**: a toy-sized truck, a blast far bigger than the real one. Everything at its real size in metres.
- A 2.5D card seen near edge-on collapses to a line; a card without its cut-out shadow floats. Keep the camera within ±60° and the shadow on.
- Props on the floor next to a character read as set dressing: the hero prop is held, used or shown big.
- Floating text, stickers and title cards break the world; print words on things instead.
- A night place that is dark everywhere hides the faces: keep a practical light on the lead.
- Cutting to show a reaction is the sitcom habit this style drops: move the camera to the face instead.
- A uniform line weight round a head reads as a sticker: keep the shadow side heavy. Grey or brown shadows flatten the palette: keep them cool.
- Hard black outlines on the 3D set fight the painted look: the set's ink is brown or plum and thinner than the actors'.
- TTS reads hyphen stutters as words; respell words it mangles. Whisper mis-hears very short clips unless padded with ~0.6 s of silence.
- `ffmpeg fps=1` contact sheets are offset up to 0.5 s: don't misdiagnose a shot boundary.

## 10. Engine

- **The world: this style's own `world/`** (three.js r170): a shared engine (`engine/`: look, light and time of day, camera, report) and one folder per place (`places/<name>/`: `REF.md`, `spec.json`, `place.js`), held to the approved orchard by a gate (`tools/gate.mjs`). Start every film's set there, never from the library demos; `world/PIPELINE.md` says how.
- Characters: see characters/PIPELINE.md

For the rest, the techniques of the bases (this section will point at this style's own `demo/` once its demo film exists):

- **3D stage, 2.5D actors, cut-out shadows, depth of field**: `$LIB/styles/paper-popup/demo/` (`actors.js` posable flat characters, `cutmesh.js` card mesh with the cut-out shadow, `art.js` drawings at a fixed px/m, `post.js`), plus `$LIB/core/three/post.js`. Drop the book, the paper edge and the desk.
- **Faces, mouths, boil, lip-sync**: `$LIB/styles/scifi-toon/demo/` (`chars.js`, `toon.js` screen-space boil, `voice.py` mouth envelopes).
- **Mechanism cutaway**: `$LIB/styles/precise-mechanism/demo/` (`gears.js`, `physics.js`).
- **Props and sets: the user's own studio-reel kit** (`~/orca/workspaces/studio-reel/dream-studio/styles/stick-man/`), copied into the project, never edited in place:
  - props: `kit/props/craft/` (sdf, nets, bake, canvas, textures, material, mesh) plus `engine/rng.js`, copied as-is; makers in `kit/props/built.js`, `castle.js`, `hall/`, `outdoor/` through a shim that supplies `toon(rgb, opts)`, `B` and `lin` with the same signatures as `#engine/look.js`. Sizes from `kit/props/sizes.js`.
  - places: the place-file contract of `kit/sets/places/*.js` (`PLACE = {name, words, time, era, dark, practicals, lightAt, srcR, about}` and `async make(c)`), dressing bands and rules from `kit/templates/dressing.js`, `kit/sets/clutter.js`, `kit/sets/addonly.js`.
  - a missing prop or place is made on the CODE path of the studio-reel `make-prop` skill (no Blender), and passes its own checks: real size, front to −y, origin at the bottom centre, triangle budget, ink never black.
  - the asset order follows the studio-reel station contract: the film's needs → `order.json` (what is missing) → one spec per missing item (reference, real size in cm, palette, budget, licence, acceptance test) → build → accept verdict → the film's pantry.
  - not portable (stick-figure rig): `kit/cast/*` and `kit/cast/animals.js`. Characters and animals are drawn 2.5D here instead.
- Rewrite the studio-reel import maps (`#engine/*`, `#kit/*`) and `/styles/stick-man/…` URLs when copying. Credit the kit in `CREDITS` as the user's own; the CC0 `.glb` props keep their own lines.

## 11. Variation space

You decide the topic, the lead, the doubters, the places, the props, the palettes, the camera path, the joke and the ending, within the story grammar of §1. All far from any reference short:

- Topics: an ancient device that worked; an engineering choice that looked wrong; a law with a loophole; a survival trick; a quirk of the brain; a custom with a dark reason.
- Leads: an inventor nobody believes; the youngest worker on the job; "you", walking into a strange place; a shopkeeper with one strange rule.
- Endings: the payoff image; a dark twist; the mechanism in one line; a cliffhanger that calls back the first word.

**Every film's brief states, before anything is drawn** (these are the film's, not the style's):
- the line table: each line's words, who does what to whom, on which word, in which place;
- the cast list with every role the story names (animals included) and their costume marks;
- the places, each with its era, time of day, practicals, palette and accent, and the props each line needs at real size;
- the hook picture and the second its first sentence ends (before 3 s);
- the narrator voice (the user's approved voice when they have one);
- a muted watch at the end: the story must still read.
