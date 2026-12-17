#!/usr/bin/env node
// G63: the assets built or published by the Asset lane are a subset of the visible list frozen at step 02 EXIT. Tier 2, static. Read only.
// Built set: the folders of the Asset publish area that hold a vNNN folder with a model.glb (id = the folder name above vNNN). Visible set: the union of shots of the visible list file.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, context, fail, readJson, paramNum } from './_lib.mjs';
import { verdict } from './_t2.mjs';

const G = 'G63';
const USAGE = `usage: node built-list-diff.mjs [--film <root>] [--tree <rel>] --version v001 [--visible <rel>] [--assets <rel>]
--visible: the list written by visible-list (shots -> ids); default <lane>/<version>/visible-list.json. --assets: Asset publish area, default production/assets.
Exit 0 and "PASS G63 ..." on pass; exit 1 and "FAIL G63 <asset> built but not in the visible list" for each asset outside the list (a decision for Kai).`;
const a = parseArgs(process.argv.slice(2), { value: ['film', 'tree', 'version', 'visible', 'assets'] }, G, USAGE);
if (!a.version) fail(G, 'needs --version');
const c = context(a, G);
const allowed = paramNum(readJson(c.at('params'), G, 'params.json'), 'layout.t2.built_in_list', G);
const listFile = a.visible ? path.join(c.filmRoot, a.visible) : path.join(c.laneDir, a.version, 'visible-list.json');
if (!fs.existsSync(listFile)) fail(G, `visible list ${path.relative(c.filmRoot, listFile)} does not exist (frozen at step 02 EXIT)`);
const list = readJson(listFile, G, 'visible list');
if (!list.shots || typeof list.shots !== 'object') fail(G, 'visible list has no "shots" object');
const visible = new Set(Object.values(list.shots).flat());
const root = path.join(c.filmRoot, a.assets ?? 'production/assets');
if (!fs.existsSync(root)) fail(G, `Asset publish area ${path.relative(c.filmRoot, root)} does not exist`);
const built = new Set();
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name.startsWith('.')) continue;
    const f = path.join(d, e.name);
    if (/^v\d{3}$/.test(e.name) && fs.existsSync(path.join(f, 'model.glb'))) built.add(path.basename(d)); else walk(f);
  }
};
walk(root);
const bad = [...built].sort().filter((id) => !visible.has(id)).map((id) => `${id} built but not in the visible list`);
verdict(G, built.size, bad, allowed, `${a.version}, ${built.size} built assets, ${visible.size} visible ids`);
