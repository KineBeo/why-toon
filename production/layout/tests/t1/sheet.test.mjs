import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeFilm } from '../fixture.mjs';

const venv = (() => { for (let d = path.resolve(import.meta.dirname); d !== path.dirname(d); d = path.dirname(d)) if (fs.existsSync(path.join(d, '.venv/bin/python3'))) return path.join(d, '.venv/bin/python3'); return null; })();

test('sheet: 480x854 frames with a keyword id per shot build a hashed sheet; a wrong size is refused', { skip: !venv && 'no library .venv with PIL' }, () => {
  const { film, w, run } = makeFilm();
  const mk = (f, wd, ht) => spawnSync(venv, ['-I', '-c', `from PIL import Image; Image.new('RGB',(${wd},${ht}),(90,120,160)).save(${JSON.stringify(path.join(film, f))})`]);
  mk('s1.png', 480, 854); mk('s2.png', 480, 854); mk('bad.png', 480, 800);
  const rec = (frame2) => { w('rec.json', JSON.stringify([{ shot: 'S1', keyword: 'K7', frame: path.join(film, 's1.png') }, { shot: 'S2', keyword: 'K7', frame: path.join(film, frame2) }])); return path.join(film, 'rec.json'); };
  const env = { LEMO_LIB: path.dirname(path.dirname(path.dirname(venv))) };
  let r = run('sheet.mjs', ['--version', 'v001', '--step', '01', '--records', rec('s2.png')], env);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(run('sheet.mjs', ['--version', 'v001', '--step', '01', '--check']).status, 0);
  r = run('sheet.mjs', ['--version', 'v001', '--step', '02', '--records', rec('bad.png')], env);
  assert.equal(r.status, 1); assert.match(r.stderr, /FAIL G45 .*480x800/);
  w('rec.json', JSON.stringify([{ shot: 'S1', keyword: 'K7', frame: path.join(film, 's1.png') }]));
  r = run('sheet.mjs', ['--version', 'v001', '--step', '02', '--records', path.join(film, 'rec.json')], env);
  assert.match(r.stderr, /FAIL G45 shots without a record: S2/);
});
