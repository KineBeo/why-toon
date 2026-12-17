import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeFilm } from '../fixture.mjs';

test('publish: write-once vNNN; a second publish and an in-place edit are refused', () => {
  const { film, w, run } = makeFilm();
  w('src/S1/scene.json', '{"a":1}');
  const src = path.join(film, 'src');
  let r = run('publish.mjs', ['--version', 'v001', '--from', src, '--note', 'first layout publish']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(run('publish.mjs', ['--version', 'v001', '--check']).status, 0);
  r = run('publish.mjs', ['--version', 'v001', '--from', src, '--note', 'again over the same']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G16 .*already published/);
  r = run('publish.mjs', ['--version', 'v2', '--from', src, '--note', 'bad folder name']);
  assert.match(r.stderr, /FAIL G16 .*v \+ three digits/);
  const f = path.join(film, 'production/layout/publish/v001/S1/scene.json');
  fs.chmodSync(path.dirname(f), 0o755); fs.chmodSync(f, 0o644); fs.writeFileSync(f, '{"a":2}');
  r = run('publish.mjs', ['--version', 'v001', '--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G16 .*changed after publish/);
});
