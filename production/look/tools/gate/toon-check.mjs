#!/usr/bin/env node
// G165 G168 (shot scope): the toon material in the engine, and the characters unchanged.
// toon/<version>/toon.json (tree key toon) = { toonBands, ramp: { filter, bands }, shots: { S1: { ramp_filter, bands } },
//   characters: { S1: { sample_frame, frame, character_mask, allowed_mask? } } }  (paths relative to the film root)
// G165: ramp texture filter is nearest, band count sits inside params look.film.toon_bands ([low, high]) and equals toon.json toonBands. G168: mean absolute error of the character pixels (mask white, outside allowed_mask) between
// the frame and the plan sample frame is <= look.film.char_mae code values; computed with python3 (numpy + PIL).
import { begin, need, pneed, pass, fail, paramNum, numOf, fs, path } from './_gate.mjs';
import { loadParams } from '../_lib.mjs';
import { spawnSync } from 'node:child_process';

const { c, gate, kind, val, version } = begin('toon-check.mjs', ['G165', 'G168'], 'Reads params.json and toon/<version>/toon.json. A missing record, image or key is a FAIL.');
if (kind !== 'shot') fail(gate, 'takes scope shot:Sn');
const params = loadParams(c);
const toon = need(c, 'toon', { version }, 'toon.json');
if (gate === 'G165') {
  const rng = pneed(params, 'look.film.toon_bands', gate);
  if (!Array.isArray(rng) || rng.length !== 2) fail(gate, 'params look.film.toon_bands is not a [low, high] range');
  const [lo, hi] = rng.map(Number);
  const s = toon.shots?.[val];
  const filter = s?.ramp_filter ?? toon.ramp?.filter, have = s?.bands ?? toon.ramp?.bands;
  if (filter === undefined || have === undefined) fail(gate, `toon.json names no ramp filter or band count for ${val}`);
  if (String(filter).toLowerCase() !== 'nearest') fail(gate, `${val} ramp texture filter is ${filter}, must be nearest`);
  const bands = Number(have);
  if (!(bands >= lo && bands <= hi)) fail(gate, `${val} ramp has ${have} bands, look.film.toon_bands allows ${lo} to ${hi}`);
  if (toon.toonBands !== undefined && Number(toon.toonBands) !== bands) fail(gate, `toon.json toonBands ${toon.toonBands} differs from the ramp band count ${bands}`);
  pass(gate, `${val} ramp filter nearest, ${have} bands inside ${lo} to ${hi}`);
}
const max = paramNum(params, 'look.film.char_mae', gate);
const e = toon.characters?.[val];
if (!e?.sample_frame || !e?.frame || !e?.character_mask) fail(gate, `toon.json has no characters record (sample_frame, frame, character_mask) for ${val}`);
const rel = (p) => path.resolve(c.filmRoot, p);
const files = [e.sample_frame, e.frame, e.character_mask, ...(e.allowed_mask ? [e.allowed_mask] : [])].map(rel);
for (const f of files) if (!fs.existsSync(f)) fail(gate, `missing image ${f}`);
const PY = `import sys,numpy as np
from PIL import Image
a,b,m=(np.asarray(Image.open(p).convert(q)).astype(float) for p,q in ((sys.argv[1],'RGB'),(sys.argv[2],'RGB'),(sys.argv[3],'L')))
if a.shape!=b.shape or a.shape[:2]!=m.shape: print('size mismatch',a.shape,b.shape,m.shape); sys.exit(2)
k=m>127
if len(sys.argv)>4:
    k&=~(np.asarray(Image.open(sys.argv[4]).convert('L'))>127)
if not k.any(): print('no character pixels'); sys.exit(2)
print(float(np.abs(a-b)[k].mean()))`;
const lib = process.env.LEMO_LIB ?? path.resolve(c.filmRoot, '..', '..');
const py = fs.existsSync(path.join(lib, '.venv/bin/python3')) ? path.join(lib, '.venv/bin/python3') : 'python3';
const r = spawnSync(py, ['-I', '-c', PY, ...files], { encoding: 'utf8' });
if (r.status !== 0) fail(gate, `cannot measure ${val}: ${(r.stdout + r.stderr).trim().split('\n').pop()}`);
const mae = Number(r.stdout.trim());
if (!Number.isFinite(mae)) fail(gate, `cannot read the measured error for ${val}`);
if (mae > max) fail(gate, `${val} character pixels differ from the plan sample by MAE ${mae.toFixed(2)}, ceiling ${max}`);
pass(gate, `${val} character MAE ${mae.toFixed(2)} <= ${max}`);
