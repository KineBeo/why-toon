// AC-6 seed tests (G1 G2 G3 G5 G6 G7, step 1). Run from the library root:
//   node <film>/why-toon/characters/creator/seed-test.mjs <cmd>
//   sets | parts [--sockets head_top,back,hand_R,hand_L] [--no-render] | coverage [--strict headwear,outerwear] | facets | silhouette --iou | silhouette --blind [--runs 3] | sheet | --mutants
// Role sets live in roles/<id>.json (one part per slot under `set`). `sets` and the silhouette rows write the role casts to
// casts/roles/<id>.json and their shots to shots/ac6/ (new files only, no approved cast is touched).
// Silhouettes use the 3/4 sheet view (view=q, the turnaround view where peaks, brims and held props read); --view front to compare.
// Images: <film design>/characters/ac6/ (silhouettes.png, silhouettes-blind.png, roles-colour.png), numbers: <film design>/characters/ac6/*.json.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { fileURLToPath } from 'url'; import { execFileSync, execFile } from 'child_process';
import { linkFilm } from './films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
import { filmRoot, topic } from '../tools/film.mjs';
import * as M from './model.js';
import { rolesCheck } from './roles-check.mjs';
import { COSTUME_KINDS } from '../engine/costume.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..'), FILM = filmRoot(); // the film root: same.mjs sets LEMO_FILM (the Creator moved under preprod/character-design, two levels no longer reach the film)
const DESIGN = topic().design_dir; // the film's design folder, from its topic.json
const LIB = (() => { let d = CHAR; while (!fs.existsSync(path.join(d, 'core/render/still.mjs'))) d = path.dirname(d); return d; })();
const PY = fs.existsSync(path.join(LIB, '.venv/bin/python')) ? path.join(LIB, '.venv/bin/python') : 'python3';
const OUT = path.join(FILM, DESIGN, 'characters/ac6'); fs.mkdirSync(OUT, { recursive: true });
const rj = f => JSON.parse(fs.readFileSync(path.join(CHAR, f), 'utf8'));
const STYLE = Object.fromEntries(['body', 'face', 'look', 'palette', 'clearance'].map(n => [n, rj(`style/${n}.json`)]));
const { index } = await import('./serve.mjs');
const { validate } = await import(path.join(CHAR, 'tools/lib/schema.mjs'));
const CAST_SCHEMA = rj('style/schemas/cast.schema.json'), PART_SCHEMA = rj('style/schemas/part.schema.json');
const T = rj('style/clearance.json');
const IOU_MAX = 0.85, CLASSIFY_MIN = 7;
const args = process.argv.slice(2), has = k => args.includes(k), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const line = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); return ok; };
const quiet = fn => { const log = console.log; console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const quietAsync = async fn => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };
const roles = (I = index()) => M.roleList(I.roles);
const silRoles = rs => rs.filter(r => r.silhouetteTest !== false);

// ---- G1 SET-FULL: every slot names a real part of that kind, era matches, cast schema + costume + clearance gate ----
function setsStatic(rs, parts) {
  const bad = [];
  for (const r of rs) {
    const c = M.roleCast(r);
    for (const k of COSTUME_KINDS) if (c[k]) { const p = parts[`${k}/${c[k].part}`]; if (!p) bad.push(`${r.id}: ${k}/${c[k].part} missing`); else if (p.facets && !p.facets.era.includes(r.era)) bad.push(`${r.id}: ${k}/${c[k].part} era ${p.facets.era} has no ${r.era}`); }
    for (const h of r.held || []) if (!fs.existsSync(path.join(CHAR, h.prop)) || !['R', 'L'].includes(h.hand)) bad.push(`${r.id}: held ${h.prop} in hand ${h.hand} is not a prop file on hand_R or hand_L`);
    for (const k of Object.keys(r.set)) if (!['archetype', 'body', 'proportions', ...COSTUME_KINDS].includes(k)) bad.push(`${r.id}: unknown slot ${k}`);
    bad.push(...M.findings(STYLE, parts, c, x => validate(CAST_SCHEMA, x)).map(f => `${r.id}: ${f}`));
  }
  return bad;
}
function materialize(rs) {
  fs.mkdirSync(path.join(CHAR, 'casts/roles'), { recursive: true }); fs.mkdirSync(path.join(CHAR, 'shots/ac6'), { recursive: true });
  const base = rj('shots/idle-engineer.json');
  for (const r of rs) {
    fs.writeFileSync(path.join(CHAR, `casts/roles/${r.id}.json`), JSON.stringify({ ...M.roleCast(r), id: `role-${r.id}` }, null, 1) + '\n');
    fs.writeFileSync(path.join(CHAR, `shots/ac6/role-${r.id}.json`), JSON.stringify({ ...base, cast: `casts/roles/${r.id}.json`, ...(r.held ? { held: r.held } : {}) }, null, 1) + '\n');
    // silhouette shot: the sun straight overhead so the floor shadow stays under the feet and out of the mask
    fs.writeFileSync(path.join(CHAR, `shots/ac6/sil-${r.id}.json`), JSON.stringify({ ...base, cast: `casts/roles/${r.id}.json`, ...(r.held ? { held: r.held } : {}), stage: { ...base.stage, sunDirection: [0.02, 1, 0.02] } }, null, 1) + '\n');
  }
}
async function sets() {
  const I = index(), rs = roles(I), bad = setsStatic(rs, I.parts);
  for (const b of bad.slice(0, 8)) console.log(`  ${b}`);
  let ok = line(!bad.length, `G1 sets static: ${rs.length} role sets, every slot a real part of its kind, era ${[...new Set(rs.map(r => r.era))]}, cast schema + costume: ${bad.length} findings`);
  materialize(rs);
  if (has('--no-render')) return ok;
  const out = execFileSync(process.execPath, [path.join(CHAR, 'tools/clearance-gate.mjs'), ...rs.map(r => `roles/${r.id}`)], { cwd: LIB, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  const rows = out.split('\n').filter(l => /^(PASS|FAIL)/.test(l) && /roles\//.test(l)), fails = rows.filter(l => l.startsWith('FAIL'));
  for (const f of fails) console.log(`  ${f}`);
  return line(rows.length >= rs.length && !fails.length, `G1 sets clearance gate (brows visible under every hat, tools/clearance-gate.mjs): ${rows.length - fails.length}/${rows.length} role rows pass`) && ok;
}

// ---- G2 COVERAGE ----
function matrix(rs) {
  const kinds = COSTUME_KINDS.filter(k => rs.some(r => r.set[k]));
  const w = Math.max(...rs.map(r => r.id.length)) + 1, cw = 24;
  console.log(`${'role'.padEnd(w)}${kinds.map(k => k.slice(0, cw - 1).padEnd(cw)).join('')}`);
  for (const r of rs) console.log(`${r.id.padEnd(w)}${kinds.map(k => (r.set[k]?.part || '·').slice(0, cw - 1).padEnd(cw)).join('')}`);
  return kinds;
}
function coverage(rs = roles(), strict = (opt('--strict', '') || '').split(',').filter(Boolean), print = true) {
  if (print) matrix(rs);
  const empty = strict.flatMap(k => rs.filter(r => !r.set[k]?.part).map(r => `${r.id}.${k}`));
  if (empty.length) console.log(`  empty: ${empty.join(', ')}`);
  return line(!empty.length, `G2 coverage: ${rs.length} roles x ${strict.length} strict slots (${strict.join(', ') || 'none'}): ${empty.length} empty of ${rs.length * strict.length}`);
}

// ---- G3 FACETS ----
function facets(parts = index().parts) {
  const bad = [], palette = STYLE.palette.colors;
  for (const [key, p] of Object.entries(parts)) {
    bad.push(...validate(PART_SCHEMA, p).map(e => `${key}: schema ${e.at}: ${e.msg}`));
    if (!p.facets?.era?.length || !p.facets?.setting?.length) { bad.push(`${key}: no era or setting facet`); continue; }
    for (const [setting, slots] of Object.entries(p.settingSlots || {})) {
      if (!p.facets.setting.includes(setting)) bad.push(`${key}: variant ${setting} is not one of its settings`);
      for (const [slot, colour] of Object.entries(slots)) {
        if (!(slot in (p.slots || {}))) bad.push(`${key}: variant ${setting} changes ${slot}, which is not a colour slot (a shape change)`);
        else if (typeof colour !== 'string' || !(colour.replace(/^=/, '') in palette || colour.startsWith('='))) bad.push(`${key}: variant ${setting} uses ${colour}, not a palette colour`);
      }
    }
  }
  for (const b of bad.slice(0, 8)) console.log(`  ${b}`);
  const n = Object.keys(parts).length, nv = Object.values(parts).reduce((s, p) => s + Object.keys(p.settingSlots || {}).length, 0);
  return line(!bad.length, `G3 facets: ${n - new Set(bad.map(b => b.split(':')[0])).size}/${n} parts carry era + setting and pass the part schema; ${nv} setting variants, all palette swaps in slots only`);
}

// ---- G5 G6 silhouettes ----
const still = (shot, out, extra = '') => execFileSync(process.execPath, [path.join(LIB, 'core/render/still.mjs'), path.relative(LIB, CHAR), '1', '--size', '480x854', '--out', out, '--prefix', 'c_', '--q', `mode=sheet&view=${opt('--view', 'q')}&shot=${shot}&at=1${extra}`], { cwd: LIB, stdio: 'pipe' });
function renderSil(rs, dir) {
  const cells = [];
  for (const r of rs) {
    const a = path.join(dir, `${r.id}-with`), b = path.join(dir, `${r.id}-without`);
    still(`ac6/sil-${r.id}`, a); still(`ac6/sil-${r.id}`, b, '&hero=0');
    cells.push({ id: r.id, with: path.join(a, 'c_1.jpg'), without: path.join(b, 'c_1.jpg') });
  }
  return cells;
}
function masks(cells, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ac6-')), spec = path.join(dir, 'spec.json'), out = path.join(dir, 'out.json');
  fs.writeFileSync(spec, JSON.stringify({ cells, ...extra }));
  execFileSync(PY, [path.join(HERE, 'seed-sil.py'), 'masks', spec, out], { stdio: 'inherit' });
  return JSON.parse(fs.readFileSync(out, 'utf8'));
}
function iouRow(res) {
  const pairs = [...res.pairs].sort((a, b) => b[2] - a[2]), worst = pairs[0];
  return { ok: worst[2] <= IOU_MAX, pairs, msg: `G5 silhouette IoU: ${pairs.length} pairs at 480 px, highest ${worst[0]}/${worst[1]} = ${worst[2].toFixed(3)} (bar <= ${IOU_MAX}), ${pairs.filter(p => p[2] > IOU_MAX).length} over` };
}
function cellsFor(rs) {
  const dir = path.join(os.tmpdir(), 'ac6-sil'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  materialize(rs); return renderSil(rs, dir);
}
async function silIou() {
  const rs = silRoles(roles()), cells = cellsFor(rs);
  const res = masks(cells, { sheet: path.join(OUT, 'silhouettes.png') }), row = iouRow(res);
  fs.writeFileSync(path.join(OUT, 'iou.json'), JSON.stringify({ bar: IOU_MAX, view: opt('--view', 'q'), pairs: row.pairs, area: res.area }, null, 1));
  console.log(row.pairs.map(p => `  ${p[0]}/${p[1]} ${p[2].toFixed(3)}`).join('\n'));
  return line(row.ok, `${row.msg}; sheet ${path.relative(LIB, path.join(OUT, 'silhouettes.png'))}`);
}
const shuffle = (a, seed) => { const R = M.rng(seed), o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
const score = (order, answer) => order.filter((id, k) => (answer[String(k + 1)] || '').toLowerCase().trim() === id).length;
function ask(img, names) {
  const prompt = `Read the image file ${img}. It shows ${names.length} solid black human silhouettes on white, numbered 1 to ${names.length} under each shape. Each silhouette is exactly one of these roles, each role used once: ${names.join(', ')}. Judge only the black outline (headwear, coat shape, width, length). Reply with JSON only, no prose: {"1":"<role>",...,"${names.length}":"<role>"}.`;
  return new Promise(res => execFile('claude', ['-p', prompt, '--model', opt('--model', 'sonnet'), '--allowedTools', 'Read', '--add-dir', path.dirname(img), '--output-format', 'text'], { cwd: os.tmpdir(), timeout: 240000, maxBuffer: 1 << 20 }, (e, out) => {
    const m = String(out || '').match(/\{[\s\S]*\}/); let ans = {}; try { ans = m ? JSON.parse(m[0]) : {}; } catch { ans = {}; } res({ ans, raw: String(out || e?.message || '').slice(0, 400) }); }));
}
async function silBlind() {
  const rs = silRoles(roles()), ids = rs.map(r => r.id), runs = +opt('--runs', 3), cells = cellsFor(rs);
  const results = await Promise.all(Array.from({ length: runs }, async (_, k) => {
    const order = shuffle(ids, 101 + k), img = path.join(OUT, `silhouettes-blind-${k + 1}.png`); masks(cells, { blind: img, order });
    const { ans, raw } = await ask(img, shuffle(ids, 900 + k)); return { run: k + 1, order, answer: ans, right: score(order, ans), raw };
  }));
  fs.writeFileSync(path.join(OUT, 'blind.json'), JSON.stringify({ bar: CLASSIFY_MIN, model: opt('--model', 'sonnet'), results }, null, 1));
  for (const r of results) console.log(`  run ${r.run}: ${r.right}/${ids.length} right; wrong: ${r.order.map((id, k) => [id, r.answer[String(k + 1)]]).filter(([id, a]) => id !== a).map(([id, a]) => `${id}->${a}`).join(', ') || 'none'}`);
  const worst = Math.min(...results.map(r => r.right));
  return line(worst >= CLASSIFY_MIN, `G6 silhouette blind: ${runs} runs of a model that sees only the shuffled black shapes and the ${ids.length} names: ${results.map(r => r.right).join(', ')} of ${ids.length} right (bar: every run >= ${CLASSIFY_MIN})`);
}
async function sheetColour() {
  const rs = roles(), dir = path.join(os.tmpdir(), 'ac6-colour'); fs.rmSync(dir, { recursive: true, force: true }); materialize(rs);
  const cells = rs.map(r => { const o = path.join(dir, r.id); still(`ac6/role-${r.id}`, o); return { file: path.join(o, 'c_1.jpg'), label: `${r.order}. ${r.name}` }; });
  fs.writeFileSync(path.join(dir, 'cells.json'), JSON.stringify({ cols: rs.length, title: `AC-6 seed: ${rs.length} role sets, era modern`, cellWidth: 240, cells }));
  execFileSync(PY, [path.join(CHAR, 'tools/contact_sheet.py'), path.join(dir, 'cells.json'), path.join(OUT, 'roles-colour.png')], { stdio: 'inherit' });
  return line(true, `G16 sheet: ${path.relative(LIB, path.join(OUT, 'roles-colour.png'))} (${rs.length} roles in colour)`);
}

// ---- G8 NEW-PARTS: jewelry, bags and masks as data on existing builders and existing rig sockets only ----
export const NEW_PARTS = ['accessory/necklace-chain', 'accessory/medal', 'hands/gold-ring', 'accessory/backpack', 'accessory/satchel', 'facialhair/surgical-mask', 'facialhair/bandana-mask'];
const RIG_SOCKETS = (() => { const m = fs.readFileSync(path.join(CHAR, 'engine/rig.js'), 'utf8').match(/const S = \{([^}]*)\}/); return m[1].split(',').map(x => x.trim()).filter(Boolean); })();
const BUILDERS = (() => { const t = ['build.js', 'wardrobe.js'].map(f => fs.readFileSync(path.join(CHAR, 'engine', f), 'utf8')).join('\n'); return new Set([...t.matchAll(/^\s{2}([a-zA-Z]+): \(/gm)].map(m => m[1]).concat(['hands'])); })();
const wearing = (base, key) => { const [kind, id] = key.split('/'); return { ...base, id: `part-${id}`, [kind]: { part: id } }; };
function partsStatic(parts, sockets, keys = NEW_PARTS) {
  const bad = [], base = { ...M.roleCast(roles().find(r => r.id === 'casual')) };
  for (const s of sockets) if (!RIG_SOCKETS.includes(s)) bad.push(`--sockets names ${s}, which engine/rig.js does not have (${RIG_SOCKETS})`);
  for (const key of keys) {
    const p = parts[key]; if (!p) { bad.push(`${key}: missing`); continue; }
    if (!sockets.includes(p.socket)) bad.push(`${key}: socket ${p.socket} is not one of ${sockets} (a new socket)`);
    if (!BUILDERS.has(p.builder)) bad.push(`${key}: builder ${p.builder} is not an existing builder`);
    bad.push(...validate(PART_SCHEMA, p).map(e => `${key}: schema ${e.at}: ${e.msg}`));
    if (!p.facets?.era?.length || !p.facets?.setting?.length) bad.push(`${key}: no era or setting facet`);
    if (!p.slots?.color) bad.push(`${key}: no slots.color`);
    for (const [n, z] of Object.entries(p.sizes || {})) if (!(z.range?.[0] <= z.value && z.value <= z.range?.[1])) bad.push(`${key}: size ${n} ${z.value} outside its range ${z.range}`);
    if (!Object.keys(p.sizes || {}).length) bad.push(`${key}: no sizes`);
    bad.push(...M.findings(STYLE, parts, wearing(base, key), x => validate(CAST_SCHEMA, x)).map(f => `${key} on casual: ${f}`));
  }
  return bad;
}
async function partsRow() {
  const I = index(), sockets = opt('--sockets', RIG_SOCKETS.join(',')).split(','), bad = partsStatic(I.parts, sockets);
  for (const b of bad.slice(0, 8)) console.log(`  ${b}`);
  let ok = line(!bad.length, `G8 new parts static: ${NEW_PARTS.length} parts (${NEW_PARTS.join(', ')}) on existing builders, sockets in {${sockets}} of rig.js, schema + facets + slots.color + sizes in range + worn by casual: ${bad.length} findings`);
  if (has('--no-render')) return ok;
  const base = M.roleCast(roles(I).find(r => r.id === 'casual')), sb = rj('shots/idle-engineer.json');
  fs.mkdirSync(path.join(CHAR, 'casts/ac6-parts'), { recursive: true }); fs.mkdirSync(path.join(CHAR, 'shots/ac6'), { recursive: true });
  for (const key of NEW_PARTS) { const id = key.split('/')[1];
    fs.writeFileSync(path.join(CHAR, `casts/ac6-parts/${id}.json`), JSON.stringify(wearing(base, key), null, 1) + '\n');
    fs.writeFileSync(path.join(CHAR, `shots/ac6/part-${id}.json`), JSON.stringify({ ...sb, cast: `casts/ac6-parts/${id}.json` }, null, 1) + '\n'); }
  const out = execFileSync(process.execPath, [path.join(CHAR, 'tools/clearance-gate.mjs'), ...NEW_PARTS.map(k => `ac6-parts/${k.split('/')[1]}`)], { cwd: LIB, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  const rows = out.split('\n').filter(l => /^(PASS|FAIL)/.test(l) && /ac6-parts\//.test(l)), fails = rows.filter(l => l.startsWith('FAIL'));
  for (const f of fails) console.log(`  ${f}`);
  ok = line(rows.length >= NEW_PARTS.length && !fails.length, `G8 new parts clearance gate (brows visible, tools/clearance-gate.mjs): ${rows.length - fails.length}/${rows.length} rows pass`) && ok;
  const dir = path.join(os.tmpdir(), 'ac6-parts'); fs.rmSync(dir, { recursive: true, force: true });
  const cells = NEW_PARTS.map(key => { const id = key.split('/')[1], o = path.join(dir, id); still(`ac6/part-${id}`, o); return { file: path.join(o, 'c_1.jpg'), label: key }; });
  fs.writeFileSync(path.join(dir, 'cells.json'), JSON.stringify({ cols: cells.length, title: `AC-6 G8: casual wearing each new part, 3/4 view`, cellWidth: 480, cells }));
  execFileSync(PY, [path.join(CHAR, 'tools/contact_sheet.py'), path.join(dir, 'cells.json'), path.join(OUT, 'new-parts.png')], { stdio: 'inherit' });
  return line(ok, `G8 NEW-PARTS: ${NEW_PARTS.length} parts, sheet ${path.relative(LIB, path.join(OUT, 'new-parts.png'))}`);
}

// ---- G15 planted faults: one per row of this step ----
async function mutants() {
  const I = index(), rs = roles(I), parts = I.parts, list = [
    ['G1 a role names a part that does not exist', () => setsStatic([{ ...rs[0], set: { ...rs[0].set, headwear: { part: 'no-such-hat' } } }], parts).length === 0],
    ['G1 a role puts a modern set on a 1960s-only part', () => setsStatic([{ ...rs[0], set: { ...rs[0].set, outerwear: { part: 'suit-jacket-detail' } } }], parts).length === 0],
    ['G2 a role with no headwear', () => quiet(() => coverage(rs.map((r, i) => i ? r : { ...r, set: { ...r.set, headwear: undefined } }), ['headwear', 'outerwear'], false))],
    ['G3 a part with no facets', () => quiet(() => facets({ ...parts, 'headwear/x': { ...parts['headwear/hardhat'], facets: undefined } }))],
    ['G3 a setting variant that changes a size (new shape)', () => quiet(() => facets({ ...parts, 'headwear/x': { ...parts['headwear/hardhat'], settingSlots: { city: { crownRadius: 'brass' } } } }))],
    ['G8 a new part that names a socket rig.js does not have (chest)', () => partsStatic({ ...parts, 'accessory/medal': { ...parts['accessory/medal'], socket: 'chest' } }, RIG_SOCKETS, ['accessory/medal']).length === 0],
    ['G7 a creator that keeps a hard-coded role list', () => rolesCheck({ CHAR, indexFn: () => ({ ...I, roles: Object.fromEntries(Object.entries(I.roles).slice(0, 3)) }), appText: '', findingsOf: () => [] }).every(([p]) => p)],
  ];
  if (!has('--no-render')) {
    const srs = silRoles(rs), cells = cellsFor(srs);
    list.push(['G5 two roles with the same shape (soldier takes the farmer outline)', () => iouRow(masks(cells, { clone: [[srs[1].id, srs[0].id]] })).ok]);
    const blind = fs.existsSync(path.join(OUT, 'blind.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'blind.json'), 'utf8')).results[0] : null;
    if (blind) list.push(['G6 a classifier whose answers are rotated by one place', () => { const ids = blind.order, ans = Object.fromEntries(ids.map((_, k) => [String(k + 1), ids[(k + 1) % ids.length]])); return score(ids, ans) >= CLASSIFY_MIN; }]);
  }
  let caught = 0;
  for (const [name, passes] of list) { const p = await passes(); if (!p) caught++; console.log(`  ${p ? 'MISSED' : 'caught'}  ${name}`); }
  return line(caught === list.length, `G15 mutants: ${caught}/${list.length} planted faults caught`);
}

const cmd = args[0];
const run = {
  sets, parts: partsRow, coverage: () => coverage(), facets: () => facets(), sheet: sheetColour,
  silhouette: () => has('--blind') ? silBlind() : silIou(),
  '--mutants': mutants,
  roles: () => { let ok = true; for (const [p, m] of rolesCheck({ CHAR, indexFn: index, appText: fs.readFileSync(path.join(HERE, 'app.js'), 'utf8'), findingsOf: c => M.findings(STYLE, index().parts, c, x => validate(CAST_SCHEMA, x)) })) ok = line(p, `G7 creator-data: ${m}`) && ok; return ok; },
};
if (!run[cmd]) { console.log(`usage: seed-test.mjs ${Object.keys(run).join('|')}`); process.exit(2); }
process.exit((await run[cmd]()) ? 0 : 1);
