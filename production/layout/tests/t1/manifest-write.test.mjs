import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { makeFilm } from '../fixture.mjs';

test('manifest-write: hashes inputs once; a changed locked file and a zero-byte input are refused', () => {
  const { film, w, run } = makeFilm();
  w('lock/a.json', '{"a":1}'); w('lock/empty.json', '');
  w('list.json', JSON.stringify(['lock/a.json']));
  let r = run('manifest-write.mjs', ['--version', 'v001', '--inputs', path.join(film, 'list.json')]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(run('manifest-write.mjs', ['--version', 'v001', '--check']).status, 0);
  w('lock/a.json', '{"a":2}');
  r = run('manifest-write.mjs', ['--version', 'v001', '--check']);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G10 lock\/a.json changed/);
  w('list2.json', JSON.stringify(['lock/empty.json']));
  r = run('manifest-write.mjs', ['--version', 'v002', '--inputs', path.join(film, 'list2.json')]);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G10 .*zero bytes/);
});
