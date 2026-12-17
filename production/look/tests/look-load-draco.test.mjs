// look-load.mjs opens KHR_draco_mesh_compression handoff files (the Stuttgart world), so material-make measures surface area on the real handoff geometry.
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadAsset, meshArea, dracoModule } from '../tools/look-load.mjs';

// a 2 m x 3 m quad (area 6 m2) in two triangles, placed by a node scaled x2 (area 24 m2)
const POS = new Float32Array([0, 0, 0, 2, 0, 0, 2, 0, 3, 0, 0, 3]), IDX = new Uint32Array([0, 1, 2, 0, 2, 3]);

function glbOf(json, bin) {
  const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)]);
  const j = pad(Buffer.from(JSON.stringify(json)), 0x20), b = pad(bin, 0);
  const h = Buffer.alloc(12); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  const ch = (len, type) => { const x = Buffer.alloc(8); x.writeUInt32LE(len, 0); x.writeUInt32LE(type, 4); return x; };
  return Buffer.concat([h, ch(j.length, 0x4e4f534a), j, ch(b.length, 0x004e4942), b]);
}
async function dracoGlb() {
  const E = (await dracoModule('draco_encoder.js')).m;
  const enc = new E.Encoder(), mb = new E.MeshBuilder(), mesh = new E.Mesh();
  mb.AddFacesToMesh(mesh, 2, IDX);
  const uid = mb.AddFloatAttributeToMesh(mesh, E.POSITION, 4, 3, POS);
  const out = new E.DracoInt8Array(), len = enc.EncodeMeshToDracoBuffer(mesh, out);
  const bytes = Buffer.alloc(len); for (let i = 0; i < len; i++) bytes.writeInt8(out.GetValue(i), i);
  E.destroy(out); E.destroy(mesh); E.destroy(mb); E.destroy(enc);
  const json = { asset: { version: '2.0' }, extensionsUsed: ['KHR_draco_mesh_compression'], extensionsRequired: ['KHR_draco_mesh_compression'], buffers: [{ byteLength: len }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: len }],
    accessors: [{ componentType: 5126, count: 4, type: 'VEC3', min: [0, 0, 0], max: [2, 0, 3] }, { componentType: 5125, count: 6, type: 'SCALAR' }],
    meshes: [{ name: 'quad', primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 4, extensions: { KHR_draco_mesh_compression: { bufferView: 0, attributes: { POSITION: uid } } } }] }],
    nodes: [{ mesh: 0, scale: [2, 2, 2] }], scenes: [{ nodes: [0] }], scene: 0 };
  return glbOf(json, bytes);
}
function plainGlb() {
  const bin = Buffer.concat([Buffer.from(POS.buffer), Buffer.from(IDX.buffer)]);
  const json = { asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 48 }, { buffer: 0, byteOffset: 48, byteLength: 24 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [0, 0, 0], max: [2, 0, 3] }, { bufferView: 1, componentType: 5125, count: 6, type: 'SCALAR' }],
    meshes: [{ name: 'quad', primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 4 }] }], nodes: [{ mesh: 0, scale: [2, 2, 2] }], scenes: [{ nodes: [0] }], scene: 0 };
  return glbOf(json, bin);
}

test('G214 a Draco handoff glb opens and its surface area equals the uncompressed one (24 m2)', async (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'look-draco-'));
  try {
    fs.writeFileSync(path.join(d, 'draco.glb'), await dracoGlb()); fs.writeFileSync(path.join(d, 'plain.glb'), plainGlb());
    const dr = loadAsset(path.join(d, 'draco.glb')), pl = loadAsset(path.join(d, 'plain.glb'));
    t.assert.equal(dr.meshes[0].attributes.POSITION.count, 4);
    t.assert.ok(Math.abs(meshArea(dr) - 24) < 0.01, `draco area ${meshArea(dr)}`);
    t.assert.ok(Math.abs(meshArea(dr) - meshArea(pl)) < 0.01);
    t.assert.throws(() => { dr.meshes[0].attributes.POSITION.array[0] = 9; }, /cannot write geometry/);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
test('G214 a Draco glb whose compressed bytes are broken fails with a reason, not a crash', async (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'look-draco-'));
  try {
    const b = await dracoGlb(), j = b.readUInt32LE(12); for (let i = 20 + j + 8; i < b.length; i++) b[i] = 0; // zero the Draco payload
    fs.writeFileSync(path.join(d, 'bad.glb'), b);
    const { spawnSync } = await import('node:child_process');
    const r = spawnSync(process.execPath, [path.resolve(path.dirname(new URL(import.meta.url).pathname), '../tools/look-load.mjs'), '--glb', path.join(d, 'bad.glb')], { encoding: 'utf8' });
    t.assert.equal(r.status, 1); t.assert.match(r.stdout + r.stderr, /FAIL G214 .*draco decode failed/);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
