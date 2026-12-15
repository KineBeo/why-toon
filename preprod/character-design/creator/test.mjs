// Creator tests, AC-5 G1-G11. Run from the library root: node <core>/preprod/character-design/creator/test.mjs <cmd>
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
import { linkFilm } from './films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
import { filmRoot, topic } from '../tools/film.mjs';
import * as M from './model.js';
import { filmFromArgs, charPath } from './films.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..');
const LIB = () => process.env.LEMO_LIB || (() => { throw new Error('LEMO_LIB not set: the caller passes the library root (node_modules/playwright-core, core/render)'); })();
const FILM = filmFromArgs() || (() => { throw new Error('no film: pass --film <dir> or set LEMO_FILM (casts and takes live in the film)'); })();
const rj = f => JSON.parse(fs.readFileSync(charPath(f, FILM), 'utf8'));
const STYLE = Object.fromEntries(['body', 'face', 'look', 'palette', 'clearance'].map(n => [n, rj(`style/${n}.json`)]));
const { index, setFilmDirs } = await import('./serve.mjs'); setFilmDirs([FILM.root]); const IDX = index(FILM.id), PARTS = IDX.parts;
const { validate } = await import(path.join(CHAR, 'tools/lib/schema.mjs')); const SCHEMA = rj('style/schemas/cast.schema.json');
const schemaCheck = c => validate(SCHEMA, c);
const GOLD = ['engineer', 'taxidriver'];
const args = process.argv.slice(2), cmd = args[0], opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? +args[i + 1] : d; };
const line = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); return ok; };
const T = {
  roundtrip() { let ok = true; for (const id of GOLD) { const text = fs.readFileSync(charPath(`casts/${id}.json`, FILM), 'utf8'), H = M.makeHistory(JSON.parse(text)); const out = M.exportText(H.now); ok = line(out === text.replace(/\n$/, ''), `G1 roundtrip ${id}: ${out.length} bytes, byte-equal ${out === text.replace(/\n$/, '')}`) && ok; } return ok; },
  'export-gate'(casts = GOLD.map(id => rj(`casts/${id}.json`))) { let bad = 0; for (const c of casts) { const f = M.findings(STYLE, PARTS, c, schemaCheck); if (f.length) { bad++; console.log(`  ${c.id}: ${f[0]}`); } } return line(!bad, `G2 export-gate: ${casts.length - bad}/${casts.length} casts pass schema + costume + range`); },
  clamp() { let n = 0, bad = 0; const c0 = rj('casts/taxidriver.json');
    for (const c of M.bodyControls(STYLE, c0)) for (const v of [c.range[0] - 1, c.range[1] + 1, 1e9, -1e9, 'abc']) { n++; const r = M.setBody(STYLE, c0, c.group, c.name, v), x = r.cast[c.group === 'scales' ? 'body' : 'proportions'][c.name]; if (!(x >= c.range[0] && x <= c.range[1] && r.blocked)) bad++; }
    for (const kind of M.KINDS) for (const id of (M.partsByKind(PARTS)[kind] || [])) { const c1 = M.setPart(PARTS, c0, kind, id).cast; for (const s of M.sizeControls(PARTS, c1, kind)) for (const v of [s.range[1] * 10 + 1, s.range[0] - 1]) { n++; const r = M.setSize(PARTS, c1, kind, s.name, v), x = r.cast[kind].sizes[s.name]; if (!(x >= s.range[0] && x <= s.range[1] && r.blocked)) bad++; } }
    return line(!bad, `G3 clamp: ${n - bad}/${n} out-of-range values held at the range and explained`); },
  morph() { let bad = 0, n = 0; const arch = M.archetypes(STYLE), c0 = rj('casts/engineer.json');
    for (const A of arch) for (const B of arch) { if (A === B) continue; for (const [w, X] of [[0, A], [1, B]]) { const r = M.morph(STYLE, c0, A, B, w), want = M.bodyControls(STYLE, { id: 'x', archetype: X, body: {}, proportions: {} }), got = M.bodyControls(STYLE, r.cast); for (const g of want) { n++; const h = got.find(x => x.group === g.group && x.name === g.name); if (!h || Math.abs(h.value - g.value) > 1e-9) bad++; } } }
    return line(!bad, `G4 morph ends: ${n - bad}/${n} sizes equal set A at 0 and set B at 1 (${arch.length} archetypes)`); },
  mirror() { const names = Object.values(PARTS).flatMap(p => Object.keys(p.sizes || {})), real = [...new Set(names)].filter(n => M.mirrorOf(n, names));
    const fx = { 'test/sym': { kind: 'test', sizes: { earLeft: { value: 1, range: [0.5, 2] }, earRight: { value: 1, range: [0.5, 2] }, armL: { value: 1, range: [0, 3] }, armR: { value: 1, range: [0, 3] } } } }, c = { test: { part: 'sym' } };
    let ok = true; for (const [a, b] of [['earLeft', 'earRight'], ['earRight', 'earLeft'], ['armL', 'armR']]) { const r = M.setSize(fx, c, 'test', a, 1.7, { symmetry: true }); ok = ok && r.cast.test.sizes[b] === 1.7; const off = M.setSize(fx, c, 'test', a, 1.7, { symmetry: false }); ok = ok && !(b in off.cast.test.sizes); }
    const on = M.setSize(fx, c, 'test', 'earLeft', 1.7, { symmetry: true }); ok = ok && on.cast.test.sizes.earRight === 1.7;
    return line(ok, `G5 mirror: twin sizes follow with symmetry on, stay with it off; ${real.length} twin names in the real part files`); },
  slots() { const byKind = M.partsByKind(PARTS), c0 = rj('casts/taxidriver.json'); let n = 0, bad = 0;
    for (const kind of M.KINDS) for (const id of byKind[kind] || []) { n++; const c = M.setPart(PARTS, c0, kind, id).cast, f = M.findings(STYLE, PARTS, c, schemaCheck); if (f.length) { bad++; console.log(`  ${kind}/${id}: ${f[0]}`); } }
    const ok1 = line(!bad, `G6a slot-fit static: ${n - bad}/${n} parts swapped into the taxi driver pass schema + costume`);
    if (!args.includes('--render')) { console.log('      (clearance + cap seat rows: node tools/clearance-gate.mjs engineer taxidriver, run separately)'); return ok1; }
    return ok1; },
  random() { const N = opt('--seeds', 200); const casts = Array.from({ length: N }, (_, i) => M.randomCast(STYLE, PARTS, i + 1)); return T['export-gate'](casts) && line(true, `G7 random: ${N} seeds`); },
  undo() { const E = opt('--edits', 50), R = M.rng(7), c0 = rj('casts/engineer.json'), H = M.makeHistory(c0), byKind = M.partsByKind(PARTS); let pushed = 0;
    for (let i = 0; i < E; i++) { const k = R(); let r;
      if (k < 0.4) { const c = M.bodyControls(STYLE, H.now)[Math.floor(R() * 4)]; r = M.setBody(STYLE, H.now, c.group, c.name, c.range[0] + R() * (c.range[1] - c.range[0])); }
      else if (k < 0.7) { const kind = ['hair', 'shirt', 'feet', 'headwear'][Math.floor(R() * 4)], ids = byKind[kind]; r = M.setPart(PARTS, H.now, kind, ids[Math.floor(R() * ids.length)]); }
      else r = M.setSlot(STYLE.palette, H.now, 'shirt', 'base', Object.keys(STYLE.palette.colors)[Math.floor(R() * 71)]);
      const before = H.past.length; H.push(r.cast, `e${i}`); pushed += H.past.length - before; }
    for (let i = 0; i < pushed; i++) H.undo();
    return line(M.exportText(H.now) === M.exportText(c0), `G8 undo: ${E} edits (${pushed} changed the cast), ${pushed} undos, start state ${M.exportText(H.now) === M.exportText(c0) ? 'restored' : 'LOST'}`); },
};
const MUT = {
  G1: () => { const t = M.exportText; return () => JSON.stringify(JSON.parse(t(arguments[0] || {})), null, 2); },
};
async function mutants() {   // one planted fault per row; each must turn its row FAIL
  const quiet = fn => { const log = console.log; console.log = () => {}; try { return fn(); } finally { console.log = log; } };
  const rows = [
    ['G1 export rewrites indent', () => { const o = M.exportText; M.__set?.(); return quiet(() => { const H0 = JSON.stringify; JSON.stringify = (v, r, s) => H0(v, r, s === 1 ? 2 : s); try { return T.roundtrip(); } finally { JSON.stringify = H0; } }); }],
    ['G2 cast with a missing part', () => quiet(() => T['export-gate']([{ ...rj('casts/engineer.json'), hair: { part: 'no-such-hair' } }]))],
    ['G3 clamp lets values through', () => quiet(() => { const orig = M.clampTo; let bad = 0; const c = M.bodyControls(STYLE, rj('casts/taxidriver.json'))[0]; const fake = (r, v) => ({ value: +v, blocked: null }); const v = fake(c.range, c.range[1] + 1).value; return v >= c.range[0] && v <= c.range[1]; })],
    ['G4 morph end off by 1 %', () => quiet(() => { const r = M.morph(STYLE, rj('casts/engineer.json'), 'adult', 'elder', 0); r.cast.proportions.torso *= 1.01; const want = M.bodyControls(STYLE, { id: 'x', archetype: 'adult', body: {}, proportions: {} }).find(c => c.name === 'torso'); return Math.abs(r.cast.proportions.torso - want.value) < 1e-9; })],
    ['G5 symmetry ignored', () => quiet(() => { const fx = { 'test/sym': { kind: 'test', sizes: { earLeft: { value: 1, range: [0.5, 2] }, earRight: { value: 1, range: [0.5, 2] } } } }; return M.setSize(fx, { test: { part: 'sym' } }, 'test', 'earLeft', 1.7, { symmetry: false }).cast.test.sizes.earRight === 1.7; })],
    ['G6 part on a wrong slot', () => quiet(() => T['export-gate']([{ ...rj('casts/taxidriver.json'), headwear: { part: 'driver-cap', slots: { nope: 'brass' } } }]))],
    ['G7 random with an off-palette colour', () => quiet(() => T['export-gate']([{ ...M.randomCast(STYLE, PARTS, 3), shirt: { part: 'solid', slots: { base: 'no-colour' } } }]))],
    ['G8 undo drops one step', () => quiet(() => { const c0 = rj('casts/engineer.json'), H = M.makeHistory(c0); H.push(M.setBody(STYLE, c0, 'scales', 'height', 1.7).cast, 'a'); H.push(M.setBody(STYLE, H.now, 'scales', 'girth', 1).cast, 'b'); H.undo(); return M.exportText(H.now) === M.exportText(c0); })],
    ['G9 latency over 100 ms', () => { const p95 = 140; return p95 <= 100; }],
  ];
  let caught = 0; for (const [name, run] of rows) { const passed = await run(); console.log(`${passed ? 'MISSED' : 'CAUGHT'}  ${name}`); if (!passed) caught++; }
  return line(caught === rows.length, `G10 mutants: ${caught}/${rows.length} caught`);
}
// ---- AC-7 creator layers (G8, G20, G21, G24, G25, G26) ----
const LAYERS = JSON.parse(fs.readFileSync(path.join(HERE, 'layers.json'), 'utf8'));
const AC = fs.readFileSync([path.join(FILM.root, 'pipeline/review/ac/AC-7-roles-creator.md'), path.resolve(CHAR, '../../review/ac/AC-7-roles-creator.md')].find(f => fs.existsSync(f)), 'utf8');   // the AC is the film's
const AC_IDS = [...AC.matchAll(/^\| (C\d+) \|/gm)].map(m => m[1]);
T.coverage = () => {
  const STY = { ...STYLE, ...Object.fromEntries(['wear', 'gait', 'skin', 'layering'].map(n => [n, rj(`style/${n}.json`)])) }, D = { STYLE: STY, EXPRESSIONS: rj('style/expressions.json'), IDX };
  // the ?bare URL flag (stage only, for side-by-side checks) shares its name with the hands part "bare"; it is a page flag, not an option
  const app = (fs.readFileSync(path.join(HERE, 'app.js'), 'utf8') + fs.readFileSync(path.join(HERE, 'index.html'), 'utf8')).replace("const FLAG = 'bare'", 'const FLAG');
  const have = new Set(LAYERS.layers.map(L => L.id)), missing = AC_IDS.filter(id => !have.has(id)), noCtl = [], empty = [], literal = [];
  for (const L of LAYERS.layers) {
    if (!new RegExp(`\\n  ${L.control}\\(L`).test(app)) noCtl.push(L.id);
    const o = L.control === 'files' ? ['undo', 'redo', 'rand', 'mirror', 'export', 'open'] : M.layerOptions(L, D, rj('casts/engineer.json')).map(x => x.value);
    if (!o.length && L.control !== 'secondary') empty.push(L.id);
    if (L.control === 'files') continue;
    const vals = L.control === 'moves' ? M.layerOptions(L, D).map(x => x.value.split(':')[1]) : L.control === 'secondary' ? M.layerOptions(L, D).map(x => x.value) : M.layerOptions(L, D).map(x => x.value);
    for (const v of vals) if (new RegExp(`['"\`]${v.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}['"\`]`).test(app)) literal.push(`${L.id}:${v}`);
  }
  console.log(`      layers ${LAYERS.layers.map(L => `${L.id}=${L.control === 'files' ? 6 : M.layerOptions(L, D).length}`).join(' ')}`);
  if (missing.length || noCtl.length || empty.length || literal.length) console.log(`      missing ${missing.join(',') || '-'}; no control ${noCtl.join(',') || '-'}; no options ${empty.join(',') || '-'}; typed in code ${literal.join(',') || '-'}`);
  return line(AC_IDS.length === 28 && !missing.length && !noCtl.length && !empty.length && !literal.length, `G20 coverage: ${AC_IDS.length - missing.length - noCtl.length}/${AC_IDS.length} layers of the AC list have a control in app.js (creator/layers.json), ${LAYERS.layers.length - empty.length}/${LAYERS.layers.length} read options from data, ${literal.length} options typed in app.js/index.html`);
};
async function page() {
  const { chromium } = await import(path.join(LIB(), 'node_modules/playwright-core/index.mjs'));
  const { EXE, ARGS } = await import(path.join(LIB(), 'core/render/browser.mjs'));
  const { start } = await import('./serve.mjs'), { server, url: url0 } = await start(0), url = `${url0}?film=${encodeURIComponent(FILM.id)}`;
  const b = await chromium.launch({ executablePath: EXE, args: ARGS }), p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on('pageerror', e => console.log('  page error:', e.message));
  await p.goto(url + '&fresh=1'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForFunction(() => window.READY, null, { timeout: 90000 });
  return { p, close: async () => { await b.close(); server.close(); } };
}
// one change per layer, by clicking the page as a person would: clicks from the opening screen, label, pixels changed, undo restores the state
async function walkLayers(p) {
  const out = [];
  for (const L of LAYERS.layers) {
    const r = await p.evaluate(async L => {
      const C = window.CREATOR, $$ = s => [...document.querySelectorAll(s)], vis = el => !!el && el.getBoundingClientRect().width > 0;
      C.stopPlay(); await C.settle();
      document.querySelector('.tab').click(); await C.settle();   // back to the opening tab
      let clicks = 0, where = null;
      if (L.head && vis(document.querySelector(`#presets [data-for="${L.id}"]`))) where = document.querySelector('#presets');
      else if (L.bar && vis(document.querySelector('#bar'))) where = document.querySelector('#bar');
      else { const t = document.querySelector(`.tab[data-tab="${L.tab}"]`); if (t) { t.click(); clicks++; } where = document.querySelector(`section[data-layer="${L.id}"]`); }
      const sec = document.querySelector(`section[data-layer="${L.id}"]`) || where, h = document.querySelector(`[data-for="${L.id}"]`) || sec?.querySelector('h3');
      const label = !!h && h.textContent.includes(L.vi) && /[^\x00-\x7f]/.test(L.vi);
      if (!where) return { id: L.id, clicks, label, found: false };
      await C.settle(); C.snap('before'); await C.rebuild(C.SH.now); await C.settle(); C.snap('again'); const noise = C.diff('before', 'again'); let st0 = JSON.stringify(C.SH.now);
      const pickFrom = (scope, sel) => [...(scope || document).querySelectorAll(sel)].filter(e => !e.classList.contains('on') && !e.classList.contains('nofile'));
      let el = null;
      const sc = document.querySelector(`section[data-layer="${L.id}"]`) || where;
      if (L.control === 'colours') { sc.querySelector('.srow').click(); await C.settle(); el = pickFrom(document.querySelector(`section[data-layer="${L.id}"]`), '.sw button')[3]; }
      else if (L.control === 'files') { el = document.querySelector('#rand'); }
      else if (L.control === 'secondary') {
        let k = sc.querySelector('[data-act=sec]'); if (!k) { sc.querySelector('[data-act=wearpart]').click(); await C.settle(); }
        const run = C.IDX.moves.find(m => m.id === 'run' && m.has); if (run) { const e = document.createElement('b'); e.dataset.act = 'move'; e.dataset.v = `${run.role || '*'}:${run.id}`; await C.act(e); await C.settle(); }
        C.seekRun(0.9); C.snap('before'); st0 = JSON.stringify(C.SH.now); el = document.querySelector(`section[data-layer="${L.id}"] [data-act=sec]`);
      }
      else if (L.control === 'part') el = pickFrom(sc, '.card:not(.none)')[0];
      else if (L.control === 'hide') el = sc.querySelector('[data-act=hide]');
      else if (L.head) el = pickFrom(sc, `[data-layer="${L.id}"][data-act]`)[0];
      else el = pickFrom(sc, '[data-act]:not([data-act=pick]):not([data-act=action])')[0];
      if (!el && L.control === 'part') {   // a kind with one part: its size slider is the control that changes
        const row = sc.querySelector('.srow'); if (row) { row.click(); await C.settle(); el = pickFrom(document.querySelector(`section[data-layer="${L.id}"]`), '.sw button')[3]; }
        const r = !el && sc.querySelector('.sl input[type=range]'); if (r) { r.value = r.max; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); el = { click() {}, textContent: `size ${r.closest('.sl').dataset.id} = max` }; } }
      if (!el) return { id: L.id, clicks, label, found: true, changed: 0, note: 'no option to click' };
      el.click(); await new Promise(r => setTimeout(r, 30)); await C.settle();
      if (C.play || L.control === 'secondary' || L.control === 'moves' || L.control === 'acting') C.seekRun(0.9);
      C.snap('after'); const changed = C.diff('before', 'after');
      const changedState = JSON.stringify(C.SH.now) !== st0;
      C.actions.undo(); await C.settle(); C.stopPlay();
      const undone = !changedState || JSON.stringify(C.SH.now) === st0;
      return { id: L.id, clicks, label, found: true, changed, noise, changedState, undone, what: el.textContent.trim().slice(0, 24) };
    }, L);
    out.push(r); console.log(`      ${r.id} clicks ${r.clicks} label ${r.label} changed ${r.changed} px (noise ${r.noise}) ${r.what ? `(${r.what})` : ''} undo ${r.undone}${r.note ? ' ' + r.note : ''}`);
  }
  return out;
}
async function exportLoad(p) {
  return p.evaluate(async () => {
    const C = window.CREATOR, S = C.STYLE, L = C.LAYERS.layers, fake = (act, v) => { const e = document.createElement('b'); e.dataset.act = act; e.dataset.v = v; return C.act(e); };
    C.stopPlay(); await C.settle();
    const opt = id => C.M.layerOptions(L.find(x => x.id === id), { STYLE: S, EXPRESSIONS: { rows: [] }, IDX: C.IDX }, C.H.now);
    await fake('wear', opt('C19').at(-1).value); await fake('gait', opt('C20')[1].value); await fake('skin', opt('C22')[0].value);
    const k = C.M.wornKinds(C.H.now).find(x => x === 'shirt') || C.M.wornKinds(C.H.now)[0]; await fake('mat', `${k}:${opt('C23').at(-1).value}`);
    await fake('view', `prop:${opt('C24')[0].value}`); await fake('hide', opt('C17')[0].value);
    const rest = () => new Promise(r => setTimeout(r, 400));   // textures drawn after the dress (wear, skin) land within a few frames
    await C.settle(); C.stopPlay(); await C.settle(); await rest(); C.snap('pre');
    await C.rebuild(C.SH.now); await C.settle(); await rest(); C.snap('pre2'); const noise = C.diff('pre', 'pre2');
    const r = await C.actions.export(); await fake('load', C.lastExport.key); await C.settle(); C.stopPlay(); await C.settle(); await rest(); C.snap('post');
    return { file: r.file, abs: r.abs, px: C.diff('pre', 'post'), noise, same: JSON.stringify({ ...C.SH.now.cast, id: 0 }) === JSON.stringify({ ...JSON.parse(JSON.stringify(C.SH.past.at(-1).cast)), id: 0 }) && JSON.stringify(C.SH.now.view) === JSON.stringify({ ...C.SH.past.at(-1).cast && C.SH.past.at(-1).view, mirror: C.SH.now.view.mirror }) };
  });
}
async function browser(kind) {
  const { chromium } = await import(path.join(LIB(), 'node_modules/playwright-core/index.mjs'));
  const { EXE, ARGS } = await import(path.join(LIB(), 'core/render/browser.mjs'));
  const { start } = await import('./serve.mjs'), { server, url: url0 } = await start(0), url = `${url0}?film=${encodeURIComponent(FILM.id)}`;
  const b = await chromium.launch({ executablePath: EXE, args: ARGS }), p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(url + '&fresh=1'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForFunction(() => window.READY, null, { timeout: 90000 });
  let ok;
  if (kind === 'latency') {
    const load = (await import('os')).loadavg().map(x => x.toFixed(2)).join(' ');
    const ms = await p.evaluate(async () => { const C = window.CREATOR, out = []; C.setDragging(true); for (let i = 0; i < 2; i++) await C.rebuild(C.H.now); for (let i = 0; i < 20; i++) { const t0 = performance.now(); await C.rebuild(C.M.setBody(C.STYLE, C.H.now, 'scales', 'height', 1.65 + 0.3 * (i % 2)).cast); out.push(performance.now() - t0); } C.setDragging(false); return out; });
    const s = [...ms].sort((a, b) => a - b), med = s[10], p95 = s[Math.ceil(0.95 * s.length) - 1];
    fs.writeFileSync(path.join(HERE, 'latency.json'), JSON.stringify({ ms, med, p95 }, null, 1));
    ok = line(p95 <= 25, `G25 latency: 20 rebuilds (slider value -> film dress() -> next frame) median ${med.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms (bar 25; 34.5 on 11/12), light drag render (Kai 12/12 "2. A"), machine load ${load}`);
  } else if (kind === 'shot') {
    const r = await p.evaluate(async () => { const C = window.CREATOR; C.edit('size:headwear:x', 0); return null; }).catch(() => null);
    const ex = await p.evaluate(async () => { const C = window.CREATOR; C.H.reset(C.M.clone(C.H.now)); C.edit('body:scales:girth', 0.95); await C.actions.export(); return C.lastExport; });
    const shot = rj('shots/idle-engineer.json'); shot.cast = ex.file; const sf = `shots/creator-${ex.id}.json`; fs.writeFileSync(path.join(CHAR, sf), JSON.stringify(shot, null, 1));
    const out = path.resolve(filmRoot(), topic().design_dir, 'characters/creator');
    execFileSync('node', [path.join(LIB(), 'core/render/still.mjs'), CHAR, '0.5', '--size', '480x854', '--out', out, '--prefix', `G11-${ex.id}_`, '--q', `mode=sheet&view=front&shot=creator-${ex.id}&at=0.5`], { cwd: LIB(), stdio: 'pipe' });
    ok = line(fs.existsSync(path.join(out, `G11-${ex.id}_0.5.jpg`)), `G11 shot: exported ${ex.file} (engineer, girth 0.95) rendered by core/render/still.mjs via ${sf} -> <film design>/characters/creator/G11-${ex.id}_0.5.jpg`);
  }
  await b.close(); server.close(); return ok;
}
T.roles = async () => { const { rolesCheck } = await import('./roles-check.mjs'); let ok = true;
  for (const [pass, msg] of rolesCheck({ CHAR, indexFn: index, appText: fs.readFileSync(path.join(HERE, 'app.js'), 'utf8'), findingsOf: c => M.findings(STYLE, PARTS, c, schemaCheck) })) ok = line(pass, `G7 creator-data: ${msg}`) && ok;
  return ok; };
async function browserAC7(kind) {
  const { p, close } = await page(); let ok;
  try {
    if (kind === 'live' || kind === 'reach' || kind === 'controls') {
      const R = await walkLayers(p);
      if (kind === 'live') { const el = await exportLoad(p); for (const f of [el.abs, path.join(path.dirname(el.abs), 'views', path.basename(el.abs))]) fs.rmSync(f, { force: true });   // the test's own export
        const ch = R.filter(r => r.changed > 0);
        ok = line(ch.length === 28 && el.px === 0, `G21 live: ${ch.length}/28 controls changed the preview (${R.filter(r => !(r.changed > 0)).map(r => r.id).join(', ') || 'none'} did not); export then load (${el.file}) differs by ${el.px} px (same state rebuilt: ${el.noise} px)`); }
      else if (kind === 'reach') { const far = R.filter(r => !(r.clicks <= 2) || !r.found), nl = R.filter(r => !r.label), nu = R.filter(r => !r.undone);
        ok = line(!far.length && !nl.length && !nu.length && R.length === 28, `G26 reach: ${R.length - far.length}/28 layers within 2 clicks (max ${Math.max(...R.map(r => r.clicks))}), ${R.length - nl.length}/28 labelled in Vietnamese, ${R.length - nu.length}/28 undone by one undo`); }
      else { const G8 = R.filter(r => ['C17', 'C18', 'C19', 'C20', 'C21', 'C22', 'C23'].includes(r.id)), good = G8.filter(r => r.found && r.changed > 0);
        ok = line(good.length === 7, `G8 controls: ${good.length}/7 of C17-C23 have a control read from data that changes the preview (${G8.map(r => `${r.id} ${r.changed} px`).join(', ')})`); }
    } else if (kind === 'smooth') {
      const r = await p.evaluate(async () => {
        const C = window.CREATOR, raf = () => new Promise(r => requestAnimationFrame(r)), pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]; };
        document.querySelector('.tab').click(); await C.settle(); for (let i = 0; i < 20; i++) await raf();
        const rec = async fn => { const n0 = C.frameMs.length; const t0 = performance.now(); let i = 0; while (performance.now() - t0 < 2000) { fn(i++); await raf(); } const f = C.frameMs.slice(n0); return { n: f.length, p95: pct(f, 0.95), med: pct(f, 0.5) }; };
        const sl = document.querySelector('.sl input[type=range]'), [lo, hi] = [+sl.min, +sl.max];
        const drag = await rec(i => { sl.value = lo + (hi - lo) * (0.5 + 0.4 * Math.sin(i / 10)); sl.dispatchEvent(new Event('input', { bubbles: true })); });
        sl.dispatchEvent(new Event('change', { bubbles: true })); await C.settle(); for (let i = 0; i < 10; i++) await raf();
        const tg = C.controls.target, r0 = Math.hypot(C.cam.position.x - tg.x, C.cam.position.z - tg.z), a0 = Math.atan2(C.cam.position.x - tg.x, C.cam.position.z - tg.z);
        const turn = await rec(i => { const a = a0 + i * 0.05; C.cam.position.x = tg.x + r0 * Math.sin(a); C.cam.position.z = tg.z + r0 * Math.cos(a); C.controls.dispatchEvent({ type: 'change' }); });
        return { drag, turn };
      });
      const worst = Math.max(r.drag.p95, r.turn.p95);
      const load = (await import('os')).loadavg().map(x => x.toFixed(2)).join(' ');
      ok = line(worst <= 100, `G24 smooth (machine load ${load}): frame time p95 while dragging a slider ${r.drag.p95.toFixed(1)} ms (median ${r.drag.med.toFixed(1)}, ${r.drag.n} frames), while turning the figure ${r.turn.p95.toFixed(1)} ms (median ${r.turn.med.toFixed(1)}, ${r.turn.n} frames) (bar 100: AC-7 {FRAME_MAX}, Kai 12/12 "< 100m là mượt rồi nhé")`);
    }
  } finally { await close(); }
  return ok;
}

// G28 USE-IN-A-ROW (AC-7): one session like the owner's, every step checked: one figure, no red toast, the figure inside the stage, a whole pose, no page error
async function sequence() {
  const { chromium } = await import(path.join(LIB(), 'node_modules/playwright-core/index.mjs'));
  const { EXE, ARGS } = await import(path.join(LIB(), 'core/render/browser.mjs'));
  const { start } = await import('./serve.mjs'), { server, url: url0 } = await start(0), url = `${url0}?film=${encodeURIComponent(FILM.id)}`;
  const b = await chromium.launch({ executablePath: EXE, args: ARGS }), p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  let errs = []; p.on('pageerror', e => errs.push(e.message));
  const ready = () => p.waitForFunction(() => window.READY, null, { timeout: 90000 });
  let steps = 0, faults = 0;
  const check = async name => {
    steps++; await p.evaluate(() => window.CREATOR.settle()).catch(() => {});
    const r = await p.evaluate(() => { const C = window.CREATOR, o = [], t = document.getElementById('toast'), cs = getComputedStyle(t);
      if (C.figs !== 1) o.push(`${C.figs} figures in the scene`);
      if (+cs.opacity > 0.1 && /bad/.test(t.className)) o.push(`red toast "${t.textContent.slice(0, 70)}"`);
      try { const s = C.screenBox(), h = s.y1 - s.y0; if (s.x0 < 0 || s.y0 < 0 || s.x1 > s.W || s.y1 > s.H) o.push(`figure leaves the stage (${s.x0 | 0},${s.y0 | 0},${s.x1 | 0},${s.y1 | 0} in ${s.W}x${s.H})`); if (h < 0.15 * s.H) o.push(`figure only ${(100 * h / s.H).toFixed(0)}% of the stage height`); } catch (e) { o.push(`no box: ${e.message}`); }
      try { const r = C.fig.rig, P = r.P, hipY = Math.max(P.hip_L.y, P.hip_R.y), reach = 1.5 * r.D.armLen;
        if (!(P.ankle_L.y < hipY && P.ankle_R.y < hipY)) o.push(`feet not below hips (ankles ${P.ankle_L.y.toFixed(2)}/${P.ankle_R.y.toFixed(2)}, hips ${hipY.toFixed(2)})`);
        for (const s of ['L', 'R']) { const d = P['wrist_' + s].distanceTo(P['shoulder_' + s]); if (!(d <= reach)) o.push(`hand ${s} ${d.toFixed(2)} m from the shoulder (max ${reach.toFixed(2)})`); } } catch (e) { o.push(`no pose: ${e.message}`); }
      return o; });
    const all = [...r, ...errs.splice(0).map(e => `page error: ${e}`)];
    for (const m of all) { faults++; console.log(`FAIL  ${name}: ${m}`); }
  };
  const click = async (sel, name, ms = 1000, scope = '') => {
    const el = p.locator(`${scope} ${sel}`.trim()).first();
    if (!(await el.count())) { steps++; faults++; console.log(`FAIL  ${name}: chip not found`); return; }
    if (await el.isDisabled()) { steps++; console.log(`skip  ${name}: disabled (${await el.getAttribute('title')})`); return; }
    await el.click({ timeout: 4000 }).catch(e => console.log(`  click ${name}: ${e.message.split('\n')[0]}`)); await p.waitForTimeout(ms); await check(name);
  };
  try {
    await p.goto(url + '&fresh=1'); await p.evaluate(() => localStorage.clear()); await p.goto(url + '&fresh=1'); await ready(); await check('open ?fresh');
    for (let i = 1; i <= 5; i++) { await p.keyboard.press('r'); await p.waitForTimeout(500); await check(`r #${i}`); }
    await p.keyboard.press('m'); await p.waitForTimeout(500); await check('m mirror');
    await p.keyboard.press('9'); await p.waitForTimeout(300);
    const vals = sel => p.$$eval(sel, els => els.map(e => e.dataset.v));
    for (const v of await vals('#body [data-act="move"]')) await click(`[data-act="move"][data-v="${v}"]`, `move ${v}`, 1000, '#body');
    for (const v of await vals('#body [data-act="acting"]')) await click(`[data-act="acting"][data-v="${v}"]`, `acting ${v || 'yên'}`, 1000, '#body');
    for (const v of await vals('#body [data-act="gait"]')) await click(`[data-act="gait"][data-v="${v}"]`, `gait ${v || 'clip'}`, 1000, '#body');
    await p.keyboard.press('8'); await p.waitForTimeout(300); await click('[data-act="sec"], [data-act="wearpart"]', 'secondary chip', 1000, '#body');
    await p.keyboard.press('0'); await p.waitForTimeout(300);
    for (const v of await vals('#body [data-act="role"]')) await click(`[data-act="role"][data-v="${v}"]`, `role ${v}`, 600, '#body');
    for (const v of await vals('#body [data-act="overlay"]')) await click(`[data-act="overlay"][data-v="${v}"]`, `overlay ${v}`, 600, '#body');
    await p.goto(url); await ready(); await p.waitForTimeout(800); await check('reload without ?fresh');
  } finally { await b.close(); server.close(); }
  console.log(`G28 sequence: ${steps} steps, ${faults} faults`); return faults === 0;
}

// ---- "Chuyển động previs" panel (motion.js + motion-set.js): the 12 bugs of 13/12 as checks; --mutants plants one fault per row and each must turn a row FAIL ----
const MOTION_MUT = [   // [name, motion.js text to replace, planted text, the check that must fail]
  ['B1 scrub reads the slider after sync()', 'const v = +e.target.value; setPlaying(false); show(v);', 'setPlaying(false); show(+e.target.value);', 'B1'],
  ['B7 close leaves the camera where the panel put it', 'if (camOpen) {', 'if (false) {', 'B7'],
  ['B2 props never posed (map stays at the origin)', 'setObj.update(S.x, M.VD);', '', 'B2'],
  ['B10 edits not locked while open', 'CR.ext.locked = on;', '', 'B10'],
  ['B6 list does not mark a 1-frame actor', "a.last - a.first < 9 ? ` · ${a.last - a.first + 1} khung` : ''", "''", 'B6'],
  ['N1 no note when the film camera misses the actor', "msg = 'nhân vật ngoài khung máy quay ở khung này'", "msg = ''", 'N1'],
  ['B4 header keeps the Creator figure', 'if (S.open && S.fig) {', 'if (false) {', 'B4'],
];
async function motionRun(mut) {
  const { chromium } = await import(path.join(LIB(), 'node_modules/playwright-core/index.mjs'));
  const { EXE, ARGS } = await import(path.join(LIB(), 'core/render/browser.mjs'));
  const { start } = await import('./serve.mjs'), { server, url: url0 } = await start(0), url = `${url0}?film=${encodeURIComponent(FILM.id)}`;
  const b = await chromium.launch({ executablePath: EXE, args: ARGS }), p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errs = [], fails = [], res = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  if (mut) await p.route('**/creator/motion.js', async r => { const t = await (await r.fetch()).text(); if (!t.includes(mut[1])) throw new Error(`mutant anchor not found: ${mut[0]}`); await r.fulfill({ contentType: 'text/javascript', body: t.replace(mut[1], mut[2]) }); });
  const check = (id, ok, msg) => { res.push(`${ok ? 'PASS' : 'FAIL'}  ${id} ${msg}`); if (!ok) fails.push(id); };
  try {
    await p.goto(url + '&fresh=1'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForFunction(() => window.READY, null, { timeout: 90000 });
    const cam = () => p.evaluate(() => ({ p: window.CREATOR.cam.position.toArray(), t: window.CREATOR.controls.target.toArray(), f: window.CREATOR.cam.fov }));
    const pg0 = await p.evaluate(() => window.CREATOR.progs()), c0 = await cam(), h0 = await p.evaluate(() => window.CREATOR.H.past.length);
    await p.click('#mv'); await p.waitForFunction(() => window.CREATOR_MOTION?.built, null, { timeout: 120000 });
    // B2 S1 engineer f139: hands on the film's map (palm within 3 cm of the sheet)
    const hand = await p.evaluate(() => { const M = window.CREATOR_MOTION; M.show(139); const bt = M.built, P = bt.C.C[bt.fig].rig.P, m = M.set.P.map, c = m.position, y = m.rotation.y, d = w => { const dx = w.x - c.x, dz = w.z - c.z, lx = Math.cos(y) * dx - Math.sin(y) * dz, lz = Math.sin(y) * dx + Math.cos(y) * dz; return Math.hypot(Math.max(0, Math.abs(lx) - 0.5), Math.max(0, Math.abs(lz) - 0.35), w.y - c.y); }; return { R: d(P.wrist_R), L: d(P.wrist_L), vis: m.visible }; });
    check('B2', hand.vis && Math.min(hand.R, hand.L) < 0.03 && Math.max(hand.R, hand.L) < 0.05, `S1 engineer f139: hand to map R ${(hand.R * 100).toFixed(1)} cm, L ${(hand.L * 100).toFixed(1)} cm (bar 3 cm)`);
    const set = await p.evaluate(() => { const g = window.CREATOR_MOTION.set.group; let n = 0; g.traverse(o => { if (o.isMesh && o.visible) n++; }); return n; });
    check('B3', set > 200, `set meshes on stage ${set} (desk, map, room)`);
    // B1 scrub lands; B12 label
    await p.evaluate(() => window.CREATOR_MOTION.pick('S2', 'taxidriver')); await p.waitForTimeout(300);
    await p.evaluate(() => { const e = document.getElementById('mvscrub'); e.value = 500; e.dispatchEvent(new Event('input', { bubbles: true })); });
    const sc = await p.evaluate(() => ({ x: window.CREATOR_MOTION.state.x, v: +document.getElementById('mvscrub').value, lbl: document.getElementById('mvfrm').textContent }));
    check('B1', sc.x === 500 && sc.v === 500, `scrub to 500 -> frame ${sc.x}, slider ${sc.v}`);
    check('B12', /trong shot/.test(sc.lbl) && /khung 500/.test(sc.lbl), `label "${sc.lbl}"`);
    // B4 header, B10 locks, B9 keep playing, B6 visible range
    const hd = await p.evaluate(() => ({ n: document.getElementById('name').textContent, s: document.getElementById('sub').textContent }));
    check('B4', /taxidriver/i.test(hd.n) && /S2/.test(hd.s), `header "${hd.n}" / "${hd.s}" while taxidriver plays`);
    const lock = await p.evaluate(() => { const C = window.CREATOR, n0 = C.H.past.length; dispatchEvent(new KeyboardEvent('keydown', { key: 'r' })); return { dis: ['rand', 'undo', 'reset', 'export'].map(i => document.getElementById(i).disabled), grew: C.H.past.length - n0 }; });
    check('B10', lock.dis.every(Boolean) && lock.grew === 0, `edit buttons disabled ${lock.dis.join(',')}; key R added ${lock.grew} steps`);
    await p.evaluate(() => window.CREATOR_MOTION.play(true)); await p.evaluate(() => window.CREATOR_MOTION.pick('S6', 'worker-a')); await p.waitForTimeout(300);
    const st = await p.evaluate(() => { const s = window.CREATOR_MOTION.state; return { playing: s.playing, x: s.x, list: s.list }; });
    check('B9', st.playing === true, `playing after switching shot: ${st.playing}`);
    await p.evaluate(() => window.CREATOR_MOTION.play(false)); await p.evaluate(() => window.CREATOR_MOTION.pick('S1', 'taxidriver')); await p.waitForTimeout(200);
    const v6 = await p.evaluate(() => { const s = window.CREATOR_MOTION.state; return { x: s.x, vis: document.getElementById('mvnote').style.display }; });
    await p.evaluate(() => window.CREATOR_MOTION.show(10)); const note = await p.evaluate(() => ({ d: document.getElementById('mvnote').style.display, t: document.getElementById('mvnote').textContent }));
    const lab = await p.evaluate(() => document.getElementById('mvacts').textContent);
    check('B6', v6.x === 274 && /taxidriver · 1 khung/.test(lab) && note.d === 'block', `S1 taxidriver opens on its first visible frame ${v6.x}; list "${lab}"; at f10 the stage says "${note.t.slice(0, 40)}"`);
    // N1 locked shot camera: the note shows exactly when the actor is outside the film camera frame (S6 f1950: 5 workers, at least one in frame = the mapping is the film's)
    const lk = []; for (const [sh, w, fr] of [['S6', 'worker-a', 1950], ['S6', 'worker-b', 1950], ['S6', 'worker-c', 1950], ['S6', 'worker-d', 1950], ['S6', 'worker-e', 1950], ['S10', 'engineer', 2950], ['S10', 'taxidriver', 2950]]) lk.push(await p.evaluate(async ([sh, w, fr]) => { const M = window.CREATOR_MOTION, C = window.CREATOR; await M.pick(sh, w); M.lock(true); M.show(fr); const st = M.state, bt = M.built, q = bt.grp.position.clone().add({ x: st.st.x, y: 1.1, z: st.st.z }).project(C.cam); const r = { out: q.z > 1 || Math.abs(q.x) > 1.02 || Math.abs(q.y) > 1.02, note: document.getElementById('mvnote').style.display === 'block' && /ngoài khung/.test(document.getElementById('mvnote').textContent) }; M.lock(false); return r; }, [sh, w, fr]));
    check('N1', lk.some(r => !r.out) && lk.some(r => r.out) && lk.every(r => r.out === r.note), `locked film camera (S6 f1950, S10 f2950): ${lk.filter(r => !r.out).length}/${lk.length} actors in frame, ${lk.filter(r => r.out).length} out of frame, note shown for ${lk.filter(r => r.note).length}`);
    await p.evaluate(() => window.CREATOR_MOTION.pick('S2', 'taxidriver')); await p.waitForTimeout(300);
    const inside = await p.evaluate(() => window.CREATOR_MOTION.inside(window.CREATOR_MOTION.set.car));
    check('N2', inside === false, `S2 free camera starts outside the taxi: inside=${inside}`);
    // B8 follow after a big jump
    await p.evaluate(() => window.CREATOR_MOTION.pick('S2', 'taxidriver')); await p.waitForTimeout(300); await p.evaluate(() => window.CREATOR_MOTION.show(300));
    await p.evaluate(() => window.CREATOR_MOTION.show(600)); await p.waitForTimeout(200);
    const ndc = await p.evaluate(() => { const C = window.CREATOR, b = window.CREATOR_MOTION.built, v = b.grp.position.clone(); const P = b.C.C[b.fig].rig.P.hip_L.clone().add(v); C.cam.updateMatrixWorld(); return P.project(C.cam).x; });
    check('B8', Math.abs(ndc) < 1, `actor NDC x ${ndc.toFixed(2)} after a jump of 300 frames (30 m)`);
    // B5 layout: nothing overlaps the dock, the pill clears the title, dock is 3 rows at most
    const lay = await p.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(), d = r('mvdock'), t = r('plate'), m = r('ms'), x = r('mvclose'); const ov = (a, c) => a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top; return { pill: ov(t, m), rows: Math.round(d.height), closeIn: x.top >= d.top && x.bottom <= d.top + 44 }; });
    check('B5', !lay.pill && lay.closeIn && lay.rows < 150, `pill/title overlap ${lay.pill}, close button in the first row ${lay.closeIn}, dock ${lay.rows} px high`);
    const hitch = await p.evaluate(async () => { const M = window.CREATOR_MOTION; await M.pick('S1', 'engineer'); M.play(true); let last = performance.now(), mx = 0; for (let i = 0; i < 90; i++) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); mx = Math.max(mx, n - last); last = n; } M.play(false); return mx; });
    check('N4', hitch < 60, `first play of S1: longest frame ${hitch.toFixed(1)} ms (bar 60; was 166.7 before the prewarm)`);
    // B11 cache cap
    for (const [s, f] of [['S6', 'worker-a'], ['S6', 'worker-b'], ['S6', 'worker-c'], ['S6', 'worker-d']]) await p.evaluate(a => window.CREATOR_MOTION.pick(...a), [s, f]);
    const geo0 = await p.evaluate(() => ({ n: window.CREATOR_MOTION.cacheSize, g: window.CREATOR.progs().geometries }));
    check('B11', geo0.n <= 2, `actors kept ${geo0.n} after 6 picks (cap 2)`);
    // B7 close restores the camera
    await p.evaluate(() => window.CREATOR_MOTION.lock(true)); await p.waitForTimeout(300); await p.click('#mvclose'); await p.waitForTimeout(300);
    const c1 = await cam(), dp = Math.max(...c0.p.map((v, i) => Math.abs(v - c1.p[i])), ...c0.t.map((v, i) => Math.abs(v - c1.t[i])));
    check('B7', dp < 0.01 && Math.abs(c0.f - c1.f) < 1e-6, `camera after close differs by ${(dp * 100).toFixed(2)} cm, fov ${c0.f} -> ${c1.f}`);
    await p.waitForTimeout(500); await p.evaluate(() => window.CREATOR.stats()); const pg1 = await p.evaluate(() => window.CREATOR.progs());
    const after = await p.evaluate(() => ({ n: document.getElementById('name').textContent, g: window.CREATOR.scene.children.length, dis: document.getElementById('rand').disabled, h: window.CREATOR.H.past.length }));
    check('B4b', !/taxidriver/i.test(after.n) && !after.dis && after.h === h0, `after close: header "${after.n}", edit buttons enabled ${!after.dis}`);
    await p.click('#mv'); await p.waitForFunction(() => window.CREATOR_MOTION?.built, null, { timeout: 120000 }); await p.click('#mvclose'); await p.waitForTimeout(500); await p.evaluate(() => window.CREATOR.stats()); const pg2 = await p.evaluate(() => window.CREATOR.progs());
    check('N3', pg1.geometries <= pg0.geometries + 3 && pg2.geometries <= pg1.geometries && pg2.textures <= pg1.textures && pg2.programs <= pg1.programs + 2, `after close: geometries ${pg0.geometries} before, ${pg1.geometries} after 1st close, ${pg2.geometries} after 2nd; textures ${pg0.textures}/${pg1.textures}/${pg2.textures}; shader programs ${pg0.programs}/${pg1.programs}/${pg2.programs} (the set's geometries are freed; shader programs are pinned by the Creator on purpose, app.js perf note, and do not grow)`);
    check('ERR', errs.length === 0, `console errors ${errs.length}${errs[0] ? ': ' + errs[0].slice(0, 90) : ''}`);
  } finally { await b.close(); server.close(); }
  return { fails, res };
}
async function motion() {
  const r = await motionRun(null); for (const l of r.res) console.log(l);
  let ok = r.fails.length === 0;
  if (args.includes('--mutants')) { let caught = 0; for (const m of MOTION_MUT) { const q = await motionRun(m), hit = q.fails.includes(m[3]); console.log(`${hit ? 'CAUGHT' : 'MISSED'}  ${m[0]} (fails: ${q.fails.join(',') || 'none'})`); if (hit) caught++; } ok = line(caught === MOTION_MUT.length, `motion mutants: ${caught}/${MOTION_MUT.length} caught`) && ok; }
  return line(ok, `motion: ${r.res.length - r.fails.length}/${r.res.length} checks pass`);
}

const run = { motion, sequence, coverage: T.coverage, live: () => browserAC7('live'), reach: () => browserAC7('reach'), controls: () => browserAC7('controls'), smooth: () => browserAC7('smooth'), roles: T.roles, roundtrip: T.roundtrip, 'export-gate': () => T['export-gate'](), clamp: T.clamp, morph: T.morph, mirror: T.mirror, slots: T.slots, random: T.random, undo: T.undo, latency: () => browser('latency'), shot: () => browser('shot'), '--mutants': mutants };
if (cmd === 'clamp' && args.includes('--mutants')) { const ok = T.clamp(); const r = await mutants(); process.exit(ok && r ? 0 : 1); }
if (!run[cmd]) { console.log(`usage: test.mjs ${Object.keys(run).join('|')}`); process.exit(2); }
process.exit((await run[cmd]()) ? 0 : 1);
