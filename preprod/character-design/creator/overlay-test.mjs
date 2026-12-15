// AC-6 G4 OVERLAY-SAME. Run from the library root:
//   node <film>/why-toon/characters/creator/overlay-test.mjs [--diff] [--view front]
// Each roles/overlays/<hero>.json is a base role + the slots the hero replaces. Resolving it (creator/model.js overlayCast) must give
// casts/<hero>.json as the same JSON with the same key order (byte-for-byte where the file was written by JSON.stringify(c, null, 1)). --diff also renders the hero's idle shot from the approved cast and from the resolved cast
// (written to casts/overlays/<hero>.json, shot shots/ac6/overlay-<hero>.json) and counts differing pixels: the bar is 0.
// Planted faults: a changed replaced slot, a dropped inherited slot and a wrong base role must each fail the byte check.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
import { linkFilm } from './films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
import * as M from './model.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), CHAR = path.resolve(HERE, '..');
const LIB = process.env.LEMO_LIB ? path.resolve(process.env.LEMO_LIB) : (() => { let d = CHAR; while (!fs.existsSync(path.join(d, 'core/render/still.mjs'))) { if (d === path.dirname(d)) throw new Error('no library root: set LEMO_LIB'); d = path.dirname(d); } return d; })();
const PY = fs.existsSync(path.join(LIB, '.venv/bin/python')) ? path.join(LIB, '.venv/bin/python') : 'python3';
const { index } = await import('./serve.mjs');
const args = process.argv.slice(2), has = k => args.includes(k), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const line = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); return ok; };
const text = c => JSON.stringify(c, null, 1) + '\n';
const I = index(), list = M.overlayList(I.overlays);
// same JSON: the approved file parsed and printed the same way, key order kept (the files' own whitespace, a final newline and 1.0 vs 1 are not data)
const { filmFromArgs, charPath } = await import('./films.mjs');
const approved = id => fs.readFileSync(charPath(`casts/${id}.json`, filmFromArgs()), 'utf8');   // approved casts live in the film (--film or LEMO_FILM)
const same = o => { try { return text(M.overlayCast(I.roles, o)) === text(JSON.parse(approved(o.id))); } catch { return false; } };
const bytes = o => text(M.overlayCast(I.roles, o)) === approved(o.id);

let ok = line(list.length >= 5, `G4 overlays listed from roles/overlays/*.json: ${list.map(o => `${o.id}<-${o.base}`).join(', ')}`);
for (const o of list) {
  const inherit = Object.keys(M.overlayCast(I.roles, o)).filter(k => !['id', 'name'].includes(k) && !(k in (o.replace || {})));
  ok = line(same(o), `G4 ${o.id}: role ${o.base} + ${Object.keys(o.replace || {}).length} replaced slots (inherits ${inherit.join(', ')}${o.unset?.length ? `; drops ${o.unset.join(', ')}` : ''}) == casts/${o.id}.json, same JSON with the same key order (${bytes(o) ? 'byte-for-byte too' : 'bytes differ only in the file\'s number spelling or final newline'})`) && ok;
}
const o0 = list.find(o => o.replace?.body && Object.keys(o.replace).length < 10) || list[0], k0 = Object.keys(o0.replace)[0];
const inh = Object.keys(I.roles[o0.base].set).find(k => !(k in o0.replace));
const mutants = [
  [`a replaced slot changed (${o0.id}.${k0})`, { ...o0, replace: { ...o0.replace, [k0]: { ...o0.replace[k0], zz: 1 } } }],
  [`an inherited slot dropped (${o0.id}.${inh})`, { ...o0, unset: [...(o0.unset || []), inh] }],
  [`the wrong base role (${o0.id} on ${list.find(o => o.base !== o0.base).base})`, { ...o0, base: list.find(o => o.base !== o0.base).base }],
];
const caught = mutants.filter(([, m]) => !same(m)).length;
ok = line(caught === mutants.length, `G4 mutants: ${caught}/${mutants.length} planted faults caught (${mutants.map(m => m[0]).join('; ')})`) && ok;

if (has('--diff')) {
  const view = opt('--view', 'front'), dir = path.join(os.tmpdir(), 'ac6-overlay'); fs.rmSync(dir, { recursive: true, force: true });
  const F = filmFromArgs(), OV = F ? path.join(F.casts, 'overlays') : path.join(CHAR, 'casts/overlays');   // the resolved overlays are the film's files (--film or LEMO_FILM), never the core's
  if (F && !fs.existsSync(path.join(CHAR, 'casts/overlays'))) throw new Error(`no casts/overlays link to ${OV}: create the folder in the film, then rerun`);
  fs.mkdirSync(OV, { recursive: true }); fs.mkdirSync(path.join(CHAR, 'shots/ac6'), { recursive: true });
  const still = (shot, out) => { execFileSync(process.execPath, [path.join(LIB, 'core/render/still.mjs'), path.relative(LIB, CHAR), '1', '--size', '480x854', '--out', out, '--prefix', 'o_', '--q', `mode=sheet&view=${view}&shot=${shot}&at=1`], { cwd: LIB, stdio: 'pipe' }); return path.join(out, 'o_1.jpg'); };
  const pairs = [];
  for (const o of list) {
    const shot = JSON.parse(fs.readFileSync(path.join(CHAR, `shots/idle-${o.id}.json`), 'utf8'));
    fs.writeFileSync(path.join(OV, `${o.id}.json`), text(M.overlayCast(I.roles, o)));
    fs.writeFileSync(path.join(CHAR, `shots/ac6/overlay-${o.id}.json`), JSON.stringify({ ...shot, cast: `casts/overlays/${o.id}.json` }, null, 1) + '\n');
    pairs.push([o.id, still(`idle-${o.id}`, path.join(dir, `${o.id}-approved`)), still(`ac6/overlay-${o.id}`, path.join(dir, `${o.id}-overlay`))]);
  }
  const res = JSON.parse(execFileSync(PY, ['-c', `import sys,json,numpy as n
from PIL import Image
out=[]
for h,a,b in json.loads(sys.argv[1]):
  A=n.asarray(Image.open(a).convert('RGB')).astype(int);B=n.asarray(Image.open(b).convert('RGB')).astype(int)
  out.append([h,int((n.abs(A-B).max(axis=2)>0).sum()),A.shape[1],A.shape[0]])
print(json.dumps(out))`, JSON.stringify(pairs)], { encoding: 'utf8' }));
  for (const [h, px, w, hh] of res) ok = line(px === 0, `G4 render ${h}: shots/idle-${h} (approved cast) vs shots/ac6/overlay-${h} (resolved overlay), view=${view} ${w}x${hh}: ${px} px differ`) && ok;
}
process.exit(ok ? 0 : 1);
