// Shared helpers of the tier-2 gate tools in tools/gate/. Not a gate tool itself.
// Call shape of check.sh: node <tool> <film-root> <G-id> <scope> <version>   scope = shot:S1 | asset:taxi | material:id | pair:S1-S2 | film:all
// Flags --film --gate --scope --version do the same. Exit 0 with "PASS G<n> ..."; exit 1 with "FAIL G<n> <reason>" (stderr). A missing input is a FAIL.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, readJsonOpt, paramNum, param, sha256 } from '../_lib.mjs';
import { loadAsset } from '../look-load.mjs';
export { fail, readJsonOpt, paramNum, param, sha256, fs, path };

export function begin(tool, gates, notes) {
  const usage = `usage: node ${tool} <film-root> <G-id> <scope> <version>   (or --film --gate --scope --version)
gates: ${gates.join(' ')}
scope: shot:S1 | asset:<id> | material:<id> | pair:S1-S2 | film:all
${notes}
Exit 0 with "PASS G<n> ..."; exit 1 with "FAIL G<n> <reason>". A missing input file or key is a FAIL, never a PASS.`;
  const a = parseArgs(process.argv.slice(2), { value: ['film', 'gate', 'scope', 'version'] }, gates[0], usage);
  const [p0, p1, p2, p3] = a._;
  if (p0 && !a.film) a.film = p0;
  const gate = a.gate ?? p1;
  const scope = a.scope ?? p2;
  const version = a.version ?? p3;
  if (!gate) fail(gates[0], 'needs a gate id');
  if (!gates.includes(gate)) fail(gate, `${tool} does not serve ${gate} (it serves ${gates.join(' ')})`);
  if (!scope || !scope.includes(':')) fail(gate, 'needs a scope such as shot:S1, asset:taxi, material:id, pair:S1-S2 or film:all');
  if (!/^v\d{3}$/.test(version ?? '')) fail(gate, `version ${version} is not vNNN`);
  const [kind, ...r] = scope.split(':');
  const c = context(a, gate);
  return { c, gate, kind, val: r.join(':'), version };
}

export const need = (c, key, vars, what) => {
  const p = c.at(key, vars);
  const j = readJsonOpt(p);
  return j ?? fail(c.gate, `missing or unreadable ${what} ${p}`);
};

// dotted key such as handoff.version or cameras.S1.locked; flat keys and nested objects, in every block params.json may use
export function pget(params, dotted) {
  for (const blk of [params, params.look, params.keys, params.lane, params.params]) {
    if (!blk || typeof blk !== 'object') continue;
    let cur = blk[dotted] ?? blk[dotted.replace(/^look\./, '')];
    if (cur === undefined) {
      cur = blk;
      for (const k of dotted.split('.')) { cur = cur && typeof cur === 'object' ? cur[k] : undefined; if (cur === undefined) break; }
    }
    if (cur === undefined) continue;
    return cur && typeof cur === 'object' && !Array.isArray(cur) && 'value' in cur ? cur.value : cur;
  }
  return undefined;
}
export const pneed = (params, dotted, gate) => { const v = pget(params, dotted); return (v === undefined || v === null || v === '') ? fail(gate, `params.json has no value for ${dotted}`) : v; };
export const numOf = (v, gate, what) => { const n = typeof v === 'number' ? v : Number(String(v).match(/-?\d+(?:\.\d+)?/)?.[0]); return Number.isFinite(n) ? n : fail(gate, `${what} is not a number`); };

export function shotList(c) {
  const dir = path.dirname(c.at('shot_manifest', { shot: 'S1' }));
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return fail(c.gate, `no shots folder ${dir}`); }
  const s = names.map((f) => f.match(/^(S(?:10|[1-9]))\.json$/)?.[1]).filter(Boolean).sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)));
  return s.length ? s : fail(c.gate, `no shot manifest in ${dir}`);
}

// ---- glb access (read-only, through look-load.mjs) ----
const dirs = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return []; } };
const PASSED = new Set(['pass', 'passed', 'approved', 'tester-pass', 'tested', 'ok']);
const isPassed = (st) => !!st && (PASSED.has(String(st.status || '').toLowerCase()) || st.tester === 'pass' || st.tester === 'passed' || st.tester?.pass === true || st.tester?.status === 'pass' || st.passed === true);
// latest handoff glb of one asset (same discovery as look-load.mjs --asset): models/<group>/<id>/vNNN/model.glb and hero/<id>/vNNN/model.glb
export function findGlb(filmRoot, id) {
  const base = path.join(filmRoot, 'production', 'assets');
  const cands = [];
  for (const g of dirs(path.join(base, 'models'))) cands.push([path.join(base, 'models', g, id), false]);
  cands.push([path.join(base, 'hero', id), true]);
  for (const [dir, mustPass] of cands) {
    const vs = dirs(dir).filter((v) => /^v\d+$/.test(v)).sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)));
    if (!vs.length) continue;
    const st = (v) => readJsonOpt(path.join(dir, v, 'status.json'));
    const gated = mustPass || vs.some((v) => st(v) !== null);
    const pick = gated ? [...vs].reverse().find((v) => isPassed(st(v))) : vs[vs.length - 1];
    const f = pick && path.join(dir, pick, 'model.glb');
    if (f && fs.existsSync(f)) return f;
  }
  return null;
}
export function openAsset(c, id) {
  const f = findGlb(c.filmRoot, id);
  if (!f) fail(c.gate, `no handoff glb for asset ${id} under production/assets`);
  return { file: f, asset: loadAsset(f, undefined, c.gate) };
}

const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (a, b) => { const o = new Array(16).fill(0); for (let k = 0; k < 4; k++) for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) o[k * 4 + r] += a[q * 4 + r] * b[k * 4 + q]; return o; };
export function nodeMatrix(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}
// { mesh index, world matrix } for every node holding a mesh
export function placements(asset) {
  const nodes = asset.json.nodes ?? [];
  const roots = asset.json.scenes?.[asset.json.scene ?? 0]?.nodes ?? nodes.map((_, i) => i).filter((i) => !nodes.some((n) => (n.children ?? []).includes(i)));
  const out = [];
  const visit = (i, parent) => { const n = nodes[i], m = mul(parent, nodeMatrix(n)); if (n.mesh !== undefined) out.push({ mesh: n.mesh, m }); for (const ch of n.children ?? []) visit(ch, m); };
  if (nodes.length) for (const r of roots) visit(r, IDENT); else asset.meshes.forEach((m) => out.push({ mesh: m.meshIndex, m: IDENT }));
  return out;
}
export function worldBBox(asset) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const { mesh, m } of placements(asset)) for (const mp of asset.meshes) {
    if (mp.meshIndex !== mesh) continue;
    const p = mp.attributes.POSITION?.array; if (!p) continue;
    for (let j = 0; j < mp.attributes.POSITION.count; j++) for (let r = 0; r < 3; r++) {
      const v = m[r] * p[j * 3] + m[4 + r] * p[j * 3 + 1] + m[8 + r] * p[j * 3 + 2] + m[12 + r];
      if (v < lo[r]) lo[r] = v; if (v > hi[r]) hi[r] = v;
    }
  }
  return Number.isFinite(lo[0]) ? hi.map((h, i) => h - lo[i]) : null;
}
export function triangleCount(asset) {
  let t = 0;
  for (const mp of asset.meshes) if (mp.mode === 4) t += (mp.index?.count ?? mp.attributes.POSITION?.count ?? 0) / 3;
  return Math.floor(t);
}
// nodes whose applied transform is not identity: scale != 1, rotation != 0, or a matrix that is more than a translation
export function dirtyTransforms(asset) {
  const e = 1e-5, bad = [];
  for (const [i, n] of (asset.json.nodes ?? []).entries()) {
    const s = n.scale ?? [1, 1, 1], r = n.rotation ?? [0, 0, 0, 1];
    let dirty = s.some((v) => Math.abs(v - 1) > e) || Math.abs(Math.abs(r[3]) - 1) > e;
    if (n.matrix) dirty = n.matrix.some((v, k) => ![12, 13, 14].includes(k) && Math.abs(v - IDENT[k]) > e);
    if (dirty) bad.push(n.name ?? `node${i}`);
  }
  return bad;
}
// faces whose geometric normal points against the average of its vertex normals
export function flippedFaces(asset) {
  let flipped = 0;
  for (const mp of asset.meshes) {
    if (mp.mode !== 4 || !mp.attributes.NORMAL || !mp.attributes.POSITION) continue;
    const P = mp.attributes.POSITION.array, N = mp.attributes.NORMAL.array, ix = mp.index?.array;
    const tri = (mp.index?.count ?? mp.attributes.POSITION.count) / 3;
    for (let t = 0; t < tri; t++) {
      const [a, b, c] = ix ? [ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2];
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
      const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      const nx = N[a * 3] + N[b * 3] + N[c * 3], ny = N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1], nz = N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2];
      if (fx * nx + fy * ny + fz * nz < 0) flipped++;
    }
  }
  return flipped;
}
// material slot names used by the primitives of the glb
export function slotNames(asset) {
  const mats = asset.json.materials ?? [];
  const names = [];
  for (const mp of asset.meshes) if (mp.material !== null && !names.some((s) => s.i === mp.material)) names.push({ i: mp.material, name: mats[mp.material]?.name ?? `material${mp.material}` });
  return names;
}
export const pass = (gate, msg) => { console.log(`PASS ${gate} ${msg}`); process.exit(0); };
