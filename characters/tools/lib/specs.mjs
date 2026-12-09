import fs from 'fs';
import path from 'path';

import { resolveBody, resolveRules } from '../../engine/resolve.js';
import { archetypeDefaults, castRefs, costumeFindings, faceShapeOf, partFile, partKey } from '../../engine/costume.js';

export const GATE_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));
export const STYLE_FILES = ['body', 'face', 'look', 'camera', 'audio', 'acting', 'palette'];
export const loadStyle = root => Object.fromEntries(STYLE_FILES.map(n => [n, readJson(path.join(root, 'style', `${n}.json`))]));
export const FPS = 30;
export const thresholds = () => readJson(path.join(GATE_DIR, 'thresholds.json'));

export function resolveTime(value, marks) {
  if (typeof value === 'number') return value;
  const m = /^([A-Za-z]+)([+-][0-9]+(?:\.[0-9]+)?)?$/.exec(value);
  if (!m || !(m[1] in marks)) return null;
  return marks[m[1]] + (m[2] ? +m[2] : 0);
}

export const NO_PROP = { id: 'none', name: 'no prop', sockets: {}, gripPoints: [], collision: [] };

export function loadShot(root, shotId) {
  const shotPath = fs.existsSync(shotId) ? shotId : path.join(root, 'shots', `${shotId}.json`);
  const shot = readJson(shotPath);
  const at = rel => path.join(root, rel);
  const style = loadStyle(root), cast = readJson(at(shot.cast));
  const parts = {};
  for (const ref of castRefs(cast)) { const f = at(partFile(ref.kind, ref.id)); if (fs.existsSync(f)) parts[partKey(ref.kind, ref.id)] = readJson(f); }
  const facePart = parts[partKey('face', cast.face?.part)], faceDir = facePart ? facePart.params.decals : 'faces/', defaultFace = facePart?.params.defaultFace;
  let body = null, bodyError = null;
  try { body = resolveBody(style, cast); } catch (err) { bodyError = err.message; }
  const defaults = archetypeDefaults(body), faceShape = faceShapeOf(cast, defaults);
  const costumeProblems = costumeFindings(style.palette, parts, cast, defaults);
  return {
    root, shotId, shot, style, body, bodyError, parts, costumeProblems, faceDir, faceShape, defaultFace,
    rules: { acting: resolveRules(style, 'acting').params, camera: resolveRules(style, 'camera').params, look: resolveRules(style, 'look').params, audio: resolveRules(style, 'audio').params },
    cast, acting: readJson(at(shot.acting)), prop: shot.prop ? readJson(at(shot.prop)) : NO_PROP, hasProp: Boolean(shot.prop), hasCamera: Boolean(shot.camera), voice: readJson(at(shot.voice)),
    camera: shot.camera ? readJson(at(shot.camera)) : null, manifest: readJson(at(`${faceDir}manifest.json`)),
    worldProps: (shot.worldProps || []).map(w => fs.existsSync(at(w.prop)) ? readJson(at(w.prop)) : null),
  };
}

export function cloneSpecs(S) { return JSON.parse(JSON.stringify({ shot: S.shot, cast: S.cast, acting: S.acting, prop: S.prop, voice: S.voice, camera: S.camera, manifest: S.manifest, worldProps: S.worldProps })); }
