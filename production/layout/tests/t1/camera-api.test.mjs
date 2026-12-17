import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { tool, tmp, PREVIS, wj } from './_run.mjs';
import { makeFilm, CAMS } from '../fixture.mjs';

test('camera-api: exported cameras equal the previs; a drifted camera that render and file agree on is refused', () => {
  const d = tmp(), cams = path.join(d, 'cameras.json');
  const ok = tool('camera-api', ['export', '--previs', PREVIS, '--out', cams]);
  assert.equal(ok.code, 0, ok.out);
  assert.equal(tool('camera-api', ['check', '--previs', PREVIS, '--cameras', cams]).code, 0);
  const c = JSON.parse(fs.readFileSync(cams));
  c[500].pos[1] += 0.01; // CAM-DRIFT: a breath on a mid-shot frame
  const bad = tool('camera-api', ['check', '--previs', PREVIS, '--cameras', wj(d, 'drift.json', c)]);
  assert.equal(bad.code, 1);
  assert.match(bad.out, /FAIL G82 .*differ/);
  const edit = tool('camera-api', ['export', '--previs', PREVIS, '--out', cams, '--pan', '1']);
  assert.match(edit.out, /FAIL G82 this tool has no argument --pan/);
});

test('camera-api: a 5 m drift fails on the real film and there is no --tol or --sha argument to widen or skip it', () => {
  const d = tmp(), cams = path.join(d, 'cameras.json');
  tool('camera-api', ['export', '--previs', PREVIS, '--out', cams]);
  const c = JSON.parse(fs.readFileSync(cams)); c[1500].pos[0] += 5;
  const f = wj(d, 'drift5.json', c);
  assert.equal(tool('camera-api', ['check', '--previs', PREVIS, '--cameras', f]).code, 1);
  assert.match(tool('camera-api', ['check', '--previs', PREVIS, '--cameras', f, '--tol', '1000']).out, /FAIL G82 this tool has no argument --tol/);
  assert.match(tool('camera-api', ['check', '--previs', PREVIS, '--cameras', f, '--sha', 'x']).out, /FAIL G82 this tool has no argument --sha/);
});

test('camera-api: the tolerance is cam.tol of params.json; an unpinned or edited previs and an unset tolerance are refused', () => {
  const { film, w, previs, run } = makeFilm();
  const p = previs(CAMS), cams = path.join(film, 'cams.json');
  w('production/layout/params.json', JSON.stringify({ keys: { 'cam.tol': { value: 0.5 }, 'cam.fov_tol': { value: 0.01 } } }));
  assert.equal(run('camera-api.mjs', ['export', '--previs', p, '--out', cams]).status, 0);
  const c = JSON.parse(fs.readFileSync(cams)); c[3].pos[0] += 0.2;
  w('c1.json', JSON.stringify(c));
  assert.equal(run('camera-api.mjs', ['check', '--previs', p, '--cameras', path.join(film, 'c1.json')]).status, 0, '0.2 m is inside the params tolerance 0.5');
  c[3].pos[0] += 1; w('c2.json', JSON.stringify(c));
  assert.equal(run('camera-api.mjs', ['check', '--previs', p, '--cameras', path.join(film, 'c2.json')]).status, 1);
  c[3].pos[0] -= 1; c[4].focalMm = 40; w('c3.json', JSON.stringify(c));
  assert.match(run('camera-api.mjs', ['check', '--previs', p, '--cameras', path.join(film, 'c3.json')]).stderr, /fov/);
  w('production/layout/params.json', JSON.stringify({ keys: { 'cam.fov_tol': { value: 0.01 } } }));
  assert.match(run('camera-api.mjs', ['check', '--previs', p, '--cameras', cams]).stderr, /cam.tol is not a number/);
  w('production/layout/deps.json', JSON.stringify({ pins: [] }));
  assert.match(run('camera-api.mjs', ['export', '--previs', p, '--out', cams]).stderr, /no sha256 pin in deps.json/);
});
