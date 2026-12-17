import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { makeFilm } from '../fixture.mjs';
import { placeOverlay, bandRows } from '../../tools/overlay-api.mjs';

test('overlay-api: band is rows 566..633; BADGE-IN-CAPTION is refused in the API and in the scan', () => {
  assert.deepEqual(bandRows(), [566, 633]);
  assert.throws(() => placeOverlay('minute', 'S1', 10, 570, 80, 40), /FAIL G84/);
  assert.throws(() => placeOverlay('minute', 'S1', 10, 600, 80, 40), /FAIL G84/);
  assert.doesNotThrow(() => placeOverlay('minute', 'S1', 10, 500, 80, 66));
  assert.doesNotThrow(() => placeOverlay('minute', 'S1', 10, 634, 80, 40));
  const { film, w, run } = makeFilm();
  w('scene/ok.js', "placeOverlay('minute', 'S1', 10, 40, 80, 40);\n");
  const src = path.join(film, 'scene');
  let r = run('overlay-api.mjs', ['--version', 'v001', '--src', src, '--write']);
  assert.equal(r.status, 0, r.stderr);
  r = run('overlay-api.mjs', ['--version', 'v001', '--src', src]);
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /1 overlay call sites/);
  w('production/layout/overlays/v001.json', JSON.stringify({ version: 'v001', overlays: [] }));
  assert.match(run('overlay-api.mjs', ['--version', 'v001', '--src', src]).stderr, /FAIL G84 overlays.json differs/);
  w('scene/bad.js', "placeOverlay('badge', 'S2', 10, 570, 80, 55);\n");
  r = run('overlay-api.mjs', ['--version', 'v001', '--src', src, '--write']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G84 .*caption band 566..633/);
});
