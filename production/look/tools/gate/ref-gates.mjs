#!/usr/bin/env node
// Step 01 file gates. G27 mood board count, G30 reference photos per material or hero prop, G31 pillars with a test, G32 golden numbers stored,
// G34 look target per material and light, G40 approval record. Each reads one file of style-frames/<version>/ through the tree keys and the bounds from params.json.
// refs.json:       { frames, tags, photos: {id: {subject, tags, source, licence, author, url, sha256}}, materials: {id: [photo ids]}, props: {id: [photo ids]} }
// looktarget.json: { pillars, materials: {id: {hex, hexFrom, roughness: {min, max}, photos: [ids]}}, lights: {...}, sunElevation }
// visual-bible.md: one "### P<n> <name>" heading per pillar, each followed by a line starting "Test:".
// golden.json:     written by tools/measure/golden.mjs.
import { begin, need, pass, fail, readJsonOpt, paramNum, param, numOf, sha256, fs, path } from './_gate.mjs';
import { loadParams } from '../_lib.mjs';

const b = begin('ref-gates.mjs', ['G27', 'G30', 'G31', 'G32', 'G34', 'G40'], 'G27 G31 G32 G40: scope film:all. G30 G34: scope material:<id> (G30 also accepts a hero prop id from refs.json props, or film:all for every one).');
const { c, gate, kind, val, version } = b;
const params = loadParams(c);
const K = { G27: 'look.s01.k01_mood_board', G30: 'look.s01.k03_reference_photography', G31: 'look.s01.k04_pillars_present', G32: 'look.s01.k05_golden_reference_measured' };
const n = (i) => paramNum(params, `${K[gate]}.n${i}`, gate);
const refs = () => need(c, 'style_refs', { version }, 'refs.json');
const readText = (gate, file, what) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : fail(gate, `missing ${what} ${file}`));
const HEX = /^#[0-9a-fA-F]{6}$/;
const idsOk = (list, photos, what) => { for (const id of list) if (!photos[id]) fail(gate, `${what} names photo id ${id} that refs.json photos does not hold`); };

if (gate === 'G27') {
  const r = refs(), lo = n(1), hi = n(2), count = Object.keys(r.photos ?? {}).length;
  if (count < lo || count > hi) fail(gate, `mood board holds ${count} images, needs ${lo} to ${hi} (look.s01.k01_mood_board)`);
  const board = c.at('style_moodboard_image', { version });
  if (!fs.existsSync(board)) fail(gate, `board image missing ${board}`);
  const src = readText(gate, c.at('style_moodboard_sources', { version }), 'sources.md');
  const tableRows = src.split('\n').filter((l) => /^\|/.test(l));
  const rows = tableRows.slice(1).filter((l) => !/^\|[\s:|-]+\|?$/.test(l)).length; // first row is the header; separator rows skipped
  if (rows !== count) fail(gate, `sources.md has ${rows} rows for ${count} images in refs.json`);
  for (const [id, p] of Object.entries(r.photos)) for (const f of ['licence', 'author', 'url']) if (!p[f]) fail(gate, `photo ${id} has no ${f}`);
  pass(gate, `${count} images on the board, ${rows} source rows, floor ${lo} ceiling ${hi}`);
} else if (gate === 'G30') {
  const r = refs(), lo = n(1), hi = n(2), photos = r.photos ?? {};
  const all = { ...(r.materials ?? {}), ...(r.props ?? {}) };
  let ids;
  if (kind === 'material') { if (!all[val]) fail(gate, `${val} has no photo list in refs.json materials or props`); ids = [val]; }
  else if (kind === 'film') ids = [...new Set([...c.tree.variables.material ?? [], ...Object.keys(all)])];
  else fail(gate, `scope must be material:<id> or film:all, got ${kind}`);
  for (const m of ids) {
    const l = all[m] ?? fail(gate, `${m} has no photo list in refs.json`);
    if (l.length < lo || l.length > hi) fail(gate, `${m} has ${l.length} reference photos, needs ${lo} to ${hi} (look.s01.k03_reference_photography)`);
    if (new Set(l).size !== l.length) fail(gate, `${m} lists a photo twice`);
    idsOk(l, photos, m);
  }
  pass(gate, `${ids.length} subject(s) with ${lo} to ${hi} photos each: ${ids.map((m) => `${m}=${all[m].length}`).join(' ')}`);
} else if (gate === 'G31') {
  const t = readText(gate, c.at('style_visual_bible', { version }), 'visual-bible.md'), lo = n(1), hi = n(2);
  const pillars = []; // a pillar runs from its "### P<n>" heading to the next heading of level 1 to 3
  for (const line of t.split('\n')) {
    const h = line.match(/^### P(\d+)\b/);
    if (h) pillars.push({ no: h[1], body: [] });
    else if (/^#{1,3}\s/.test(line)) pillars.push(null);
    else if (pillars.length && pillars[pillars.length - 1]) pillars[pillars.length - 1].body.push(line);
  }
  const named = pillars.filter(Boolean), parts = named.map((p) => p.body.join('\n'));
  if (parts.length < lo || parts.length > hi) fail(gate, `visual-bible.md has ${parts.length} pillars, needs ${lo} to ${hi} (look.s01.k04_pillars_present)`);
  parts.forEach((p, i) => { if (!/^Test:\s*\S.{9,}/m.test(p)) fail(gate, `pillar P${named[i].no} has no "Test:" line with a pass/fail test`); });
  const want = param(params, 'look.film.pillars', gate).text.match(/^\s*(\d+)/)?.[1];
  if (want && Number(want) !== parts.length) fail(gate, `look.film.pillars binds ${want} pillars, visual-bible.md has ${parts.length}`);
  pass(gate, `${parts.length} pillars, each with a Test line`);
} else if (gate === 'G32') {
  const g = need(c, 'style_golden', { version }, 'golden.json'), lo = n(1), src = Object.entries(g.sources ?? {});
  if (src.length < lo) fail(gate, `golden.json holds ${src.length} sources, needs ${lo} or more (look.s01.k05_golden_reference_measured)`);
  const ok = (s) => s && [s.min, s.median, s.max].every(Number.isFinite) && s.min <= s.median && s.median <= s.max;
  for (const [id, s] of src) for (const k of ['lumaStd', 'lapVar', 'meanSat', 'edgeDensity']) if (!ok(s[k])) fail(gate, `source ${id} has no min, median, max for ${k}`);
  for (const k of ['lumaStd', 'lapVar', 'meanSat', 'edgeDensity']) if (!ok(g.all?.[k])) fail(gate, `golden.json all.${k} has no min, median, max`);
  if (!g.method?.id || !g.method?.tool) fail(gate, 'golden.json carries no method id and tool name');
  if (!g.all?.hue12?.median || g.all.hue12.median.length !== 12) fail(gate, 'golden.json has no 12-bin hue histogram');
  const s = g.all.lumaStd;
  pass(gate, `${src.length} sources; lumaStd golden min ${s.min} median ${s.median} max ${s.max}; method ${g.method.id}`);
} else if (gate === 'G34') {
  const lt = need(c, 'style_looktarget', { version }, 'looktarget.json'), photos = refs().photos ?? {};
  const sun = lt.sunElevation, key = param(params, 'look.film.sun_elevation', gate);
  const nominal = numOf(key.value, gate, 'look.film.sun_elevation'), tol = Number((key.text.match(/\+-\s*(\d+(?:\.\d+)?)/) ?? key.text.match(/tolerance\s*\+?-?\s*(\d+(?:\.\d+)?)/) ?? [, 2])[1]);
  if (!Number.isFinite(sun)) fail(gate, 'looktarget.json has no sunElevation');
  if (Math.abs(sun - nominal) > tol) fail(gate, `sunElevation ${sun} is more than ${tol} deg from look.film.sun_elevation ${nominal}`);
  const list = kind === 'material' ? [val] : kind === 'film' ? (c.tree.variables.material ?? []) : fail(gate, `scope must be material:<id> or film:all, got ${kind}`);
  for (const m of list) {
    const e = lt.materials?.[m] ?? fail(gate, `looktarget.json has no entry for material ${m}`);
    if (!HEX.test(e.hex ?? '')) fail(gate, `${m} has no colour hex`);
    const r = e.roughness;
    if (!r || !Number.isFinite(r.min) || !Number.isFinite(r.max) || r.min < 0 || r.max > 1 || r.min > r.max) fail(gate, `${m} roughness needs min and max inside 0 to 1`);
    if (!Array.isArray(e.photos) || !e.photos.length) fail(gate, `${m} cites no photo id (look.ref.trace)`);
    idsOk(e.photos, photos, m);
  }
  pass(gate, `${list.length} material target(s) with hex, roughness and photo ids; sunElevation ${sun}`);
} else if (gate === 'G40') {
  const st = readJsonOpt(c.at('status'))?.versions?.[version];
  if (!st) fail(gate, `NOT APPROVED: status.json has no entry for ${version}`);
  if (st.status !== 'approved') fail(gate, `NOT APPROVED: status.json ${version} is ${st.status}`);
  if (!/^[0-9a-f]{64}$/.test(st.signoffHash ?? '') || !st.approvedBy) fail(gate, `${version} is approved without a signoffHash and approvedBy`);
  const pins = readJsonOpt(c.at('pins')), raw = pins?.signoffs_copy ?? pins?.signoffs, copyFile = raw && path.resolve(c.filmRoot, raw), j = copyFile && readJsonOpt(copyFile);
  const entries = Array.isArray(j) ? j : (j?.entries ?? null);
  if (!entries) fail(gate, `${version} signoffHash cannot be checked: pins.json has no readable sign-off copy`);
  const entry = entries.find((x) => x.version === version && sha256(JSON.stringify(x)) === st.signoffHash);
  if (!entry) fail(gate, `${version} signoffHash ${st.signoffHash.slice(0, 12)} matches no sign-off entry of this version in the sign-off copy`);
  const dir = path.dirname(c.at('review_step_sheet', { step: '10', version }));
  const sheets = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(`-${version}.png`)) : [];
  if (!sheets.some((f) => sha256(fs.readFileSync(path.join(dir, f))) === entry.sheet_sha256)) fail(gate, `${version} sign-off entry sheet_sha256 matches no sheet in review/sheets/`);
  pass(gate, `${version} approved by ${st.approvedBy}, signoff ${st.signoffHash.slice(0, 12)}`);
}
