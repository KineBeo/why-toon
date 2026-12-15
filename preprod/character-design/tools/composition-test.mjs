import fs from 'fs';
import { linkFilm } from '../creator/films.mjs'; linkFilm();   // the film's casts, takes, parts and overlays (--film <dir> or LEMO_FILM) as core paths for this run
import path from 'path';
import { GATE_DIR, readJson, loadShot } from './lib/specs.mjs';
import { runGate } from './gate.mjs';
import { compositionFindings } from '../engine/compose.js';

const STAGING = path.resolve(GATE_DIR, '..'), at = rel => path.join(STAGING, rel);
const write = (rel, o) => { fs.mkdirSync(path.dirname(at(rel)), { recursive: true }); fs.writeFileSync(at(rel), JSON.stringify(o, null, 1)); };
const made = [];
const make = (rel, o) => { write(rel, o); made.push(rel); return rel; };
const dutch = readJson(at('casts/dutch.json')), driveShot = readJson(at('shots/drive-drift.json')), idleShot = readJson(at('shots/idle-archetype-adult.json')), dbShot = readJson(at('shots/die-bitch.json'));
const withPart = (cast, kind, id) => ({ ...cast, [kind]: { part: id } });

const cases = [
  { rule: 'clip allowedArchetypes', name: 'baby + die-bitch', want: /clip "acting\/die-bitch.json" is not allowed for body type "baby"/,
    shot: () => ({ ...dbShot, prop: undefined, camera: undefined, cameraKey: undefined, cast: make('casts/tmp-c1.json', { ...dutch, id: 'tmp-c1', archetype: 'baby', body: {} }) }) },
  { rule: 'prop allowedArchetypes', name: 'baby + AK', want: /prop "props\/ak.json" is not allowed for body type "baby"/,
    shot: () => ({ ...idleShot, prop: 'props/ak.json', cast: make('casts/tmp-c2.json', { ...dutch, id: 'tmp-c2', archetype: 'baby', body: {} }) }) },
  { rule: 'prop minBodyHeight', name: 'adult 1.65 m + AK that needs 1.7 m', want: /needs a body at least 1.7 m tall/,
    shot: () => ({ ...idleShot, prop: make('props/tmp-tall.json', { ...readJson(at('props/ak.json')), minBodyHeight: 1.7 }), cast: make('casts/tmp-c3.json', { ...dutch, id: 'tmp-c3' }) }) },
  { rule: 'part allowedArchetypes', name: 'child + an adult-only part', want: /part "outerwear\/tmp-adult-only" is not allowed for body type "child"/,
    shot: () => {
      make('parts/outerwear/tmp-adult-only.json', { ...readJson(at('parts/outerwear/chest-rig.json')), id: 'tmp-adult-only', allowedArchetypes: ['adult'] });
      return { ...idleShot, cast: make('casts/tmp-c4.json', { ...withPart(dutch, 'outerwear', 'tmp-adult-only'), id: 'tmp-c4', archetype: 'child', body: {} }) };
    } },
  { rule: 'prop allowedArchetypes', name: 'baby + felling axe', want: /prop "props\/felling-axe.json" is not allowed for body type "baby"/,
    shot: () => ({ ...idleShot, prop: 'props/felling-axe.json', cast: make('casts/tmp-c6.json', { ...dutch, id: 'tmp-c6', archetype: 'baby', body: {} }) }) },
  { rule: 'prop allowedArchetypes', name: 'child + felling axe', want: /prop "props\/felling-axe.json" is not allowed for body type "child"/,
    shot: () => ({ ...idleShot, prop: 'props/felling-axe.json', cast: make('casts/tmp-c7.json', { ...dutch, id: 'tmp-c7', archetype: 'child', body: {} }) }) },
  { rule: 'prop seatedReach', name: 'baby in the Aventador', want: new RegExp(`seated in "${driveShot.prop.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}", this baby's (arm|leg) reaches`),
    shot: () => ({ ...driveShot, cast: make('casts/tmp-c5.json', { ...dutch, id: 'tmp-c5', archetype: 'baby', body: {} }) }) },
];
let failed = 0;
try {
  for (const [i, c] of cases.entries()) {
    const shotRel = make(`shots/tmp-comp-${i}.json`, Object.fromEntries(Object.entries(c.shot()).filter(([, v]) => v !== undefined)));
    const S = loadShot(STAGING, at(shotRel));
    const found = compositionFindings({ cast: S.cast, height: S.body.params.scales.height, acting: S.acting, actingName: S.shot.acting, prop: S.hasProp ? S.prop : null, propName: S.shot.prop, parts: S.parts, body: S.body.params });
    const res = await runGate({ root: STAGING, shotId: at(shotRel), layers: new Set(['L0']), keepGoing: true });
    const rejected = res.rows.some(r => !r.pass), hit = found.find(f => c.want.test(f));
    const ok = rejected && hit;
    if (!ok) failed++;
    console.log(`${ok ? 'OK  ' : 'BAD '} ${c.rule}: ${c.name}: gate ${rejected ? 'rejects' : 'ACCEPTS'}; reason: ${hit || 'none matching ' + c.want}`);
  }
} finally { for (const rel of made) fs.rmSync(at(rel), { force: true }); }
console.log(failed ? `FAIL: ${failed} rule(s) not enforced` : `PASS: the gate rejects one invalid combination per rule (${cases.length} rules)`);
process.exit(failed ? 1 : 0);
