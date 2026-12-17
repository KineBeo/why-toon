#!/usr/bin/env node
// G214 (G12 G22): the only opener of asset geometry in look code. Buffers come back frozen read-only: no handle writes a vertex, UV or index.
// Fault made impossible: SHAPE-IN-LOOK (look code editing the shape).
// import { loadAsset, meshArea } from './look-load.mjs'   |   node look-load.mjs --glb <file.glb> [--expect <sha256>] [--selftest]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, fail, sha256, toolCall } from './_lib.mjs';

const G = 'G214';
const USAGE = `usage: node look-load.mjs [--film <film-root>] (--glb <file> | --asset <id> [latest handoff] | --all | --group <g> --asset <id> --handoff-version v001 [--assets-tree production/assets/tree.json]) [--expect <sha256>] [--selftest]
Opens the handoff glb read-only, prints the handoff hash (sha256 of the file) and the mesh hash (sha256 of the geometry bytes).
--expect: exit 1 when the handoff hash differs. --selftest: tries one write on every buffer, exit 1 if any write succeeds.
Library use: import { loadAsset, meshArea } from './look-load.mjs'. Exit 0 on pass; exit 1 with "FAIL G214 <reason>".`;

const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const BLOCKED = new Set(['set', 'fill', 'sort', 'reverse', 'copyWithin', 'buffer', 'subarray']);

function readOnly(typed) {
  const err = () => { throw new TypeError('look code cannot write geometry (look-load.mjs read-only buffer)'); };
  return new Proxy(typed, {
    get(t, p) {
      if (BLOCKED.has(p)) return p === 'buffer' ? t.buffer.slice(t.byteOffset, t.byteOffset + t.byteLength) : err;
      const v = typeof p === 'symbol' || p === 'length' ? Reflect.get(t, p, t) : t[p];
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set: err, defineProperty: err, deleteProperty: err, setPrototypeOf: err,
  });
}

function parseGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a glb file');
  let off = 12, json = null, bin = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8'));
    else if (type === 0x004e4942 && !bin) bin = data;
    off += 8 + len;
  }
  if (!json || !bin) throw new Error('glb has no JSON or BIN chunk');
  return { json, bin };
}

function accessor({ json, bin }, idx) {
  const ac = json.accessors[idx], bv = json.bufferViews[ac.bufferView];
  const [Ctor, size] = COMP[ac.componentType], n = NCOMP[ac.type];
  const start = (bv.byteOffset ?? 0) + (ac.byteOffset ?? 0), stride = bv.byteStride ?? size * n;
  const out = new Ctor(ac.count * n);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const get = { 5126: 'getFloat32', 5125: 'getUint32', 5123: 'getUint16', 5121: 'getUint8', 5122: 'getInt16', 5120: 'getInt8' }[ac.componentType];
  for (let i = 0; i < ac.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = dv[get](start + i * stride + k * size, true);
  return { data: out, itemSize: n, count: ac.count };
}

export function loadAsset(glbPath, expectHash, gate = G) {
  try { return loadAssetRaw(glbPath, expectHash, gate); } catch (e) { return fail(gate, `cannot open ${glbPath}: ${e.message}`); }
}

function loadAssetRaw(glbPath, expectHash, gate) {
  const buf = fs.readFileSync(glbPath);
  const handoffHash = sha256(buf);
  if (expectHash && expectHash !== handoffHash) fail(gate, `handoff hash ${handoffHash} differs from expected ${expectHash}`);
  const glb = parseGlb(buf);
  const parts = [], meshes = [];
  for (const [mi, mesh] of (glb.json.meshes ?? []).entries()) {
    for (const [pi, prim] of mesh.primitives.entries()) {
      const attrs = {};
      for (const [name, idx] of Object.entries(prim.attributes)) {
        const ac = accessor(glb, idx); parts.push(Buffer.from(ac.data.buffer));
        attrs[name] = Object.freeze({ itemSize: ac.itemSize, count: ac.count, array: readOnly(ac.data) });
      }
      let index = null;
      if (prim.indices !== undefined) { const ac = accessor(glb, prim.indices); parts.push(Buffer.from(ac.data.buffer)); index = Object.freeze({ count: ac.count, array: readOnly(ac.data) }); }
      meshes.push(Object.freeze({ name: mesh.name ?? `mesh${mi}`, meshIndex: mi, mode: prim.mode ?? 4, primitive: pi, material: prim.material ?? null, attributes: Object.freeze(attrs), index: index && Object.freeze(index) }));
    }
  }
  const meshHash = sha256(Buffer.concat(parts));
  return Object.freeze({ path: glbPath, handoffHash, meshHash, meshes: Object.freeze(meshes), json: Object.freeze(structuredClone(glb.json)) });
}

// surface area in m2 of the loaded geometry: every scene node that holds a mesh counts (each instance), with its world matrix applied; triangle lists only (mode 4)
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function nodeMatrix(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}
export function meshArea(asset, scale = 1) {
  const nodes = asset.json.nodes ?? [];
  const sceneRoots = asset.json.scenes?.[asset.json.scene ?? 0]?.nodes ?? nodes.map((_, i) => i).filter((i) => !nodes.some((n) => (n.children ?? []).includes(i)));
  const placements = []; // { mesh index, world matrix } for every node that holds a mesh
  const visit = (i, parent) => { const n = nodes[i], m = mul(parent, nodeMatrix(n)); if (n.mesh !== undefined) placements.push({ mesh: n.mesh, m }); for (const ch of n.children ?? []) visit(ch, m); };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  if (nodes.length) for (const r of sceneRoots) visit(r, I); else asset.meshes.forEach((m) => placements.push({ mesh: m.meshIndex, m: I }));
  let area = 0;
  for (const { mesh, m } of placements) for (const mp of asset.meshes) {
    if (mp.meshIndex !== mesh || mp.mode !== 4) continue;
    const p = mp.attributes.POSITION?.array; if (!p) continue;
    const at = (j) => [0, 1, 2].map((r) => m[r] * p[j * 3] + m[4 + r] * p[j * 3 + 1] + m[8 + r] * p[j * 3 + 2] + m[12 + r]);
    const ix = mp.index?.array, tri = (mp.index?.count ?? mp.attributes.POSITION.count) / 3;
    for (let t = 0; t < tri; t++) {
      const [A, B, C] = (ix ? [ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2]).map(at);
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      area += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    }
  }
  return area * scale * scale;
}

function selftest(asset) {
  let tried = 0;
  const bufs = asset.meshes.flatMap((m) => [...Object.values(m.attributes), m.index].filter(Boolean));
  for (const buf of bufs) {
    for (const w of [() => { buf.array[0] = 12345; }, () => buf.array.set([1]), () => buf.array.fill(0), () => buf.array.sort()]) {
      tried++;
      let threw = false;
      try { w(); } catch { threw = true; }
      if (!threw) fail(G, 'a geometry write succeeded');
    }
  }
  const again = sha256(Buffer.concat(asset.meshes.flatMap((m) => [...Object.values(m.attributes), m.index].filter(Boolean)).map((b) => Buffer.from(b.array.buffer))));
  if (again !== asset.meshHash) fail(G, `mesh hash drift ${asset.meshHash} -> ${again}`);
  return tried;
}

async function main() {
  const a = parseArgs(process.argv.slice(2), { value: ['film', 'glb', 'group', 'asset', 'handoff-version', 'assets-tree', 'expect'], bool: ['selftest', 'all'] }, G, USAGE);
  let glb = a.glb;
  const film = path.resolve(a.film ?? process.cwd());
  if (a.all || (!glb && a.asset && (!a.group || !a['handoff-version']))) {
    // discovery: the latest vNNN model.glb of each asset, in both asset publish layouts:
    //   production/assets/models/<group>/<id>/vNNN/model.glb  and  production/assets/hero/<id>/vNNN/model.glb (work/, clay/ and any non-vNNN folder are skipped)
    const base = path.join(film, 'production', 'assets');
    const root = path.join(base, 'models');
    const found = [];
    const dirs = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return []; } };
    // Same pick as preprod/character-design/creator/serve.mjs: newest vN whose status.json is passed. A folder where no version has a status.json (models/ today) takes the newest version.
    const PASSED = new Set(['pass', 'passed', 'approved', 'tester-pass', 'tested', 'ok']);
    const isPassed = (st) => !!st && (PASSED.has(String(st.status || '').toLowerCase()) || st.tester === 'pass' || st.tester === 'passed' || st.tester?.pass === true || st.tester?.status === 'pass' || st.passed === true);
    const readStatus = (f) => { if (!fs.existsSync(f)) return undefined; try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
    const latest = (dir, id, mustPass) => {
      if (!(a.all || id === a.asset)) return;
      const vs = dirs(dir).filter((v) => /^v\d+$/.test(v)).sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)));
      if (!vs.length) return;
      const st = (v) => readStatus(path.join(dir, v, 'status.json'));
      const gated = mustPass || vs.some((v) => st(v) !== undefined);
      const pick = gated ? [...vs].reverse().find((v) => isPassed(st(v))) : vs[vs.length - 1];
      if (!pick) fail(G, `no passed version of ${id} under ${dir} (status.json of ${vs.join(', ')})`);
      const f = path.join(dir, pick, 'model.glb');
      if (fs.existsSync(f)) found.push(f);
    };
    for (const g of dirs(root)) for (const id of dirs(path.join(root, g))) latest(path.join(root, g, id), id, false);
    for (const id of dirs(path.join(base, 'hero'))) latest(path.join(base, 'hero', id), id, true);
    if (!found.length) fail(G, a.all ? `no handoff glb under ${base}` : `no handoff glb for asset ${a.asset} under ${base}`);
    let n = 0;
    for (const f of found) { const as = loadAsset(f); n += a.selftest ? selftest(as) : 0; }
    toolCall('look-load', process.argv.slice(2));
    console.log(`PASS ${G} ${found.length} handoff glb files opened read-only${a.selftest ? `, ${n} writes refused` : ''}`);
    return;
  }
  if (!glb) {
    if (!a.group || !a.asset || !a['handoff-version']) fail(G, 'needs --glb, or --asset (latest handoff), or --all, or --group --asset --handoff-version');
    const { loadTree, resolve: res } = await import('./paths.mjs');
    try {
      const t = loadTree(film, a['assets-tree'] ?? 'production/assets/tree.json');
      glb = path.join(film, res(t, 'model_file', { group: a.group, asset: a.asset, version: a['handoff-version'], file: 'model.glb' }));
    } catch (e) { fail(G, `assets tree: ${e.message}`); }
  }
  if (!fs.existsSync(glb)) fail(G, `no glb at ${glb}`);
  const asset = loadAsset(glb, a.expect);
  const writes = a.selftest ? selftest(asset) : 0;
  toolCall('look-load', process.argv.slice(2));
  console.log(`PASS ${G} handoff_hash=${asset.handoffHash} mesh_hash=${asset.meshHash} meshes=${asset.meshes.length}${a.selftest ? ` writes_refused=${writes}` : ''}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
