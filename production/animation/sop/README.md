# Animation SOP (film-agnostic)

The standard steps of animation work, from turnover to assembly. Every step lists the keywords of top-10% practice, ranked by impact, each with a check and a source. No film names live here: a film maps the SOP to its own acceptance criteria (AC).

## The 11 steps

| Step | Goal | Gate or eye (keyword checks) |
|---|---|---|
| 00-input | start every shot from a locked, versioned turnover package so animation never re-decides layout, camera or cast. | 10 gated, 1 by eye |
| 01-reference | decide the performance before animating: what the character thinks, which beats, which poses, on what timing. | 5 gated, 6 by eye |
| 02-blocking | lock the story poses and timing in stepped keys so the shot reads before any smoothing. | 11 gated, 1 by eye |
| 03-body-physics | make every contact and weight read as plausible: feet plant, balance holds, hands grip, nothing passes through anything. | 13 gated, 0 by eye |
| 04-spline | turn the approved blocking (about 1 key pose per second) into smooth, readable motion without losing pose snap. | 10 gated, 1 by eye |
| 05-face | give each speaking or reacting character a face performance that matches the voice and the thought. | 8 gated, 3 by eye |
| 06-polish | add the last layer of life and fix every visible fault in a splined shot, inside a fixed budget, then stop. | 10 gated, 1 by eye |
| 07-publish | turn an approved-for-review take in the work area into an immutable, validated, numbered version that others can load. | 11 gated, 0 by eye |
| 08-dailies | review published versions on screen, in order, and turn every comment into a frame-accurate, tracked note. | 7 gated, 5 by eye |
| 09-approve | record an explicit, versioned approval (or retake) for each published version and keep it valid only while its upstream is unchanged. | 11 gated, 0 by eye |
| 10-assembly | build the shot from the latest approved version of every layer, in a fixed strength order, and hand off frozen caches downstream. | 10 gated, 2 by eye |

## How to read a step file

Format is in [FORMAT.md](FORMAT.md). Each file has: a header (Goal, Input, Output, Done when), Keywords K1..Kn ranked by impact, Anti-patterns A1..An, Open questions.

- Each keyword has Meaning, why experts do it versus what novices do, a Check, a Source, and a fixed "Project note" line.
- Check `measurable` names a proposed gate id or params key with a threshold idea. Check `eye` is a taste call by the director.
- Source is a link plus a quote of 15 words or fewer, or "house rule" when no external source exists. All links with quotes are in [sources.json](sources.json) (verified true, or house_rule true).

## How a film maps the SOP to its own AC

1. Copy the step list into the film's AC; one AC section per step.
2. For each keyword, turn the proposed gate id into a real gate with the film's threshold, or keep it as an eye check.
3. Fill each "Project note" line with where the keyword applies in that film (character, shot, file). Keep these notes in the film, never in this folder.
4. Film-specific anti-pattern evidence (dates, characters, shots) goes in the film's own notes, linked from its AC.
5. Open questions in each step are decisions for the film's AC.
