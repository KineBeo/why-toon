// Shared scaffolding of the planted-fault suites (G239). Builds a scratch film in os.tmpdir() and never writes into the real film or core.
// The scratch film holds a copy of the real tree.json and params.json (read only), so every key a tool asks for exists; each test then plants one fault.
// Film source: env LOOK_TEST_FILM (a film root), else the first films/*/production/look/tree.json found above this file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildFilmTree, TEMPLATE_PATH } from '../../tools/paths.mjs';

export const LOOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

export function findFilmSource() {
  if (process.env.LOOK_TEST_FILM) return path.resolve(process.env.LOOK_TEST_FILM);
  for (let d = LOOK; d !== path.dirname(d); d = path.dirname(d)) {
    const films = path.join(d, 'films');
    if (!fs.existsSync(films)) continue;
    const names = fs.readdirSync(films).sort((a, b) => (a === 'why-more-road-worse-traffic' ? -1 : b === 'why-more-road-worse-traffic' ? 1 : 0));
    for (const n of names) if (fs.existsSync(path.join(films, n, 'production/look/tree.json'))) return path.join(films, n);
  }
  throw new Error('no film source: set LOOK_TEST_FILM to a film root that holds production/look/tree.json and params.json');
}

// mutate(params) may edit the copied params.json in place before it is written.
export const TEST_MATERIALS = ['asphalt_02', 'brick_wall_001', 'concrete_pavement', 'metal_plate', 'painted_plaster_wall', 'wall', 'mm_metal', 'mm_plain'];
export function mkFilm({ mutate } = {}) {
  const src = findFilmSource();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'look-test-film-'));
  const lane = path.join(root, 'production/look');
  fs.mkdirSync(lane, { recursive: true });
  // the film's own enum lists (assets, shots, materials) on top of the canonical template, so the fixture never lags the film tree
  const filmTree = JSON.parse(fs.readFileSync(path.join(src, 'production/look/tree.json'), 'utf8'));
  const canon = JSON.parse(fs.readFileSync(TEMPLATE_PATH, 'utf8'));
  const enums = Object.fromEntries(Object.entries(filmTree.variables).filter(([k, v]) => ['asset', 'shot', 'material'].includes(k) && Array.isArray(v)));
  // the material ids the tests write stay valid whatever the film lists (the film enum changed at step 04 v001)
  enums.material = [...new Set([...(enums.material ?? []), ...TEST_MATERIALS])];
  fs.writeFileSync(path.join(lane, 'tree.json'), JSON.stringify(buildFilmTree(canon, enums)));
  const params = JSON.parse(fs.readFileSync(path.join(src, 'production/look/params.json'), 'utf8'));
  mutate?.(params);
  fs.writeFileSync(path.join(lane, 'params.json'), JSON.stringify(params, null, 1));
  const film = {
    root, lane, params,
    p: (rel) => path.join(lane, rel),
    write(rel, data) {
      const f = path.join(lane, rel);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, Buffer.isBuffer(data) || typeof data === 'string' ? data : JSON.stringify(data, null, 1) + '\n');
      return f;
    },
    cleanup() { fs.rmSync(root, { recursive: true, force: true }); },
  };
  return film;
}

export function run(script, args, { env = {}, cwd } = {}) {
  const r = spawnSync(process.execPath, [path.join(LOOK, script), ...args], { encoding: 'utf8', env: { ...process.env, ...env }, cwd, timeout: 60000 });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  return { status: r.status, out, fail: (out.match(/^FAIL (\S+) (.*)$/m) ?? [])[1] ?? null, reason: (out.match(/^FAIL \S+ (.*)$/m) ?? [])[1] ?? '' };
}

// A refusal: exit 1 and one `FAIL <gate> <reason>` line. gate may be a string or an array of acceptable ids.
export function refused(t, r, gate, why = '') {
  const gates = [].concat(gate);
  t.assert.strictEqual(r.status, 1, `expected exit 1, got ${r.status}: ${r.out.slice(0, 300)}`);
  t.assert.ok(gates.includes(r.fail), `expected FAIL ${gates.join('|')}, got ${r.fail}: ${r.out.slice(0, 300)}`);
  if (why) t.assert.match(r.reason, new RegExp(why, 'i'));
}
export function passed(t, r, gate) {
  t.assert.strictEqual(r.status, 0, `control must pass, got exit ${r.status}: ${r.out.slice(0, 300)}`);
  t.assert.match(r.out, new RegExp(`PASS ${gate}`));
}

// a minimal valid glb: one quad of side `side` metres (area side^2), one named material
export function glb(side = 2, materialName = 'wall_main_plaster') {
  const pos = new Float32Array([0, 0, 0, side, 0, 0, side, 0, side, 0, 0, side]);
  const idx = new Uint16Array([0, 1, 2, 0, 2, 3, 0, 0]);
  const bin = Buffer.concat([Buffer.from(pos.buffer), Buffer.from(idx.buffer)]);
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'wall' }],
    meshes: [{ name: 'wall', primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{ name: materialName }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [0, 0, 0], max: [side, 0, side] },
      { bufferView: 1, componentType: 5123, count: 6, type: 'SCALAR' },
    ],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.byteLength }, { buffer: 0, byteOffset: pos.byteLength, byteLength: 12 }],
    buffers: [{ byteLength: bin.length }],
  };
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const total = 12 + 8 + j.length + 8 + bin.length;
  const h = Buffer.alloc(12); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(total, 8);
  const c1 = Buffer.alloc(8); c1.writeUInt32LE(j.length, 0); c1.writeUInt32LE(0x4e4f534a, 4);
  const c2 = Buffer.alloc(8); c2.writeUInt32LE(bin.length, 0); c2.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, c1, j, c2, bin]);
}

// a w x h 8-bit RGB PNG filled by fn(x, y) -> [r, g, b]
export function png(w, h, fn, alpha = false) {   // alpha: fn returns [r, g, b, a] and the PNG is RGBA (colour type 6)
  const n = alpha ? 4 : 3, raw = Buffer.alloc((w * n + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const px = fn(x, y), o = y * (w * n + 1); raw[o] = 0; for (let k = 0; k < n; k++) raw[o + 1 + x * n + k] = px[k]; }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = alpha ? 6 : 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// a valid shot manifest; edit the returned object to plant a fault
export function manifest(shot = 'S4', over = {}) {
  return {
    shot, objects: [{ id: 'sun', kind: 'sun' }, { id: 'taxi', kind: 'car' }], materials: ['wall_main_plaster'], assets: ['taxi'], hero: ['taxi'],
    swatches: { taxi: '#E0A800' }, prev: shot === 'S1' ? null : 'S3', next: 'S5', masks: ['hero', 'road'], accent: 'taxi',
    declared: { road: false, house_row: false }, camera: { pos: [0, 8, -40], target: [0, 0, 0], azimuth_deg: 0, frame_first: 1072, frame_last: 1200 }, ...over,
  };
}
