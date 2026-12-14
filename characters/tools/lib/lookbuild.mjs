import * as THREE from 'three';
import fs from 'fs';
import path from 'path';
import { pathToFileURL, fileURLToPath } from 'url';
import { readJson } from './specs.mjs';
import { makeProp } from './sim.mjs';
import { resolveBody, resolveFaceShape } from '../../engine/resolve.js';
import { faceLine } from '../../engine/clearance.js';
import { archetypeDefaults, castRefs, partFile, partKey, resolveCostume } from '../../engine/costume.js';

const sink = () => { const f = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : f), apply: () => f, set: () => true }); return f; };
const fakeDocument = { createElement: () => ({ width: 0, height: 0, getContext: sink }) };
const fakeFetch = async url => ({ json: async () => JSON.parse(fs.readFileSync(fileURLToPath(url), 'utf8')) });

async function withBrowserStubs(fn) {
  const had = { document: globalThis.document, fetch: globalThis.fetch, load: THREE.TextureLoader.prototype.load };
  globalThis.document = fakeDocument;
  globalThis.fetch = fakeFetch;
  THREE.TextureLoader.prototype.load = function (url, onLoad) { onLoad(new THREE.Texture()); };
  try { return await fn(); } finally {
    if (had.document === undefined) delete globalThis.document; else globalThis.document = had.document;
    if (had.fetch === undefined) delete globalThis.fetch; else globalThis.fetch = had.fetch;
    THREE.TextureLoader.prototype.load = had.load;
  }
}

export function badGeometry(scene) {
  const found = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh) return;
    const pos = o.geometry?.attributes?.position;
    const name = o.name || o.geometry?.type || 'mesh';
    if (!pos || pos.count === 0) { found.push(`${name} has zero vertices`); return; }
    for (let i = 0; i < pos.array.length; i++) if (!Number.isFinite(pos.array[i])) { found.push(`${name} has a non-finite position (vertex ${Math.floor(i / pos.itemSize)})`); return; }
  });
  return found;
}

const memo = new Map();
const NOT_CASTS = { 'matrix.json': 'generator input for casts/matrix/, not a character' };

async function buildOne(root, S, ctx, cast) {
  let body;
  try { body = resolveBody(S.style, cast); } catch (err) { return [`did not prepare: ${err.message.split('\n')[0]}`]; }
  const PARTS = {};
  for (const r of castRefs(cast)) { const f = path.join(root, partFile(r.kind, r.id)); if (!fs.existsSync(f)) return [`did not prepare: part file missing ${partFile(r.kind, r.id)}`]; PARTS[partKey(r.kind, r.id)] = readJson(f); }
  const key = JSON.stringify([root, cast, PARTS, S.style, S.shot.clip]);
  if (memo.has(key)) return memo.get(key);
  const found = await buildChecked(root, S, ctx, cast, body, PARTS);
  memo.set(key, found);
  return found;
}

async function buildChecked(root, S, ctx, cast, body, PARTS) {
  let look;
  try { look = resolveCostume(S.style.palette, PARTS, cast, archetypeDefaults(body)).look; } catch (err) { return [`did not prepare: ${err.message.split('\n')[0]}`]; }
  const imp = rel => import(pathToFileURL(path.join(root, rel)).href);
  const [{ buildLook }, { makeToon }] = await Promise.all([imp('engine/build.js'), imp('engine/toon.js')]);
  const { toon, inked } = makeToon(S.rules.look);
  const scene = new THREE.Scene(), rig = ctx.engine.makeRig(body.params);
  scene.add(rig.root);
  const prop = makeProp(S.prop);
  rig.root.updateMatrixWorld(true);
  rig.S.hand_R.add(prop);
  const player = ctx.engine.makePlayer(S.acting, S.voice.marks, S.rules.acting);
  try {
    const line = faceLine({ shape: resolveFaceShape(S.style, look.faceShape).params, rows: readJson(path.join(root, 'style/expressions.json')).rows, clearance: S.style.clearance, shell: S.rules.look.shape.head.faceShellRadius });
    const built = await buildLook(rig, look, scene, { toon, inked, rules: S.rules.look, faceLine: line });
    built.update(player.apply(S.shot.clip.t0, rig, prop));
    return badGeometry(scene);
  } catch (err) { return [`the look did not build: ${err.message.split('\n')[0]}`]; }
}

function castFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name))) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) castFiles(f, out); else if (e.name.endsWith('.json')) out.push(f);
  }
  return out;
}

export async function lookFindings(root, S, ctx) {
  const casts = new Map([[S.cast.id ?? '(shot cast)', S.cast]]), skipped = [], findings = [];
  for (const f of castFiles(path.join(root, 'casts'))) {
    const name = path.basename(f);
    if (NOT_CASTS[name]) { skipped.push(`${name}: ${NOT_CASTS[name]}`); continue; }
    const c = readJson(f);
    if (c.id === undefined) { findings.push(`${path.relative(root, f)} has no cast id`); continue; }
    if (!casts.has(c.id)) casts.set(c.id, c);
  }
  let built = 0;
  await withBrowserStubs(async () => {
    for (const cast of casts.values()) {
      const found = await buildOne(root, S, ctx, cast);
      if (!found.length) built++;
      findings.push(...found.map(x => `cast ${cast.id}: ${x}`));
    }
  });
  const total = casts.size;
  if (built === 0) findings.push('no cast built');
  else if (built < total && !findings.length) findings.push(`built ${built}/${total} with no reason`);
  return { findings, built, total, skipped };
}
