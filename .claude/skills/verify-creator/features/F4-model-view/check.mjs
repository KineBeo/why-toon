import { start, tid, must, resetAll, sleep, OUT } from '../../lib.mjs';
const H = await start('F4'); const { p } = H;
await H.goto('rvkind=model');
const stageBox = () => p.$eval(tid('stage-frame'), e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await H.scenario('F4.1 open the taxi: clay model drawn, version select reads v011, no frame transport', async () => {
  await p.click(tid('rv-card-hero/taxi')); await H.stageReady();
  must((await p.inputValue(tid('rv-version'))) === 'v011', 'version ' + await p.inputValue(tid('rv-version')));
  must(await p.evaluate(() => document.querySelector('[data-testid=stage-frame]').contentWindow.STAGE.kind) === 'model', 'STAGE.kind is not model');
  for (const t of ['rv-timecode', 'rv-scrub', 'rv-fps', 'rv-play', 'rv-speed-1', 'rv-loop']) must(!(await p.$(tid(t))), `${t} is shown for a model`);
  must(await p.$(tid('rv-turntable')) && await p.$(tid('rv-view-top')), 'model has no turntable or camera buttons');
  const c = await H.content(await H.snap()); must(c.y1 - c.y0 > 20, 'nothing drawn'); await p.screenshot({ path: OUT + '/F4-taxi.png' });
});
await H.scenario('F4.3 turntable is off by default; model stays still when nobody touches it, spins when switched on (T)', async () => {
  must(await p.getAttribute(tid('rv-turntable'), 'aria-pressed') === 'false', 'turntable on by default');
  const a = await H.snap(); await sleep(1500); must(await H.diff(a, await H.snap()) < 0.4, 'model moves by itself');
  await p.keyboard.press('t'); await sleep(300); const b = await H.snap(); await sleep(1200); const d = await H.diff(b, await H.snap()); must(d > 1, `turntable on but picture changed only ${d.toFixed(2)}`);
});
await H.scenario('F4.3b holding the model with the mouse stops the spin (turntable on)', async () => {
  const { x, y } = await stageBox(); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 40, y + 5, { steps: 5 }); let d = 99;   // OrbitControls damping coasts for about 3 s after the pointer stops, then the picture must be still while the button stays down
  for (let k = 0; k < 8 && d >= 0.6; k++) { const a = await H.snap(); await sleep(1000); d = await H.diff(a, await H.snap()); }
  await p.mouse.up(); must(d < 0.6, `model keeps spinning under the hand (diff ${d.toFixed(2)} after 8 s)`);
  
  await p.keyboard.press('t');
});
await H.scenario('F4.2 change version v010: stage reloads without error, select reads v010, camera buttons still work', async () => {
  await p.selectOption(tid('rv-version'), 'v010'); await sleep(500); await H.stageReady(); must(await p.inputValue(tid('rv-version')) === 'v010', 'select lost v010');
  const a = await H.snap(); await p.click(tid('rv-view-top')); await sleep(600); must(await H.diff(a, await H.snap()) > 2, 'Top view did not change the picture');
});
await H.scenario('F4.5 an older version refuses a status decision (the status belongs to the latest version)', async () => {
  await p.click(tid('rv-status-approved')); await p.waitForSelector(tid('rv-toast-error'), { timeout: 5000 });
  must(/latest version/i.test(await p.textContent(tid('rv-toast-error'))), 'toast: ' + await p.textContent(tid('rv-toast-error')));
  must((await p.evaluate(() => window.REVIEW.items().find(i => i.id === 'hero/taxi').status)) === 'In Review', 'status changed on an old version');
  await p.selectOption(tid('rv-version'), 'v011'); await sleep(300); await p.click(tid('rv-status-approved')); await p.waitForFunction(() => window.REVIEW.items().find(i => i.id === 'hero/taxi').status === 'Approved');
  await p.evaluate(() => window.REVIEW.undo());
});
await H.scenario('F4.4 car-seed-1: no "0 / 2" timecode and no fps pill at the bottom bar', async () => {
  await p.evaluate(() => window.REVIEW.close()); await p.click(tid('rv-card-vehicle/car-seed-1')); await H.stageReady();
  const bar = await p.textContent(tid('rv-transport')); must(!/\d+ \/ \d+/.test(bar) && !/fps/i.test(bar) && !/0:00/.test(bar), 'bar text: ' + bar.replace(/\s+/g, ' '));
  await p.screenshot({ path: OUT + '/F4-car-seed-1.png' });
});
await resetAll(); await H.done();
