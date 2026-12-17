// Shared helpers of the layout tier-1 tools (Look's _lib imports a look-only resolver, so this is the small layout copy).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

export function fail(gate, reason) {
  console.error(`FAIL ${gate} ${reason}`);
  process.exit(1);
}

// Unknown flags are refused: a tool that has no size or position-without-lane argument cannot be handed one.
export function parseArgs(argv, spec, gate) {
  const out = { _: [] };
  const vals = new Set(spec);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const k = a.slice(2);
    if (!vals.has(k)) fail(gate, `this tool has no argument --${k}`);
    if (i + 1 >= argv.length) fail(gate, `--${k} needs a value`);
    out[k] = argv[++i];
  }
  return out;
}

export const filmPath = (p) => (path.isAbsolute(p) || !process.env.LEMO_FILM ? p : path.join(process.env.LEMO_FILM, p));

export function readJson(p, gate, what) {
  try { return JSON.parse(fs.readFileSync(filmPath(p), 'utf8')); } catch (e) { return fail(gate, `cannot read ${what} ${p}: ${e.message}`); }
}

export function need(args, keys, gate) {
  for (const k of keys) if (args[k] === undefined) fail(gate, `--${k} is required`);
}

export const num = (s, gate, what) => { const v = Number(s); return Number.isFinite(v) ? v : fail(gate, `${what} is not a number: ${s}`); };
export const vec = (s, n, gate, what) => {
  const a = String(s).split(',').map(Number);
  return a.length === n && a.every(Number.isFinite) ? a : fail(gate, `${what} needs ${n} comma-separated numbers: ${s}`);
};
export const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

// Reads one key of a params.json (flat, or {value} entries, or inside a layout/keys block). Null when absent.
export function paramOpt(params, key) {
  const short = key.replace(/^layout\./, '');
  for (const blk of [params, params?.layout, params?.keys, params?.params]) {
    if (!blk || typeof blk !== 'object') continue;
    for (const k of [key, short]) {
      if (blk[k] === undefined) continue;
      const e = blk[k];
      return e && typeof e === 'object' && !Array.isArray(e) && 'value' in e ? e.value : e;
    }
  }
  return null;
}

export const isMain = (url) => process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(url).pathname);
export const out = (p, data) => { fs.mkdirSync(path.dirname(path.resolve(filmPath(p))), { recursive: true }); fs.writeFileSync(filmPath(p), JSON.stringify(data, null, 1)); };
