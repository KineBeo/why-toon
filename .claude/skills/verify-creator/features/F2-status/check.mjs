import fs from 'fs'; import path from 'path';
import { start, tid, must, api, catalog, readStatusFile, resetAll, sleep, FILM_SCRATCH } from '../../lib.mjs';
// Writes only to the scratch clone of the film (see scripts/up.sh).
const H = await start('F2'); const { p } = H;
const dl = []; p.on('download', d => dl.push(d.suggestedFilename()));
await H.goto();
const statusOf = id => p.evaluate(i => window.REVIEW.items().find(x => x.id === i).status, id);
const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const dailies = () => fs.existsSync(path.join(FILM_SCRATCH, "production/animation/dailies")) ? fs.readdirSync(path.join(FILM_SCRATCH, "production/animation/dailies")).filter(f => f.includes("-creator")).flatMap(f => walk(path.join(FILM_SCRATCH, "production/animation/dailies", f))) : [];
const openViewer = async id => { await H.open(id); await p.waitForSelector(tid('rv-status-approved')); };
await H.scenario('F2.1 Approved button: card moves, toast names it, status.json on disk says Approved by kai', async () => {
  await openViewer('s9/braess'); await p.click(tid('rv-status-approved'));
  await p.waitForSelector(tid('rv-toast')); const t = await p.textContent(tid('rv-toast')); must(/Approved/.test(t) && /Braess/i.test(t), 'toast: ' + t);
  must(await statusOf('s9/braess') === 'Approved', 'item not Approved');
  const j = await readStatusFile('s9/braess'); must(j.status === 'Approved' && j.by === 'kai', 'status.json ' + JSON.stringify(j));
  await p.evaluate(() => window.REVIEW.close()); must((await H.col('approved')).includes('s9/braess'), 'card not in Approved column');
});
await H.scenario('F2.2 Retake by drag: note box, Send disabled while empty, counter, note saved on the card and in dailies', async () => {
  const note = 'tay phải xuyên cửa xe, frame 2650';
  await p.evaluate(() => { const c = document.querySelector('[data-testid="rv-card-s2/taxidriver"]'), col = document.querySelector('[data-testid=rv-col-retake]'), dt = new DataTransfer(); const f = (el, t) => el.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt })); f(c, 'dragstart'); f(col, 'dragover'); f(col, 'drop'); f(c, 'dragend'); });
  await p.waitForSelector(tid('rv-note-dialog')); must(await p.isDisabled(tid('rv-note-send')), 'Send enabled with an empty note');
  await p.fill(tid('rv-note'), note); must((await p.textContent(tid('rv-note-count'))).includes(`${note.length}`) && (await p.textContent(tid('rv-note-count'))).includes('2000'), 'counter ' + await p.textContent(tid('rv-note-count')));
  await p.click(tid('rv-note-send')); await p.waitForFunction(() => window.REVIEW.items().find(x => x.id === 's2/taxidriver').status === 'Retake');
  must((await H.col('retake')).includes('s2/taxidriver'), 'card not in Retake column');
  must((await p.textContent(`${tid('rv-card-s2/taxidriver')} .n`)).includes('2650'), 'note not on the card');
  let hit = false; for (let i = 0; i < 30 && !hit; i++) { hit = dailies().some(f => fs.readFileSync(f, 'utf8').includes('2650')); if (!hit) await sleep(100); } must(hit, 'note not in dailies ' + dailies().join(','));
});
await H.scenario('F2.3 Esc cancels the note: box closes, viewer stays, status unchanged', async () => {
  await openViewer('s6/worker-a'); await p.keyboard.press('3'); await p.waitForSelector(tid('rv-note-dialog'));
  await p.keyboard.press('Escape'); await p.waitForSelector(tid('rv-note-dialog'), { state: 'detached' });
  must((await H.state()).open?.id === 's6/worker-a', 'viewer closed by Esc'); must(await statusOf('s6/worker-a') === 'In Review', 'status changed');
});
await H.scenario('F2.4 save error: card rolls back and a red error toast shows', async () => {
  await p.route('**/creator-api/status*', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"disk full"}' }));
  await p.click(tid('rv-status-approved')); await p.waitForSelector(tid('rv-toast-error'), { timeout: 8000 });
  await sleep(300); must(await statusOf('s6/worker-a') === 'In Review', 'status did not roll back'); await p.unroute('**/creator-api/status*');
});
await H.scenario('F2.5 mis-click: key 4 gives an Undo toast for about 5 s, Undo restores memory and disk', async () => {
  await p.keyboard.press('4'); await p.waitForSelector(tid('rv-undo'));
  must(await statusOf('s6/worker-a') === 'Approved', 'key 4 did not approve');
  await p.click(tid('rv-undo')); await p.waitForFunction(() => window.REVIEW.items().find(x => x.id === 's6/worker-a').status === 'In Review');
  const j = await readStatusFile('s6/worker-a'); must(j.status === 'In Review', 'disk still ' + j.status);
  await p.keyboard.press('4'); await p.waitForSelector(tid('rv-undo')); await sleep(6500); must(!(await p.$(tid('rv-undo'))), 'Undo toast stays longer than ~6 s');
  await p.evaluate(() => window.REVIEW.undo());
});
await H.scenario('F2.6 Esc closes only the top layer: help, then note, then viewer', async () => {
  await p.keyboard.press('?'); await p.waitForSelector(tid('rv-help')); await p.keyboard.press('Escape'); await p.waitForSelector(tid('rv-help'), { state: 'detached' });
  must((await H.state()).open, 'Esc on help closed the viewer');
  await p.keyboard.press('3'); await p.waitForSelector(tid('rv-note-dialog')); await p.keyboard.press('Escape');
  must((await H.state()).open, 'Esc on note closed the viewer');
  await p.keyboard.press('Escape'); await p.waitForFunction(() => !window.REVIEW.state().open);
});
await H.scenario('F2.7 typing in the note does not reach the Creator behind (r, e, 1-4 are plain text, no download)', async () => {
  await openViewer('s6/worker-a'); await p.keyboard.press('3'); await p.waitForSelector(tid('rv-note-dialog'));
  await p.type(tid('rv-note'), 'r e 1 2 3 4 hello'); await sleep(500);
  must(await p.inputValue(tid('rv-note')) === 'r e 1 2 3 4 hello', 'text not typed as is'); must(!dl.length, 'a download started: ' + dl);
  must(await statusOf('s6/worker-a') === 'In Review', 'digits changed the status'); await p.keyboard.press('Escape'); await p.evaluate(() => window.REVIEW.close());
});
await H.scenario('F2.8 rules of the API: Retake without a note, empty by, bad status and note over 2000 chars are refused (400) and write nothing', async () => {
  const bad = [{ status: 'Retake', note: '', by: 'x' }, { status: 'Approved', note: '', by: '' }, { status: 'Nope', note: '', by: 'x' }, { status: 'Retake', note: 'x'.repeat(2001), by: 'x' }];
  for (const b of bad) { const r = await api('/creator-api/status', { id: 's6/worker-b', kind: 'acting', ...b }); must(r.status === 400, `${JSON.stringify(b).slice(0, 60)} gave ${r.status}`); }
  must((await catalog()).acting.find(a => a.id === 's6/worker-b').status === 'In Review', 'refused call still wrote');
  await must(await p.evaluate(() => window.REVIEW.setStatus('s6/worker-b', 'Retake', { note: '' }).then(() => false, () => true)), 'REVIEW.setStatus resolved for an empty Retake note');
});
await H.scenario('F2.9 drag misses: drop outside a column or on the same column only shows a message', async () => {
  await resetAll(); await p.evaluate(() => window.REVIEW.reload()); await p.waitForFunction(() => window.REVIEW.items().find(i => i.id === 's6/worker-a')?.status === 'In Review' && document.querySelector('[data-testid=rv-col-in-review] [data-testid="rv-card-s6/worker-a"]'));
  await p.evaluate(() => { const c = document.querySelector('[data-testid="rv-card-s6/worker-a"]'), col = document.querySelector('[data-testid=rv-col-in-review]'), dt = new DataTransfer(); const f = (el, t) => el.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt })); f(c, 'dragstart'); f(col, 'dragover'); f(col, 'drop'); });
  await p.waitForFunction(() => /already/i.test(document.querySelector("[data-testid=rv-toast]")?.textContent || ""), null, { timeout: 5000 }).catch(async () => { throw new Error("no already message, toast: " + await p.textContent("[data-testid=rv-toast]").catch(() => "none")); }); must(!(await p.$(tid('rv-note-dialog'))), 'dialog opened');
});
await resetAll(); await H.done();
