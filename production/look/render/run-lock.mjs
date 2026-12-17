// One look-render at a time on this machine (Kai 17/12 RAM rule; a second run moved the first run's frames to hold). Same scheme as film check.sh:
// mkdir <TMPDIR>/look-render.lock holds it, the pid file lets a later run clear a lock whose owner died, the lock goes on process exit.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

export function acquireRunLock({ dir = process.env.LOOK_RENDER_LOCK_DIR ?? path.join(process.env.TMPDIR ?? os.tmpdir(), 'look-render.lock'), waitMs = 600000, pollMs = 1000, log = console.log } = {}) {
  const t0 = Date.now(); let said = false;
  for (;;) {
    try { fs.mkdirSync(dir); break; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    const pid = Number(fs.readFileSync(path.join(dir, 'pid'), { encoding: 'utf8', flag: 'a+' }).trim());
    if (Number.isInteger(pid) && pid > 0 && !alive(pid)) { fs.rmSync(dir, { recursive: true, force: true }); log(`LOCK stale look-render lock of dead pid ${pid} cleared`); continue; }
    if (Date.now() - t0 > waitMs) return false;
    if (!said) { log(`WAIT another look-render (pid ${pid || '?'}) holds ${dir}`); said = true; }
    sleep(pollMs);
  }
  fs.writeFileSync(path.join(dir, 'pid'), String(process.pid));
  const release = () => { try { if (Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8')) === process.pid) fs.rmSync(dir, { recursive: true, force: true }); } catch { /* already gone */ } };
  process.on('exit', release);
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { release(); process.exit(130); });
  return true;
}
