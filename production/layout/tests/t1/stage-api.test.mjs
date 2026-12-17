import test from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { makeFilm, CAMS } from '../fixture.mjs';

const mark = (o) => ({ actor: 'eng', type: 'walk', start: 0, end: 90, path: [[0, 0, 0], [3, 0, 0]], shoulder: [0, 1.4, 0], target: [0.5, 1.4, 0.3], ...o });
const setup = (params = { 'layout.t1.reach_envelope': { value: 1.03 }, 'layout.t1.root_speed_cap': { value: { walk: 2, drive: 20 } } }, rig = { actors: { eng: { limb_rest_m: 0.7 } } }) => {
  const f = makeFilm(); const p = f.previs(CAMS);
  f.w('production/layout/params.json', JSON.stringify({ keys: params }));
  f.w('rig.json', JSON.stringify(rig));
  const go = (m) => { f.w('m.json', JSON.stringify([m])); return f.run('stage-api.mjs', ['write', '--marks', path.join(f.film, 'm.json'), '--previs', p, '--rig', path.join(f.film, 'rig.json'), '--out', path.join(f.film, 's.json')]); };
  return { ...f, go, p };
};

test('stage-api: a reachable mark and a slow root pass; an arm stretch, a 15 m/s root and an unset cap are refused', () => {
  const s = setup();
  const ok = s.go(mark({})); assert.equal(ok.status, 0, ok.stderr);
  const arm = s.go(mark({ target: [1.5, 1.4, 0.3] })); // LIMB-STRETCH
  assert.equal(arm.status, 1); assert.match(arm.stderr, /FAIL G103 .*reach envelope/);
  const skate = s.go(mark({ path: [[0, 0, 0], [45, 0, 0]] })); // ROOT-SKATE 15 m/s
  assert.equal(skate.status, 1); assert.match(skate.stderr, /FAIL G104 .*above the walk cap/);
  const unset = setup({ 'layout.t1.reach_envelope': { value: 1.03 }, 'layout.t1.root_speed_cap': { value: null } }).go(mark({}));
  assert.equal(unset.status, 1); assert.match(unset.stderr, /FAIL G104 .*unset/);
});

test('stage-api: no fps in the previs, no rest limb in the rig, a non-numeric path and a missing reach key never give NaN and pass', () => {
  assert.match(setup(undefined, { actors: {} }).go(mark({})).stderr, /FAIL G103 eng: the rig file has no limb_rest_m/);
  assert.match(setup().go(mark({ path: [[0, 0, 0], [3, 'x', 0]] })).stderr, /FAIL G104 .*finite numbers/);
  assert.match(setup().go(mark({ start: undefined })).stderr, /FAIL G104 .*start frame is not a finite number/);
  assert.match(setup({ 'layout.t1.root_speed_cap': { value: { walk: 2 } } }).go(mark({})).stderr, /FAIL G103 params.json has no key layout.t1.reach_envelope/);
  const f = makeFilm(); f.previs(CAMS);
  const raw = JSON.parse(fs.readFileSync(path.join(f.film, 'preprod/data.json'))); delete raw.FPS;
  f.w('preprod/data.json', JSON.stringify(raw));
  const pins = JSON.parse(fs.readFileSync(path.join(f.film, 'production/layout/deps.json')));
  pins.pins[0].sha256 = crypto.createHash('sha256').update(JSON.stringify(raw)).digest('hex');
  f.w('production/layout/deps.json', JSON.stringify(pins));
  f.w('production/layout/params.json', JSON.stringify({ keys: { 'layout.t1.reach_envelope': { value: 1.03 }, 'layout.t1.root_speed_cap': { value: { walk: 2 } } } }));
  f.w('rig.json', JSON.stringify({ actors: { eng: { limb_rest_m: 0.7 } } })); f.w('m.json', JSON.stringify([mark({})]));
  const r = f.run('stage-api.mjs', ['write', '--marks', path.join(f.film, 'm.json'), '--previs', path.join(f.film, 'preprod/data.json'), '--rig', path.join(f.film, 'rig.json'), '--out', path.join(f.film, 's.json')]);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G103 previs data.json has no FPS/);
});
