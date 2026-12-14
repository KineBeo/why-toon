// tools/boards-bgprops.mjs — renders the background-props board: the kit sheet and the street (neckar-bridge + the kit + the hero taxi) with one flat mask per kind.
import path from 'path';
export async function buildBgprops({ open, out, meta }) {
  { const { browser, page } = await open('boards', 1800, 900, 'board=kit&preset=noon');
    await page.screenshot({ path: path.join(out, 'kit_sheet.png'), type: 'png' }); meta.kitSheet = await page.evaluate(() => window.cost()); await browser.close(); }
  const { browser, page } = await open('.', 720, 1280, 'place=neckar-bridge&preset=noon&overlay=street');
  await page.evaluate(() => window.render(0)); await page.screenshot({ path: path.join(out, 'street_beauty.png'), type: 'png' });
  meta.cost = await page.evaluate(() => window.WORLD.cost());
  meta.kinds = ['lamp', 'bin', 'sign', 'bollard', 'bench', 'column', 'kerb'];
  meta.instances = meta.cost.instances;
  for (const k of [...meta.kinds, 'hero']) { await page.evaluate(k => window.WORLD.mask(k === 'hero' ? 'hero' : 'kind:bg:' + k, 0), k); await page.screenshot({ path: path.join(out, `mk_${k}.png`), type: 'png' }); }
  await browser.close();
  { const b2 = await open('.', 720, 1280, 'place=neckar-bridge&preset=noon&overlay=street&naive=1');   // the same street with one mesh (+ hull) per prop instead of one InstancedMesh per kind
    meta.naive = await b2.page.evaluate(() => window.WORLD.cost()); await b2.browser.close(); }
}
