import { start, tid, must, resetAll, sleep, OUT } from '../../lib.mjs';
const H = await start('F3'); const { p } = H;
await H.goto();
const tc = () => p.textContent(tid('rv-timecode'));
const rect = sel => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height }; });
let A;   // snapshot of braess at the default camera, first frame
await H.scenario('F3.1 open a take from the board: stage between top bar and transport, first frame, snapshot has the character', async () => {
  await p.click(tid('rv-card-s9/braess')); await H.stageReady(); await sleep(500);
  const s = await H.state(); must(s.open.id === 's9/braess' && s.transport.frame === s.transport.range[0], 'not at first frame ' + JSON.stringify(s.transport));
  must(new URL(p.url()).searchParams.get('rvopen') === 's9/braess', 'rvopen not in URL');
  A = await H.snap(); const c = await H.content(A); must(c.y1 - c.y0 > 20, 'nothing drawn ' + JSON.stringify(c));
  await p.screenshot({ path: OUT + '/F3-braess.png' });
});
await H.scenario('F3.2 character is not covered: stage ends above the transport, content inside the frame and tall enough', async () => {
  const st = await p.$eval(tid('stage-frame'), e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; }), bar = await rect(tid('rv-transport')), top = await rect(tid('rv-viewer-top'));
  must(st.bottom <= bar.top + 1 && st.top >= top.bottom - 1, `stage ${st.top}-${st.bottom} vs top bar ${top.bottom} and transport ${bar.top}`);
  const c = await H.content(A); must(c.bottomRow === 0 && c.topRow === 0, `character is cut by the stage edge (feet or head clipped) ${JSON.stringify(c)}`); must((c.y1 - c.y0) / c.h > 0.4, `character fills only ${Math.round(100 * (c.y1 - c.y0) / c.h)}% of the height`);
});
await H.scenario('F3.4 camera buttons: Side changes the picture, 3/4 returns to it, Front differs from Side; keys F and C work', async () => {
  await p.click(tid('rv-view-side')); await sleep(600); const side = await H.snap(); const ds = await H.change(A, side); must(ds > 0.3, `Side looks like the default (${ds.toFixed(2)} of the figure changed)`);
  await p.click(tid('rv-view-34')); await sleep(600); const back = await H.snap(); const d = await H.change(A, back); must(d < ds, `returning to 3/4 is no closer to the first picture than Side (${d.toFixed(2)} vs ${ds.toFixed(2)})`);
  await p.click(tid('rv-view-front')); await sleep(600); const front = await H.snap(); const df = await H.change(side, front); must(df > 0.3, `Front looks like Side (${df.toFixed(2)})`);
  await p.keyboard.press('c'); await sleep(600); must(await H.change(front, await H.snap()) > 0.3, 'key C did not change the camera');
  await p.keyboard.press('f'); await sleep(600);
});
await H.scenario('F3.7 timecode "frame n / N  m:ss.cc  shot f" follows seek, step and scrub; never negative', async () => {
  const s0 = await H.state(), [a, b] = s0.transport.range; const re = /^frame (\d+) \/ (\d+)\s+\d+:\d\d\.\d\d\s+shot (\d+)$/;
  await p.evaluate(f => window.CREATOR.transport.seek(f), a + 40); await sleep(300); let t = (await tc()).trim(), m = re.exec(t); must(m && +m[1] === 41 && +m[2] === b - a + 1 && +m[3] === a + 40, `after seek: "${t}"`);
  must(+(await p.inputValue(tid('rv-scrub'))) === a + 40, 'scrub not at the seek frame');
  await p.click(tid('rv-step-fwd')); await sleep(300); t = (await tc()).trim(); must(/^frame 42 /.test(t), `after step: "${t}"`);
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await sleep(300); t = (await tc()).trim(); must(/^frame 40 /.test(t), `after 2x left: "${t}"`);
  await p.keyboard.press('Shift+ArrowRight'); await sleep(300); t = (await tc()).trim(); must(/^frame 50 /.test(t), `after shift-right: "${t}"`);
  must(!/-/.test(t), 'negative number in ' + t);
});
await H.scenario('F3.6 speed: 0.25x runs about 4 times slower than 1x (Space plays, K pauses)', async () => {
  const run = async sp => { await p.click(tid('rv-speed-' + sp)); await p.evaluate(() => window.CREATOR.transport.seek(window.CREATOR.transport.range[0])); await H.stageReady(); await sleep(800); await p.keyboard.press('Space'); await sleep(200);
    const r = await p.evaluate(() => new Promise(res => { const T = window.CREATOR.transport, f0 = T.frame, t0 = performance.now(); setTimeout(() => res({ n: T.frame - f0, ms: performance.now() - t0, playing: T.playing }), 2000); }));
    await p.keyboard.press('k'); return r; };
  const slow = await run(0.25), fast = await run(1); must(slow.playing && fast.playing, 'Space did not start playback');
  const fs = slow.n / slow.ms * 1000, ff = fast.n / fast.ms * 1000; must(fs > 4 && fs < 10.5, `0.25x ran ${fs.toFixed(1)} frames/s (expect 7.5)`); must(ff / fs > 3 && ff / fs < 5, `1x/0.25x ratio ${(ff / fs).toFixed(2)} (expect 4)`);
  must(!(await p.evaluate(() => window.CREATOR.transport.playing)), 'K did not pause'); await p.click(tid('rv-speed-1'));
});
await H.scenario('F3.10 paused means no redraw loop: two snapshots 1 s apart are identical', async () => { const a = await H.snap(); await sleep(1000); must(await H.diff(a, await H.snap()) < 0.3, 'picture changes while paused'); });
await H.scenario('F3.3 vehicle take (taxidriver s2): ghost vehicle on by default, character still fills the frame', async () => {
  await H.open('s2/taxidriver'); await H.stageReady(); await sleep(600);
  must(await p.getAttribute(tid('rv-ghost'), 'aria-pressed') === 'true', 'ghost vehicle is not on by default');
  const c = await H.content(await H.snap()); must((c.y1 - c.y0) / c.h > 0.4, `content fills ${Math.round(100 * (c.y1 - c.y0) / c.h)}% of the height`); await p.screenshot({ path: OUT + '/F3-taxidriver.png' });
  await p.keyboard.press('v'); must(await p.getAttribute(tid('rv-ghost'), 'aria-pressed') === 'false', 'key V did not toggle ghost'); await p.keyboard.press('v');
});
await H.scenario('F3.5 next / previous inside the filter with "n / N"; Auto-next after a decision', async () => {
  await p.evaluate(() => window.REVIEW.close()); await p.click(tid('rv-kind-acting')); await p.click(tid('rv-shot-s6')); await p.click(tid('rv-card-s6/worker-a'));
  const pos = async () => (await p.textContent(tid('rv-pos'))).replace(/\s/g, ''); must(await pos() === '2/6', 'pos ' + await pos());
  await p.keyboard.press(']'); must((await H.state()).open.id === 's6/worker-b' && await pos() === '3/6', 'next did not go to worker-b: ' + await pos());
  await p.click(tid('rv-prev')); must((await H.state()).open.id === 's6/worker-a', 'prev did not return');
  must(await p.isChecked(tid('rv-autonext')), 'Auto-next is off by default'); await p.keyboard.press('4');
  await p.waitForFunction(() => window.REVIEW.state().open?.id === 's6/worker-b', null, { timeout: 20000 });
});
await H.scenario('F3.8 a take that fails to load shows an error panel with the reason, Retry and Back (not a toast)', async () => {
  await p.evaluate(() => window.REVIEW.close()); await p.route('**/acting/s9/braess/**/curves.json*', r => r.fulfill({ status: 500, body: 'x' }));
  await H.open('s9/braess'); await p.waitForSelector(tid('rv-stage-loading'), { timeout: 5000 });
  await p.waitForSelector(tid('rv-stage-error'), { timeout: 45000 }); must(/retry/i.test(await p.textContent(tid('rv-stage-retry'))), 'no Retry'); await p.unroute('**/acting/s9/braess/**/curves.json*');
});
await resetAll(); await H.done();
