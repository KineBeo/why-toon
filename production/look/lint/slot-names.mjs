#!/usr/bin/env node
// G13 G21 G92 G96 G97: slot names and slot map of one asset, read from the handoff glb through tools/look-load.mjs.
// A slot is one glTF material of the asset. --rule picks the gate:
//   slots (G13)          1 to 8 slots per mesh (look.s00.k03_slot_names.n1, n2), 0 empty or unnamed slots (n3)
//   names (G21)          every slot name is <asset>_<part>_<material>, 100 % match, 0 duplicates (look.s00.k11_names_match.n1, n2)
//   material-names (G92) every assigned material id is mat_<surface>_<variant>, 0 duplicate slot-to-material names (look.s04.k12_material_names.n1)
//   slot-map (G96)       every slot appears in assignment/<version>/<asset>.json: assigned slots = total slots, 100 % (look.s05.k01_slot_map.n1)
//   no-default (G97)     0 slots or assignments named default, grey or the stock "Material", "Material.001" (look.s05.k02_slot_map.n1)
// assignment file shape: { slots: { "<slot name>": "<material id>" | { material: "<id>" } } } or a list of { slot, material }.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, loadParams, paramNum, fail, toolCall, readJsonOpt } from '../tools/_lib.mjs';
import { loadAsset } from '../tools/look-load.mjs';
import { findGlb } from '../tools/gate/_gate.mjs'; // the one findGlb: newest passed version

const GATES = { slots: 'G13', names: 'G21', 'material-names': 'G92', 'slot-map': 'G96', 'no-default': 'G97' };
const USAGE = `usage: node lint/slot-names.mjs [--film <film-root>] --rule slots|names|material-names|slot-map|no-default (--glb <file.glb> | --asset <id>) [--version v001]
Gates: ${Object.entries(GATES).map(([k, v]) => `${k}=${v}`).join(', ')}. --version is needed for slot-map, no-default and material-names (reads assignment/<version>/<asset>.json).
Exit 0 and "PASS <gate> ..." on pass; exit 1 and "FAIL <gate> <reason>" on refusal.`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'rule', 'glb', 'asset', 'version'] }, 'G13', USAGE);
const G = GATES[a.rule];
if (!G) fail('G13', `--rule must be one of ${Object.keys(GATES).join(', ')}`);
if (!a.glb && !a.asset) fail(G, 'needs --glb or --asset');
const c = context(a, G);
const params = loadParams(c);
const glb = a.glb ?? findGlb(c.filmRoot, a.asset);
if (!glb || !fs.existsSync(glb)) fail(G, `no glb for ${a.asset ?? a.glb}`);
const assetId = a.asset ?? path.basename(path.dirname(path.dirname(glb)));
const asset = loadAsset(glb, undefined, G);
const mats = asset.json.materials ?? [];
const problems = [];
const slotNames = asset.meshes.map((m) => (m.material === null ? null : mats[m.material]?.name ?? ''));

const SEG = '[a-z0-9]+(?:-[a-z0-9]+)*';
const SLOT = new RegExp(`^${assetId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_${SEG}_${SEG}$`);
const MATID = new RegExp(`^mat_${SEG}_${SEG}$`);
const DEFAULT = /^(default|grey|gray|material(\.\d+)?|lambert\d*|none|unnamed|untitled|mat_default)$/i;

function assignment() {
  if (!a.version) fail(G, 'this rule needs --version');
  const f = c.at('assignment_asset', { version: a.version, asset: assetId });
  const j = readJsonOpt(f);
  if (!j) fail(G, `no assignment file ${f}`);
  const map = new Map();
  const s = j.slots ?? j.assignments ?? j;
  if (Array.isArray(s)) for (const e of s) map.set(e.slot, e.material);
  else for (const [k, v] of Object.entries(s)) map.set(k, typeof v === 'object' && v ? v.material : v);
  return map;
}

if (a.rule === 'slots') {
  const lo = paramNum(params, 'look.s00.k03_slot_names.n1', G), hi = paramNum(params, 'look.s00.k03_slot_names.n2', G), emptyMax = paramNum(params, 'look.s00.k03_slot_names.n3', G);
  const per = new Map();
  asset.meshes.forEach((m, i) => { const k = m.meshIndex; if (!per.has(k)) per.set(k, new Set()); per.get(k).add(slotNames[i]); });
  let empty = 0;
  for (const [k, set] of per) {
    const names = [...set];
    if (names.length < lo || names.length > hi) problems.push(`mesh ${asset.json.meshes[k].name ?? k} has ${names.length} slots, allowed ${lo} to ${hi}`);
    empty += names.filter((n) => !n).length;
  }
  if (empty > emptyMax) problems.push(`${empty} empty or unnamed slots, allowed ${emptyMax}`);
} else if (a.rule === 'names') {
  const dupMax = paramNum(params, 'look.s00.k11_names_match.n2', G);
  const names = [...new Set(slotNames)];
  const bad = names.filter((n) => !SLOT.test(n ?? ''));
  if (bad.length) problems.push(`${bad.length} of ${names.length} slot names do not match <asset>_<part>_<material>: ${bad.slice(0, 3).join(', ')}`);
  const dups = slotNames.length - new Set(slotNames.filter(Boolean)).size;
  // one material used by two primitives of one mesh is one slot; a duplicate is two distinct materials with one name
  const byName = new Map();
  for (const m of mats) byName.set(m.name, (byName.get(m.name) ?? 0) + 1);
  const dupNames = [...byName].filter(([, n]) => n > 1).length;
  if (dupNames > dupMax) problems.push(`${dupNames} slot names are used by two materials`);
  void dups;
} else if (a.rule === 'material-names') {
  const dupMax = paramNum(params, 'look.s04.k12_material_names.n1', G);
  const map = assignment();
  const ids = [...map.values()];
  const bad = ids.filter((v) => !MATID.test(v ?? ''));
  if (bad.length) problems.push(`${bad.length} of ${ids.length} assigned material ids do not match mat_<surface>_<variant>: ${bad.slice(0, 3).join(', ')}`);
  const slots = [...map.keys()];
  if (slots.length - new Set(slots).size > dupMax) problems.push('duplicate slot names in the assignment');
} else {
  const map = assignment();
  const slots = [...new Set(slotNames.filter((n) => n !== null))];
  if (a.rule === 'slot-map') {
    const need = paramNum(params, 'look.s05.k01_slot_map.n1', G);
    const assigned = slots.filter((s) => map.get(s));
    const pct = slots.length ? (100 * assigned.length) / slots.length : 0;
    if (pct < need) problems.push(`${assigned.length} of ${slots.length} slots assigned (${pct.toFixed(0)} %, needs ${need} %): missing ${slots.filter((s) => !map.get(s)).slice(0, 3).join(', ')}`);
  } else {
    const defMax = paramNum(params, 'look.s05.k02_slot_map.n1', G);
    const def = [...slots.filter((s) => !s || DEFAULT.test(s)), ...[...map.values()].filter((v) => !v || DEFAULT.test(v))];
    if (def.length > defMax) problems.push(`${def.length} default or unnamed slots or materials (allowed ${defMax}): ${def.slice(0, 3).join(', ') || '(empty)'}`);
  }
}
toolCall('slot-names', process.argv.slice(2));
if (problems.length) fail(G, `${assetId}: ${problems.slice(0, 3).join('; ')}`);
console.log(`PASS ${G} ${assetId} rule ${a.rule}: ${new Set(slotNames).size} slots inside the rule`);
