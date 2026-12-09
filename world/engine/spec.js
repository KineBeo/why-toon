// engine/spec.js — the place spec and its validator. Runs in the page (world.js refuses to build on any error) and in node
// (tools/check-spec.mjs). Every error names the field and the fix. Each rule's evidence is in PIPELINE.md's rule table.
//
// A spec (places/<name>/spec.json):
//   name, about, duration (s), ref ("REF.md": the place's reference sheet with sources)
//   era        { when, materials }                    when and what the place is made of (era-right materials)
//   sizes      { key: { cm, ref } }                   ≥ 5 real sizes; each `ref` names a row of REF.md's size table whose bold value is `cm`
//   timeOfDay  { from, to, dawn: [a, b], sun: [a, b], disc: [a, b], sunDir: [x, y, z], exposure: [[t, gain], …] }
//   palette    { colors: [3–5 hex], accents: [1–2 hex], subjects: [{ name, hex }] }   subjects keep their own colour (never tinted)
//   bands      { fore: [kind…], mid: [kind…], back: [kind…] }   the dressing kinds the place must place, by band
//   hero       { name, kind, pos: [x, y, z], sizeCm, sizeRef }
//   story      [{ item: kind, tells }]                ≥ 3 dressing items that tell what happened here
//   camera     { keys: [[t, pos | "hero-end", target | "hero", fov]…], end: { dir, dist }, phases: { establish, flight, push }, dof, shadowClose, focusMax }
//   practicals [{ name, pos, target, color, intensity, angle, penumbra, fade: [a, b] }]   ≥ 1 when the film starts at night
//   backdrop   { hills: [[x, z, sx, sy]…] }

export const LIGHT_STATES = ['night', 'dawn', 'sun'];   // the states measured on the approved film; no other preset exists yet
const HEX = /^#[0-9a-f]{6}$/i;
const isNum = x => typeof x === 'number' && Number.isFinite(x);
const isVec = (a, n = 3) => Array.isArray(a) && a.length === n && a.every(isNum);
const isWin = a => isVec(a, 2) && a[0] < a[1];

// hue (degrees) and HSL lightness of a hex colour
export function hexHue(h) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return { hue: 0, chroma: 0, light: (mx + mn) / 2 };
  const hue = (mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  return { hue: (hue + 360) % 360, chroma: d, light: (mx + mn) / 2 };
}

// REF.md's size table rows: "| Thing | Real size | Source |" with the value used in bold ("→ **650 cm**")
export function refSizes(refText) {
  const rows = {};
  for (const line of refText.split('\n')) {
    const cells = line.split('|').map(s => s.trim()); if (cells.length < 4) continue;
    const m = cells[2].match(/\*\*([\d.]+)[^*]*?cm/); if (m) rows[cells[1]] = { cm: +m[1], src: cells[3] };
  }
  return rows;
}

export function validateSpec(spec, refText) {
  const E = [], need = (ok, msg) => { if (!ok) E.push(msg); };
  if (!spec || typeof spec !== 'object') return ['spec: not a JSON object'];
  for (const k of ['name', 'about', 'duration', 'ref', 'era', 'sizes', 'timeOfDay', 'palette', 'bands', 'hero', 'story', 'camera', 'practicals', 'backdrop'])
    need(k in spec, `spec.${k}: missing. Add it (see the field list at the top of engine/spec.js and places/orchard/spec.json for a worked example)`);
  if (E.length) return E;
  const dur = spec.duration;
  need(isNum(dur) && dur > 0, 'spec.duration: a number of seconds > 0');

  // era: when and what it is made of (era-right materials)
  need(typeof spec.era.when === 'string' && spec.era.when.length > 3, 'spec.era.when: say when the place is (year or period, and the moment)');
  need(typeof spec.era.materials === 'string' && spec.era.materials.length > 3, 'spec.era.materials: list the era-right materials (e.g. "silvered cypress boards, galvanised steel")');

  // sizes: real, in cm, each one a row of REF.md with its source
  const rows = refText ? refSizes(refText) : null;
  need(!!refText, `spec.ref: ${spec.ref} not found or empty. Write the place's reference sheet first: a size table "| Thing | Real size | Source |" with the value used in bold ("→ **650 cm**"), and a Sources list`);
  const sizeKeys = Object.keys(spec.sizes);
  need(sizeKeys.length >= 5, `spec.sizes: ${sizeKeys.length} sizes; give at least 5 real sizes (the approved orchard used 14)`);
  if (rows) for (const k of sizeKeys) {
    const s = spec.sizes[k];
    if (!s || !isNum(s.cm)) { E.push(`spec.sizes.${k}: give { "cm": <number>, "ref": "<the Thing cell of its REF.md row>" }`); continue; }
    const row = rows[s.ref];
    if (!row) { E.push(`spec.sizes.${k}: no REF.md size row named "${s.ref}". Add the row (with its source) to ${spec.ref}, or fix the name`); continue; }
    need(row.cm === s.cm, `spec.sizes.${k}: ${s.cm} cm, but REF.md row "${s.ref}" says **${row.cm} cm**. Use the sourced value`);
    need(row.src && row.src.length > 2, `REF.md row "${s.ref}": no source. Add where the size comes from`);
  }
  if (refText) need(/^##\s*Sources/m.test(refText), `${spec.ref}: no "## Sources" section. List the sources (links) the sizes come from`);

  // time of day: only the measured light states, windows in order
  const T = spec.timeOfDay;
  need(LIGHT_STATES.includes(T.from) && LIGHT_STATES.includes(T.to), `spec.timeOfDay.from/to: one of ${LIGHT_STATES.join(', ')} (the presets measured on the approved film; engine/light.js PRESETS)`);
  for (const w of ['dawn', 'sun', 'disc']) need(isWin(T[w]), `spec.timeOfDay.${w}: a window [start s, end s] with start < end`);
  need(isVec(T.sunDir) && T.sunDir[1] > 0, 'spec.timeOfDay.sunDir: [x, y, z] with y > 0 (the sun above the horizon); aim it so its ray reaches the hero clear of every collider (the gate measures it)');
  need(Array.isArray(T.exposure) && T.exposure.length >= 2 && T.exposure.every(k => isVec(k, 2)) && T.exposure.every((k, i, a) => !i || a[i - 1][0] < k[0]),
    'spec.timeOfDay.exposure: [[t, gain], …] with t increasing (the camera exposure; the gate holds the result to the brightness floors)');

  // palette: STYLE.md §3, 3–5 colours plus one or two accents; subjects keep their own colour
  const P = spec.palette;
  need(Array.isArray(P.colors) && P.colors.length >= 3 && P.colors.length <= 5 && P.colors.every(c => HEX.test(c)), 'spec.palette.colors: 3–5 hex colours (STYLE.md §3)');
  need(Array.isArray(P.accents) && P.accents.length >= 1 && P.accents.length <= 2 && P.accents.every(c => HEX.test(c)), 'spec.palette.accents: 1–2 hex accent colours (STYLE.md §3)');
  need(Array.isArray(P.subjects) && P.subjects.length >= 1 && P.subjects.every(s => s && s.name && HEX.test(s.hex) && hexHue(s.hex).chroma > .2),
    'spec.palette.subjects: [{ name, hex }] the subject colours that must stay untinted by the light (test10\'s oranges went salmon at dawn); a saturated hex (the gate measures hue drift against it)');

  // bands: fore, mid, back, each with real dressing kinds
  const B = spec.bands, kinds = new Set();
  for (const b of ['fore', 'mid', 'back']) {
    need(Array.isArray(B[b]) && B[b].length >= 2, `spec.bands.${b}: list at least 2 dressing kinds for the ${b} band (the approved orchard: fore 10, mid 4, back 2)`);
    (B[b] || []).forEach(k => kinds.add(k));
  }

  // hero: a real thing at its real size
  const Hh = spec.hero;
  need(Hh.name && Hh.kind && isVec(Hh.pos), 'spec.hero: { name, kind, pos: [x, y, z] } (kind: the prop kind the place counts for it)');
  need(isNum(Hh.sizeCm) && Hh.sizeRef && rows && rows[Hh.sizeRef]?.cm === Hh.sizeCm, `spec.hero.sizeCm/sizeRef: the hero's real size must be a REF.md row (sizeRef = its Thing cell, sizeCm = its bold value)`);
  if (Hh.kind) need(kinds.has(Hh.kind), `spec.hero.kind "${Hh.kind}": put it in one of spec.bands (the fore band, normally)`);

  // story: at least 3 placed items that tell what happened
  need(Array.isArray(spec.story) && spec.story.length >= 3, 'spec.story: at least 3 { item, tells } dressing items that tell what happened here (the orchard: a coiled hose, a thermometer under 0 °C, a full field box)');
  for (const s of spec.story || []) need(s.item && s.tells && kinds.has(s.item), `spec.story "${s?.item}": each item needs "tells" and must be a kind listed in spec.bands`);

  // camera: no cuts, from 0 to the end, ending on the hero
  const C = spec.camera, K = C.keys;
  need(Array.isArray(K) && K.length >= 4, 'spec.camera.keys: at least 4 keys [t, pos, target, fov] (establishing → flight → push-in)');
  if (Array.isArray(K) && K.length >= 4) {
    need(K[0][0] === 0 && K[K.length - 1][0] === dur, `spec.camera.keys: the first key at t = 0 and the last at t = duration (${dur})`);
    need(K.every((k, i) => !i || K[i - 1][0] < k[0]), 'spec.camera.keys: times strictly increasing (one flight, no cuts)');
    need(K[K.length - 1][1] === 'hero-end' && K[K.length - 1][2] === 'hero', 'spec.camera.keys: the last key is [duration, "hero-end", "hero", fov] (the push-in ends on the hero)');
    need(K.every((k, i) => (k[1] === 'hero-end' ? i === K.length - 1 : isVec(k[1])) && (k[2] === 'hero' || isVec(k[2])) && isNum(k[3])), 'spec.camera.keys: each key is [t, [x, y, z] | "hero-end", [x, y, z] | "hero", fov]');
  }
  need(C.end && isVec(C.end.dir) && isNum(C.end.dist) && C.end.dist > 0, 'spec.camera.end: { dir: [x, y, z], dist: m } the last lens position, off the hero');
  const ph = C.phases || {};
  need(isWin(ph.establish) && isWin(ph.flight) && isWin(ph.push) && ph.establish[0] === 0 && ph.establish[1] === ph.flight[0] && ph.flight[1] === ph.push[0] && ph.push[1] === dur,
    `spec.camera.phases: { establish, flight, push } windows that join end to end from 0 to ${dur} (the gate probes inside each)`);
  need(isWin(C.dof) && isWin(C.shadowClose) && isNum(C.focusMax), 'spec.camera.dof / shadowClose: windows [a, b]; focusMax: metres');

  // practicals: a night place keeps a practical light (STYLE.md §9)
  need(Array.isArray(spec.practicals), 'spec.practicals: a list (may be empty only if the film does not start at night)');
  if (T.from === 'night') need(spec.practicals.length >= 1, 'spec.practicals: the film starts at night, so give at least one practical light (STYLE.md §9: a night place keeps a practical on the lead)');
  for (const p of spec.practicals || []) need(p.name && isVec(p.pos) && isVec(p.target) && HEX.test(p.color) && isNum(p.intensity) && isNum(p.angle) && isNum(p.penumbra) && isWin(p.fade),
    `spec.practicals "${p?.name}": { name, pos, target, color, intensity, angle, penumbra, fade: [a, b] }`);
  need(Array.isArray(spec.backdrop.hills) && spec.backdrop.hills.length >= 1 && spec.backdrop.hills.every(h => isVec(h, 4)), 'spec.backdrop.hills: [[x, z, sx, sy]…] painted far silhouettes (the back band against the sky)');
  return E;
}

// the probe times: inside each camera phase, at the same fractions as the approved film's 1.5 / 5 / 6.5 / 9.5 s
export function probeTimes(spec) {
  const { establish: e, flight: f, push: p } = spec.camera.phases, at = (w, k) => +(w[0] + (w[1] - w[0]) * k).toFixed(3);
  return [at(e, .5), at(f, 4 / 9), at(f, 7 / 9), at(p, .8)];
}
