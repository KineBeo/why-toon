import test from 'node:test';
import assert from 'node:assert';
import { tool, tmp, wj } from './_run.mjs';

const mark = (o) => ({ actor: 'eng', type: 'walk', start: 0, end: 90, fps: 30, path: [[0, 0, 0], [3, 0, 0]], limbRest: 0.7, shoulder: [0, 1.4, 0], target: [0.5, 1.4, 0.3], ...o });

test('stage-api: a reachable mark and a slow root pass; an arm stretch, a 15 m/s root and an unset cap are refused', () => {
  const d = tmp(), params = wj(d, 'params.json', { layout: { 'layout.t1.root_speed_cap': { walk: 2, drive: 20 } } }), o = d + '/s.json';
  const run = (m, p = params) => tool('stage-api', ['write', '--marks', wj(d, 'm.json', [m]), '--params', p, '--out', o]);
  assert.equal(run(mark({})).code, 0, run(mark({})).out);
  const arm = run(mark({ target: [1.5, 1.4, 0.3] })); // LIMB-STRETCH
  assert.equal(arm.code, 1); assert.match(arm.out, /FAIL G103 .*reach envelope/);
  const skate = run(mark({ path: [[0, 0, 0], [45, 0, 0]] })); // ROOT-SKATE 15 m/s
  assert.equal(skate.code, 1); assert.match(skate.out, /FAIL G104 .*above the walk cap/);
  const unset = run(mark({}), wj(d, 'empty.json', {}));
  assert.equal(unset.code, 1); assert.match(unset.out, /FAIL G104 .*unset/);
});
