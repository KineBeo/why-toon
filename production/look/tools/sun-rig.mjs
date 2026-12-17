#!/usr/bin/env node
// G216 (G134 G137 G138 G140): writes every light of a shot from the sun elevation. There is no colour argument.
// Colours come from the kelvin bands in params. Faults made impossible: ORANGE-SUN, BLOWN-WHITE (sun strength over its ceiling).
import fs from 'node:fs';
import { parseArgs, context, loadParams, param, paramNum, paramRange, fail, sha256, writeFileMk, unsignedRecord, toolCall, readJson, readJsonOpt, paramOpt, kelvinToRgb } from './_lib.mjs';

const G = 'G216';
const USAGE = `usage: node sun-rig.mjs [--film <film-root>] --shot S4 --version v001 [--elevation 28] [--hdri-azimuth <deg>] [--lamps id,id] [--fill-ratio 0.2..0.6, default 0.35] [--fill-sat 0.2..0.8, default 0.6] [--fill-hue <deg within look.film.sky_fill_hue +-15>] [--sun-kelvin <K within look.pyr.sun_kelvin, default its middle>]
With --check [--shot S]: re-reads rig.json (all shots without --shot) against the bands.
Merges one shot into lighting/<version>/rig.json: sun, sky, fill, rim and each named lamp. --elevation defaults to look.film.sun_elevation and is refused outside its tolerance.
One sun azimuth per scene (key look.film.sun_scenes, SOP 07 K4): it is the azimuth that puts most shots of the scene inside the key band after the allowed trim look.film.key_angle (30 to 60 deg from the camera side), and the sky/HDRI azimuth equals the shot's (trimmed) sun azimuth, within 5 deg (K4). --hdri-azimuth or key look.film.hdri_sun_azimuth_deg overrides the scene pick. A shot outside the band trims its sun toward the band by at most look.film.sun_trim_max_deg (SOP 07 K12); still outside, it prints BACKLIT and --check fails (needs Layout staging or a viewer decision). The camera is never changed. Key angles are judged at each shot's hero frame (style-frame frame, else the middle frame) from the camera track lighting/<version>/camera-track/<shot>.json (key lighting_camera_track: per-frame camera heading read from the film page); a shot with no track falls back to the manifest camera (first frame) and prints WARN. Each shot also reports the share of tracked frames inside the band.
A lamp is written only for an object the shot manifest lists as lamp or window. There is no colour argument. Exit 0 on pass; exit 1 with "FAIL G216 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'shot', 'version', 'elevation', 'hdri-azimuth', 'lamps', 'fill-ratio', 'fill-sat', 'fill-hue', 'sun-kelvin'], bool: ['check'] }, G, USAGE);
// SOP 07 K7 (fill ratio) + K4 (sky fill): the fill strength as a share of the key and the HSL saturation of the sky fill colour. Step 08 tunes them toward
// the measured cool shadow (look-match.mjs); the bands keep a fill that cannot flatten the key or turn the shadows navy.
const FILL_RATIO = [0.2, 0.6], FILL_SAT = [0.2, 0.8];
const fillRatio = a['fill-ratio'] === undefined ? 0.35 : Number(a['fill-ratio']), fillSat = a['fill-sat'] === undefined ? 0.6 : Number(a['fill-sat']);
if (!(fillRatio >= FILL_RATIO[0] && fillRatio <= FILL_RATIO[1])) fail('G139', `--fill-ratio ${a['fill-ratio']} is outside ${FILL_RATIO[0]} to ${FILL_RATIO[1]} of the key (SOP 07 K7)`);
if (!(fillSat >= FILL_SAT[0] && fillSat <= FILL_SAT[1])) fail('G140', `--fill-sat ${a['fill-sat']} is outside ${FILL_SAT[0]} to ${FILL_SAT[1]}`);
if (!a.version || (!a.shot && !a.check)) fail(G, 'needs --shot and --version');
const c = context(a, G);
const params = loadParams(c);

const elevKey = param(params, 'look.film.sun_elevation', G);
const elevNom = typeof elevKey.value === 'number' ? elevKey.value : Number(elevKey.text.match(/-?\d+(?:\.\d+)?/)[0]);
const tol = Number((elevKey.text.match(/tolerance\s*\+?-?\s*(\d+(?:\.\d+)?)/) ?? [, 2])[1]);
const dayLo = paramNum(params, 'look.s07.k05_sun_angle_and_time_of_day.n1', G), dayHi = paramNum(params, 'look.s07.k05_sun_angle_and_time_of_day.n2', G);
const elevation = a.elevation === undefined ? elevNom : Number(a.elevation);
if (!Number.isFinite(elevation) || Math.abs(elevation - elevNom) > tol) fail(G, `sun elevation ${a.elevation} is outside ${elevNom} +-${tol} deg`);
if (elevation < dayLo || elevation > dayHi) fail(G, `sun elevation ${elevation} is outside the morning band ${dayLo} to ${dayHi}`);

let az = a['hdri-azimuth'];
if (az === undefined) { const p = paramOpt(params, 'look.film.hdri_sun_azimuth_deg'); az = p ? Number(p.value) : undefined; }
const wrap180 = (d) => ((((d % 360) + 540) % 360) - 180);
// camera azimuth = direction camera -> target (0 = +z, 90 = +x). pos/target win over a stored azimuth_deg; a shot with neither has no camera and the rig is refused.
const camAzOf = (cam) => {
  const p = cam?.pos, t = cam?.target;
  if (Array.isArray(p) && Array.isArray(t) && [p[0], p[2], t[0], t[2]].every(Number.isFinite) && Math.hypot(t[0] - p[0], t[2] - p[2]) > 1e-6) return ((Math.atan2(t[0] - p[0], t[2] - p[2]) * 180) / Math.PI + 360) % 360;
  return Number.isFinite(cam?.azimuth_deg) ? cam.azimuth_deg : null;
};
// the camera heading that counts for a shot: the track's hero frame; no track file = the manifest camera (its first frame) with a WARN line
const warned = new Set();
const camAzForShot = (shot) => {
  const tr = readJsonOpt(c.at('lighting_camera_track', { version: a.version, shot }));
  if (tr && Number.isFinite(tr.hero_heading_deg)) return { az: tr.hero_heading_deg, track: tr };
  if (!warned.has(shot)) { warned.add(shot); console.log(`WARN ${G} ${shot} has no camera track (lighting_camera_track): key angle uses the manifest camera at its first frame, a moving camera can face the sun`); }
  return { az: camAzOf(readJsonOpt(c.at('shot_manifest', { shot }))?.camera), track: null };
};
// share of tracked frames whose key angle (sun azimuth against the camera side) is inside the band, or null with no track
const bandShare = (track, sunAz) => {
  const fr = track?.frames; if (!Array.isArray(fr) || !fr.length) return null;
  return Number((fr.filter((f) => { const k = kaOf(sunAz, (f.heading_deg + 180) % 360); return k >= kaLo && k <= kaHi; }).length / fr.length).toFixed(3));
};
if (a.check) { /* azimuth comes from the stored rig */ } else if (az === undefined) az = null;
else if (!Number.isFinite(Number(az)) || String(az).trim() === '') fail(G, `sun azimuth ${JSON.stringify(az)} is not a number (--hdri-azimuth or look.film.hdri_sun_azimuth_deg)`);
else az = Number(az);

const [sunLo, sunHi] = paramRange(params, 'look.pyr.sun_kelvin', G);
const [frLo, frHi] = paramRange(params, 'look.pyr.fill_rim_kelvin', G);
const [lampLo, lampHi] = paramRange(params, 'look.pyr.lamp_kelvin', G);
const sunMax = paramNum(params, 'look.pyr.sun_strength_max', G);
const lampRatio = paramNum(params, 'look.pyr.lamp_strength_ratio_max', G);
const [kaLo, kaHi] = paramRange(params, 'look.film.key_angle', G);
const trimMax = paramNum(params, 'look.film.sun_trim_max_deg', G);
const scenes = Object.fromEntries(String(param(params, 'look.film.sun_scenes', G).text).split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const [n, l = ''] = x.split(':'); return [n.trim(), l.trim().split(/\s+/).filter(Boolean)]; }));
const sceneOf = (shot) => Object.keys(scenes).find((n) => scenes[n].includes(shot)) ?? fail(G, `look.film.sun_scenes has no scene for ${shot}`);
const kaOf = (azimuth, side) => Math.abs(wrap180(azimuth - side));
// the scene azimuth, judged at each shot's hero frame (sides = camera side at the hero frame): whole degrees; most shots reaching the band after a trim <= trimMax, then the smallest total trim, then most style-frame shots in band, then the smallest distance of the shots to the band middle, then the lowest azimuth
const styleShots = new Set((paramOpt(params, 'look.film.style_frames')?.text ?? '').match(/\bS\d+\b/g) ?? []);
const pickSceneAz = (sides) => {
  let best = null;
  for (let d = 0; d < 360; d++) {
    let n = 0, trim = 0, style = 0, mid = 0;
    for (const [shot, sd] of sides) {
      const k = kaOf(d, sd), need = k < kaLo ? kaLo - k : k > kaHi ? k - kaHi : 0;
      if (need <= trimMax + 1e-9) { n++; trim += need; mid += Math.abs(k - (kaLo + kaHi) / 2); if (styleShots.has(shot)) style++; }
    }
    const better = !best || n > best.n || (n === best.n && (trim < best.trim - 1e-9 || (Math.abs(trim - best.trim) <= 1e-9 && (style > best.style || (style === best.style && mid < best.mid - 1e-9)))));
    if (better) best = { d, n, trim, style, mid };
  }
  return best.d;
};
// SOP 07 K4 (lead 17/12): consecutive shots of one scene differ by at most SCENE_STEP_DEG, so a shot trims at most half of it; trimMax applies only to a one-shot scene
export const SCENE_STEP_DEG = 5;
// the trim of one shot: toward the band, at most trimMax (half the scene step when the scene has more shots)
const trimOf = (sceneAz, side, cap = trimMax) => {
  const k = kaOf(sceneAz, side);
  if (k >= kaLo && k <= kaHi) return 0;
  const need = k < kaLo ? kaLo - k : k - kaHi;
  const t = Math.min(need, cap), dist = (x) => { const q = kaOf(x, side); return q < kaLo ? kaLo - q : q > kaHi ? q - kaHi : 0; };
  return dist(sceneAz + t) <= dist(sceneAz - t) ? t : -t;
};
const backlit = (shot, ka, scene) => `BACKLIT ${shot} key angle ${Math.round(ka)} deg (scene ${scene}): needs Layout staging (SOP 04, 05) or a viewer decision`;
const shadowPxPerDeg = paramNum(params, 'look.film.shadow_px_per_deg', G);
// shots backlit by design (Kai 17/12, key look.film.backlit_intended): --check accepts their key angle when they carry a fill and a rim (SOP 07 K1 rule 3, SOP 08 K6)
const backlitIntended = new Set(String(paramOpt(params, 'look.film.backlit_intended')?.text ?? paramOpt(params, 'look.film.backlit_intended')?.value ?? '').match(/\bS\d+\b/g) ?? []);
// the fill is the morning sky (SOP 07 K4 K7): its hue is look.film.sky_fill_hue when the key is set, else the fill kelvin colour
const skyFillHue = (() => { const p = paramOpt(params, 'look.film.sky_fill_hue'); const v = p ? Number(Array.isArray(p.value) ? p.value[0] : p.value) : NaN; return Number.isFinite(v) ? v : null; })();
const hslHex = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return '#' + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase(); };
const hueOfHex = (h) => { const n = parseInt(h.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return null; const x = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (x * 60 + 360) % 360; };
// SOP 07 K1 + SOP 08 K6: the rim comes from behind the subject (the camera heading), turned toward the sun side by at most 45 deg, at the sun elevation.
// A backlit shot (sun within 45 deg of the heading) gets the sun's own azimuth: the rim is the sun. Direction = unit vector from the subject toward the light (Layout scene.js:514).
const RIM_MAX_TURN_DEG = 45;
function rimDirOf(camAz, sunAz, elevation) {
  const turn = Math.max(-RIM_MAX_TURN_DEG, Math.min(RIM_MAX_TURN_DEG, wrap180(sunAz - camAz))), r = ((camAz + turn) * Math.PI) / 180, e = (elevation * Math.PI) / 180;
  return [Math.cos(e) * Math.sin(r), Math.sin(e), Math.cos(e) * Math.cos(r)].map((v) => Number(v.toFixed(5)));
}
const SUN_NORMAL_BIAS = 0.04;   // Look lead 17/12: the value Layout scene.js:34 runs with (SOP 07 K8, no peter-panning gap)

if (a.check) { // re-read the rig of one shot (or all shots): elevation, kelvin bands, strengths, one signature slot per light
  const rigFile = readJsonOpt(c.at('lighting_rig', { version: a.version }));
  if (!rigFile) fail(G, `no rig.json for ${a.version}`);
  const shots = a.shot ? [a.shot] : Object.keys(rigFile.shots ?? {});
  if (!shots.length) fail(G, 'rig.json has no shot');
  const [kLo, kHi] = [sunLo, sunHi];
  const backlitLines = [];
  for (const s of shots) {
    const r = rigFile.shots?.[s];
    if (!r) fail(G, `rig.json has no entry for ${s}`);
    if (Math.abs(r.sun_elevation_deg - elevNom) > tol) fail('G138', `${s} sun elevation ${r.sun_elevation_deg} is outside ${elevNom} +-${tol}`);
    const L = Object.fromEntries(r.lights.map((l) => [l.kind, l]));
    for (const k of ['sun', 'fill', 'rim']) if (!L[k] || !(L[k].intensity > 0)) fail('G134', `${s} has no ${k} light`);
    if (L.rim.intensity > L.sun.intensity) fail('G134', `${s} rim is brighter than the key`);
    if (L.sun.kelvin < kLo || L.sun.kelvin > kHi) fail('G140', `${s} sun ${L.sun.kelvin} K is outside ${kLo} to ${kHi}`);
    if (L.sun.intensity > sunMax) fail(G, `${s} sun strength is over ${sunMax}`);
    // the key angle is measured again from the stored sun azimuth and the shot camera, never read from the stored key_angle_deg
    const { az: cam, track: tr } = camAzForShot(s);
    if (cam === null || !Number.isFinite(r.sun_azimuth_deg)) fail(G, `${s} key angle cannot be measured: ${cam === null ? 'the shot manifest has no camera azimuth' : 'rig.json has no sun_azimuth_deg'}`);
    const ka = Math.abs(wrap180(r.sun_azimuth_deg - (cam + 180)));
    const intended = backlitIntended.has(s) && L.fill && L.rim && L.fill.intensity > 0 && L.rim.intensity > 0;
    if ((ka < kaLo || ka > kaHi) && intended) console.log(`BACKLIT-INTENDED ${s} key angle ${Math.round(ka)} deg (look.film.backlit_intended): fill ${L.fill.intensity} and rim ${L.rim.intensity} present`);
    else if (ka < kaLo || ka > kaHi) backlitLines.push({ line: backlit(s, ka, sceneOf(s)), msg: `${s} key angle ${ka.toFixed(0)} deg from the camera side is outside ${kaLo} to ${kaHi}${ka > 90 ? ' (the sun is behind the subject, backlight)' : ''}${tr ? ` at hero frame ${tr.hero_frame}` : ''}` });
    const sh = bandShare(tr, r.sun_azimuth_deg); if (sh !== null) console.log(`${s} ${Math.round(sh * 100)}% of ${tr.frames.length} tracked frames in the key band`);
    const sky = r.lights.find((l) => l.kind === 'sky');
    if (sky && Math.abs(wrap180(sky.azimuth_deg - r.sun_azimuth_deg)) > 5) fail(G, `${s} sun azimuth ${r.sun_azimuth_deg} and sky azimuth ${sky.azimuth_deg} differ by more than 5 deg (SOP 07 K4)`);
    for (const l of r.lights) if (!('sig' in l)) fail(G, `${s} light ${l.id} has no signature slot (hand-set light)`);
    if (skyFillHue !== null && L.fill.color) { const h = hueOfHex(L.fill.color); if (h === null || Math.abs(wrap180(h - skyFillHue)) > 15) fail('G140', `${s} fill colour ${L.fill.color} hue ${h === null ? 'none' : h.toFixed(0)} is not the sky hue ${skyFillHue} +-15 (look.film.sky_fill_hue)`); }
    const bounce = r.lights.find((l) => l.id === 'bounce');
    if (bounce && !(bounce.kelvin < L.sun.kelvin && bounce.intensity <= L.fill.intensity)) fail('G144', `${s} bounce must be warmer than the sun and no brighter than the fill (SOP 07 K11)`);
  }
  for (const b of backlitLines) console.log(b.line);
  if (backlitLines.length) fail(G, backlitLines.map((b) => b.msg).join('; '));
  // one shadow direction per scene (SOP 07 K4): consecutive shots of one scene (film order) differ by at most SCENE_STEP_DEG
  const num = (x) => Number(x.slice(1));
  for (const [sc, list] of Object.entries(scenes)) {
    const inRig = list.filter((x) => Number.isFinite(rigFile.shots?.[x]?.sun_azimuth_deg)).sort((p, q) => num(p) - num(q));
    for (let i = 1; i < inRig.length; i++) {
      const s = inRig[i - 1], o = inRig[i], gap = Math.abs(wrap180(rigFile.shots[s].sun_azimuth_deg - rigFile.shots[o].sun_azimuth_deg));
      if ((shots.includes(s) || shots.includes(o)) && gap > SCENE_STEP_DEG + 1e-9) fail(G, `${s} and ${o} are consecutive in scene ${sc} but their sun azimuths differ by ${gap.toFixed(1)} deg (more than ${SCENE_STEP_DEG}, one shadow direction per scene)`);
    }
  }
  for (const s of shots) { // last, so the light, band and scene faults above report first
    const rd = rigFile.shots[s].lights.find((l) => l.kind === 'rim').direction;
    if (!(Array.isArray(rd) && rd.length === 3 && rd.every(Number.isFinite) && Math.abs(Math.hypot(...rd) - 1) < 0.01 && rd[1] > 0)) fail('G134', `${s} rim has no unit direction above the horizon (Layout adds no rim light without one)`);
  }
  console.log(`PASS ${G} ${shots.length} shot rigs re-read`);
  process.exit(0);
}
const manifest = readJson(c.at('shot_manifest', { shot: a.shot }), G, 'shot manifest');
const camAz = camAzForShot(a.shot).az;
if (camAz === null) fail(G, `${a.shot} manifest has neither camera.pos+target nor camera.azimuth_deg: the key angle cannot be measured`);
// key angle is measured from the camera side (subject -> camera = camAz + 180), SOP 07 K1; a sun at camAz is behind the subject (180 deg)
const camSide = (camAz + 180) % 360;
const scene = sceneOf(a.shot);
const sidesOf = Object.fromEntries(scenes[scene].map((s) => [s, s === a.shot ? camSide : (() => { const ca = camAzForShot(s).az; return ca === null ? null : (ca + 180) % 360; })()]).filter(([, v]) => v !== null));
if (az === null) az = pickSceneAz(Object.entries(sidesOf));   // no azimuth given: the scene pick
const sceneAz = az;
const trim = trimOf(sceneAz, camSide, scenes[scene].length > 1 ? Math.min(trimMax, SCENE_STEP_DEG / 2) : trimMax);
az = ((sceneAz + trim) % 360 + 360) % 360;
// SOP 07 K5 K7 (Gemini A/B 17/12): a warmer key inside the sun band and a bluer sky fill inside the sky-hue tolerance; outside either band: refused
const sunK = a['sun-kelvin'] === undefined ? sunLo + 0.5 * (sunHi - sunLo) : Number(a['sun-kelvin']);
if (!(sunK >= sunLo && sunK <= sunHi)) fail('G140', `--sun-kelvin ${a['sun-kelvin']} is outside ${sunLo} to ${sunHi} K (look.pyr.sun_kelvin)`);
const FILL_HUE_TOL = 15;
let fillHue = skyFillHue;
if (a['fill-hue'] !== undefined) {
  const h = Number(a['fill-hue']);
  if (skyFillHue === null) fail('G140', '--fill-hue needs look.film.sky_fill_hue in params');
  if (!Number.isFinite(h) || Math.abs(wrap180(h - skyFillHue)) > FILL_HUE_TOL) fail('G140', `--fill-hue ${a['fill-hue']} is outside look.film.sky_fill_hue ${skyFillHue} +-${FILL_HUE_TOL}`);
  fillHue = h;
}
const kelvin = { sun: sunK, fill: frLo + 0.75 * (frHi - frLo), rim: frLo + 0.5 * (frHi - frLo), lamp: lampLo + 0.5 * (lampHi - lampLo) };
const key = 0.6 * sunMax;
const rad = (d) => (d * Math.PI) / 180;
const dir = [Math.cos(rad(elevation)) * Math.sin(rad(az)), Math.sin(rad(elevation)), Math.cos(rad(elevation)) * Math.cos(rad(az))].map((v) => Number(v.toFixed(5)));
const sunAngularDeg = 0.53;

const lights = [
  { id: 'sun', kind: 'sun', kelvin: kelvin.sun, color: kelvinToRgb(kelvin.sun), intensity: key, direction: dir, shadow: { radius: Number((sunAngularDeg * shadowPxPerDeg).toFixed(3)), bias: -0.0005, normalBias: SUN_NORMAL_BIAS } },
  { id: 'sky', kind: 'sky', hdri: 'morning', azimuth_deg: az, intensity: 1 },
  { id: 'fill', kind: 'fill', kelvin: kelvin.fill, color: fillHue === null ? kelvinToRgb(kelvin.fill) : hslHex(fillHue, fillSat, 0.86), intensity: Number((fillRatio * key).toFixed(3)) },
  { id: 'rim', kind: 'rim', kelvin: kelvin.rim, color: kelvinToRgb(kelvin.rim), intensity: Number((0.6 * key).toFixed(3)), direction: rimDirOf(camAz, az, elevation) },
  // SOP 07 K11: a weak warm bounce from the sunlit ground, the warm end of the sun band, a third of the fill
  { id: 'bounce', kind: 'point', kelvin: sunLo, color: kelvinToRgb(sunLo), intensity: Number((fillRatio * key / 3).toFixed(3)) },
];
if (key > sunMax) fail(G, `sun strength ${key} is over ${sunMax}`);
const lampable = new Set((manifest.objects ?? []).filter((o) => ['lamp', 'window'].includes(o.kind)).map((o) => o.id));
for (const id of a.lamps ? a.lamps.split(',') : []) {
  if (!lampable.has(id)) fail(G, `${id} is not a lamp or window in the manifest of ${a.shot}`);
  lights.push({ id: `lamp:${id}`, kind: 'lamp', object: id, kelvin: kelvin.lamp, color: kelvinToRgb(kelvin.lamp), intensity: Number((lampRatio * key).toFixed(3)) });
}
const motive = { sun: 'sun', sky: 'sky', fill: 'sky', rim: 'sun', point: 'sun' };   // the bounce is the sun reflected by the lit ground
for (const l of lights) { l.sig = null; l.motivation = l.kind === 'lamp' ? l.object : motive[l.kind]; }

const keyAngle = Math.abs(wrap180(az - camSide));
if ((keyAngle < kaLo || keyAngle > kaHi) && backlitIntended.has(a.shot)) console.log(`BACKLIT-INTENDED ${a.shot} key angle ${keyAngle.toFixed(0)} deg (look.film.backlit_intended): rim and fill written`);
else if (keyAngle < kaLo || keyAngle > kaHi) console.log(backlit(a.shot, keyAngle, scene));
const myTrack = camAzForShot(a.shot).track, share = bandShare(myTrack, az);
if (share !== null) console.log(`${a.shot} hero frame ${myTrack.hero_frame} heading ${myTrack.hero_heading_deg} (start ${myTrack.start_heading_deg}) scene ${scene} sun ${az} trim ${trim} key angle ${keyAngle.toFixed(0)}: ${Math.round(share * 100)}% of ${myTrack.frames.length} tracked frames in band`);

const dest = c.at('lighting_rig', { version: a.version });
const rig = fs.existsSync(dest) ? readJson(dest, G, 'rig.json') : { version: a.version, tone: 'Neutral', exposure_delta_ev: 0, shots: {} };
rig.master ??= { sun_elevation_deg: elevNom, ao: true }; // the master rig G145 compares every shot with
rig.master.scenes ??= {};
rig.master.scenes[scene] = { sun_azimuth_deg: sceneAz, shots: scenes[scene] };
rig.shots[a.shot] = { scene, scene_sun_azimuth_deg: sceneAz, sun_trim_deg: trim, sun_elevation_deg: elevation, sun_azimuth_deg: az, key_angle_deg: keyAngle, ...(myTrack ? { hero_frame: myTrack.hero_frame, hero_heading_deg: myTrack.hero_heading_deg, frames_in_band_share: share } : {}), ao: true, character_key: { direction: dir, kelvin: kelvin.sun }, lights };
delete rig.record; // the output hash covers the body without the record field
const nullSigs = (v) => (Array.isArray(v) ? v.map(nullSigs) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'sig' || k === 'signature' ? null : nullSigs(x)])) : v);
const bytes = JSON.stringify(nullSigs(rig), null, 1) + '\n'; // the canonical bytes sign-verify hashes: no record, every sig and signature null
rig.record = unsignedRecord('sun-rig', a.version, sha256(`${a.shot}|${elevation}|${az}|${a.lamps ?? ''}`), bytes);
writeFileMk(dest, JSON.stringify(rig, null, 1) + '\n');
toolCall('sun-rig', process.argv.slice(2));
console.log(`PASS ${G} ${a.shot}: sun ${kelvin.sun} K at ${elevation} deg, ${lights.length} lights, wrote ${dest}`);
