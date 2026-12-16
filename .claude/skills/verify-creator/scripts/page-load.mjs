import { PAGE, BASE, PORT, chromium } from '../lib.mjs';
const LIMIT_MS = 15000;
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const p = await browser.newPage(), bad = [];
p.on('response', r => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url().replace(BASE, '')}`); });
p.on('requestfailed', r => bad.push(`failed ${r.url().replace(BASE, '')}`));
await p.goto(`${BASE}${PAGE}`);
await p.waitForFunction(() => window.READY || !document.querySelector('#load:not(.gone)'), null, { timeout: LIMIT_MS }).catch(() => {});
const loading = await p.evaluate(() => !!document.querySelector('#load:not(.gone)'));
await browser.close();
if (bad.length || loading) { console.log(`FAIL page ${PAGE} (no params) on port ${PORT}: ${loading ? `ĐANG TẢI still visible after ${LIMIT_MS / 1000} s; ` : ''}${bad.length} bad request(s): ${bad.slice(0, 8).join(', ')}`); process.exit(1); }
