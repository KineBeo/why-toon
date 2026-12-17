import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { tool, tmp, wj } from './_run.mjs';

test('lane-cars: a car driven along a lane is on it; a car with no lane, an unknown lane and an off-lane car are refused', () => {
  const d = tmp(), roads = wj(d, 'roads.json', { roads: { w: [[0, 0], [0, 100], [20, 150]] } }), o = d + '/c.json';
  const drive = ['drive', '--roads', roads, '--car', 'c1', '--speed', '10', '--frames', '60', '--fps', '30', '--out', o];
  assert.equal(tool('lane-cars', [...drive, '--lane', 'w']).code, 0);
  assert.equal(tool('lane-cars', ['check', '--roads', roads, '--cars', o, '--tol', '0.05']).code, 0);
  const nolane = tool('lane-cars', drive); // ROADLESS-CARS
  assert.equal(nolane.code, 1); assert.match(nolane.out, /FAIL G107 --lane is required/);
  assert.match(tool('lane-cars', [...drive, '--lane', 'zz']).out, /FAIL G107 lane "zz"/);
  assert.match(tool('lane-cars', [...drive, '--lane', 'w', '--pos', '1,2']).out, /FAIL G107 this tool has no argument --pos/);
  const cars = JSON.parse(fs.readFileSync(o)); cars[0].frames[10][0] += 3;
  const off = tool('lane-cars', ['check', '--roads', roads, '--cars', wj(d, 'off.json', cars), '--tol', '0.05']);
  assert.equal(off.code, 1); assert.match(off.out, /FAIL G107 .*off the lane/);
});
