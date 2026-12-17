import test from 'node:test';
import assert from 'node:assert';
import { tool, tmp, wj } from './_run.mjs';

const meta = { vehicles: { taxi: { seats: { left: { anchor: [-0.4, 0.9, 0.2], head_clearance_half_m: [0.12, 0.1, 0.12] } } } } };

test('vehicle-meta: head inside the box passes; head through the pillar and a missing seat side are refused', () => {
  const m = wj(tmp(), 'meta.json', meta), base = ['seat', '--meta', m, '--vehicle', 'taxi'];
  assert.equal(tool('vehicle-meta', [...base, '--side', 'left', '--head', '-0.4,1.0,0.25']).code, 0);
  const pillar = tool('vehicle-meta', [...base, '--side', 'left', '--head', '-0.4,1.0,0.5']); // HEAD-THROUGH-TAXI
  assert.equal(pillar.code, 1); assert.match(pillar.out, /FAIL G106 .*clearance/);
  const side = tool('vehicle-meta', [...base, '--side', 'right', '--head', '0.4,1.0,0.2']);
  assert.equal(side.code, 1); assert.match(side.out, /FAIL G106 .*no right seat/);
});

test('vehicle-meta: a non-numeric or missing clearance or anchor is refused, not compared as NaN', () => {
  const base = (seat) => wj(tmp(), 'm.json', { vehicles: { taxi: { seats: { left: seat } } } });
  const run = (seat) => tool('vehicle-meta', ['seat', '--meta', base(seat), '--vehicle', 'taxi', '--side', 'left', '--head', '0,1,0']);
  for (const seat of [{ anchor: [0, 1, 0], head_clearance_half_m: ['a', 0.1, 0.1] }, { anchor: [0, 1, 0], head_clearance_half_m: [0.1, 0.1] }, { anchor: [0, 'x', 0], head_clearance_half_m: [1, 1, 1] }, { anchor: [0, 1, 0] }, { anchor: [0, 1, 0], head_clearance_half_m: [-1, 1, 1] }]) {
    const r = run(seat); assert.equal(r.code, 1, JSON.stringify(seat)); assert.match(r.out, /FAIL G106 /);
  }
  assert.equal(tool('vehicle-meta', ['seat', '--meta', base({ anchor: [0, 1, 0], head_clearance_half_m: [1, 1, 1] }), '--vehicle', 'taxi', '--side', 'left', '--head', '0,x,0']).code, 1);
});
