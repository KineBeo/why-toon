#!/usr/bin/env node
// Wear and dirt masks of one material. Serves two gates:
//   G99  wear mask (maps.wear.file) covers at most look.s05.k04_edge_wear.n1 percent of the surface (texels over 127). The 5 percent floor of the gate text has no params key (open gap), so only the ceiling is checked.
//   G101 dirt darkens albedo by look.s05.k05_dirt_and_grime_masks.n1 to .n2 percent: strength of the layer type grime-mask in the material json (strength x 100), and the grime map (maps.grime.file) must exist when the layer names it.
// A material with no wear mask (G99) or no grime layer (G101) is skipped with exit 0 and "SKIP".
import fs from 'node:fs';
import { setup, pn, fail, done, wrongGate, readJsonOpt, readImage, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/mask-coverage.mjs <film-root> G99|G101 material:<id> <vNNN>   |   --film <root> --material <id> --version <vNNN> --gate <G>
Exit 0 + "PASS <G> ..." / "SKIP <G> ..." or exit 1 + "FAIL <G> <reason>".`;
const S = setup('G99', USAGE);
wrongGate(S.G, 'mask-coverage', ['G99', 'G101']);
if (S.kind !== 'material') fail(S.G, `scope must be material:<id>, got ${S.kind}`);
const { G, params } = S, id = S.val;
const m = readJsonOpt(S.c.at('material_file', { material: id, version: S.version })) ?? fail(G, `no material file for ${id}`);
const skip = (why) => { console.log(`SKIP ${G} ${id} ${why}`); process.exit(0); };
if (G === 'G99') {
  const max = pn(params, 'look.s05.k04_edge_wear.n1', G);
  if (!m.maps?.wear?.file) skip('has no wear mask');
  const p = S.c.at('resource_map', { version: S.version, material: id, mapkind: 'wear' });
  if (!fs.existsSync(p)) fail(G, `${id} wear map ${m.maps.wear.file} does not exist`);
  const img = readImage(p, S.c, G); let n = 0;
  for (let i = 0; i < img.w * img.h; i++) if (img.rgba[i * 4] > 127) n++;
  const cov = (100 * n) / (img.w * img.h);
  done(G, 'mask-coverage', [`${id} wear coverage ${f3(cov)} % (ceiling ${max} %)`], cov > max ? [`${id} wear mask covers ${f3(cov)} % of the surface, over ${max} % (look.s05.k04_edge_wear.n1)`] : []);
} else {
  const lo = pn(params, 'look.s05.k05_dirt_and_grime_masks.n1', G), hi = pn(params, 'look.s05.k05_dirt_and_grime_masks.n2', G);
  const layer = (m.layers ?? []).find((l) => l.type === 'grime-mask');
  if (!layer && !m.maps?.grime) skip('has no grime layer or grime mask');
  if (!layer || typeof layer.strength !== 'number') fail(G, `${id} has a grime mask but no grime-mask layer with a strength`);
  const dark = layer.strength * 100, bad = [];
  if (dark < lo || dark > hi) bad.push(`${id} dirt darkens albedo by ${f3(dark)} %, outside ${lo} to ${hi} % (look.s05.k05_dirt_and_grime_masks)`);
  if (m.maps?.grime?.file && !fs.existsSync(S.c.at('resource_map', { version: S.version, material: id, mapkind: 'grime' }))) bad.push(`${id} grime map ${m.maps.grime.file} does not exist`);
  done(G, 'mask-coverage', [`${id} dirt darkening ${f3(dark)} % (${lo} to ${hi} %)`], bad);
}
