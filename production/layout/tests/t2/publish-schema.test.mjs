import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm, sha, AC } from './_fixture.mjs';
void fs; void path; void sha; void AC;

const man = (o = {}) => ({ version: 'v001', inputs: [{ path: 'preprod/previs.json', sha256: null }], shots: [{ shot: 'S1', frame_in: 0, frame_out: 1 }, { shot: 'S2', frame_in: 2, frame_out: 3 }], ...o });
test('publish-schema: a complete manifest passes; a changed input hash and a wrong frame range are refused', () => {
  const { film, w, run } = makeFilm();
  const h = sha(fs.readFileSync(path.join(film, 'preprod/previs.json')));
  const ok = man({ inputs: [{ path: 'preprod/previs.json', sha256: h }] });
  w('production/layout/v001/manifest.json', ok);
  let r = run('schema/publish-schema.mjs', ['--version', 'v001']);
  assert.equal(r.status, 0, r.stderr);
  w('production/layout/v001/manifest.json', man());
  r = run('schema/publish-schema.mjs', ['--version', 'v001']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G159 input preprod\/previs.json has no sha256/);
  w('production/layout/v001/manifest.json', { ...ok, shots: [{ shot: 'S1', frame_in: 0, frame_out: 2 }, ok.shots[1]] });
  assert.match(run('schema/publish-schema.mjs', ['--version', 'v001']).stderr, /shot S1 frames 0-2 differ from the locked cut 0-1/);
  const { version, ...noVersion } = ok; void version;
  w('production/layout/v001/manifest.json', noVersion);
  assert.match(run('schema/publish-schema.mjs', ['--version', 'v001']).stderr, /manifest lacks key version/);
});
