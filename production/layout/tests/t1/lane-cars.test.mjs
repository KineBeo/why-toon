import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm } from '../fixture.mjs';

const setup = (tol = 0.05) => {
  const f = makeFilm();
  f.w('production/layout/params.json', JSON.stringify({ keys: { 'layout.s04.k11_on_lane': { value: tol } } }));
  f.w('roads.json', JSON.stringify({ roads: { w: [[0, 0], [0, 100], [20, 150]], z: [[0, 0], [0, 0], [5, 5]] } }));
  const P = (n) => path.join(f.film, n);
  const drive = ['drive', '--roads', P('roads.json'), '--car', 'c1', '--speed', '10', '--frames', '60', '--fps', '30', '--out', P('c.json')];
  const check = (file = 'c.json') => f.run('lane-cars.mjs', ['check', '--roads', P('roads.json'), '--cars', P(file)]);
  return { ...f, P, drive, check };
};

test('lane-cars: a car driven along a lane is on it; a car with no lane, an unknown lane and an off-lane car are refused', () => {
  const s = setup();
  assert.equal(s.run('lane-cars.mjs', [...s.drive, '--lane', 'w']).status, 0);
  assert.equal(s.check().status, 0);
  const nolane = s.run('lane-cars.mjs', s.drive); // ROADLESS-CARS
  assert.equal(nolane.status, 1); assert.match(nolane.stderr, /FAIL G107 --lane is required/);
  assert.match(s.run('lane-cars.mjs', [...s.drive, '--lane', 'zz']).stderr, /FAIL G107 lane "zz"/);
  assert.match(s.run('lane-cars.mjs', [...s.drive, '--lane', 'w', '--pos', '1,2']).stderr, /FAIL G107 this tool has no argument --pos/);
  const cars = JSON.parse(fs.readFileSync(s.P('c.json'))); cars[0].frames[10][0] += 3;
  s.w('off.json', JSON.stringify(cars));
  const off = s.check('off.json');
  assert.equal(off.status, 1); assert.match(off.stderr, /FAIL G107 .*off the lane/);
});

test('lane-cars: null or missing frames, an empty frame list, a CLI --tol, an unset tolerance and a zero-length segment are refused', () => {
  const s = setup();
  s.run('lane-cars.mjs', [...s.drive, '--lane', 'w']);
  const cars = JSON.parse(fs.readFileSync(s.P('c.json')));
  const mut = (fn) => { const c = JSON.parse(JSON.stringify(cars)); fn(c[0]); s.w('m.json', JSON.stringify(c)); return s.check('m.json'); };
  assert.match(mut((c) => { c.frames[7] = null; }).stderr, /FAIL G107 .*frame 7: no root position/);
  assert.match(mut((c) => { c.frames = []; }).stderr, /FAIL G107 .*0 frames for the range 0\.\.59/);
  assert.match(mut((c) => { c.frames.pop(); }).stderr, /FAIL G107 .*59 frames for the range/);
  assert.match(mut((c) => { delete c.range; }).stderr, /FAIL G107 .*no frame range/);
  assert.match(s.run('lane-cars.mjs', ['check', '--roads', s.P('roads.json'), '--cars', s.P('c.json'), '--tol', '1000']).stderr, /FAIL G107 this tool has no argument --tol/);
  s.w('production/layout/params.json', JSON.stringify({ keys: { 'layout.s04.k11_on_lane': { value: null } } }));
  assert.match(s.check().stderr, /FAIL G107 params key layout.s04.k11_on_lane is unset/);
  assert.match(s.run('lane-cars.mjs', [...s.drive, '--lane', 'z']).stderr, /FAIL G107 lane "z" has a zero-length segment/);
});
