#!/usr/bin/env node
// G230: share of mood board pixels with hue 10 to 40 deg and saturation above 0.6 is at or under look.pyr.moodboard_warm_share_max (% of the image), and 0 photos are
// tagged evening or sunset in refs.json. Reads board.jpg through ffmpeg (8-bit encoded RGB). Scope film:all.
// Library: import { warmShare } from './moodboard-warm.mjs' (rgb Buffer, pixel count) -> % of pixels.
import { spawnSync } from 'node:child_process';
import { begin, pass, fail, readJsonOpt, paramNum } from '../gate/_gate.mjs';
import { loadParams } from '../_lib.mjs';
import { pathToFileURL } from 'node:url';

export function warmShare(rgb, n) {
  let w = 0;
  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3], g = rgb[i * 3 + 1], bl = rgb[i * 3 + 2], mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), d = mx - mn;
    if (!mx || d / mx <= 0.6) continue;
    let h = mx === r ? ((g - bl) / d) % 6 : mx === g ? (bl - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    if (h >= 10 && h <= 40) w++;
  }
  return (100 * w) / n;
}
export function decodeImage(file) {
  const p = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  const [w, h] = p.stdout.trim().split(',').map(Number);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
  return r.status === 0 && w ? { w, h, rgb: r.stdout } : null;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { c, gate, kind, version } = begin('moodboard-warm.mjs', ['G230'], 'Scope film:all.');
  if (kind !== 'film') fail(gate, 'scope must be film:all');
  const max = paramNum(loadParams(c), 'look.pyr.moodboard_warm_share_max', gate);
  const board = c.at('style_moodboard_image', { version }), img = decodeImage(board);
  if (!img) fail(gate, `cannot read board image ${board}`);
  const s = warmShare(img.rgb, img.w * img.h);
  if (s > max) fail(gate, `board warm share ${s.toFixed(2)} % is above ${max} % (look.pyr.moodboard_warm_share_max)`);
  const refsFile = c.at('style_refs', { version }), refs = readJsonOpt(refsFile);
  if (!refs || typeof refs !== 'object' || Array.isArray(refs)) fail(gate, `missing or unreadable refs.json ${refsFile}`);
  const bad = Object.entries(refs.photos ?? {}).filter(([, p]) => (p.tags ?? []).some((t) => /^(evening|sunset)$/i.test(t))).map(([id]) => id);
  if (bad.length) fail(gate, `photos tagged evening or sunset: ${bad.join(' ')}`);
  pass(gate, `board warm share ${s.toFixed(2)} % <= ${max} %, 0 photos tagged evening or sunset`);
}
