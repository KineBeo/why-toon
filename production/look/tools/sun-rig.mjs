#!/usr/bin/env node
// G216 (G134 G137 G138 G140): writes every light of a shot from the sun elevation. There is no colour argument.
// Colours come from the kelvin bands in params. Faults made impossible: ORANGE-SUN, BLOWN-WHITE (sun strength over its ceiling).
import fs from 'node:fs';
import { parseArgs, context, loadParams, param, paramNum, paramRange, fail, sha256, writeFileMk, unsignedRecord, toolCall, readJson, readJsonOpt, paramOpt, kelvinToRgb } from './_lib.mjs';

const G = 'G216';
const USAGE = `usage: node sun-rig.mjs [--film <film-root>] --shot S4 --version v001 [--elevation 28] [--hdri-azimuth <deg>] [--lamps id,id]
With --check [--shot S]: re-reads rig.json (all shots without --shot) against the bands.
Merges one shot into lighting/<version>/rig.json: sun, sky, fill, rim and each named lamp. --elevation defaults to look.film.sun_elevation and is refused outside its tolerance.
The sun azimuth is the HDRI sun azimuth (--hdri-azimuth or key look.film.hdri_sun_azimuth_deg), so sun and sky are one system; with neither, it is picked 45 deg from the camera side. The key angle (sun vs subject->camera direction) must be 30 to 60 deg.
A lamp is written only for an object the shot manifest lists as lamp or window. There is no colour argument. Exit 0 on pass; exit 1 with "FAIL G216 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'shot', 'version', 'elevation', 'hdri-azimuth', 'lamps'], bool: ['check'] }, G, USAGE);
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
if (a.check) { /* azimuth comes from the stored rig */ } else if (az === undefined) az = null;
else if (!Number.isFinite(Number(az)) || String(az).trim() === '') fail(G, `sun azimuth ${JSON.stringify(az)} is not a number (--hdri-azimuth or look.film.hdri_sun_azimuth_deg)`);
else az = Number(az);

const [sunLo, sunHi] = paramRange(params, 'look.pyr.sun_kelvin', G);
const [frLo, frHi] = paramRange(params, 'look.pyr.fill_rim_kelvin', G);
const [lampLo, lampHi] = paramRange(params, 'look.pyr.lamp_kelvin', G);
const sunMax = paramNum(params, 'look.pyr.sun_strength_max', G);
const lampRatio = paramNum(params, 'look.pyr.lamp_strength_ratio_max', G);
const [kaLo, kaHi] = paramRange(params, 'look.film.key_angle', G);
const shadowPxPerDeg = paramNum(params, 'look.film.shadow_px_per_deg', G);

if (a.check) { // re-read the rig of one shot (or all shots): elevation, kelvin bands, strengths, one signature slot per light
  const rigFile = readJsonOpt(c.at('lighting_rig', { version: a.version }));
  if (!rigFile) fail(G, `no rig.json for ${a.version}`);
  const shots = a.shot ? [a.shot] : Object.keys(rigFile.shots ?? {});
  if (!shots.length) fail(G, 'rig.json has no shot');
  const [kLo, kHi] = [sunLo, sunHi];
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
    const cam = camAzOf(readJsonOpt(c.at('shot_manifest', { shot: s }))?.camera);
    if (cam === null || !Number.isFinite(r.sun_azimuth_deg)) fail(G, `${s} key angle cannot be measured: ${cam === null ? 'the shot manifest has no camera azimuth' : 'rig.json has no sun_azimuth_deg'}`);
    const ka = Math.abs(wrap180(r.sun_azimuth_deg - (cam + 180)));
    if (ka < kaLo || ka > kaHi) fail(G, `${s} key angle ${ka.toFixed(0)} deg from the camera side is outside ${kaLo} to ${kaHi}${ka > 90 ? ' (the sun is behind the subject, backlight)' : ''}`);
    for (const l of r.lights) if (!('sig' in l)) fail(G, `${s} light ${l.id} has no signature slot (hand-set light)`);
  }
  console.log(`PASS ${G} ${shots.length} shot rigs re-read`);
  process.exit(0);
}
const manifest = readJson(c.at('shot_manifest', { shot: a.shot }), G, 'shot manifest');
const camAz = camAzOf(manifest.camera);
if (camAz === null) fail(G, `${a.shot} manifest has neither camera.pos+target nor camera.azimuth_deg: the key angle cannot be measured`);
// key angle is measured from the camera side (subject -> camera = camAz + 180), SOP 07 K1; a sun at camAz is behind the subject (180 deg)
const camSide = (camAz + 180) % 360;
if (az === null) az = (camSide + (kaLo + kaHi) / 2) % 360;   // no azimuth given: pick the middle of the band on the camera side
const kelvin = { sun: sunLo + 0.5 * (sunHi - sunLo), fill: frLo + 0.75 * (frHi - frLo), rim: frLo + 0.5 * (frHi - frLo), lamp: lampLo + 0.5 * (lampHi - lampLo) };
const key = 0.6 * sunMax;
const rad = (d) => (d * Math.PI) / 180;
const dir = [Math.cos(rad(elevation)) * Math.sin(rad(az)), Math.sin(rad(elevation)), Math.cos(rad(elevation)) * Math.cos(rad(az))].map((v) => Number(v.toFixed(5)));
const sunAngularDeg = 0.53;

const lights = [
  { id: 'sun', kind: 'sun', kelvin: kelvin.sun, color: kelvinToRgb(kelvin.sun), intensity: key, direction: dir, shadow: { radius: Number((sunAngularDeg * shadowPxPerDeg).toFixed(3)), bias: -0.0005 } },
  { id: 'sky', kind: 'sky', hdri: 'morning', azimuth_deg: az, intensity: 1 },
  { id: 'fill', kind: 'fill', kelvin: kelvin.fill, color: kelvinToRgb(kelvin.fill), intensity: Number((0.35 * key).toFixed(3)) },
  { id: 'rim', kind: 'rim', kelvin: kelvin.rim, color: kelvinToRgb(kelvin.rim), intensity: Number((0.6 * key).toFixed(3)) },
];
if (key > sunMax) fail(G, `sun strength ${key} is over ${sunMax}`);
const lampable = new Set((manifest.objects ?? []).filter((o) => ['lamp', 'window'].includes(o.kind)).map((o) => o.id));
for (const id of a.lamps ? a.lamps.split(',') : []) {
  if (!lampable.has(id)) fail(G, `${id} is not a lamp or window in the manifest of ${a.shot}`);
  lights.push({ id: `lamp:${id}`, kind: 'lamp', object: id, kelvin: kelvin.lamp, color: kelvinToRgb(kelvin.lamp), intensity: Number((lampRatio * key).toFixed(3)) });
}
const motive = { sun: 'sun', sky: 'sky', fill: 'sky', rim: 'sun' };
for (const l of lights) { l.sig = null; l.motivation = l.kind === 'lamp' ? l.object : motive[l.kind]; }

const keyAngle = Math.abs(wrap180(az - camSide));
if (keyAngle < kaLo || keyAngle > kaHi) fail(G, `${a.shot} key angle ${keyAngle.toFixed(0)} deg from the camera side is outside ${kaLo} to ${kaHi} (sun azimuth ${az.toFixed(1)}, camera azimuth ${camAz.toFixed(1)}${keyAngle > 90 ? ': the sun is behind the subject, backlight' : ''})`);

const dest = c.at('lighting_rig', { version: a.version });
const rig = fs.existsSync(dest) ? readJson(dest, G, 'rig.json') : { version: a.version, tone: 'Neutral', exposure_delta_ev: 0, shots: {} };
rig.master ??= { sun_elevation_deg: elevNom, ao: true }; // the master rig G145 compares every shot with
rig.shots[a.shot] = { sun_elevation_deg: elevation, sun_azimuth_deg: az, key_angle_deg: keyAngle, ao: true, character_key: { direction: dir, kelvin: kelvin.sun }, lights };
delete rig.record; // the output hash covers the body without the record field
const nullSigs = (v) => (Array.isArray(v) ? v.map(nullSigs) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'sig' || k === 'signature' ? null : nullSigs(x)])) : v);
const bytes = JSON.stringify(nullSigs(rig), null, 1) + '\n'; // the canonical bytes sign-verify hashes: no record, every sig and signature null
rig.record = unsignedRecord('sun-rig', a.version, sha256(`${a.shot}|${elevation}|${az}|${a.lamps ?? ''}`), bytes);
writeFileMk(dest, JSON.stringify(rig, null, 1) + '\n');
toolCall('sun-rig', process.argv.slice(2));
console.log(`PASS ${G} ${a.shot}: sun ${kelvin.sun} K at ${elevation} deg, ${lights.length} lights, wrote ${dest}`);
