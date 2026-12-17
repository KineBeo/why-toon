#!/usr/bin/env node
// G216 (G134 G137 G138 G140): writes every light of a shot from the sun elevation. There is no colour argument.
// Colours come from the kelvin bands in params. Faults made impossible: ORANGE-SUN, BLOWN-WHITE (sun strength over its ceiling).
import fs from 'node:fs';
import { parseArgs, context, loadParams, param, paramNum, paramRange, fail, sha256, writeFileMk, unsignedRecord, toolCall, readJson, kelvinToRgb } from './_lib.mjs';

const G = 'G216';
const USAGE = `usage: node sun-rig.mjs [--film <film-root>] --shot S4 --version v001 [--elevation 28] [--hdri-azimuth <deg>] [--lamps id,id]
Merges one shot into lighting/<version>/rig.json: sun, sky, fill, rim and each named lamp. --elevation defaults to look.film.sun_elevation and is refused outside its tolerance.
The sun azimuth is the HDRI sun azimuth (--hdri-azimuth or key look.film.hdri_sun_azimuth_deg), so sun and sky are one system.
A lamp is written only for an object the shot manifest lists as lamp or window. There is no colour argument. Exit 0 on pass; exit 1 with "FAIL G216 <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'shot', 'version', 'elevation', 'hdri-azimuth', 'lamps'] }, G, USAGE);
if (!a.shot || !a.version) fail(G, 'needs --shot and --version');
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
if (az === undefined) { try { az = paramNum(params, 'look.film.hdri_sun_azimuth_deg', G); } catch { az = undefined; } }
if (az === undefined || !Number.isFinite(Number(az))) fail(G, 'no HDRI sun azimuth: pass --hdri-azimuth or set look.film.hdri_sun_azimuth_deg');
az = Number(az);

const [sunLo, sunHi] = paramRange(params, 'look.pyr.sun_kelvin', G);
const [frLo, frHi] = paramRange(params, 'look.pyr.fill_rim_kelvin', G);
const [lampLo, lampHi] = paramRange(params, 'look.pyr.lamp_kelvin', G);
const sunMax = paramNum(params, 'look.pyr.sun_strength_max', G);
const lampRatio = paramNum(params, 'look.pyr.lamp_strength_ratio_max', G);
const [kaLo, kaHi] = paramRange(params, 'look.film.key_angle', G);
const shadowPxPerDeg = paramNum(params, 'look.film.shadow_px_per_deg', G);

const manifest = readJson(c.at('shot_manifest', { shot: a.shot }), G, 'shot manifest');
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
for (const l of lights) { l.sig = null; }

let keyAngle = null;
const camAz = manifest.camera?.azimuth_deg;
if (typeof camAz === 'number') {
  keyAngle = Math.abs(((az - camAz + 540) % 360) - 180);
  if (keyAngle < kaLo || keyAngle > kaHi) fail(G, `key angle ${keyAngle.toFixed(0)} deg from the camera axis is outside ${kaLo} to ${kaHi}`);
}

const dest = c.at('rig_file', { version: a.version });
const rig = fs.existsSync(dest) ? readJson(dest, G, 'rig.json') : { version: a.version, tone: 'Neutral', exposure_delta_ev: 0, shots: {} };
rig.shots[a.shot] = { sun_elevation_deg: elevation, sun_azimuth_deg: az, key_angle_deg: keyAngle, lights };
const bytes = JSON.stringify(rig, null, 1) + '\n';
rig.record = unsignedRecord('sun-rig', a.version, sha256(`${a.shot}|${elevation}|${az}|${a.lamps ?? ''}`), bytes);
writeFileMk(dest, JSON.stringify(rig, null, 1) + '\n');
toolCall('sun-rig', process.argv.slice(2));
console.log(`PASS ${G} ${a.shot}: sun ${kelvin.sun} K at ${elevation} deg, ${lights.length} lights, wrote ${dest}`);
