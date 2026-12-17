import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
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
  r = run('manifest-write.mjs', ['--version', 'v001', '--inputs', path.join(film, 'list2.json')]);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G10 .*already written/);
  const f2 = makeFilm(); f2.w('lock/empty.json', '');
  f2.w('list2.json', JSON.stringify(['lock/empty.json']));
  r = f2.run('manifest-write.mjs', ['--version', 'v001', '--inputs', path.join(f2.film, 'list2.json')]);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G10 .*zero bytes/);
});

test('manifest-write: in/../in/a.txt is the same input as in/a.txt; a version gap is refused', () => {
  const { film, w, run } = makeFilm();
  w('in/a.txt', 'a');
  w('dup.json', JSON.stringify(['in/a.txt', 'in/../in/a.txt']));
  let r = run('manifest-write.mjs', ['--version', 'v001', '--inputs', path.join(film, 'dup.json')]);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G10 the inputs list has a duplicate/);
  w('one.json', JSON.stringify(['in/../in/a.txt']));
  r = run('manifest-write.mjs', ['--version', 'v005', '--inputs', path.join(film, 'one.json')]);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G10 v005 is not the next version/);
  assert.equal(run('manifest-write.mjs', ['--version', 'v001', '--inputs', path.join(film, 'one.json')]).status, 0);
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(film, 'production/layout/manifest/v001.json'))).files), ['in/a.txt']);
});
