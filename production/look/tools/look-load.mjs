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
      meshes.push(Object.freeze({ name: mesh.name ?? `mesh${mi}`, primitive: pi, material: prim.material ?? null, attributes: Object.freeze(attrs), index: index && Object.freeze(index) }));
    }
  }
  const meshHash = sha256(Buffer.concat(parts));
  return Object.freeze({ path: glbPath, handoffHash, meshHash, meshes: Object.freeze(meshes), json: Object.freeze(structuredClone(glb.json)) });
}

// surface area in m2 of the loaded geometry, from triangle positions (the area gate reads the mesh, never a manifest field)
export function meshArea(asset, scale = 1) {
  let area = 0;
  for (const m of asset.meshes) {
    const p = m.attributes.POSITION?.array; if (!p) continue;
    const ix = m.index?.array, tri = (m.index?.count ?? m.attributes.POSITION.count) / 3;
    for (let t = 0; t < tri; t++) {
      const i = ix ? [ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2];
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = i.flatMap((j) => [p[j * 3], p[j * 3 + 1], p[j * 3 + 2]]);
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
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
    // discovery: every model.glb at the latest version of each asset under the assets lane models/ folder
    const root = path.join(film, 'production', 'assets', 'models');
    const found = [];
    const dirs = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return []; } };
    for (const g of dirs(root)) for (const id of dirs(path.join(root, g))) {
      const vs = dirs(path.join(root, g, id)).filter((v) => /^v\d{3}$/.test(v)).sort();
      const f = vs.length && path.join(root, g, id, vs[vs.length - 1], 'model.glb');
      if (f && fs.existsSync(f) && (a.all || id === a.asset)) found.push(f);
    }
    if (!found.length) fail(G, a.all ? `no handoff glb under ${root}` : `no handoff glb for asset ${a.asset} under ${root}`);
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
