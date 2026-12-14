import fs from 'fs';
import path from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { FPS, resolveTime } from './specs.mjs';

export function readWav(file) {
  const b = fs.readFileSync(file);
  let off = 12, fmt = null, data = null;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4), len = b.readUInt32LE(off + 4);
    if (id === 'fmt ') fmt = { tag: b.readUInt16LE(off + 8), ch: b.readUInt16LE(off + 10), sr: b.readUInt32LE(off + 12), bits: b.readUInt16LE(off + 22) };
    if (id === 'data') { data = b.subarray(off + 8, off + 8 + Math.min(len, b.length - off - 8)); break; }
    off += 8 + len + (len & 1);
  }
  const n = data.length / (fmt.bits / 8) / fmt.ch, mono = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < fmt.ch; c++) { const o = (i * fmt.ch + c) * (fmt.bits / 8); s += fmt.tag === 3 ? data.readFloatLE(o) : data.readInt16LE(o) / 32768; }
    mono[i] = s / fmt.ch;
  }
  return { mono, sr: fmt.sr };
}

export function onsetsOf(wav, params) {
  const { mono, sr } = wav, n = mono.length, hp = new Float32Array(n);
  for (let i = 1; i < n; i++) hp[i] = mono[i] - mono[i - 1];
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + hp[i] * hp[i];
  const rms = (i0, i1) => { i0 = Math.max(0, i0); i1 = Math.min(n, i1); return i1 > i0 ? Math.sqrt((cum[i1] - cum[i0]) / (i1 - i0)) : 0; };
  const F = Math.round(params.fast * sr), Sl = Math.round(params.slow * sr), hold = Math.round(params.refractory * sr), out = [];
  for (let i = Sl; i < n - F; i++) {
    const fast = rms(i, i + F), slow = rms(i - Sl, i);
    if (fast > params.floor && fast > params.ratio * (slow + 1e-6)) { out.push(i / sr); i += hold; }
  }
  return out;
}

export function sfxRows(wav, acting, marks, T) {
  const params = T.audio.onset, onsets = onsetsOf(wav, params);
  let worst = { value: 0, where: '' }, missing = 0;
  for (const e of acting.events) {
    if (!acting.intent.sounds.includes(e.type)) continue;
    const t0 = resolveTime(e.t, marks), times = e.type === 'burst' ? Array.from({ length: e.rounds }, (_, i) => t0 + i / e.rate) : [t0];
    times.forEach((t, i) => {
      const on = onsets.reduce((best, o) => (best === null || Math.abs(o - t) < Math.abs(best - t) ? o : best), null);
      if (on === null || Math.abs(on - t) > params.search) { missing++; if (!worst.where) worst = { value: Infinity, where: `${e.type} #${i} at ${t.toFixed(2)}s has no sound onset` }; return; }
      const d = Math.abs(on - t) * FPS;
      if (d > worst.value) worst = { value: d, where: `${e.type} #${i} at ${t.toFixed(2)}s onset ${on.toFixed(3)}s` };
    });
  }
  return worst;
}

export function measureLoud(file) {
  const r = spawnSync('ffmpeg', ['-nostats', '-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const sum = r.stderr.slice(r.stderr.lastIndexOf('Summary:'));
  const num = re => { const m = re.exec(sum); return m ? (/inf/.test(m[1]) ? -Infinity : +m[1]) : -Infinity; };
  return { lufs: num(/I:\s+(-?[\d.]+|-?inf) LUFS/), peak: num(/Peak:\s+(-?[\d.]+|-?inf) dBFS/) };
}

export function masterLoudness(libRoot, mixWav, tmpDir) {
  fs.mkdirSync(tmpDir, { recursive: true });
  const black = path.join(tmpDir, 'black.mp4'), master = path.join(tmpDir, 'master.mp4');
  const dur = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mixWav], { encoding: 'utf8' }).trim();
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=black:s=64x64:d=${dur}:r=${FPS}`, '-pix_fmt', 'yuv420p', black]);
  execFileSync('sh', [path.join(libRoot, 'core/render/mux.sh'), black, mixWav, master, String(FPS), '0'], { stdio: 'pipe' });
  return measureLoud(master);
}
