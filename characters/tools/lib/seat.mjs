// Seat row (AC-4 G1/G3): every cast whose headwear is a crowned cap (flatCap) must have the head top inside the crown on all four sides,
// and the crown must sit at its part's capY (the brow rule moves only the peak). Builds each cast in node with browser stubs, so it runs
// as its own process: node seat.mjs <charRoot> [mutantsJson]; prints one JSON array of { cast, seat: {front,back,left,right}, liftBy }.
import * as THREE from 'three';
import fs from 'fs'; import path from 'path'; import { pathToFileURL, fileURLToPath } from 'url';

const ROOT = path.resolve(process.argv[2]), MUTANTS = JSON.parse(process.argv[3] || '[]');
const imp = rel => import(pathToFileURL(path.join(ROOT, rel)).href);
const { loadShot, readJson } = await imp('tools/lib/specs.mjs');
const { resolveBody, resolveFaceShape } = await imp('engine/resolve.js');
const { faceLine } = await imp('engine/clearance.js');
const { archetypeDefaults, castRefs, partFile, partKey, resolveCostume } = await imp('engine/costume.js');
const { makeRig } = await imp('engine/rig.js');
const { buildLook } = await imp('engine/build.js');
const { makeToon } = await imp('engine/toon.js');
const sink = () => { const f = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : f), apply: () => f, set: () => true }); return f; };
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: sink }) };
globalThis.fetch = async url => ({ json: async () => JSON.parse(fs.readFileSync(fileURLToPath(url), 'utf8')) });
THREE.TextureLoader.prototype.load = function (url, onLoad) { onLoad(new THREE.Texture()); };

const S = loadShot(ROOT, 'idle-engineer'), r3 = x => Math.round(x * 1000) / 1000;
const shell = S.rules.look.shape.head.faceShellRadius, rows = readJson(path.join(ROOT, 'style/expressions.json')).rows;

async function seatOf(cast, capY) {
  const body = resolveBody(S.style, cast), PARTS = {};
  for (const r of castRefs(cast)) PARTS[partKey(r.kind, r.id)] = readJson(path.join(ROOT, partFile(r.kind, r.id)));
  const key = partKey('headwear', cast.headwear.part), part = PARTS[key];
  if (part.builder !== 'flatCap') return null;
  if (capY !== undefined) part.sizes.capY.value = capY;
  const look = resolveCostume(S.style.palette, PARTS, cast, archetypeDefaults(body)).look;
  const { toon, inked } = makeToon(S.rules.look);
  const scene = new THREE.Scene(), rig = makeRig(body.params); scene.add(rig.root); rig.root.updateMatrixWorld(true);
  const line = faceLine({ shape: resolveFaceShape(S.style, look.faceShape).params, rows, clearance: S.style.clearance, shell });
  const egg = (await buildLook(rig, look, scene, { toon, inked, rules: S.rules.look, faceLine: line })).dress; egg.updateWorldMatrix(true, true);
  const Z = part.sizes, holder = egg.children.find(c => c.isGroup && Math.abs(c.rotation.x - Z.capTiltRad.value) < 1e-9 && (() => { let l = false; c.traverse(m => { l ||= m.geometry?.type === 'LatheGeometry'; }); return l; })());
  const inv = egg.matrixWorld.clone().invert(), v = new THREE.Vector3();
  let top = 1;
  for (const c0 of egg.children) if (c0 !== holder) c0.traverse(c => { if (!c.isMesh || c.material?.userData?.ink) return; const p = c.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(c.matrixWorld).applyMatrix4(inv); if (Math.hypot(v.x, v.z) < 0.3) top = Math.max(top, v.y); } });
  let crown; holder.traverse(c => { if (!crown && c.isMesh && c.geometry.type === 'LatheGeometry' && !c.material?.userData?.ink) crown = c; });
  const p = crown.geometry.attributes.position, rim = [];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (Math.abs(v.y) < 1e-6) rim.push(v.clone().applyMatrix4(crown.matrixWorld).applyMatrix4(inv)); }
  const pick = fn => rim.reduce((a, b) => (fn(b) > fn(a) ? b : a));
  const sides = { front: pick(q => q.z), back: pick(q => -q.z), left: pick(q => q.x), right: pick(q => -q.x) };
  return { seat: Object.fromEntries(Object.entries(sides).map(([k, q]) => [k, r3(top - q.y)])), liftBy: r3(holder.position.y - Z.capY.value), headTop: r3(top) };
}

const out = [];
for (const f of fs.readdirSync(path.join(ROOT, 'casts')).filter(f => f.endsWith('.json')).sort()) {
  const cast = readJson(path.join(ROOT, 'casts', f)); if (!cast.headwear) continue;
  const r = await seatOf(cast); if (r) out.push({ cast: cast.id, part: cast.headwear.part, ...r });
}
for (const m of MUTANTS) out.push({ cast: m.cast, mutant: m.name, part: m.part, ...await seatOf(readJson(path.join(ROOT, 'casts', `${m.cast}.json`)), m.capY) });
console.log(JSON.stringify(out));
