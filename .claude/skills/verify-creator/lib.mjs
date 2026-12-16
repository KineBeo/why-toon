// Shared harness of the verify-creator checks (Playwright, headless Chrome). Each check prints {feature, pass[], fail[{scenario, why, screenshot}]}.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CREATOR = fs.realpathSync(path.resolve(HERE, '../../../preprod/character-design/creator'));
const FILM_ROOT = fs.realpathSync(process.env.FILM_ROOT || process.env.FILM || (() => { throw new Error('set FILM_ROOT, or source the film pipeline/env.sh'); })());
const LIB_REAL = fs.realpathSync(path.resolve(FILM_ROOT, '../..'));
export const FILM = process.env.VC_FILM || path.basename(FILM_ROOT);
export const PORT = process.env.VC_PORT || '5195';
if (PORT === '5179') throw new Error('port 5179 is Kai\'s');
export const BASE = `http://127.0.0.1:${PORT}`;
export const SCRATCH = process.env.VC_SCRATCH || path.join(process.env.TMPDIR || '/tmp', 'verify-creator');
export const FILM_SCRATCH = path.join(SCRATCH, 'lib/films', FILM);
export const OUT = process.env.VC_OUT || path.join(HERE, 'evidence');
export const PAGE = "/why-toon/characters/creator/index.html";   // serve.mjs mounts the core at /why-toon when it is outside the scratch library
const req = createRequire(path.join(LIB_REAL, 'package.json'));
export const { chromium } = req(process.env.PW_CORE || 'playwright-core');
export const tid = id => `[data-testid="${id}"]`;
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function api(route, body) {
  const r = await fetch(`${BASE}${route}${route.includes('?') ? '&' : '?'}film=${FILM}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({})); return { ok: r.ok, status: r.status, json: j };
}
export const catalog = async () => (await api('/creator-api/catalog')).json;
export async function resetAll() {   // every item back to In Review (scratch film only)
  const c = await catalog();
  for (const [kind, list] of [['acting', c.acting], ['model', c.models]]) for (const i of list) if (i.status !== 'In Review') await api('/creator-api/status', { id: i.id, kind, status: 'In Review', note: '', by: 'verify' });
}
export const readStatusFile = async id => { const c = await catalog(), i = [...c.acting, ...c.models].find(x => x.id === id); return JSON.parse(fs.readFileSync(path.join(FILM_SCRATCH, i.statusFile), 'utf8')); };

export async function start(feature, { viewport = { width: 1500, height: 900 }, reset = true } = {}) {
  fs.mkdirSync(OUT, { recursive: true });
  if (reset) await resetAll();
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport, acceptDownloads: false }), p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  const H = { p, ctx, browser, errors, result: { feature, pass: [], fail: [] } };
  H.goto = async (q = '') => { await p.goto(`${BASE}${PAGE}?film=${FILM}${q ? '&' + q : ''}`); await p.waitForSelector(tid('rv-board'), { timeout: 60000 }); await p.waitForFunction(() => window.REVIEW?.items().length >= 36, null, { timeout: 30000 }); };
  H.open = async id => { await p.evaluate(i => window.REVIEW.open(i), id); };
  H.state = () => p.evaluate(() => window.REVIEW.state());
  H.stageReady = async (ms = 60000) => { await p.waitForFunction(() => { const s = window.REVIEW.state().stage; if (s.status === 'error') throw new Error('stage error: ' + s.error); return s.status === 'ready'; }, null, { timeout: ms }); };
  H.col = async name => p.$$eval(`${tid('rv-col-' + name)} .rv-card`, a => a.map(x => x.dataset.id));
  H.snap = () => p.evaluate(() => window.CREATOR.snapshot(240));
  // mean absolute pixel difference (0..255) of two JPEG data URLs, and bbox of the non-background pixels of the first
  H.diff = (a, b) => p.evaluate(async ([a, b]) => { const L = s => new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); r(x.getImageData(0, 0, i.width, i.height).data); }; i.src = s; }); const [A, B] = await Promise.all([L(a), L(b)]); let s = 0; for (let k = 0; k < A.length; k += 4) s += Math.abs(A[k] - B[k]) + Math.abs(A[k + 1] - B[k + 1]) + Math.abs(A[k + 2] - B[k + 2]); return s / (A.length / 4) / 3; }, [a, b]);
  // rows that hold something other than the background: per row, a pixel counts when it differs from that row's median colour (the backdrop is a gradient)
  H.change = (a, b) => p.evaluate(async ([a, b]) => { const L = s => new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); r(x.getImageData(0, 0, i.width, i.height).data); }; i.src = s; }); const [A, B] = await Promise.all([L(a), L(b)]); const bg = [A[0], A[1], A[2]]; const fg = (D, k) => Math.abs(D[k] - bg[0]) + Math.abs(D[k + 1] - bg[1]) + Math.abs(D[k + 2] - bg[2]) > 40; let f = 0, ch = 0; for (let k = 0; k < A.length; k += 4) { const fa = fg(A, k), fb = fg(B, k); if (fa || fb) f++; if (Math.abs(A[k] - B[k]) + Math.abs(A[k + 1] - B[k + 1]) + Math.abs(A[k + 2] - B[k + 2]) > 60) ch++; } return f ? ch / f : 0; }, [a, b]);
  H.content = a => p.evaluate(async s => { const i = await new Promise(r => { const m = new Image(); m.onload = () => r(m); m.src = s; }); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, i.width, i.height).data; const med = (v) => v.sort((a, b) => a - b)[v.length >> 1]; let y0 = -1, y1 = -1; const rows = []; for (let y = 0; y < i.height; y++) { const R = [], G = [], B = []; for (let X = 0; X < i.width; X++) { const k = (y * i.width + X) * 4; R.push(d[k]); G.push(d[k + 1]); B.push(d[k + 2]); } const mr = med([...R]), mg = med([...G]), mb = med([...B]); let n = 0; for (let X = 0; X < i.width; X++) if (Math.abs(R[X] - mr) + Math.abs(G[X] - mg) + Math.abs(B[X] - mb) > 60) n++; rows.push(n); if (n > 0) { if (y0 < 0) y0 = y; y1 = y; } } return { w: i.width, h: i.height, y0, y1, bottomRow: rows[i.height - 1], topRow: rows[0] }; }, a);
  H.scenario = async (name, fn) => {
    try { await fn(); H.result.pass.push(name); }
    catch (e) { const f = path.join(OUT, `${feature}-${name.split(' ')[0].replace(/[^\w.]/g, '')}.png`); await p.screenshot({ path: f }).catch(() => {}); H.result.fail.push({ scenario: name, why: String(e.message || e).split('\n')[0].slice(0, 400), screenshot: f }); }
  };
  H.done = async () => { if (errors.length) H.result.pageErrors = errors.slice(0, 5); await browser.close(); console.log(JSON.stringify(H.result, null, 1)); process.exit(H.result.fail.length ? 1 : 0); };
  return H;
}
export const must = (c, why) => { if (!c) throw new Error(why); };
