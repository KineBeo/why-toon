// node board.mjs <film-dir> [--only=id,id] : board.json + script -> shot JSON per panel -> engine stills -> grid overlays -> board.html + shotlist.csv + tab.html (+ review JPGs)
// Same input, same files (no time stamps in any output; the render log with seconds is printed, not written into the board).
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
import { HERE, WHY, CHARS, loadBoard, derive, headOf, transitionKind, fmt, readJson, makeProjector, cameraAt } from './lib.mjs';
import { fieldsOf, shotRows } from './fields.mjs';
import { measureFrame } from './frame.mjs';
let LIB = WHY; while (!fs.existsSync(path.join(LIB, 'core/render/page.mjs'))) { const up = path.dirname(LIB); if (up === LIB) { console.error('library root (core/render/page.mjs) not found above ' + WHY); process.exit(2); } LIB = up; }
const args = process.argv.slice(2), filmDir = args.find(a => !a.startsWith('--')), only = (args.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
if (!filmDir) { console.error('usage: node board.mjs <film-dir> [--only=id,id]'); process.exit(2); }
const { dir, board, script, thr } = loadBoard(filmDir), D = derive({ board, script, thr }), { B, W, H } = D;
const bad = D.panels.filter(p => p.derivedError); if (bad.length) { console.error(bad.map(p => `${p.id}: ${p.derivedError}`).join('\n')); process.exit(1); }
const out = path.join(dir, 'storyboard', 'out'), shotsDir = path.join(out, 'shots'), panelsDir = path.join(out, 'panels');
for (const d of [shotsDir, panelsDir]) fs.mkdirSync(d, { recursive: true });
const slug = path.basename(dir);

// ---- the stage: a folder next to characters/ with links to the engine and a shots/ folder of its own (the engine reads ../shots/<id>.json); nothing in characters/ is touched
const STAGE = path.join(WHY, '.board-stage'); fs.mkdirSync(path.join(STAGE, 'shots'), { recursive: true });
for (const d of ['engine', 'style', 'casts', 'parts', 'acting', 'props', 'faces', 'index.html']) { const l = path.join(STAGE, d); try { fs.lstatSync(l); } catch { fs.symlinkSync(path.join('..', 'characters', d), l); } }
// voice/ is a real folder here: links to every real voice file, plus one generated marks file per panel (the emphasis word at the line's estimated second)
{ const vd = path.join(STAGE, 'voice'); try { if (fs.lstatSync(vd).isSymbolicLink()) fs.unlinkSync(vd); } catch {} fs.mkdirSync(vd, { recursive: true });
  for (const f of fs.readdirSync(path.join(CHARS, 'voice'))) { if (f.startsWith('board-')) continue; const l = path.join(vd, f); try { fs.lstatSync(l); } catch { fs.symlinkSync(path.join('..', '..', 'characters', 'voice', f), l); } } }
const voiceOf = p => { const L = p.lineRow, word = p.beat?.key ? p.beat.key.replace(/[+-][0-9.]+$/, '') : L.emphasis[0] || 'x', t = L.emphFrac == null ? L.sec / 2 : L.emphFrac * L.sec;
  fs.writeFileSync(path.join(STAGE, 'voice', `board-${p.id}.json`), JSON.stringify({ take: 'none', offset: 0, marks: { [word]: +t.toFixed(3), [L.emphasis[0] || word]: +t.toFixed(3) }, words: [] })); return `voice/board-${p.id}.json`; };
const taxiMotion = t => ({ about: 'storyboard taxi: parked', start: t.at, heading: t.heading || 0, stepS: 0.002, speed: [[0, 0]], course: [[0, 0]], slip: [[0, 0]], steer: [[0, 0]], drift: { from: 0, to: 3, minDeg: 0, maxDeg: 5 }, pivots: { windowL: [[0, t.window ?? 0]], doorL: [[0, t.door ?? 0]] }, lamps: { head: [[0, 1]] } });

const stageOf = (p, hero) => { const sp = board.stagePresets[p.place]; if (!sp) throw new Error(`stagePresets has no "${p.place}"`);
  const hh = headOf(hero, B).pos, li = p.lightInfo;
  return { lightOffWindow: sp.lightOffWindow, sunDirection: li ? li.sunDirection : sp.sunDirection, exposure: [[0, li ? li.exposure : sp.exposure], [10, li ? li.exposure : sp.exposure]], shadowClose: sp.shadowClose, heroHead: hh, lightDurationS: sp.lightDurationS, lightAtS: sp.lightAtS, place: p.place }; };
const shotOf = p => {
  const [hero, ...rest] = p.actors, L = p.lineRow, id = `${slug}-${p.id}`, voice = voiceOf(p);
  const cam = { shot: { shake: 0, keys: p.camera.keys.map(k => ({ t: +(k.u * L.sec).toFixed(3), target: k.target, az: k.az, el: k.el, dist: k.dist, fov: k.fov, ...(k.ease ? { ease: k.ease } : {}) })) } };
  const shot = { cast: hero.cast, acting: hero.acting, voice, clip: { t0: 0, duration: +L.sec.toFixed(3) }, stage: stageOf(p, hero), render: { w: W, h: H }, camera: `shots/camera-${id}.json`, cameraKey: 'shot', subtitles: false, mark: hero.mark, facing: hero.taxi ? 0 : hero.facing,
    ...(hero.prop ? { prop: hero.prop } : {}), ...(hero.taxi ? { propMotion: taxiMotion(hero.taxi) } : {}), ...(hero.held ? { held: hero.held } : {}),
    ...(p.worldProps ? { worldProps: p.worldProps } : {}),
    ...(rest.length ? { actors: rest.map(a => ({ id: a.id, cast: a.cast, acting: a.acting, voice, ...(a.prop ? { prop: a.prop } : {}), ...(a.held ? { held: a.held } : {}), mark: a.mark, facing: a.facing })) } : {}) };
  return { id, shot, cam };
};
const todo = D.panels.filter(p => !only.length || only.includes(p.id));
for (const p of D.panels) { const { id, shot, cam } = shotOf(p); for (const [n, o] of [[`${id}.json`, shot], [`camera-${id}.json`, cam]]) { const s = JSON.stringify(o, null, 1); fs.writeFileSync(path.join(shotsDir, n), s); fs.writeFileSync(path.join(STAGE, 'shots', n), s); } }

// ---- render
const { openDemo, closeServer } = await import(path.join(LIB, 'core/render/page.mjs'));
const overlay = (info) => {
  const { W, H, th, bandTop, bandBottom, tag, arrow, move, subj, panelLabel, story } = info, c = document.createElement('canvas'); c.width = W; c.height = H; Object.assign(c.style, { position: 'absolute', left: '0', top: '0', zIndex: 9 }); document.body.appendChild(c);
  const g = c.getContext('2d'); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.75)'; g.setLineDash([6, 5]);
  for (const f of [1 / 3, 2 / 3]) { g.beginPath(); g.moveTo(W * f, 0); g.lineTo(W * f, H); g.stroke(); g.beginPath(); g.moveTo(0, H * f); g.lineTo(W, H * f); g.stroke(); }
  g.setLineDash([]); g.fillStyle = 'rgba(220,40,40,.28)'; g.fillRect(0, bandTop * H, W, (bandBottom - bandTop) * H); g.strokeStyle = 'rgba(255,90,90,.95)'; g.lineWidth = 2; g.strokeRect(0, bandTop * H, W, (bandBottom - bandTop) * H);
  g.font = '11px ui-monospace,Menlo,monospace'; g.fillStyle = '#fff'; g.fillText('subtitle band (top 69 %)', 6, bandTop * H + 14);
  const arrowHead = (x, y, a, s = 10) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x - s * Math.cos(a - .45), y - s * Math.sin(a - .45)); g.lineTo(x - s * Math.cos(a + .45), y - s * Math.sin(a + .45)); g.closePath(); g.fill(); };
  const line = (x0, y0, x1, y1, col, w) => { g.strokeStyle = col; g.fillStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); arrowHead(x1, y1, Math.atan2(y1 - y0, x1 - x0), 8 + w); };
  const col = '#ffd23a';
  if (move === 'push-in' || move === 'push-through') { for (const [x, y] of [[26, 70], [W - 26, 70], [26, H * .6], [W - 26, H * .6]]) { const cx = W / 2, cy = H * .38, a = Math.atan2(cy - y, cx - x); line(x, y, x + 52 * Math.cos(a), y + 52 * Math.sin(a), col, 4); } }
  else if (move !== 'static') { let [x0, y0] = arrow.from, dx = arrow.to[0] - x0, dy = arrow.to[1] - y0; const n = Math.hypot(dx, dy);
    if (n < 40) { dx = arrow.move[0] * 100; dy = -arrow.move[1] * 100; const m = Math.hypot(dx, dy) || 1; dx = dx / m * 120; dy = dy / m * 120; if (m < 1e-6) { dx = 0; dy = -100; } }
    else if (n > 260) { dx = dx / n * 260; dy = dy / n * 260; }
    x0 = Math.max(30, Math.min(W - 30, x0)); y0 = Math.max(60, Math.min(H * .6, y0)); line(x0, y0, x0 + dx, y0 + dy, col, 6); if (arrow.dollyRatio < 0.8) for (const [x, y] of [[26, 90], [W - 26, 90]]) line(x, y, x + (W / 2 - x) * .25, y + 30, col, 3); }
  if (story) { g.save(); g.fillStyle = 'rgba(210,30,30,.55)'; for (const poly of story.polys || []) { g.beginPath(); poly.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); }
    for (const [x0, y0, x1, y1] of story.arrows || []) line(x0, y0, x1, y1, '#ffffff', 5);
    g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, H * 0.62, W, 20); g.fillStyle = '#ff9a9a'; g.font = '700 11px ui-monospace,Menlo,monospace'; g.fillText('OVERLAY: ' + story.label, 8, H * 0.62 + 14); g.restore(); }
  if (subj) { g.strokeStyle = '#37e6c8'; g.lineWidth = 3; g.beginPath(); g.arc(subj.x, subj.y, Math.max(6, subj.r), 0, 7); g.stroke(); g.beginPath(); g.moveTo(subj.x - 8, subj.y); g.lineTo(subj.x + 8, subj.y); g.moveTo(subj.x, subj.y - 8); g.lineTo(subj.x, subj.y + 8); g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(0, 0, W, 42); g.fillStyle = '#fff'; g.font = '700 13px ui-monospace,Menlo,monospace'; g.fillText(panelLabel, 8, 16); g.font = '12px ui-monospace,Menlo,monospace'; g.fillText(tag, 8, 33);
};
const REVIEW = path.join(dir, 'review', 'sb', 'v2'); fs.mkdirSync(path.join(REVIEW, 'full'), { recursive: true });
// the one storyboard overlay the engine cannot draw (L09 "You see": arrows from every car to one road that turns solid red): 2D shapes from world points, labelled OVERLAY
const storyOf = p => { const o = p.overlay; if (!o) return null; const P = makeProjector(p.cam, W, H), pr = q => { const s = P.project(q); return [s.x, s.y]; };
  const to = pr(o.to); return { label: o.label, polys: o.road ? [o.road.map(pr)] : [], arrows: o.from.map(q => { const a = pr(q), d = [to[0] - a[0], to[1] - a[1]], n = Math.hypot(...d) || 1, k = Math.max(0, n - 18) / n; return [a[0], a[1], a[0] + d[0] * k, a[1] + d[1] * k]; }) }; };
const t0 = Date.now(), measured = {}, perPanel = [];
for (const p of todo) {
  const ts = Date.now(), { id } = shotOf(p), L = p.lineRow;
  const { browser, page } = await openDemo(STAGE, { w: W, h: H, q: `shot=${id}` });
  await page.evaluate(t => window.render(t), p.tRel);
  const heads = await page.evaluate(() => window.CHAR.heads());
  const headWorld = await page.evaluate(() => { const r = window.CHAR.rig, v = r.J.headCenter.position.clone(); r.J.headCenter.getWorldPosition(v); return [v.x, v.y, v.z]; });
  const clean = path.join(panelsDir, `${p.id}.png`); await page.screenshot({ path: clean, type: 'png' }); await page.screenshot({ path: path.join(REVIEW, 'full', `${p.id}.jpg`), type: 'jpeg', quality: 92 });
  const hero = p.actors[0], hm = headOf(hero, B), hp = heads[0], si = p.subjectInfo;
  // the model's own projection of the hero head, to compare with the engine (printed, written to measured.json)
  const { makeProjector } = await import('./lib.mjs'); const P = makeProjector(p.cam, W, H), mp = P.project(hm.pos);
  measured[p.id] = { headWorld: headWorld.map(v => +v.toFixed(3)), engineHead: { x: +hp.x.toFixed(1), y: +hp.y.toFixed(1), r: +hp.r.toFixed(1) }, modelHead: { x: +mp.x.toFixed(1), y: +mp.y.toFixed(1), r: +(hm.radiusM * mp.pxPerM).toFixed(1) }, errPx: +Math.hypot(hp.x - mp.x, hp.y - mp.y).toFixed(1) };
  measured[p.id].akCenter = await page.evaluate(async () => { const a = window.CHAR.ak; if (!a) return null; const THREE = await import('three'), bx = new THREE.Box3().setFromObject(a), c = bx.getCenter(new THREE.Vector3()); return [c.x, c.y, c.z]; });
  measured[p.id].frame = await measureFrame(page, p, W, H, si && si.kind === 'object' ? p.subject.at : headOf(p.actors.find(x => x.id === (p.speaker || p.actors[0].id)), B).pos, p.tRel, si && si.kind === 'head' && !(p.insert && p.insert.is) ? { x: si.sx * W, y: si.sy * H, r: si.rPx } : null);
  const emphT = L.emphFrac == null ? null : L.start + L.emphFrac * L.sec;
  await page.evaluate(overlay, { W, H, th: 1, bandTop: B.frame.bandTopShare, bandBottom: B.frame.bandBottomShare, move: p.motion.comps.length ? p.move : 'static', story: storyOf(p), arrow: p.arrow, subj: si ? { x: si.sx * W, y: si.sy * H, r: si.rPx } : null,
    panelLabel: `${String(p.no).padStart(2, '0')} ${p.id}  ${p.line}  ${p.size || '-'} / ${p.angle}`, tag: `t ${fmt(L.start + p.atFrac * L.sec)}s (est)  move ${p.move}  emph "${L.emphasis[0] || ''}"${emphT == null ? '' : ' @' + fmt(emphT) + 's'}` });
  await page.screenshot({ path: path.join(panelsDir, `${p.id}-grid.png`), type: 'png' }); await page.screenshot({ path: path.join(REVIEW, `${p.id}.jpg`), type: 'jpeg', quality: 80 });
  await browser.close();
  perPanel.push([p.id, Date.now() - ts]); console.log(`panel ${p.id}  ${Date.now() - ts} ms  model-vs-engine head ${measured[p.id].errPx} px`);
}
closeServer();
const renderMs = Date.now() - t0;
const mfile = path.join(out, 'measured.json'); const prevM = fs.existsSync(mfile) ? readJson(mfile) : {}; fs.writeFileSync(mfile, JSON.stringify({ ...prevM, ...measured }, null, 1));
const hash = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 12);
fs.writeFileSync(path.join(out, 'render-log.txt'), perPanel.map(([i, ms]) => `${i} ${ms} ms`).join('\n') + `\ntotal ${renderMs} ms for ${todo.length} panels\n`);

// ---- fields: one source for the CSV, board.html and tab.html
const { rows, fields: FIELDS, keys: KEYS } = shotRows(D);
const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(out, 'shotlist.csv'), rows.map(r => r.map(q).join(',')).join('\n') + '\n');

// ---- board.html
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const vo = (L) => { let t = esc(L.text); for (const w of L.emphasis) t = t.replace(new RegExp(`\\b${esc(w)}\\b`, 'i'), m => `<mark>${m}</mark>`); return t; };
const fieldRows = (f, p) => KEYS.map(k => `<tr><th data-kw="${k}">${k}</th><td>${k === 'VO' ? vo(p.lineRow) : esc(f[k])}</td></tr>`).join('');
const cards = D.panels.map((p, i) => `<section class="card"><div class="img" onclick="const i=this.firstElementChild;i.src=i.dataset.on==='1'?i.dataset.clean:i.dataset.grid;i.dataset.on=i.dataset.on==='1'?'0':'1'"><img src="panels/${p.id}-grid.png" data-on="1" data-grid="panels/${p.id}-grid.png" data-clean="panels/${p.id}.png" width="${W}" height="${H}" alt="${p.id}"></div><div class="meta"><table>${fieldRows(FIELDS[i], p)}</table></div></section>`).join('\n');
const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Storyboard v2 · ${esc(script.title)}</title><style>
body{font:14px/1.45 system-ui,sans-serif;background:#16161a;color:#e9e9ee;margin:0;padding:24px}h1{margin:0 0 4px}.sub{color:#9a9aa8;margin-bottom:20px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(900px,1fr));gap:16px}.card{display:flex;gap:14px;background:#1f1f26;border-radius:10px;padding:12px}.img{cursor:pointer;flex:none}.img img{display:block;width:240px;height:auto;border-radius:6px}
.meta{flex:1;min-width:0}table{border-collapse:collapse;font-size:12px}th{text-align:left;color:#9a9aa8;padding:1px 10px 1px 0;font:600 11px ui-monospace,Menlo,monospace;white-space:nowrap;vertical-align:top}td{padding:1px 0}mark{background:none;color:#ffd23a;font-weight:700}</style></head><body>
<h1>Storyboard v2 · ${esc(script.title)}</h1><div class="sub">${D.panels.length} panels for ${D.lines.length} lines · Why Toon engine stills (${W}x${H}) · seconds are estimates from the word count (${B.narration.wordsPerSecond} words/s), no voice yet · click an image to switch grid / clean</div>
<div class="grid">${cards}</div></body></html>`;
fs.writeFileSync(path.join(out, 'board.html'), html);
console.log(`board.mjs: ${todo.length} panels rendered in ${(renderMs / 1000).toFixed(1)} s (${(renderMs / 1000 / Math.max(1, todo.length)).toFixed(2)} s a panel); out: ${out}`);
console.log('png sha256[:12]: ' + D.panels.map(p => fs.existsSync(path.join(panelsDir, p.id + '.png')) ? hash(path.join(panelsDir, p.id + '.png')) : '-').join(' '));
process.exit(0);
