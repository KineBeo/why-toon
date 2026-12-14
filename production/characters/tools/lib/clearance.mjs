import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { GATE_DIR, readJson } from './specs.mjs';

const LIB = (() => { let d = GATE_DIR; while (!fs.existsSync(path.join(d, 'core/render/page.mjs'))) { const up = path.dirname(d); if (up === d) throw new Error('no library root above the gate'); d = up; } return d; })();
const PY = fs.existsSync(path.join(LIB, '.venv/bin/python')) ? path.join(LIB, '.venv/bin/python') : 'python3';
const TMP = { casts: 'casts/_clearance', shots: 'shots/_clearance', faces: '_clearance/faces', part: 'parts/face/_brows.json' };
const FACE_AT = 0.5;

const write = (root, rel, obj) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(obj, null, 1)); };

function stage(root, id, cast, idleShot) {
  write(root, `${TMP.casts}/${id}.json`, cast);
  write(root, `${TMP.shots}/${id}.json`, { ...idleShot, cast: `${TMP.casts}/${id}.json`, renderQuery: `mode=face&shot=_clearance/${id}` });
}

export function mutantCast(root, cast, name, edits) {
  const out = { ...cast };
  for (const [kind, sizes] of Object.entries(edits)) {
    const id = out[kind].part, part = readJson(path.join(root, `parts/${kind}/${id}.json`));
    for (const [k, v] of Object.entries(sizes)) part.sizes[k] = { ...part.sizes[k], value: v, range: [Math.min(part.sizes[k].range[0], v), Math.max(part.sizes[k].range[1], v)] };
    write(root, `parts/${kind}/_m-${name}.json`, { ...part, id: `_m-${name}` });
    out[kind] = { ...out[kind], part: `_m-${name}` };
  }
  return out;
}

export function cleanup(root) {
  for (const kind of fs.readdirSync(path.join(root, 'parts'))) for (const f of fs.readdirSync(path.join(root, 'parts', kind))) if (f.startsWith('_m-')) fs.rmSync(path.join(root, 'parts', kind, f)); for (const d of [TMP.casts, TMP.shots, '_clearance', TMP.part]) fs.rmSync(path.join(root, d), { recursive: true, force: true }); }

async function shots(root, id, codes, hide, view, dir, tag, [w, h]) {
  const { openDemo } = await import(pathToFileURL(path.join(LIB, 'core/render/page.mjs')));
  const { browser, page } = await openDemo(path.relative(LIB, root), { w, h, q: `mode=face&code=${codes[0]}&shot=_clearance/${id}&at=${FACE_AT}` });
  const files = {};
  for (const code of codes) {
    await page.evaluate(([c, h, v]) => { window.CHAR.setCode(c); window.CHAR.view(v); window.CHAR.hide(h); window.render(0.5); }, [code, hide, view]);
    files[code] = path.join(dir, `${tag}-${code}.png`);
    await page.screenshot({ path: files[code], type: 'png' });
  }
  await browser.close();
  return files;
}

// share of each brow's ink that the costume leaves visible, for one cast file (an object); `bareOf` reuses the brow ink of another measured cast
export async function browVisibility(root, { id, cast, codes, C, idleShot }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearance-'));
  try {
    execFileSync(PY, [path.join(GATE_DIR, 'lib/clearance.py'), 'brows', path.join(root, TMP.faces)], { stdio: 'pipe' });
    write(root, TMP.part, { id: '_brows', kind: 'face', builder: 'rick', socket: 'head', slots: { skin: 'skin-pale' }, params: { decals: `${TMP.faces}/`, defaultFace: codes[0] } });
    stage(root, id, cast, idleShot); stage(root, `${id}-brows`, { ...cast, face: { ...cast.face, part: '_brows' } }, idleShot);
    const dressed = (await shots(root, id, [codes[0]], ['face'], 'all', dir, 'dressed', C.stillPx.value))[codes[0]];
    const bare = (await shots(root, id, [codes[0]], ['face', 'dress'], 'all', dir, 'bare', C.stillPx.value))[codes[0]];
    const brows = await shots(root, `${id}-brows`, codes, [], 'faceOnly', dir, 'brows', C.stillPx.value);
    return JSON.parse(execFileSync(PY, [path.join(GATE_DIR, 'lib/clearance.py'), 'measure', JSON.stringify({ dressed, bare, brows, diffLevels: C.inkDiffLevels.value, coverLumaRatio: C.coverLumaRatio.value, inkLevels: C.browInkLevels.value })], { encoding: 'utf8' }));
  } finally { if (process.env.CLEARANCE_KEEP) fs.cpSync(dir, process.env.CLEARANCE_KEEP, { recursive: true }); fs.rmSync(dir, { recursive: true, force: true }); cleanup(root); }
}

export function clearanceRow(castId, res, C) {
  const entries = Object.entries(res), worst = entries.reduce((a, b) => (b[1].visible < a[1].visible ? b : a)), min = C.minBrowVisible.value;
  return { layer: 'L6', check: `brow clearance: brows visible with the costume on [cast ${castId}]`, num: worst[1].visible, value: worst[1].visible.toFixed(3), bar: `>= ${min} of each brow's ink (${entries.length} expressions)`, pass: worst[1].visible >= min, detail: `least ${worst[0]} ${worst[1].visible.toFixed(3)}; ${entries.map(([c, r]) => `${c} ${r.visible.toFixed(2)}`).join(' ')}` };
}

export const idleShotOf = root => readJson(path.join(root, 'shots/idle-engineer.json'));

// the median cheek colour of every head in a shot still; `skin` swaps the skin colour of every cast in the shot (a mutant)
export async function skinOf(root, { shot, t, C, skin = null }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skin-')), file = path.join(dir, 'still.png');
  try {
    let id = shot;
    if (skin) {
      const spec = readJson(path.join(root, `shots/${shot}.json`)), swap = (slot, castFile) => { const c = readJson(path.join(root, castFile)), name = `${TMP.casts}/s-${path.basename(castFile)}`; write(root, name, { ...c, face: { ...c.face, slots: { ...c.face.slots, skin } } }); return name; };
      spec.cast = swap('cast', spec.cast); if (spec.actors) spec.actors = spec.actors.map(a => ({ ...a, cast: swap('cast', a.cast) }));
      id = `_clearance/s-${shot}`; write(root, `shots/${id}.json`, spec);
    }
    const { openDemo } = await import(pathToFileURL(path.join(LIB, 'core/render/page.mjs')));
    const { browser, page } = await openDemo(path.relative(LIB, root), { w: C.skinStillPx.value[0], h: C.skinStillPx.value[1], q: `shot=${id}` });
    await page.evaluate(t => window.render(t), t);
    await page.screenshot({ path: file, type: 'png' });
    const heads = await page.evaluate(() => window.CHAR.heads());
    await browser.close();
    if (process.env.CLEARANCE_KEEP) fs.copyFileSync(file, path.join(process.env.CLEARANCE_KEEP, `skin-${shot}${skin ? '-mutant' : ''}.png`));
    return JSON.parse(execFileSync(PY, [path.join(GATE_DIR, 'lib/clearance.py'), 'skin', JSON.stringify({ image: file, heads, ...C.skinSample.value })], { encoding: 'utf8' }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); cleanup(root); }
}

export function skinRow(label, heads, C) {
  const seen = heads.filter(h => h.L !== null), worstL = Math.max(...seen.map(h => h.L)), worstB = Math.min(...seen.map(h => h.b));
  const pass = seen.length > 0 && worstL <= C.skinLMax.value && worstB >= C.skinBMin.value;
  return { layer: 'L6', check: `skin colour: heads read as skin, not grey-white [${label}]`, num: worstL, value: `L* ${worstL.toFixed(1)}, b* ${worstB.toFixed(1)}`, bar: `L* <= ${C.skinLMax.value} and b* >= ${C.skinBMin.value}`, pass, detail: `${seen.length} of ${heads.length} heads sampled: ${heads.map(h => (h.L === null ? 'hidden' : `L* ${h.L.toFixed(1)} b* ${h.b.toFixed(1)}`)).join('; ')}` };
}
