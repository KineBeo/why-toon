# 05 Readability and safe zones
Goal: prove that a viewer on a phone can see the speaking subject, the caption and the one thing each shot is about, at review size and at final size.
Input: layout scene v00N (cameras locked to LOCK-1312), params.json zones, caption band, the 480x854 review render of every cut frame.
Output: readability report per shot (pass/fail per check, one still per check) written next to the version; zone overlay stills.
Done when: every readability gate is green on the review render, and Kai has seen the overlay stills with the "eye" items marked.

## Keywords (top-10% practice), ranked by impact

### K1 Lens check (speaking subject not occluded)
- Meaning: for every frame of a speaking beat, the subject's face and mouth are visible to the shot camera, not hidden by a foreground object, barrier, pillar or prop.
- Why experts do it / what novices do instead: experts test visibility from the camera, not from the work view; novices judge in the 3/4 editor view where nothing overlaps.
- Sub-techniques:
  - Ray or mask test: render a mask of the subject with and without foreground objects, compare pixel counts.
  - Sample at cut frame, mid shot and last frame, because moving cars and characters cross the line.
- Our film: S1 engineer at the map, S4 taxi driver behind the A-pillar and windshield frame, S6 workers behind barriers.
- Check: `measurable` proposed gate `lens-check`: visible face-mask pixels / unoccluded face-mask pixels >= 0.9 at sampled frames (0.9 is a proposal, to be tuned on S1/S4/S6). No number exists yet in our AC.
- Source: house rule (our pipeline; no external source confirmed).

### K2 Caption band keep-out
- Meaning: nothing important (face, badge, prop, hero object) sits inside the band where captions will appear.
- Why experts do it / what novices do instead: experts reserve the band in the layout so the caption never fights the picture; novices add UI badges and props there and notice only at final.
- Sub-techniques:
  - Band as a rectangle in params.json with its source; margin in px.
  - Test the rendered pixels, not only object bounds (a shadow or a sign can still enter).
  - Keep captions to the line count the delivery spec allows.
- Our film: band is 67% to 73.4% of frame height (y 570..625 at 480x854, 6 px margin); scene.js `capClear` already checks it. The minute-counter badge sat inside it (see A1).
- Check: `measurable` existing `capClear`; proposed extra gate `caption-band-pixels`: no subject or hero mask pixel inside band + 6 px.
- Source: [Netflix Timed Text Style Guide](https://partnerhelp.netflixstudios.com/hc/en-us/articles/215758617) "2 lines maximum" and "avoid overlap with onscreen text" (two short quotes on the page).

### K3 Platform UI overlay zones (vertical video)
- Meaning: TikTok, Reels and Shorts draw buttons, username and caption text on top of the picture; a second, larger keep-clear zone exists beyond the caption band.
- Why experts do it / what novices do instead: experts overlay the platform template on the frame before approval; novices check only the plain render.
- Sub-techniques:
  - Meta Reels ads: keep the bottom 35% clear (official). Third-party summaries add top 14% and 6% per side; not confirmed on a Meta page I opened beyond the 35%.
  - TikTok: official page says in-feed zone is stricter than open screen, and longer captions shrink it; no numbers on the opened page.
  - YouTube Shorts: official help describes a "non-safe" warning when content is placed near the edge; pixel margins (288 top, 672 bottom, 48 left, 192 right at 1080x1920) appear only in third-party guides.
- Our film: bottom 35% of 1920 starts at y 1248 (about y 555 at 854 high, estimate by proportion). Our caption band 67% to 73.4% (y 1286 to 1409 at 1080x1920) lies inside that zone. Decision needed: is the film delivered as organic posts (zone matters less) or ads.
- Check: `measurable` proposed params.json keys `platform_zone.top/bottom/left/right` as proposals from the cited guides; gate `platform-zone-overlay` draws the overlay and fails on subject-mask pixels inside; final check `eye`.
- Source: [Meta Reels Ads (developers)](https://developers.facebook.com/documentation/ads-commerce/marketing-api/creative/reels-ads) "Keep the bottom 35% of your 9:16 creative free of text"; [TikTok TopView specs](https://ads.tiktok.com/help/article/tiktok-reservation-topview) "Elements that appear out of the safe zone might be covered or cropped."; [YouTube Help, Enhance your Shorts](https://support.google.com/youtube/answer/16215842) "non-safe" area warning lines; secondary numbers: [Tella social safe zones](https://www.tella.com/help/editing/social-safe-zones) (third party).

### K4 Title safe and action safe
- Meaning: two nested rectangles inside the frame; titles stay in the inner one, important action in the outer one, because displays can crop the edge.
- Why experts do it / what novices do instead: experts keep key content inside both; novices put text at the frame edge because it looks fine on their monitor.
- Our film: for 9:16 phone delivery overscan is not the main risk, UI overlay is (K3); we still keep subject and captions inside a margin. Exact SMPTE, EBU R95 and BBC percentages could not be confirmed: the Wikipedia page gives no figures, the EBU R95 PDF did not yield readable text, and the Netflix pages I opened were empty shells. Do not write a number from memory.
- Check: `measurable` proposed key `safe.action_margin_pct` and `safe.title_margin_pct`, values set by Kai (proposal); `eye` for edge crowding.
- Source: [Wikipedia, Safe area (television)](https://en.wikipedia.org/wiki/Safe_area_%28television%29) "a rectangular area which is far enough in from the four edges".

### K5 Focal point and visual hierarchy
- Meaning: each shot has one thing the eye reaches first, then a second, then the rest; contrast, size and position decide the order.
- Why experts do it / what novices do instead: experts make the hero highest in contrast and clearly placed; novices dress the set evenly so everything competes.
- Sub-techniques:
  - One named focal object per shot in the shot list (S1 engineer face, S4 taxi, S5 bridge traffic, S6 workers).
  - Blur-and-squint test: 8x downscaled grey still, the focal object must still stand out.
- Our film: set dressing from the Asset lane adds many props; Layout decides what stays out of the focal area.
- Check: `eye` plus proposed `measurable` `focal-contrast`: mean luminance difference between focal mask and its 1.5x dilated ring >= proposal value tuned on S1.
- Source: [Wikipedia, Visual hierarchy](https://en.wikipedia.org/wiki/Visual_hierarchy) "Objects with highest contrast to their surroundings are recognized first by the human mind."

### K6 Value contrast and silhouette of subject against background
- Meaning: converted to grey, the subject separates from what is behind it; its outline reads as one clear shape.
- Why experts do it / what novices do instead: experts check in black and white; novices rely on hue, which vanishes on a small or dim screen.
- Sub-techniques:
  - Luminance-only still of the shot; compare subject vs the strip behind it.
  - Move the subject or the background object, do not recolour (colour belongs to the Look lane; Layout may only flag).
- Our film: stick-limb toons against busy street set dressing (S4, S6); a grey taxi against grey asphalt.
- Check: `measurable` proposed gate `value-separation` using WCAG-style luminance ratio between subject mask mean and background ring mean; threshold is a proposal (WCAG 3:1 for large text is a reference point, not a rule for pictures). Plus `eye`.
- Source: [W3C WCAG 2.1](https://www.w3.org/TR/WCAG21/#contrast-minimum) "at least 4.5:1" (text contrast definition, used here only as a way to compute ratios).

### K7 Readability at review size (480x854)
- Meaning: all checks run on the small review render, because that is what Kai and the reviewer watch.
- Why experts do it / what novices do instead: experts judge on the delivery device; novices zoom in on the 1080p work view.
- Our film: a face or prop smaller than a few pixels at 480x854 is invisible; the review render is the evidence image.
- Check: `measurable` proposed gate `min-subject-size`: subject mask height >= N px at 480x854 (N is a proposal, set from S1/S4 stills). Also `eye` on the actual phone.
- Source: house rule (our pipeline; no external source confirmed).

### K8 Tangents and awkward overlaps
- Meaning: an edge of one object touching another object's edge, or a line passing through a head or hand, creates a false join the eye reads as one shape.
- Why experts do it / what novices do instead: experts nudge a few centimetres to give clear air or a clear overlap; novices leave near-touches.
- Sub-techniques:
  - Pole, lamp or building edge growing out of a head.
  - Horizon or road line cutting through the subject's neck or the frame at the subject's eyes.
  - Subject touching the frame edge.
- Our film: bridge cables in S5, barrier tops in S6, window frames in S1.
- Check: `eye`; optional `measurable` flag `tangent-scan`: edge-detect hits within 3 px of the subject silhouette outline for more than a proposed length (proposal).
- Source: house rule (our pipeline; no external source confirmed).

### K9 Eye trace across cuts
- Meaning: the point the eye rests on at the end of shot N lands near where the eye is asked to look at the start of shot N+1.
- Why experts do it / what novices do instead: experts match focal position (or lead by a look or a motion direction); novices cut between shots whose focal points jump across the frame.
- Our film: 10 shots, 9 cuts; cameras are locked, so Layout can move only set dressing and staging, not the camera, to fix it.
- Check: `measurable` proposed report `cut-focal-jump`: distance in frame fractions between focal centre at last frame of N and first frame of N+1; flag over a proposal value; judgment stays `eye`.
- Source: [Wikipedia, Continuity editing](https://en.wikipedia.org/wiki/Continuity_editing) eyeline match: a subject can "look towards the next subject to be cut to".

### K10 Camera lock as part of readability
- Meaning: readability is judged only on the locked cameras; any in-shot drift invalidates the check evidence.
- Why experts do it / what novices do instead: experts re-run the camera gate before every readability review; novices add pans or handheld shake to "improve" the frame.
- Our film: `cam-check.mjs` (tolerance 1e-9); exceptions are the approved Hook C camera on S1 f0-150.
- Check: `measurable` existing `cam-check`, must be green first (order matters, see step 09).
- Source: house rule (our pipeline; no external source confirmed).

### K11 Evidence stills with overlays
- Meaning: each check writes a still with the zone, mask or band drawn on it, so a human can confirm without trusting the number.
- Why experts do it / what novices do instead: experts attach the picture to the result; novices report a boolean.
- Our film: one overlay still per shot per check, saved with the version (feeds step 09 dailies).
- Check: `measurable` gate `evidence-present`: file exists, size > 0, and the still is newer than the scene file.
- Source: house rule (our pipeline; no external source confirmed).

## Anti-patterns

### A1 Badge inside the caption band
- What novices do: put UI chips (minute counter) in the area captions will use; the caption then covers or collides with it. Detect with `caption-band-pixels` on the rendered frame.
- Our project: 14/12, a minute-counter badge sat inside the caption band.

### A2 Judging in the work view
- What novices do: check visibility in the 3/4 editor view; the camera view hides a face behind a pillar or barrier. Detect with `lens-check` from the shot camera.
- Our project: 14/12, the taxi driver's head passed through the A-pillar; barriers crossed the workers' torsos.

### A3 Camera "improvements" while checking readability
- What novices do: add pans or handheld breath to make shots lively; the locked previs no longer matches and all readability evidence is void. Detect with `cam-check` first.
- Our project: 14/12, merged4 added in-shot pans and handheld breath on S2-S10; whole layout rolled back (commit 3d0780c).

### A4 A gate that never ran
- What novices do: copy a checker to a new folder with a relative path to previs data one level wrong; it errors, nobody notices, readability is reviewed with the camera gate absent. Detect: gate must report FAIL when its input is missing (see step 09).
- Our project: 14/12, `cam-check.mjs` failed with ENOENT after being copied; the camera gate never ran.

### A5 Placing by the grey block, not the model
- What novices do: size and place objects by the previs proxy; real models are bigger or smaller and cover the subject or break scale. Detect with a size-vs-proxy report and `lens-check`.
- Our project: 14/12, objects were placed by previs block size, not model real size.

### A6 Trusting the platform template from a blog
- What novices do: copy one blog's pixel margins as if official. Detect: each zone number in params.json carries its source; third-party numbers are labelled.
- Source: [YouTube Help, Enhance your Shorts](https://support.google.com/youtube/answer/16215842) (official page gives visual guides, not fixed pixel rules).

### A7 Colour-only separation
- What novices do: separate subject from background by hue only; in grey it merges. Detect with `value-separation`.
- Source: [Wikipedia, Visual hierarchy](https://en.wikipedia.org/wiki/Visual_hierarchy) (contrast decides what is seen first).

## Open questions
- Delivery target: organic post or paid ad? It decides whether the bottom 35% Meta zone is a hard rule or a soft one, and whether the caption band must move.
- Caption band 67% to 73.4% sits inside the platform bottom zone; keep, or move up? Kai decides.
- Exact SMPTE / EBU R95 / BBC title-safe and action-safe percentages: could not be confirmed from an opened page; find a readable R95 text before writing numbers.
- Numbers for `lens-check` ratio, `min-subject-size`, `value-separation`, `cut-focal-jump` need to be tuned on S1, S4, S6 stills.
- Are TikTok safe-zone template files (download from the TikTok page) usable as overlay PNGs in our overlay gate?
