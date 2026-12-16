import { start, tid, must, catalog, resetAll, sleep, OUT } from '../../lib.mjs';
const H = await start('F5'); const { p } = H;
await H.goto();
const tc = async () => (await p.textContent(tid('rv-timecode'))).trim();
const rate = async () => { const r = await p.evaluate(() => new Promise(res => { const T = window.CREATOR.transport, f0 = T.frame, t0 = performance.now(); setTimeout(() => res({ n: T.frame - f0, ms: performance.now() - t0 }), 2500); })); return r.n / r.ms * 1000; };
await H.scenario('F5.1 open a legacy take (s1/engineer): scene drawn, timecode "frame 1 / N", no negative numbers', async () => {
  await p.click(tid('rv-card-s1/engineer')); await H.stageReady(120000); await sleep(600);
  const t = await tc(); must(/^frame 1 \/ \d+\s+0:00\.00\s+shot \d+$/.test(t) && !/-/.test(t), `timecode "${t}"`);
  const c = await H.content(await H.snap()); must(c.y1 - c.y0 > 20, 'nothing drawn'); await p.screenshot({ path: OUT + '/F5-engineer.png' });
  must(/legacy/i.test(await p.textContent(tid('rv-viewer-top'))), 'viewer does not say this is a legacy take');
});
await H.scenario('F5.2 play: the counter rises with the time; K pauses; scrub seeks', async () => {
  await p.keyboard.press('Space'); await sleep(1200); const t = await tc(); must(!/^frame 1 /.test(t) && !/-/.test(t), 'counter did not move: ' + t);
  await p.keyboard.press('k'); await sleep(300); const f = await p.evaluate(() => window.CREATOR.transport.frame); await sleep(500); must(f === await p.evaluate(() => window.CREATOR.transport.frame), 'still moving after K');
  await p.evaluate(x => window.CREATOR.transport.seek(window.CREATOR.transport.range[0] + 100), 0); await sleep(500); must(/^frame 101 /.test(await tc()), 'seek: ' + await tc());
});
await H.scenario('F5.4 speed: 0.5x runs about 2 times slower than 1x', async () => {
  await p.evaluate(() => window.CREATOR.transport.seek(window.CREATOR.transport.range[0])); await p.click(tid('rv-speed-0.5')); await p.keyboard.press('l'); await sleep(300); const slow = await rate(); await p.keyboard.press('k');
  await p.click(tid('rv-speed-1')); await p.evaluate(() => window.CREATOR.transport.seek(window.CREATOR.transport.range[0])); await p.keyboard.press('l'); await sleep(300); const fast = await rate(); await p.keyboard.press('k');
  must(slow > 5 && fast / slow > 1.5 && fast / slow < 2.6, `1x ${fast.toFixed(1)} fps, 0.5x ${slow.toFixed(1)} fps, ratio ${(fast / slow).toFixed(2)} (expect 2; legacy draw costs about 54 ms so 1x may fall behind)`);
});
await H.scenario('F5.3 missing scene: error panel with the reason, Retry and Back, not an empty stage', async () => {
  await p.evaluate(() => window.REVIEW.close());
  await p.route('**/creator-api/shots*', async r => { const j = await (await r.fetch()).json(); j.shots.forEach(s => { s.sceneUrl = null; }); r.fulfill({ json: j }); });
  await H.open('s3/engineer'); await p.waitForSelector(tid('rv-stage-error'), { timeout: 20000 });
  must(/scene/i.test(await p.textContent(tid('rv-stage-error'))) && await p.$(tid('rv-stage-retry')), 'panel has no reason or Retry'); await p.unroute('**/creator-api/shots*');
  await p.screenshot({ path: OUT + '/F5-missing-scene.png' }); await p.click(`${tid('rv-stage-error')} >> text=Back to board`); must(!(await H.state()).open, 'Back did not close the viewer');
});
await H.scenario('F5.5 all 10 legacy takes open (each ready or a clear error within 60 s)', async () => {
  const legacy = (await catalog()).acting.filter(a => a.format === 'legacy').map(a => a.id), bad = [];
  must(legacy.length === 10, `catalog has ${legacy.length} legacy takes, expected 10`);
  for (const id of legacy) { const t0 = Date.now(); await H.open(id); try { await H.stageReady(60000); const t = await tc(); if (!/^frame 1 \/ \d+/.test(t)) bad.push(`${id}: timecode "${t}"`); } catch (e) { bad.push(`${id}: ${String(e.message).split('\n')[0].slice(0, 80)}`); } console.error(`# ${id} ${((Date.now() - t0) / 1000).toFixed(1)} s`); }
  must(!bad.length, bad.join(' | '));
});
await resetAll(); await H.done();
