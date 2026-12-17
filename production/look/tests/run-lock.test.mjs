// look-render machine lock (run-lock.mjs): a second run waits while the first holds the lock, a dead owner's lock is cleared, a lock held past the wait refuses.
// Run: node --test tests/run-lock.test.mjs
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const LOCK = pathToFileURL(path.join(import.meta.dirname, '../render/run-lock.mjs')).href;
const child = (dir, holdMs, waitMs = 10000) => `const { acquireRunLock } = await import(${JSON.stringify(LOCK)});
const t0 = Date.now(); const ok = acquireRunLock({ dir: ${JSON.stringify(dir)}, waitMs: ${waitMs}, pollMs: 50 });
console.log('GOT ' + ok + ' ' + Date.now() + ' after ' + (Date.now() - t0)); if (ok) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${holdMs}); console.log('END ' + Date.now());`;
const runAsync = (code) => new Promise((res) => { const p = spawn(process.execPath, ['--input-type=module', '-e', code]); let out = ''; p.stdout.on('data', (d) => { out += d; }); p.on('close', (status) => res({ status, out })); });
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lr-lock-')), 'look-render.lock');

test('a second look-render waits until the first releases the lock', async (t) => {
  const dir = tmp();
  const first = runAsync(child(dir, 1200));
  while (!fs.existsSync(path.join(dir, 'pid'))) await new Promise((r) => setTimeout(r, 20));
  const second = runAsync(child(dir, 0));
  const [a, b] = await Promise.all([first, second]);
  const endA = Number(a.out.match(/END (\d+)/)[1]), gotB = Number(b.out.match(/GOT true (\d+)/)[1]);
  t.assert.match(b.out, /WAIT another look-render/);
  t.assert.ok(gotB >= endA, `second run got the lock at ${gotB}, before the first ended at ${endA}`);
  t.assert.ok(!fs.existsSync(dir), 'the lock is released on exit');
});
test('a lock left by a dead process is cleared (planted fault)', (t) => {
  const dir = tmp(); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'pid'), '999999');
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', child(dir, 0)], { encoding: 'utf8' });
  t.assert.match(r.stdout, /stale look-render lock of dead pid 999999 cleared/);
  t.assert.match(r.stdout, /GOT true/);
});
test('a lock held past the wait is refused (planted fault)', (t) => {
  const dir = tmp(); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'pid'), String(process.pid));
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', child(dir, 0, 200)], { encoding: 'utf8' });
  t.assert.match(r.stdout, /GOT false/);
  fs.rmSync(dir, { recursive: true });
});
