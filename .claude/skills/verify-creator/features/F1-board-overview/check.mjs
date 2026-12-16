import { start, tid, must, api, resetAll, sleep } from '../../lib.mjs';
const H = await start('F1'); const { p } = H;
const counts = async () => Object.fromEntries(await Promise.all(['in-progress', 'in-review', 'retake', 'approved'].map(async c => [c, (await H.col(c)).length])));
await H.goto();
await H.scenario('F1.1 first open: 36 cards in In Review, 24 acting and 12 models, badges match', async () => {
  const c = await counts(); must(c['in-review'] === 36 && c['in-progress'] + c.retake + c.approved === 0, `columns ${JSON.stringify(c)}`);
  must(await p.textContent(tid('rv-count-in-review')) === '36', 'badge of In Review is not 36');
  must(await p.textContent(tid('rv-kind-acting')).then(t => t.includes('24')) && await p.textContent(tid('rv-kind-model')).then(t => t.includes('12')), 'kind counts are not 24/12');
  await p.screenshot({ path: new URL('../../evidence/F1-board.png', import.meta.url).pathname });
});
await H.scenario('F1.2 shot filter s1: only the 6 acting cards of s1, no model, URL has rvshot', async () => {
  await p.click(tid('rv-shot-s1')); const ids = await H.col('in-review');
  must(ids.length === 6 && ids.every(i => i.startsWith('s1/')), `cards ${ids.join(',')}`);
  must(new URL(p.url()).searchParams.get('rvshot') === 's1', 'rvshot missing from URL');
  await p.reload(); await p.waitForSelector(tid('rv-board')); await p.waitForFunction(() => window.REVIEW?.items().length >= 36);
  must((await H.col('in-review')).length === 6, 'filter lost on reload');
});
await H.scenario('F1.3 Models resets the shot filter and shows 12 models; shot chips disabled', async () => {
  await p.click(tid('rv-shot-s6')); await p.click(tid('rv-kind-model'));
  const ids = await H.col('in-review'); must(ids.length === 12 && ids.every(i => /^(hero|vehicle)\//.test(i)), `cards ${ids.length}`);
  must((await H.state()).filter.shot === 'all', 'shot filter not reset');
  must(await p.isDisabled(tid('rv-shot-s1')), 'shot chips still enabled for models');
  await p.click(tid('rv-kind-all'));
});
await H.scenario('F1.4 progress: "x/36 reviewed", approved count, shot chip "s6 n/6", bar changes after decisions', async () => {
  must((await p.textContent(tid('rv-progress'))).includes('0/36 reviewed'), 'start text ' + await p.textContent(tid('rv-progress')));
  await p.evaluate(() => Promise.all([window.REVIEW.setStatus('s6/worker-a', 'Approved'), window.REVIEW.setStatus('s6/worker-b', 'Approved'), window.REVIEW.setStatus('s9/braess', 'Retake', { note: 'frame 10: test' })]));
  await p.waitForFunction(() => document.querySelector('[data-testid=rv-progress]').textContent.includes('3/36'));
  const t = await p.textContent(tid('rv-progress')); must(t.includes('2 approved'), 'approved count: ' + t);
  const chip = await p.textContent(tid('rv-shot-s6')); must(/s6\s*2\s*\/\s*6/.test(chip), 'chip s6: ' + chip);
  const title = await p.getAttribute(tid('rv-shot-s6'), 'title'); must(/2 of 6/.test(title || ''), 'chip title: ' + title);
});
await H.scenario('F1.5 cards tell apart: Retake note on the card, models have a poster image, takes get one after opening', async () => {
  const note = await p.textContent(`${tid('rv-card-s9/braess')} .n`); must(/frame 10/.test(note), 'retake note not on the card');
  const posters = await p.$$eval('.rv-card[data-id^="hero/"] img.rv-poster', a => a.filter(i => i.complete && i.naturalWidth > 0).length);
  must(posters >= 1, 'no model card has a loaded poster image');
  const labels = await p.$$eval('.rv-card[data-id^="s1/"] .rv-poster.ph, .rv-card[data-id^="s10/"] .rv-poster.ph', a => new Set(a.map(x => x.textContent)).size);
  must(labels >= 2, 'placeholder initials are the same on every take');
  await H.open('s9/braess'); await H.stageReady(); await sleep(1200); await p.evaluate(() => window.REVIEW.close());
  must(await p.$(`${tid('rv-card-s9/braess')} img.rv-poster`), 'braess card has no frame poster after opening it');
});
await H.scenario('F1.6 cards grouped by shot with headers, natural order (s2 before s10)', async () => {
  await resetAll(); await p.evaluate(() => window.REVIEW.reload());
  const g = await p.$$eval(`${tid('rv-col-in-review')} .rv-group`, a => a.map(x => x.firstChild.textContent));
  must(g.indexOf('S2') >= 0 && g.indexOf('S2') < g.indexOf('S10'), 'groups: ' + g.join(','));
  const it = await p.evaluate(() => window.REVIEW.items().map(i => i.shot).filter(Boolean)); const n = s => +s.slice(1);
  must(it.every((s, i) => !i || n(it[i - 1]) <= n(s)), 'items() not in natural shot order');
});
await H.scenario('F1.7 catalog failure shows a blocking banner with Retry, not demo data', async () => {
  await p.route('**/creator-api/catalog*', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' }));
  await p.goto(p.url()); await p.waitForSelector(tid('rv-load-error'), { timeout: 20000 });
  must(!(await p.$('.rv-card')), 'cards shown next to the error');
  await p.unroute('**/creator-api/catalog*'); await p.click(tid('rv-retry')); await p.waitForSelector('.rv-card');
});
await H.scenario('F1.8 filter empty state offers Show all (URL deep link to a shot of Retake only is not needed: use kind model + no match)', async () => {
  await p.goto(p.url().split('?')[0] + '?film=' + (await p.evaluate(() => new URLSearchParams(location.search).get('film'))) + '&rvkind=acting&rvshot=s99'); await p.waitForSelector(tid('rv-filter-empty'), { timeout: 20000 });
  await p.click(`${tid('rv-filter-empty')} button`); must((await p.$$('.rv-card')).length === 36, 'Show all did not restore 36 cards');
});
await H.done();
