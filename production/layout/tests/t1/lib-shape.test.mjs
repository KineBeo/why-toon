import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const TOOLS = path.join(import.meta.dirname, '../../tools');

test('one shared _lib.mjs: _t1.mjs is gone, no tool defines its own sha256/fail/parseArgs/readJson, no tool imports _t1', () => {
  assert.ok(!fs.existsSync(path.join(TOOLS, '_t1.mjs')));
  for (const f of fs.readdirSync(TOOLS).filter((n) => n.endsWith('.mjs') && n !== '_lib.mjs')) {
    const src = fs.readFileSync(path.join(TOOLS, f), 'utf8');
    assert.doesNotMatch(src, /_t1\.mjs/, f);
    assert.doesNotMatch(src, /(?:function|const) (?:sha256|fail|parseArgs|readJson)\b/, `${f} redefines a _lib helper`);
  }
  const lib = fs.readFileSync(path.join(TOOLS, '_lib.mjs'), 'utf8');
  for (const n of ['sha256', 'fail', 'parseArgs', 'readJson']) assert.equal((lib.match(new RegExp(`export (?:function|const) ${n}\\b`, 'g')) ?? []).length, 1, n);
});

test('the tests refuse to run without LEMO_FILM (no hard-coded film path)', () => {
  const env = { ...process.env }; delete env.LEMO_FILM;
  const r = spawnSync('node', ['-e', `import('${path.join(import.meta.dirname, '_run.mjs')}')`], { encoding: 'utf8', env });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /LEMO_FILM is not set/);
  assert.doesNotMatch(fs.readFileSync(path.join(import.meta.dirname, '_run.mjs'), 'utf8'), /\/Users\//);
});
