// Shared helpers for the AC-11 runner and its row checks: context, params, hashes, ffmpeg, row results.
// Nothing here names a film: paths come from topics/<topic>.json, numbers from the oracle or schemas/params.json.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const readJSON = f => JSON.parse(fs.readFileSync(f, 'utf8'));
// The topic's signed oracle additions: <topics>/<slug>/ beside a core topics/<slug>.json, or the film's pipeline/topic/ beside its topic.json (AC-13 move A).
export const additionsFile = (topicFile, topic) => { const d = path.dirname(path.resolve(topicFile));
  return [path.join(d, topic.topic), path.join(d, 'pipeline', 'topic')].map(x => path.join(x, 'oracle.additions.json')).find(f => fs.existsSync(f)) || path.join(d, topic.topic, 'oracle.additions.json'); };
export const writeJSON = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1) + '\n'); return f; };
export const sha256 = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
export const nowISO = () => new Date().toISOString();
export const nonEmpty = f => !!f && fs.existsSync(f) && fs.statSync(f).isFile() && fs.statSync(f).size > 0;

const BOOL = new Set(['proxy', 'ladder', 'final', 'report', 'self-test', 'plan', 'help']);
export function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const s = argv[i];
    if (!s.startsWith('--')) { a._.push(s); continue; }
    const [k, v] = s.slice(2).split(/=(.*)/s);
    if (v !== undefined) a[k] = v;
    else if (BOOL.has(k) || i + 1 >= argv.length || argv[i + 1].startsWith('--')) a[k] = true;
    else a[k] = argv[++i];
  }
  return a;
}

export const ROWS = () => readJSON(path.join(REPO, 'schemas/rows.json')).rows;
export const STEPS = () => readJSON(path.join(REPO, 'schemas/steps.json')).steps;
export function findRow(idOrKey) {
  const r = ROWS().find(r => r.id.toLowerCase() === String(idOrKey).toLowerCase() || r.key === idOrKey);
  if (!r) throw new Error(`unknown row "${idOrKey}" (use G1..G26 or a key from schemas/rows.json)`);
  return r;
}

export function topicFile(topic) {
  if (topic && fs.existsSync(topic)) return path.resolve(topic);
  const dir = path.join(REPO, 'topics'), all = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
  if (!topic && all.length === 1) return path.join(dir, all[0]);
  const f = path.join(dir, `${topic}.json`);
  if (!fs.existsSync(f)) throw new Error(`no topic file for "${topic}" in topics/ (have: ${all.join(', ')})`);
  return f;
}

export function filmDir(arg) {
  const c = arg || process.env.FILM || path.resolve(REPO, '..');
  if (!fs.existsSync(c)) throw new Error(`film folder not found: ${c} (pass --film)`);
  return path.resolve(c);
}

// The context every check gets: { stage, oracle, film, out } plus topic, params and the run's artifact paths.
export function makeCtx({ film, topic, stage, out }) {
  const tf = topicFile(topic), t = readJSON(tf), F = filmDir(film);
  const P = rel => path.join(F, rel);
  const oracle = readJSON(P(t.oracle));
  const params = readJSON(path.join(REPO, 'schemas/params.json')).params;
  const steps = STEPS(), art = {};
  for (const s of steps) art[s.id] = path.join(out, s.artifact);
  const post = path.dirname(art.post);
  Object.assign(art, { reel: art.post, picture: art.production, mix: path.join(post, 'mix.wav'), captions: path.join(post, 'captions.srt'),
    stems: Object.fromEntries(['voice', 'music', 'sfx'].map(k => [k, path.join(post, 'stems', k + '.wav')])), postReport: path.join(post, 'post-report.json') });
  return { stage, oracle, film: F, out, topic: t, topicFile: tf, params, art, P, steps };
}

// A threshold: from the oracle when it carries the id, else from params.json. Either must name a source.
export function param(ctx, id) {
  const o = (ctx.oracle.thresholds || []).find(t => t.id === id);
  const p = o || ctx.params[id];
  if (!p) throw new Error(`threshold ${id} is in neither the oracle nor schemas/params.json`);
  if (!p.source) throw new Error(`threshold ${id} has no source`);
  return p.value;
}

// The library's python (core/ tools need numpy, scipy, PIL): $LEMO_PY, else .venv/bin/python above the film, else python3.
export function python(film) {
  if (process.env.LEMO_PY) return process.env.LEMO_PY;
  for (let d = film; d !== path.dirname(d); d = path.dirname(d)) { const p = path.join(d, '.venv', 'bin', 'python'); if (fs.existsSync(p)) return p; }
  return 'python3';
}

export function sh(cmd, args, { cwd, timeout = 600000, input, env } = {}) {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { cwd, timeout, input, env, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return { code: r.status ?? (r.error ? 127 : 1), stdout: r.stdout || '', stderr: r.stderr || (r.error ? String(r.error) : ''), ms: Date.now() - t0 };
}

export function ffprobe(file) {
  const r = sh('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-count_packets', '-of', 'json', file]);
  if (r.code) throw new Error(`ffprobe failed on ${file}: ${r.stderr.slice(0, 300)}`);
  return JSON.parse(r.stdout);
}

// Top-level mp4 boxes in file order (faststart = moov before mdat).
export function mp4Boxes(file) {
  const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size, out = [], b = Buffer.alloc(16);
  let pos = 0;
  while (pos + 8 <= size && out.length < 64) {
    fs.readSync(fd, b, 0, 16, pos);
    let len = b.readUInt32BE(0); const type = b.toString('latin1', 4, 8);
    if (len === 1) len = Number(b.readBigUInt64BE(8)); else if (len === 0) len = size - pos;
    if (len < 8) break;
    out.push(type); pos += len;
  }
  fs.closeSync(fd);
  return out;
}

// Row results. Assert: { tag, status: PASS|FAIL|WARN|NOT_BUILT, measured, limit }.
// Row status: FAIL if any assert fails, else NOT_BUILT if any assert is not built, else WARN if any warns, else PASS.
const RANK = { FAIL: 3, NOT_BUILT: 2, WARN: 1, PASS: 0 };
export function rowResult(rowId, { asserts, samples, evidence = [], measured, limit, note }) {
  const row = findRow(rowId);
  const all = [...asserts];
  const sOk = samples && Number.isFinite(samples.n) && Number.isFinite(samples.expected) && samples.expected > 0 && samples.n >= samples.expected;
  all.push({ tag: `${row.name}.SAMPLES`, status: sOk ? 'PASS' : 'FAIL', measured: samples ? `n=${samples.n}` : 'n=0', limit: samples ? `n ≥ ${samples.expected} (${samples.what || 'samples'})` : 'n ≥ N' });
  const status = all.reduce((s, a) => (RANK[a.status] > RANK[s] ? a.status : s), 'PASS');
  // ran = the check measured at least one sample (it may still be red); a row with no input or no check did not run.
  const ran = !!samples && samples.n > 0;
  return { row: row.id, name: row.name, status, ran, measured: measured ?? all.filter(a => a.status !== 'NOT_BUILT').map(a => `${a.tag.split('.').pop()} ${a.measured}`).join('; '),
    limit: limit ?? all.map(a => a.limit).filter(Boolean).join('; '), samples: samples || { n: 0, expected: null }, asserts: all, evidence, note };
}

export function notBuilt(rowId, reason, expected = 'N from the oracle') {
  const row = findRow(rowId);
  return { row: row.id, name: row.name, status: 'NOT_BUILT', ran: false, measured: 'not measured', limit: 'see AC-11 v2 §1 ' + row.id, samples: { n: 0, expected },
    asserts: [{ tag: `${row.name}.BUILT`, status: 'NOT_BUILT', measured: reason, limit: 'a check that measures' }], evidence: [], note: reason };
}

export const evDir = (ctx, row) => { const d = path.join(ctx.out, 'checks', row); fs.mkdirSync(d, { recursive: true }); return d; };
export const A = (tag, ok, measured, limit) => ({ tag, status: ok === null ? 'NOT_BUILT' : ok === 'WARN' ? 'WARN' : ok ? 'PASS' : 'FAIL', measured: String(measured), limit: String(limit) });

// Measured length of the locked reel (frames, seconds, fps): the reference every length check compares to.
export function lockReel(ctx) {
  const pr = ffprobe(ctx.P(ctx.topic.locked_reel)), v = pr.streams.find(s => s.codec_type === 'video');
  const [a, b] = v.r_frame_rate.split('/').map(Number);
  return { frames: Number(v.nb_read_packets || v.nb_frames), seconds: Number(pr.format.duration), fps: a / b };
}
