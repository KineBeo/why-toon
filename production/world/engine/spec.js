// engine/spec.js — the place spec and its validator. Runs in the page (world.js refuses to build on any error) and in node
// (tools/check-spec.mjs). Every error names the field and the fix. Each rule's evidence is in PIPELINE.md's rule table.
//
// A spec (places/<name>/spec.json):
//   name, about, duration (s), ref ("REF.md": the place's reference sheet with sources)
//   era        { when, materials }                    when and what the place is made of (era-right materials)
//   sizes      { key: { cm, ref } }                   ≥ 5 real sizes; each `ref` names a row of REF.md's size table whose bold value is `cm`
//   timeOfDay  { from, to, dawn: [a, b], sun: [a, b], disc: [a, b], sunDir: [x, y, z], exposure: [[t, gain], …], sky?: { zenith, horizon, haze, kelvin, src } }
//                 from/to "day" (both): a cloudless daytime sky and a cooler midday key; the optional `sky` gives this place its own zenith / horizon / haze
//                 colours (hex) and key colour temperature (K, DAY.kelvin), `src` says where they come from (a photo, a REF.md row)
//   extent     { cm, ref, fractions?: [fore, mid], src? }   optional: the longest sight line of the shot (a REF.md row); the gate's depth bands scale with it:
//                 fore < fractions[0] x extent, mid < fractions[1] x extent, back beyond (default 0.10 / 0.50, DEPTH_BANDS; a place's own fractions need a `src`)
//   palette    { colors: [3–5 hex], accents: [1–2 hex], subjects: [{ name, hex }] }   subjects keep their own colour (never tinted)
//   bands      { fore: [kind…], mid: [kind…], back: [kind…] }   the dressing kinds the place must place, by band
//   hero       { name, kind, pos: [x, y, z], sizeCm, sizeRef }
//   story      [{ item: kind, tells }]                ≥ 3 dressing items that tell what happened here
//   camera     { keys: [[t, pos | "hero-end", target | "hero", fov]…], end: { dir, dist }, phases: { establish, flight, push }, dof, shadowClose, focusMax }
//   practicals [{ name, pos, target, color, intensity, angle, penumbra, fade: [a, b] }]   ≥ 1 when the film starts at night
//   backdrop   { hills: [[x, z, sx, sy]…] }

import { DEPTH_BANDS, DAY } from './constants.js';
import { PRESETS as DAYCYCLE, RANGES as PRESET_RANGES, HEX_KEYS as PRESET_HEX, ORDER as PRESET_ORDER } from './light-presets.js';
export { DAYCYCLE, PRESET_RANGES, PRESET_ORDER };
export const LIGHT_STATES = ['night', 'dawn', 'sun', 'day'];   // night, dawn, sun: measured on the approved film; day: the cooler midday preset (engine/light.js PRESETS.day)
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

// colour temperature (K) to a hex colour (Tanner Helland's fit of the black-body locus, good for 1000-40000 K)
export function kelvinHex(K) {
  const t = K / 100, c = v => Math.round(Math.min(255, Math.max(0, v)));
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592), g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492),
    b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return '#' + [r, g, b].map(v => c(v).toString(16).padStart(2, '0')).join('');
}
// the longest lens-to-target distance on the camera path (m): the place's own size as the shot sees it
export function sightLine(spec) {
  const at = p => p === 'hero' ? spec.hero.pos : p, ks = spec.camera.keys.filter(k => isVec(k[1]) && (k[2] === 'hero' || isVec(k[2])));
  return Math.max(...ks.map(k => Math.hypot(...k[1].map((v, i) => v - at(k[2])[i]))));
}
// the depth bands (m) a place is measured with: fractions of its own extent, so a 5 m room has a fore, a mid and a back like a 60 m grove
export function depthBins(spec) {
  const E = spec.extent ? spec.extent.cm / 100 : DEPTH_BANDS.defaultExtentM, f = spec.extent?.fractions || DEPTH_BANDS.fractions;
  return { foreM: +(E * f[0]).toFixed(3), midM: +(E * f[1]).toFixed(3), extentM: E, fractions: f };
}

// ---- the day cycle (engine/light-presets.js): validate the data, resolve a place's preset + overrides into the light rig's shape
const PRESET_KEYS = Object.keys(PRESET_RANGES).filter(k => !['shadowHueDeg', 'shadowSat'].includes(k)).concat(PRESET_HEX, ['hzTint', 'src']).filter(k => !['frameLumaMin', 'heroLumaMin', 'clipMax'].includes(k)).concat(['frameLumaMin', 'heroLumaMin', 'clipMax']);
export const OVERRIDABLE = PRESET_KEYS.filter(k => k !== 'src');
// a preset must carry every key, each inside its range (RANGES), a key colour (Kelvin XOR hex), a cool saturated shadow tint and a source
export function validatePresets(presets = DAYCYCLE, ranges = PRESET_RANGES) {
  const E = [];
  for (const [name, P] of Object.entries(presets)) {
    const at = `preset "${name}"`;
    for (const k of PRESET_KEYS) if (!(k in P) && !(k === 'keyKelvin' || k === 'keyHex')) E.push(`${at}: missing key ${k}`);
    if (!(('keyKelvin' in P) !== ('keyHex' in P))) E.push(`${at}: give the key colour as keyKelvin (K) or as keyHex, not both and not neither`);
    for (const [k, r] of Object.entries(ranges)) {
      if (k === 'shadowHueDeg' || k === 'shadowSat') continue;
      if (k === 'keyKelvin' && !('keyKelvin' in P)) continue;
      if (k in P && !(isNum(P[k]) && P[k] >= r.min && P[k] <= r.max)) E.push(`${at}.${k}: ${P[k]} is outside ${r.min} to ${r.max} ${r.unit}`);
    }
    for (const k of PRESET_HEX.concat('keyHex' in P ? ['keyHex'] : [])) if (k in P && !HEX.test(P[k])) E.push(`${at}.${k}: "${P[k]}" is not a hex colour`);
    if (HEX.test(P.shadowTint || '')) {
      const h = hexHue(P.shadowTint), mx = Math.max(...[1, 3, 5].map(i => parseInt(P.shadowTint.slice(i, i + 2), 16))) / 255, sat = mx ? h.chroma / mx : 0;
      const a = ranges.shadowHueDeg, b = ranges.shadowSat;
      if (h.hue < a.min || h.hue > a.max) E.push(`${at}.shadowTint: hue ${h.hue.toFixed(0)} deg is not cool (${a.min}-${a.max} deg)`);
      if (sat < b.min || sat > b.max) E.push(`${at}.shadowTint: saturation ${sat.toFixed(2)} is outside ${b.min}-${b.max} (cool and saturated)`);
    }
    if (!Array.isArray(P.hzTint) || P.hzTint.length !== 3 || !P.hzTint.every(isNum)) E.push(`${at}.hzTint: [r, g, b] multipliers`);
    if (typeof P.src !== 'string' || P.src.length < 12) E.push(`${at}.src: say where the numbers come from (URLs or the [tags] in light-presets.js)`);
  }
  for (const n of PRESET_ORDER) if (!(n in presets)) E.push(`preset "${n}": missing from the day cycle (${PRESET_ORDER.join(', ')})`);
  return E;
}
// the preset a place names, with its overrides applied; null when the place names none. Throws nothing: validateSpec reports.
export function resolvePreset(T, presets = DAYCYCLE) {
  if (!T || !T.preset || !presets[T.preset]) return null;
  const P = { ...presets[T.preset], ...(T.override || {}) };
  P.name = T.preset;
  return P;
}
const lerpHex = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
// the sun's direction (toward the sun): elevation from the preset, azimuth from the place's own sunDir when it has one, else the preset's
export function presetSunDir(P, sunDir) {
  const az = isVec(sunDir) ? Math.atan2(sunDir[0], sunDir[2]) : P.sunAzimDeg * Math.PI / 180, el = P.sunElevDeg * Math.PI / 180;
  return [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
}
// the light rig's shape (engine/light.js PRESETS entries) for a resolved preset
export function presetLight(P) {
  return { top: P.top, mid: lerpHex(P.top, P.horizon, .4), bot: P.horizon, fog: P.fog, hemiS: P.hemiSky, hemiG: P.hemiGround, hemiI: P.ambientI, sun: P.keyHex || kelvinHex(P.keyKelvin), sunI: P.sunI,
    fogNear: P.fogNearM, fogFar: P.fogFarM, hill: lerpHex(P.fog, P.top, .3), frost: .8, glow: P.glowHex, hzTint: P.hzTint, warm: P.warm, bounce: P.bounce, haze: P.hazeAmt,
    stars: P.stars, sunGlow: P.sunGlow, exposure: P.exposure, shadowTint: P.shadowTint, sunP: [30, 50, -40] };
}
// preview option (index.html?place=x&preset=night, gate --preset): name a preset on a copy of the spec; the place's own sky gives way to the preset's
export function withPreset(spec, name) {
  if (!name) return spec;
  const s = structuredClone(spec); s.timeOfDay.preset = name; delete s.timeOfDay.sky; delete s.timeOfDay.override; return s;
}

export const elevationDeg = d => Math.asin(d[1] / Math.hypot(...d)) * 180 / Math.PI;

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
  const PRE = T.preset !== undefined;
  if (PRE) {
    E.push(...validatePresets());
    need(typeof T.preset === 'string' && T.preset in DAYCYCLE, `spec.timeOfDay.preset: "${T.preset}" is not a day-cycle preset. Use one of ${PRESET_ORDER.join(', ')} (engine/light-presets.js)`);
    need(T.from === 'day' && T.to === 'day', 'spec.timeOfDay: a place with a preset holds it the whole film: set from and to to "day"');
    need(T.sky === undefined, 'spec.timeOfDay.sky: the preset owns the sky; override sky colours with spec.timeOfDay.override.top / horizon / fog');
    if (T.override !== undefined) {
      need(T.override && typeof T.override === 'object' && !Array.isArray(T.override), 'spec.timeOfDay.override: an object of preset keys');
      for (const [k, v] of Object.entries(T.override || {})) {
        need(OVERRIDABLE.includes(k), `spec.timeOfDay.override.${k}: not a preset key. Keys: ${OVERRIDABLE.join(', ')}`);
        if (PRESET_RANGES[k]) need(isNum(v) && v >= PRESET_RANGES[k].min && v <= PRESET_RANGES[k].max, `spec.timeOfDay.override.${k}: ${v} is outside ${PRESET_RANGES[k].min} to ${PRESET_RANGES[k].max} ${PRESET_RANGES[k].unit}`);
        if (PRESET_HEX.includes(k) || k === 'keyHex') need(HEX.test(v), `spec.timeOfDay.override.${k}: a hex colour`);
      }
    }
  } else {
    for (const w of ['dawn', 'sun', 'disc']) need(isWin(T[w]), `spec.timeOfDay.${w}: a window [start s, end s] with start < end`);
  }
  if (!PRE && (T.from === 'day' || T.to === 'day')) {
    need(T.from === 'day' && T.to === 'day', 'spec.timeOfDay: "day" is a whole-film light state: set both from and to to "day" (no day-to-night curve is measured)');
    if (isVec(T.sunDir)) need(elevationDeg(T.sunDir) >= DAY.elevationDeg[0] && elevationDeg(T.sunDir) <= DAY.elevationDeg[1], `spec.timeOfDay.sunDir: a day sun stands ${DAY.elevationDeg[0]}-${DAY.elevationDeg[1]} degrees above the horizon (a low sun is dawn: use "sun"); raise sunDir's y`);
  }
  if (T.sky !== undefined) {
    const k = T.sky;
    need(T.from === 'day', 'spec.timeOfDay.sky: only a day place has its own sky (set from and to to "day")');
    need(k && ['zenith', 'horizon', 'haze'].every(c => HEX.test(k[c])), 'spec.timeOfDay.sky: { zenith, horizon, haze } as hex colours (the sky overhead, the sky at the horizon, the far haze)');
    need(k && (k.kelvin === undefined || (isNum(k.kelvin) && k.kelvin >= DAY.kelvin[0] && k.kelvin <= DAY.kelvin[1])), `spec.timeOfDay.sky.kelvin: the midday key is ${DAY.kelvin[0]}-${DAY.kelvin[1]} K (cooler than the dawn preset's 3700 K)`);
    need(k && typeof k.src === 'string' && k.src.length > 3, 'spec.timeOfDay.sky.src: say where the colours come from (a photo, a REF.md row)');
  }
  need((PRE && T.sunDir === undefined) || (isVec(T.sunDir) && (PRE || T.sunDir[1] > 0)), 'spec.timeOfDay.sunDir: [x, y, z] with y > 0 (the sun above the horizon); aim it so its ray reaches the hero clear of every collider (the gate measures it)');
  need((PRE && T.exposure === undefined) || (Array.isArray(T.exposure) && T.exposure.length >= 2 && T.exposure.every(k => isVec(k, 2)) && T.exposure.every((k, i, a) => !i || a[i - 1][0] < k[0])),
    'spec.timeOfDay.exposure: [[t, gain], …] with t increasing (the camera exposure; the gate holds the result to the brightness floors)');

  // extent: the longest sight line of the shot, a sourced REF.md row; the depth bands scale with it
  if (spec.extent !== undefined) {
    const X = spec.extent, row = rows && X ? rows[X.ref] : null, L = isVec(spec.hero.pos) && Array.isArray(spec.camera.keys) ? sightLine(spec) : 0;
    need(X && isNum(X.cm) && X.ref, 'spec.extent: { "cm": <number>, "ref": "<the Thing cell of its REF.md row>" } the longest sight line of the shot');
    if (X && rows) need(row && row.cm === X.cm, `spec.extent: ${X.cm} cm, but REF.md row "${X.ref}" says ${row ? '**' + row.cm + ' cm**' : 'nothing (no such row)'}. Use the sourced value`);
    if (X && X.fractions !== undefined) {
      const f = X.fractions, R = DEPTH_BANDS.range;
      need(isVec(f, 2) && f[0] >= R.fore[0] && f[0] <= R.fore[1] && f[1] >= R.mid[0] && f[1] <= R.mid[1] && f[0] < f[1], `spec.extent.fractions: [fore, mid] with fore in ${R.fore.join('-')}, mid in ${R.mid.join('-')} and fore < mid (the orchard's are ${DEPTH_BANDS.fractions.join(' / ')}); a smaller fore or a wider range would move the bands off the place`);
      need(typeof X.src === 'string' && X.src.length > 3, 'spec.extent.src: say why this place needs its own fractions (what its lens stands next to)');
    }
    if (X && isNum(X.cm) && L) need(X.cm / 100 >= L * .5 && X.cm / 100 <= L * 2, `spec.extent: ${X.cm / 100} m, but the camera's longest sight line is ${L.toFixed(1)} m: an extent outside ${(L * .5).toFixed(1)}-${(L * 2).toFixed(1)} m would move the depth bands off the place (a room declared as a field is all "fore")`);
  }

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
