import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { tool, tmp, wj } from './_run.mjs';

function glb(file, min, max) {
  const j = { asset: { version: '2.0' }, meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ min, max, count: 3, componentType: 5126, type: 'VEC3' }] };
  let s = Buffer.from(JSON.stringify(j)); s = Buffer.concat([s, Buffer.alloc((4 - (s.length % 4)) % 4, 0x20)]);
  const h = Buffer.alloc(20); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(20 + s.length, 8); h.writeUInt32LE(s.length, 12); h.writeUInt32LE(0x4e4f534a, 16);
  fs.writeFileSync(file, Buffer.concat([h, s]));
}

test('place-api: size comes from the glb; scale 2 and a size argument are refused', () => {
  const d = tmp(), g = path.join(d, 'taxi.glb'); glb(g, [-1, 0, -2], [1, 1.5, 2]);
  const out = path.join(d, 'p.json');
  const ok = tool('place-api', ['place', '--id', 'taxi1', '--glb', g, '--pos', '1,0,2', '--yaw', '90', '--out', out]);
  assert.equal(ok.code, 0, ok.out);
  assert.deepEqual(JSON.parse(fs.readFileSync(out))[0].size_m, [2, 1.5, 4]);
  assert.equal(tool('place-api', ['check', '--placements', out]).code, 0);
  const sc = tool('place-api', ['place', '--id', 't', '--glb', g, '--pos', '0,0,0', '--yaw', '0', '--scale', '1.3', '--out', out]);
  assert.equal(sc.code, 1); assert.match(sc.out, /FAIL G61 .*scale 1.3/);
  const sz = tool('place-api', ['place', '--id', 't', '--glb', g, '--pos', '0,0,0', '--yaw', '0', '--size', '2,2,2', '--out', out]);
  assert.match(sz.out, /FAIL G61 this tool has no argument --size/);
  const p = JSON.parse(fs.readFileSync(out))[0]; p.size_m = [3, 1.5, 6]; // SCALE-GUESS: sized by the grey block
  const bad = tool('place-api', ['check', '--placements', wj(d, 'bad.json', [p])]);
  assert.equal(bad.code, 1); assert.match(bad.out, /FAIL G61/);
});

test('place-api: a placement with no size_m or a 2-element size_m is refused, not compared as NaN', () => {
  const d = tmp(), g = path.join(d, 'taxi.glb'); glb(g, [-1, 0, -2], [1, 1.5, 2]);
  for (const size_m of [undefined, [2, 1.5], [2, 'a', 4], [2, null, 4]]) {
    const r = tool('place-api', ['check', '--placements', wj(d, 'p.json', [{ id: 't', glb: g, pos: [0, 0, 0], yaw_deg: 0, scale: 1, size_m }])]);
    assert.equal(r.code, 1, JSON.stringify(size_m)); assert.match(r.out, /FAIL G61 .*size_m must be 3 finite numbers/);
  }
});
