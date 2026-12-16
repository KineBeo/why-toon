#!/usr/bin/env node
// AC-13 G1 SAME. Called by same.sh.
//   record <tag>  --film DIR [--e2e DIR] [--config FILE] [--only a,b] [--python BIN]
//   compare <a> <b> --film DIR [--config FILE] [--python BIN] [--runner-moved]
// Every film path comes from the film's config (default <film>/pipeline/same.config.json); placeholders {FILM} {CORE} {E2E} {SLUG}.
// Record dir: <film>/pipeline/records/<tag>/. Sections: meta, locked (a), rerun (b), frames (c, d), cache (e), topic (f).
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), CORE = path.resolve(HERE, '..', '..');
const argv = process.argv.slice(2), pos = [], opt = {};
for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (!a.startsWith('--')) { pos.push(a); continue; }
  const [k, v] = a.slice(2).split('='); if (v !== undefined) opt[k] = v; else if (argv[i + 1] && !argv[i + 1].startsWith('--')) opt[k] = argv[++i]; else opt[k] = true; }
const die = m => { console.log('SAME FAIL ' + m); process.exit(1); };
if (!opt.film) die('--film DIR is required');
const FILM = path.resolve(opt.film), SLUG = path.basename(FILM), E2E = path.resolve(opt.e2e || process.env.E2E || CORE);
const cfgFile = path.resolve(opt.config || path.join(FILM, 'pipeline', 'same.config.json'));
if (!fs.existsSync(cfgFile)) die('config missing: ' + cfgFile);
const CFG = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
const P = s => { const r = String(s).replaceAll('{FILM}', FILM).replaceAll('{CORE}', CORE).replaceAll('{E2E}', E2E).replaceAll('{SLUG}', SLUG); return path.isAbsolute(r) ? r : path.join(FILM, r); };
if (CFG.lib && !process.env.LEMO_LIB) process.env.LEMO_LIB = P(CFG.lib);
if (!process.env.LEMO_FILM) process.env.LEMO_FILM = FILM;   // the film root for core tools that read the film's topic.json   // library root for core tools (storyboard, Creator tests): the config names it, the core never climbs to find it
const PY = opt.python || process.env.SAME_PYTHON || (CFG.python ? P(CFG.python) : 'python3');
const REC = t => path.join(FILM, 'pipeline', 'records', t);
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const sh = (cmd, args, o = {}) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 << 20, ...o });
const git = d => (sh('git', ['-C', d, 'rev-parse', '--short', 'HEAD']).stdout || '').trim() || 'nogit';
// timings, temp paths and dates are not behaviour
const norm = s => s.replace(/\x1b\[[0-9;]*m/g, '').replace(/\d+(\.\d+)?\s?(ms|s|sec|seconds|min)\b/g, '<t>').replace(/\d+(\.\d+)? without/g, '<t> without')
  .replace(/\/(private\/)?(var\/folders|tmp)\/[^\s'"]*/g, '<tmp>').replace(/\d{4}-\d\d-\d\dT[\d:.]+Z?/g, '<date>');

// Files under dir, by their path through dir. A symlinked dir (a move shim) is walked through; realpaths already on the
// current branch are skipped, so a link loop ends. Dangling links are left out (nothing to hash).
function walkFiles(dir, out = [], seen = new Set()) {
  if (!fs.existsSync(dir)) return out;
  const real = fs.realpathSync(dir); if (seen.has(real)) return out; seen.add(real);
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name === '.DS_Store') continue; const p = path.join(dir, e.name);
    let st; try { st = fs.statSync(p); } catch { continue; }
    if (st.isDirectory()) walkFiles(p, out, seen); else if (st.isFile()) out.push(p);
  }
  seen.delete(real); return out;
}
// locked list: one glob per line relative to the film ("*" = one path part, "**" = any depth), "@lock <file>" = that lock.json and every file it names
const CORE_PREFIX = /^(\$CORE_DIR|why-toon)\//;
const LOCK_ROOT = f => { if (!CORE_PREFIX.test(f)) return path.join(FILM, f);
  const rest = f.replace(CORE_PREFIX, ''), inCore = path.join(CORE, rest);
  return fs.existsSync(inCore) ? inCore : path.join(FILM, 'production', 'assets', rest); };   // a core link to a film file (casts) reads the film's copy
function lockedFiles() {
  const list = P(CFG.locked_list); if (!fs.existsSync(list)) die('locked list missing: ' + list);
  const files = new Set(), missing = [];
  for (let line of fs.readFileSync(list, 'utf8').split('\n')) {
    line = line.replace(/#.*/, '').trim(); if (!line) continue;
    if (line.startsWith('@lock ')) { const lf = line.slice(6).trim(); if (!fs.existsSync(LOCK_ROOT(lf))) { missing.push(lf); continue; }
      files.add(lf); for (const p of Object.keys(JSON.parse(fs.readFileSync(LOCK_ROOT(lf), 'utf8')).files)) (fs.existsSync(LOCK_ROOT(p)) ? files.add(p) : missing.push(p)); continue; }
    if (!/[*?]/.test(line)) { fs.existsSync(LOCK_ROOT(line)) && fs.statSync(LOCK_ROOT(line)).isFile() ? files.add(line) : missing.push(line); continue; }
    const fixed = []; for (const x of line.split('/')) { if (/[*?]/.test(x)) break; fixed.push(x); }
    const re = new RegExp('^' + line.split('/').map(x => x === '**' ? '.*' : x.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]')).join('/') + '$');
    const own = line.match(CORE_PREFIX), rel = f => own ? own[0] + path.relative(CORE, f) : path.relative(FILM, f);
    const hits = walkFiles(LOCK_ROOT(fixed.join('/') + '/')).map(rel).filter(r => re.test(r));
    hits.length ? hits.forEach(h => files.add(h)) : missing.push(line);
  }
  return { files: [...files].sort(), missing };
}
const frameList = () => {
  const beats = JSON.parse(fs.readFileSync(P(CFG.beatsheet), 'utf8')), fps = +CFG.fps;
  return beats.flatMap(b => CFG.frame_fracs.map(f => Math.round((+b.t0 + (+b.t1 - +b.t0) * f) * fps)));
};
function topicPaths() {
  const t = JSON.parse(fs.readFileSync(P(CFG.topic), 'utf8')), rows = [];
  for (const [k, v] of Object.entries(t)) { const vals = Array.isArray(v) ? v : [v];
    for (const s of vals) { if (typeof s !== 'string' || !/^[\w.@-]+(\/[\w.@ -]+)+$/.test(s) || /\s{2}/.test(s)) continue;
      const hit = [FILM, E2E].map(b => path.resolve(b, s)).find(p => fs.existsSync(p)); rows.push(`${hit ? 'ok' : 'MISSING'}\t${k}\t${s}`); } }
  return rows;
}
const backup = files => files.filter(f => fs.existsSync(f)).map(f => ({ f, b: fs.readFileSync(f) }));
// Git guard: a rerun must leave core and film as it found them. Snapshot `git status` of both repos, and after the tool
// hash every path it changed or created (behaviour, by path relative to its repo), then put tracked files back and remove created ones.
const REPOS = [...new Set([CORE, FILM].map(r => (sh('git', ['-C', r, 'rev-parse', '--show-toplevel']).stdout || '').trim()).filter(Boolean))];
const skipPath = r => /(^|\/)__pycache__\//.test(r) || /(^|\/)pipeline\/records\//.test(r);
function gitStatus(repo) {   // rel path -> bytes (null = absent), for every dirty or untracked path
  const z = (sh('git', ['-C', repo, 'status', '--porcelain=v1', '-z', '--untracked-files=all']).stdout || '').split('\0'), m = new Map();
  for (let i = 0; i < z.length; i++) { const e = z[i]; if (!e) continue; const x = e.slice(0, 2), r = e.slice(3); if (/R|C/.test(x)) i++;
    if (skipPath(r)) continue; const f = path.join(repo, r); m.set(r, fs.existsSync(f) && fs.lstatSync(f).isFile() ? fs.readFileSync(f) : null); }
  return m;
}
const gitSnap = () => REPOS.map(repo => ({ repo, pre: gitStatus(repo) }));
function gitRestore(snaps, outFile) {
  const rows = [];
  for (const { repo, pre } of snaps) { const post = gitStatus(repo);
    for (const [r, b] of post) { const a = pre.has(r) ? pre.get(r) : undefined; if (a !== undefined && (a === b || (a && b && a.equals(b)))) continue;
      rows.push(`${b ? crypto.createHash('sha256').update(b).digest('hex') : 'DELETED'.padEnd(64)}  ${r}`);
      const f = path.join(repo, r);
      if (a !== undefined) { if (a) fs.writeFileSync(f, a); else fs.rmSync(f, { force: true }); continue; }
      const tracked = sh('git', ['-C', repo, 'cat-file', '-e', 'HEAD:' + r]).status === 0;
      if (tracked) sh('git', ['-C', repo, 'checkout', 'HEAD', '--', r]); else fs.rmSync(f, { force: true }); }
    const left = [...gitStatus(repo)].filter(([r, b]) => !pre.has(r) || !((pre.get(r) === b) || (pre.get(r) && b && pre.get(r).equals(b))));
    if (left.length) console.log(`  WARN git not restored in ${repo}: ${left.slice(0, 5).map(x => x[0]).join(', ')}`); }
  if (outFile) fs.writeFileSync(outFile, rows.sort((x, y) => x.slice(66) < y.slice(66) ? -1 : 1).join('\n') + (rows.length ? '\n' : ''));
  return rows.length;
}
const restore = saved => { for (const { f, b } of saved) if (!fs.existsSync(f) || !fs.readFileSync(f).equals(b)) fs.writeFileSync(f, b); };

function record(tag) {
  const T = REC(tag), only = opt.only ? String(opt.only).split(',') : ['meta', 'locked', 'rerun', 'frames', 'cache', 'topic'];
  fs.mkdirSync(T, { recursive: true });
  const meta = { tag, core_head: git(CORE), film_head: git(FILM), e2e_head: git(E2E), config: path.relative(FILM, cfgFile), config_sha: sha(cfgFile), argv, sections: only };
  if (only.includes('locked')) { const { files, missing } = lockedFiles();
    fs.writeFileSync(path.join(T, 'locked.sha256'), files.map(f => `${sha(LOCK_ROOT(f))}  ${f}`).join('\n') + '\n');
    fs.writeFileSync(path.join(T, 'locked-missing.txt'), missing.join('\n')); console.log(`  locked: ${files.length} files hashed, ${missing.length} list entries missing`); }
  if (only.includes('rerun')) rerun(T);
  if (only.includes('frames')) {
    const runner = P(CFG.runner), out = path.join(T, 'frames'), fr = frameList(); fs.rmSync(out, { recursive: true, force: true });
    if (!opt.runner && !CFG.runner) die('no runner: light-render must get an explicit --runner');
    const r = sh('node', [P(CFG.light_render), '--runner', runner, '--film', FILM, '--topic', SLUG, '--list', fr.join(','), '--out', out], { cwd: runner });
    fs.writeFileSync(path.join(T, 'frames.log'), norm((r.stdout || '') + (r.stderr || '')) + `\nexit ${r.status}\n`);
    meta.runner = runner; meta.runner_realpath = fs.realpathSync(runner); meta.frames = fr; console.log(`  frames: ${fr.length} asked, exit ${r.status}`); }
  if (only.includes('cache')) { const c = P(CFG.cache_dir); fs.writeFileSync(path.join(T, 'cache-keys.txt'), (fs.existsSync(c) ? fs.readdirSync(c).filter(n => n !== '.DS_Store').sort() : ['<no cache dir>']).join('\n') + '\n'); }
  if (only.includes('topic')) fs.writeFileSync(path.join(T, 'topic-paths.txt'), topicPaths().join('\n') + '\n');
  fs.writeFileSync(path.join(T, 'meta.json'), JSON.stringify(meta, null, 1));
  console.log(`SAME RECORDED ${tag} -> ${path.relative(FILM, T)} (core ${meta.core_head}, film ${meta.film_head})`);
}
function rerun(T) {
  const R = path.join(T, 'rerun'); fs.rmSync(R, { recursive: true, force: true }); fs.mkdirSync(R, { recursive: true });
  // guard: false when the caller guards a whole group of tools (one snapshot around the group, tools see each other's outputs as before)
  const run = (name, cmd, args, cwd, env, guard = true) => { const snap = guard && gitSnap(), r = sh(cmd, args, { cwd, env: { ...process.env, ...env, PYTHONDONTWRITEBYTECODE: '1' } });
    fs.writeFileSync(path.join(R, name + '.txt'), norm((r.stdout || '') + (r.stderr || '')) + `\nexit ${r.status}\n`);
    const n = snap ? gitRestore(snap, path.join(R, name + '-outputs.sha256')) : 0; console.log(`  rerun ${name}: exit ${r.status}${snap ? `, ${n} repo files changed (hashed, restored)` : ''}`); return r.status; };
  const rr = CFG.rerun || {};
  if (rr.lock_check) run('lock-check', 'node', [P(rr.lock_check), '--film=' + FILM], FILM);
  if (rr.storyboard) { const sb = rr.storyboard, outDir = P(sb.film_out), saved = backup(walkFiles(outDir)), before = new Set(walkFiles(outDir)), snap = gitSnap();
    run('storyboard-board', 'node', [path.join(P(sb.dir), 'board.mjs'), FILM], P(sb.dir), {}, false); run('storyboard-check', 'node', [path.join(P(sb.dir), 'check.mjs'), FILM], P(sb.dir), {}, false);
    fs.writeFileSync(path.join(R, 'storyboard.sha256'), walkFiles(outDir).map(f => `${sha(f)}  ${path.relative(outDir, f)}`).join('\n') + '\n');
    gitRestore(snap, path.join(R, 'storyboard-outputs.sha256')); restore(saved); const fresh = walkFiles(outDir).filter(f => !before.has(f)); fs.writeFileSync(path.join(R, 'storyboard-new-files.txt'), fresh.map(f => path.relative(FILM, f)).join('\n')); }
  if (rr.post) run('post', 'node', [P(rr.post.run_post), '--stage', 'final', '--video', P(rr.post.video), '--film', FILM, '--topic', P(CFG.topic), '--out', path.join(R, 'post')], FILM);
  if (rr.creator) {   // Creator tests rewrite their own outputs in the core: hash what they produce (that is the behaviour), then put the core back
    const cd = P(rr.creator.dir), pre = new Set(walkFiles(cd)), saved = backup([...pre]), snap = gitSnap();
    for (const t of rr.creator.tests || []) run('creator-' + t.replace(/\.mjs$/, ''), 'node', [t], cd, {}, false);
    const now = walkFiles(cd), changed = now.filter(f => !pre.has(f) || !saved.find(s => s.f === f).b.equals(fs.readFileSync(f)));
    fs.writeFileSync(path.join(R, 'creator-outputs.sha256'), changed.map(f => [path.relative(cd, f), sha(f)]).sort((x, y) => x[0] < y[0] ? -1 : 1).map(([r, h]) => `${h}  ${r}`).join('\n') + '\n');
    gitRestore(snap, path.join(R, 'creator-repo-outputs.sha256'));   // every repo file the group touched (film casts through shims too), by path relative to its repo
    restore(saved); for (const f of now) if (!pre.has(f)) fs.rmSync(f, { force: true }); }
  for (const g of rr.gate_proof || []) { const saved = backup([P(g.proof)]); run('gate-proof-' + g.name, 'sh', [P(g.script)], FILM); restore(saved);
    const lines = fs.readFileSync(path.join(R, 'gate-proof-' + g.name + '.txt'), 'utf8').split('\n').filter(l => /RESULT|PASS|FAIL|exit/.test(l));
    fs.writeFileSync(path.join(R, 'gate-proof-' + g.name + '.txt'), lines.join('\n') + '\n'); }
}

// -------- compare --------
function hashPost(dir) {   // text: sha256; wav: md5 of the PCM; post-report: minus seconds and paths
  const rows = [];
  for (const f of walkFiles(dir)) { const r = path.relative(dir, f);
    if (/\.wav$/.test(f)) { const m = sh('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:a', '-f', 'md5', '-']); rows.push(`${(m.stdout || 'ffmpeg-failed').trim()}  ${r}`); }
    else if (/post-report\.json$/.test(f)) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); const strip = o => Array.isArray(o) ? o.map(strip) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([k]) => !/^(seconds|video|film|out|params|time|date)$/.test(k)).map(([k, v]) => [k, strip(v)])) : o;
      rows.push(`${crypto.createHash('sha256').update(JSON.stringify(strip(j))).digest('hex')}  ${r} (minus seconds, paths)`); }
    else if (/\.(json|srt|txt|ass|vtt)$/.test(f)) rows.push(`${sha(f)}  ${r}`);
    else if (/step\.log$/.test(f)) continue; else rows.push(`${sha(f)}  ${r}`);
  }
  return rows;
}
function compare(a, b) {
  const A = REC(a), B = REC(b), bad = [], say = (ok, m) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${m}`); if (!ok) bad.push(m); };
  for (const [t, d] of [[a, A], [b, B]]) if (!fs.existsSync(path.join(d, 'meta.json'))) die(`record ${t} missing (${d})`);
  if (fs.realpathSync(A) === fs.realpathSync(B)) die('A and B are the same record');
  const mA = JSON.parse(fs.readFileSync(path.join(A, 'meta.json'))), mB = JSON.parse(fs.readFileSync(path.join(B, 'meta.json')));
  console.log(`  A ${a}: core ${mA.core_head} film ${mA.film_head}   B ${b}: core ${mB.core_head} film ${mB.film_head}`);
  for (const s of ['locked', 'rerun', 'frames', 'cache', 'topic']) if (!mA.sections.includes(s) || !mB.sections.includes(s)) say(false, `record incomplete: section ${s} missing in ${mA.sections.includes(s) ? b : a}`);
  const rd = (d, f) => fs.existsSync(path.join(d, f)) ? fs.readFileSync(path.join(d, f), 'utf8') : null;
  // (a) LOCKED: content-addressed, so a moved file still matches; every sha of A must be in B with the same count
  const la = rd(A, 'locked.sha256'), lb = rd(B, 'locked.sha256');
  if (la !== null && lb !== null) { const cnt = s => s.trim().split('\n').filter(Boolean).reduce((m, l) => (m[l.slice(0, 64)] = (m[l.slice(0, 64)] || 0) + 1, m), {});
    const ca = cnt(la), cb = cnt(lb), lost = la.trim().split('\n').filter(l => l && (cb[l.slice(0, 64)] || 0) < ca[l.slice(0, 64)]);
    const nA = la.trim().split('\n').filter(Boolean).length, nB = lb.trim().split('\n').filter(Boolean).length;
    say(!lost.length && nA === nB, `(a) LOCKED ${nA} files in A, ${nB} in B, ${lost.length} sha256 of A not found in B${lost.length ? ': ' + lost.slice(0, 5).map(l => l.slice(66)).join(', ') : ''}`); }
  // (b) RERUN: same tools, same input, same results
  const RA = path.join(A, 'rerun'), RB = path.join(B, 'rerun');
  if (fs.existsSync(RA) && fs.existsSync(RB)) {
    const la_ = walkFiles(RA).map(f => path.relative(RA, f)).filter(r => !r.startsWith('post/')), lb_ = new Set(walkFiles(RB).map(f => path.relative(RB, f)));
    for (const r of la_) { if (!lb_.has(r)) { say(false, `(b) RERUN ${r} missing in B`); continue; }
      const x = fs.readFileSync(path.join(RA, r), 'utf8'), y = fs.readFileSync(path.join(RB, r), 'utf8');
      if (/-outputs\.sha256$/.test(r)) {   // content-addressed: a moved output still matches by sha; both ways, same counts
        const cnt = t => t.split('\n').filter(Boolean).reduce((m, l) => (m[l.slice(0, 64)] = (m[l.slice(0, 64)] || 0) + 1, m), {}), ca = cnt(x), cb = cnt(y);
        const off = [...new Set([...Object.keys(ca), ...Object.keys(cb)])].filter(h => ca[h] !== cb[h]);
        say(!off.length, `(b) RERUN ${r}: ${Object.values(ca).reduce((a, b) => a + b, 0)} outputs in A, ${Object.values(cb).reduce((a, b) => a + b, 0)} in B, ${off.length} sha256 differ (by content)`); continue; }
      const n = x === y ? 0 : x.split('\n').filter((l, i) => l !== y.split('\n')[i]).length + Math.abs(x.split('\n').length - y.split('\n').length); say(n === 0, `(b) RERUN ${r}: ${n} lines differ`); }
    if (fs.existsSync(path.join(RA, 'post')) || fs.existsSync(path.join(RB, 'post'))) { const ha = hashPost(path.join(RA, 'post')), hb = hashPost(path.join(RB, 'post'));
      const diff = ha.filter(l => !hb.includes(l)).concat(hb.filter(l => !ha.includes(l)).map(l => '+' + l)); say(!diff.length, `(b) RERUN post: ${ha.length} outputs in A, ${hb.length} in B, ${diff.length} differ${diff.length ? ': ' + diff.slice(0, 4).map(l => l.replace(/^\+?\S+\s+/, '')).join(', ') : ''}`); }
    const lc = rd(B, 'rerun/lock-check.txt'); if (lc !== null) say(/LOCK-CHECK PASS/.test(lc), `(b) lock-check in B: ${(lc.match(/LOCK-CHECK \w+[^\n]*/) || ['no LOCK-CHECK line'])[0]}`);
  } else say(false, '(b) RERUN folder missing');
  // (c) FRAMES: fresh render in both, same count, same names, each image within NOISE
  const FA = path.join(A, 'frames', 'clean'), FB = path.join(B, 'frames', 'clean');
  if (fs.existsSync(FA) && fs.existsSync(FB)) {
    const n = CFG.noise, r = sh(PY, [path.join(HERE, 'pixdiff.py'), FA, FB, String(n.mean_max), String(n.px_threshold), String(n.px_pct_max)]);
    const out = (r.stdout || '') + (r.stderr || ''); fs.writeFileSync(path.join(B, 'pix-' + a + '.txt'), out);
    for (const l of out.split('\n').filter(l => /OVER|MISSING|EXTRA|ERROR|Error/.test(l)).slice(0, 8)) console.log('       ' + l);
    say(r.status === 0, `(c) FRAMES ${(out.match(/PIXDIFF.*/) || ['pixdiff crashed: ' + out.slice(-200)])[0]}`);
    if (CFG.frames_expected) say(walkFiles(FB).length === CFG.frames_expected, `(c) FRAMES B holds ${walkFiles(FB).length} of ${CFG.frames_expected}`);
  } else say(false, '(c) FRAMES folder missing');
  // (d) RUNNER: light.json names the runner the config gives, resolved; optionally it must have moved
  const lj = p => fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')).runner : null, ra = lj(path.join(A, 'frames', 'light.json')), rb = lj(path.join(B, 'frames', 'light.json'));
  const real = p => { try { return fs.realpathSync(p); } catch { return p; } };
  if (rb) { const want = mB.runner_realpath; say(!!want && real(rb) === want, `(d) RUNNER B renders ${real(rb)}${want && real(rb) !== want ? ' but its config runner is ' + want : ''}`);
    if (opt['runner-moved']) say(real(ra) !== real(rb), `(d) RUNNER moved: A ${real(ra)} vs B ${real(rb)}`); }
  else say(false, '(d) RUNNER light.json missing in B');
  // (e) CACHE KEYS
  const ka = rd(A, 'cache-keys.txt'), kb = rd(B, 'cache-keys.txt'); if (ka !== null && kb !== null) say(ka === kb, `(e) CACHE ${ka.trim().split('\n').length} keys in A, ${kb.trim().split('\n').length} in B, ${ka === kb ? 'equal' : 'different'}`);
  // (f) TOPIC PATHS
  const tp = rd(B, 'topic-paths.txt'); if (tp !== null) { const miss = tp.split('\n').filter(l => l.startsWith('MISSING')); say(!miss.length, `(f) TOPIC ${tp.trim().split('\n').length} paths, ${miss.length} missing${miss.length ? ': ' + miss.slice(0, 3).map(l => l.split('\t')[2]).join(', ') : ''}`); }
  console.log(bad.length ? `SAME FAIL ${bad.length} findings (${a} vs ${b})` : `SAME PASS (${a} vs ${b})`); process.exit(bad.length ? 1 : 0);
}
const [verb, x, y] = pos;
if (verb === 'record' && x) record(x); else if (verb === 'compare' && x && y) compare(x, y);
else die('usage: same.sh record <tag> --film DIR | same.sh compare <a> <b> --film DIR');
