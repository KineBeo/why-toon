#!/usr/bin/env node
// G118 G128 G184 G199 G201 G28: builds review sheets. Frames stay at the review size 480x854 (1 to 1, no scale factor), a style frame sits beside
// every shot frame, the baseline id and date are printed on the sheet, and a sidecar .sha256 holds the sheet hash and the builder id that the reviewer verdict binds to (AC-look v8).
// The pixels are composed by python3 + PIL (embedded script); node checks every input first and refuses before any file is written.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, context, loadParams, param, paramNum, fail, sha256, writeFileMk, toolCall, readJson } from './_lib.mjs';

const G = 'G201';
const USAGE = `usage: node sheet.mjs [--film <film-root>] --version v001 --check [--asset <id>]   (re-read written sheets and their hashes)
       node sheet.mjs [--film <film-root>] --version v001 --mode pairs|turntable [--delivery]
  pairs:     --pairs <pairs.json> --step 05 --builder <agent id>      pairs.json = [{ "shot": "S4", "style": "style.png", "frame": "frame.png" }, ...] (first, middle, last and tester-seed frames: one entry each)
             or a row with its own columns: { "shot": "S4", "columns": [{ "label": "baseline", "file": "a.png" }, { "label": "style frame", "file": "b.png", "role": "style" }, ...] }
             (a columns row needs one column with role "style"; rows of different widths share one sheet)
             writes review/sheets/<step>-<version>.png and .sha256. Every png must be exactly 480x854 (1080x1920 with --delivery).
  turntable: --asset <id> --camera-dir <dir> --world-dir <dir> --slots <slots.json>
             each dir holds 24 to 120 png frames; slots.json = { "<slot name>": ["frame file", ...] } and every slot must be visible in at least 1 frame.
             Shows 8 angles per light mode. Writes review/<version>/<asset>-turntable.png and .sha256.
The baseline id and date come from params. Exit 0 on pass; exit 1 with "FAIL <gate> <reason>".`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'version', 'mode', 'pairs', 'step', 'asset', 'camera-dir', 'world-dir', 'slots', 'builder'], bool: ['delivery', 'check'] }, G, USAGE);
if (a.check) a.mode = 'check';
if (!a.version || !['pairs', 'turntable', 'check'].includes(a.mode ?? '')) fail(G, 'needs --version and --mode pairs|turntable');
const c = context(a, G);
const params = loadParams(c);
const baseline = param(params, 'look.baseline.id', G).text;
if (!baseline || /13\/12|2026-12-13/.test(baseline)) fail('G8', `baseline "${baseline}" cannot be printed on a sheet`);
if (/\{[A-Z_]+\}/.test(baseline)) fail('G8', `baseline "${baseline}" is an unresolved placeholder: write the golden set id and date in params look.baseline.id`);
if (a.check) { // re-read the sheets already written: each png has a sidecar whose hash matches, the baseline is printed from params
  const sheets = a.asset
    ? [c.at('review_turntable', { version: a.version, asset: a.asset })]
    : (() => { const dir = path.dirname(c.at('review_step_sheet', { step: '00', version: a.version })); return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(`-${a.version}.png`)).map((f) => path.join(dir, f)) : []; })();
  if (!sheets.length) fail(G, `no review sheet of ${a.version}`);
  for (const s of sheets) {
    if (!fs.existsSync(s)) fail(G, `missing sheet ${s}`);
    const side = `${s}.sha256`;
    if (!fs.existsSync(side)) fail('G28', `${s} has no sha256 sidecar`);
    if (fs.readFileSync(side, 'utf8').split(/\s+/)[0] !== sha256(fs.readFileSync(s))) fail('G28', `${s} changed after its hash was written`);
  }
  console.log(`PASS ${G} ${sheets.length} sheets re-read, baseline ${baseline}`);
  process.exit(0);
}
const SIZE = a.delivery ? [1080, 1920] : [480, 854];

function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) fail(G, `${file} is not a png`);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

let cfg;
if (a.mode === 'pairs') {
  if (!a.pairs || !a.step) fail(G, 'pairs mode needs --pairs and --step');
  a.builder ??= process.env.LOOK_AGENT_ID;
  if (!a.builder) fail(G, 'pairs mode needs --builder <agent id> (or env LOOK_AGENT_ID): the reviewer verdict must come from another agent');
  const pairs = readJson(a.pairs, G, 'pairs.json');
  if (!Array.isArray(pairs) || !pairs.length) fail('G201', 'pairs.json has no entries');
  for (const p of pairs) {
    p.columns ??= [{ label: `${p.shot} style`, file: p.style, role: 'style' }, { label: `${p.shot} ${String(p.frame ?? '').split('/').pop()}`, file: p.frame }];
    if (!p.columns.some((col) => col.role === 'style' && col.file)) fail('G201', `shot ${p.shot} has no style frame beside it`);
    for (const f of p.columns.map((col) => col.file)) {
      if (!f || !fs.existsSync(f)) fail(G, `missing frame ${f}`);
      const [w, h] = pngSize(f);
      if (w !== SIZE[0] || h !== SIZE[1]) fail('G128', `${f} is ${w}x${h}, the review size is ${SIZE[0]}x${SIZE[1]} (no scale factor)`);
    }
  }
  cfg = { mode: 'pairs', pairs, size: SIZE, baseline, out: c.at('review_step_sheet', { step: a.step, version: a.version }) };
} else {
  if (!a.asset || !a['camera-dir'] || !a['world-dir'] || !a.slots) fail('G118', 'turntable mode needs --asset --camera-dir --world-dir --slots');
  const lo = paramNum(params, 'look.s06.k02_turntable_complete.n1', 'G118'), hi = paramNum(params, 'look.s06.k02_turntable_complete.n2', 'G118');
  const minAngles = paramNum(params, 'look.s10.k04_turntable_review.n1', 'G199');
  const modes = {};
  for (const [name, dir] of [['camera-fixed', a['camera-dir']], ['world-fixed', a['world-dir']]]) {
    if (!fs.existsSync(dir)) fail('G118', `no frame folder ${dir}`);
    const fr = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
    if (fr.length < lo || fr.length > hi) fail('G118', `${name} has ${fr.length} frames, needs ${lo} to ${hi}`);
    if (fr.length < minAngles) fail('G199', `${name} has under ${minAngles} angles`);
    modes[name] = { dir, frames: fr, shown: Array.from({ length: minAngles }, (_, i) => fr[Math.floor((i * fr.length) / minAngles)]) };
  }
  const slots = readJson(a.slots, G, 'slots.json');
  const seen = new Set(Object.values(modes).flatMap((m) => m.frames));
  for (const [slot, list] of Object.entries(slots)) {
    if (!list.some((f) => seen.has(f))) fail('G118', `material slot ${slot} is visible in no frame`);
  }
  cfg = { mode: 'turntable', asset: a.asset, modes, baseline, slots: Object.keys(slots), out: c.at('review_turntable', { version: a.version, asset: a.asset }) };
}

const PY = `
import sys, json
from PIL import Image, ImageDraw
cfg = json.load(sys.stdin)
M, LAB, HEAD = 12, 18, 40
def tile(path, size=None):
    im = Image.open(path).convert('RGB')
    return im if size is None else im.resize(size, Image.LANCZOS)
if cfg['mode'] == 'pairs':
    w, h = cfg['size']
    n = max(len(p['columns']) for p in cfg['pairs'])
    W, H = M + n * (w + M), HEAD + len(cfg['pairs']) * (h + LAB + M) + M
    sheet = Image.new('RGB', (W, H), (24, 24, 28)); d = ImageDraw.Draw(sheet)
    d.text((M, 12), 'baseline ' + cfg['baseline'] + '   each row: its columns, labelled; the style column is marked [style]', fill=(235, 235, 235))
    y = HEAD
    for p in cfg['pairs']:
        for i, col in enumerate(p['columns']):
            x = M + i * (w + M)
            d.text((x, y), p['shot'] + ' ' + col['label'] + (' [style]' if col.get('role') == 'style' else ''), fill=(200, 200, 120))
            sheet.paste(tile(col['file']), (x, y + LAB))
        y += h + LAB + M
else:
    tw, th = 120, 214
    rows = list(cfg['modes'].items())
    W, H = M + 8 * (tw + M), HEAD + len(rows) * (th + LAB + M) + M
    sheet = Image.new('RGB', (W, H), (24, 24, 28)); d = ImageDraw.Draw(sheet)
    d.text((M, 12), 'baseline ' + cfg['baseline'] + '   ' + cfg['asset'] + ' turntable, slots: ' + ', '.join(cfg['slots']), fill=(235, 235, 235))
    y = HEAD
    for name, m in rows:
        d.text((M, y), name + ' (' + str(len(m['frames'])) + ' frames)', fill=(200, 200, 120))
        for i, f in enumerate(m['shown']):
            sheet.paste(tile(m['dir'] + '/' + f, (tw, th)), (M + i * (tw + M), y + LAB))
        y += th + LAB + M
import os; os.makedirs(os.path.dirname(cfg['out']), exist_ok=True)
sheet.save(cfg['out'], 'PNG', optimize=False)
`;
// the library .venv python, resolved as check.sh does: $LEMO_LIB or <film>/../.., then .venv/bin/python3
const lib = process.env.LEMO_LIB ?? path.resolve(c.filmRoot, '..', '..');
const py = path.join(lib, '.venv', 'bin', 'python3');
if (!fs.existsSync(py)) fail(G, `no library python at ${py} (PIL lives there); run the library setup first`);
const r = spawnSync(py, ['-I', '-c', PY], { input: JSON.stringify(cfg), encoding: 'utf8' });
if (r.status !== 0) fail(G, `sheet compose failed: ${(r.stderr || '').trim().split('\n').pop()}`);
const h = sha256(fs.readFileSync(cfg.out));
writeFileMk(`${cfg.out}.sha256`, `${h}  ${path.basename(cfg.out)}\n${a.builder ? `builder ${a.builder}\n` : ''}`);
toolCall('sheet', process.argv.slice(2));
console.log(`PASS ${G} wrote ${cfg.out} sha256=${h}`);
