# Background cast rules (passers-by, crowd)

Why this file exists: Kai 13/12 rejected passer-1..5. His words: "phối màu cho các nhân vật nó không hài hòa, trông rất lệch tông -> tuân thủ bảng màu sắc để phối đồ nhé. không được có mấy mistake ngu dốt kiểu tóc trùng màu với màu da, da màu đen xì". Target quality: about 7/10, little detail, but colour and clothes are cared for.

Every rule below has a check in `creator/cast-color-check.mjs`. A number marked "ước tính" is ours, not Kai's or a source's, until Kai signs it.

## What the sources say

- Background figures use lower saturation than the main characters, so the main characters stand out even when they are small ([Lottiefiles, colour theory for motion design](https://lottiefiles.com/blog/tips-and-tutorials/color-theory-for-motion-design); [itch.io, colour theory in character design](https://itch.io/blog/970807/color-theory-in-character-design)).
- Value (light against dark) is read right after the silhouette, before hue. When face, hair and hands share one value, colour alone does not separate them. Test it in grayscale ([Character readability in TF2 and Overwatch](https://medium.com/@xavierck/character-readability-in-team-fortress-2-and-overwatch-68c41d454465); [80.lv, silhouette and contrast](https://80.lv/articles/studying-character-art-silhouette-and-contrast)).
- Use a limited palette split about 60-30-10: one main colour, one second colour, one small accent ([Adobe, character design](https://www.adobe.com/uk/products/firefly/discover/character-design.html)).
- Why Toon STYLE.md section 3: each place has 3 to 5 colours plus one or two strong accents. Median saturation is about 0.45, "rich, never neon". The film's colour script (`<film design>/data/color-script.json`) is cool blue-grey (#3e5a7a, #5d6b74, #6f8fa6), with one hot red accent (#c23b2a).

## Rules

1. **Palette only.** Every slot names a colour from `style/palette.json`. No hex values. Every slot of every part is named in the cast; no part falls back to a default colour.
2. **Crowd palette.** A background character uses only colours from the cool blue-grey or warm brown families: navy, charcoal, grey, steel, tobacco, tweed, brown, cream, khaki, muted teal. The allowed list is `CROWD` in the check.
3. **One accent.** At most one accent colour (red, rust, burgundy, teal trim), and only on a small item: a scarf, a kerchief, a hat band, a bag. No neon: hivis-orange, reflect-yellow, tee-royal and gem colours are for heroes and workers only.
4. **Muted.** Every non-accent clothing colour has Lab chroma C* ≤ 45 (ước tính). HSV saturation is not used because it calls dark navy "saturated". The neon colours fail: tee-royal 50.6, velvet-red 59.6, hivis-orange 77.3. The crowd colours pass: navy-deep 30.0, denim 31.4.
5. **Hair against skin.** The hair differs from the skin by CIE76 ΔE ≥ 30 and by lightness ΔL* ≥ 12 (both ước tính; hair-white on skin-day is ΔE 21.6, the case Kai rejected). A hat that covers the hair counts as the hair. A hat needs only ΔE ≥ 30, because it reads by hue: a yellow hard hat on skin has ΔE 61.8 but ΔL* only 5.9.
6. **Skin is never dark.** The skin colour has L* ≥ 60. In a front render, the mean face brightness stays ≥ 0.45 of white (ước tính), so the face reads under the film's light. The render part is not checked yet; the check measures the palette L* only.
7. **Top against bottom.** The top and the trousers or skirt differ by ΔL* ≥ 8, so the body does not read as one block (ước tính).
8. **Detail about 7/10.** 4 to 6 items: hair or hat, top or coat, bottom, shoes, at most one accessory.
9. **The crowd reads as one group.** Across the 5 passers, no two share the same main colour, and each one has a different silhouette: hat or no hat, long or short coat, bag or no bag.
