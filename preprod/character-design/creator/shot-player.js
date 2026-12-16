// Creator "Phát shot" (Kai 16/12): the WHOLE shot live, every character on its newest lane take, the set and the vehicles, with transport,
// shot / free camera, onion skin, hide toggles and a light mode. The film comes from the picker (?film=<id>); the shot list, scene folder per
// shot (the film's production/animation/player-scenes.json) and hero vehicle versions come from GET /creator-api/shots (serve.mjs, read-only).
// The scene itself plays in an iframe (shot-frame.html + shot-frame.js) that imports the film's own scene.js: nothing here moves a character.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICON = {
  play: '<path d="M6 4l14 8-14 8z"/>', pause: '<path d="M7 4v16M17 4v16"/>', prev: '<path d="M19 20 9 12l10-8zM5 19V5"/>', next: '<path d="m5 4 10 8-10 8zM19 5v14"/>',
  loop: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  cam: '<path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/>', orbit: '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>', ghost: '<path d="M9 10h.01M15 10h.01M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24">${ICON[n]}</svg>`;
const KIND = { taxi: 'Taxi', truck: 'Xe tải', car: 'Ô tô', van: 'Xe van' };
const css = `
#shot.on{color:var(--acc-t);background:var(--acc-bg)}
#sp{position:fixed;inset:0;z-index:40;display:none;grid-template-columns:200px minmax(0,1fr) 300px;grid-template-rows:48px minmax(0,1fr) auto;background:var(--bg);color:var(--txt)}
#sp.open{display:grid}
#sp .hd{grid-column:1/-1;display:flex;align-items:center;gap:8px;padding:0 12px;border-bottom:1px solid var(--line);background:var(--panel)}
#sp .hd b{font:600 15px var(--font)}#sp .hd .grow{flex:1}
#sp .col{background:var(--panel);overflow-y:auto;padding:8px;scrollbar-width:thin}
#sp .col.l{border-right:1px solid var(--line)}#sp .col.r{border-left:1px solid var(--line);padding:8px 12px}
#sp .sh{width:100%;display:grid;grid-template-columns:auto 1fr;gap:0 8px;text-align:left;padding:8px 10px;border:1px solid transparent;border-radius:var(--r);background:none;cursor:pointer;margin-bottom:2px}
#sp .sh:hover{background:var(--hov)}#sp .sh.on{background:var(--acc-bg);border-color:var(--acc);color:var(--acc-t)}
#sp .sh b{font:600 13px var(--font)}#sp .sh span{font:400 12px var(--font);color:var(--dim);text-align:right}#sp .sh small{grid-column:1/-1;font:400 11px var(--font);color:var(--dim)}
#sp .view{position:relative;min-width:0;min-height:0;background:var(--stage)}
#sp iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent}
#sp .ld{position:absolute;inset:0;display:grid;place-items:center;font:500 13px var(--font);letter-spacing:.06em;color:var(--dim);background:#0e0f11d9;text-align:center;padding:24px}#sp .ld[hidden]{display:none}
#sp .ld.bad{color:var(--bad);letter-spacing:0;white-space:pre-wrap;font:12px ui-monospace,monospace}
#sp .fps{position:absolute;right:12px;top:12px;font:600 12px ui-monospace,"SF Mono",monospace;padding:4px 10px;border-radius:999px;background:var(--glass);border:1px solid var(--line);color:var(--ok)}#sp .fps.low{color:var(--bad)}
#sp .sec{padding:12px 0 8px;border-top:1px solid var(--line)}#sp .sec:first-child{border-top:0;padding-top:4px}
#sp .sec h3{margin:0 0 8px;font:600 13px var(--font);display:flex;align-items:center;gap:8px}#sp .sec h3 .grow{flex:1}
#sp .sec h3 button{height:24px;padding:0 8px;font:500 11px var(--font);border:1px solid var(--line2);border-radius:999px;background:none;cursor:pointer;color:var(--dim)}
#sp .row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 8px}
#sp .chip{height:28px;padding:0 10px;font-size:12px}#sp .chip.off{opacity:.45;text-decoration:line-through}
#sp .it{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:6px;cursor:pointer;font:500 12px var(--font)}#sp .it:hover{background:var(--hov)}
#sp .it .ic{width:16px;height:16px;color:var(--acc-t)}#sp .it.off .ic{color:var(--dim)}#sp .it.off b{color:var(--dim);text-decoration:line-through}
#sp .it small{margin-left:auto;font:400 11px var(--font);color:var(--dim);text-align:right}#sp .it small.new{color:#e5a54b}
#sp .lab{font:400 11px var(--font);color:var(--dim);margin:2px 0 8px;line-height:1.45}#sp .lab b{color:var(--txt);font-weight:500}
#sp .tb{grid-column:1/-1;display:flex;align-items:center;gap:6px;padding:8px 12px;border-top:1px solid var(--line);background:var(--panel)}
#sp .tb .btn{height:32px;padding:0 10px;font-size:12px}#sp .tb .btn.sq{padding:0 8px}#sp .tb .sep{width:1px;align-self:stretch;background:var(--line);margin:4px}
#sp .tb input[type=range]{flex:1;min-width:120px;accent-color:var(--acc)}
#sp .frm{font:600 12px ui-monospace,"SF Mono",monospace;min-width:160px;text-align:right}
#sp input[type=range].n{width:90px;accent-color:var(--acc)}#sp select{background:var(--panel2);color:var(--txt);border:1px solid var(--line2);border-radius:6px;font:500 12px var(--font);height:28px;padding:0 6px}
#sp .btn:disabled{opacity:.35}
`;
let el = null, data = null, film = null, frameWin = null, sceneUrl = null, cur = null, uiT = 0;
const U = { veh: {}, playing: false, speed: 1, loop: true, cam: 'shot', light: true, onion: false, n: 3, ghostOf: null, hidden: new Set() };
const $ = s => el.querySelector(s), api = () => frameWin?.SP?.ready ? frameWin.SP.api : null;

function build() {
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  el = document.createElement('div'); el.id = 'sp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Phát shot');
  el.innerHTML = `<div class="hd">${ic('cam')}<b>Phát shot</b><span class="lab" id="spfilm" style="margin:0 0 0 8px"></span><span class="lab" id="spscene" style="margin:0 0 0 12px" title="Cảnh previs dùng để xem diễn xuất, không phải bộ cảnh Stuttgart của bản dựng"></span><span class="grow"></span><span class="lab" id="spmsg" style="margin:0"></span><button class="ibtn" id="spx" title="Đóng (Esc)" aria-label="Đóng">${ic('x')}</button></div>
  <div class="col l" id="spshots" aria-label="Danh sách shot"></div>
  <div class="view"><iframe id="spf" title="Cảnh của shot"></iframe><div class="ld" id="spld">Chọn một shot bên trái</div><div class="fps" id="spfps" title="Số khung vẽ mỗi giây · thời gian vẽ một khung">FPS –</div></div>
  <div class="col r">
   <div class="sec"><h3>Máy quay</h3><div class="row"><button class="btn chip on" id="spcs">${ic('cam')}Máy shot</button><button class="btn chip" id="spco">${ic('orbit')}Tự do</button><button class="btn chip" id="spcr" title="Đặt máy tự do về đúng máy shot ở khung này">${ic('reset')}Đặt lại</button></div></div>
   <div class="sec"><h3>Hiển thị</h3><div class="row"><button class="btn chip on" id="splight" title="Nhẹ: lod-2, không hậu kỳ (GTAO, bloom), tỉ lệ điểm ảnh 1">${ic('bolt')}Nhẹ</button><button class="btn chip" id="spfull" title="Hình đầy đủ: bật lại hậu kỳ như bản render">Hình đầy đủ</button></div></div>
   <div class="sec"><h3>Bóng mờ<span class="grow"></span><button id="spon">Tắt</button></h3>
    <div class="row"><select id="spgof" aria-label="Bóng mờ của nhân vật"></select><input type="range" class="n" id="spn" min="3" max="8" step="1" value="3" aria-label="Số khung trước và sau"><span class="lab" id="spnl" style="margin:0">±3 khung</span></div>
    <div class="lab">Xanh: khung trước · cam: khung sau.</div></div>
   <div class="sec"><h3>Nhân vật<span class="grow"></span><button id="spca">Hiện hết</button></h3><div id="spchars"></div></div>
   <div class="sec"><h3>Xe<span class="grow"></span><button id="spva">Ẩn hết</button></h3><div id="spveh"></div><div id="spcars"></div></div>
  </div>
  <div class="tb"><button class="btn big sq" id="spplay" title="Chạy / dừng (Space)" aria-label="Chạy dừng">${ic('play')}</button><button class="btn sq" id="spprev" title="Lùi 1 khung (←)" aria-label="Lùi một khung">${ic('prev')}</button><button class="btn sq" id="spnext" title="Tới 1 khung (→)" aria-label="Tới một khung">${ic('next')}</button>
   <input type="range" id="spscrub" min="0" max="1" step="1" value="0" aria-label="Kéo khung"><span class="frm" id="spfrm">–</span><span class="sep"></span>
   <button class="btn" data-spd="0.25">0.25×</button><button class="btn" data-spd="0.5">0.5×</button><button class="btn on" data-spd="1">1×</button><span class="sep"></span><button class="btn on" id="sploop">${ic('loop')}Lặp</button></div>`;
  document.body.append(el);
  $('#spx').onclick = () => toggle(false);
  $('#spshots').onclick = e => { const b = e.target.closest('[data-shot]'); if (b) pick(b.dataset.shot); };
  $('#spplay').onclick = () => { U.playing = !U.playing; api()?.play(U.playing); sync(); };
  $('#spprev').onclick = () => { U.playing = false; api()?.step(-1); };
  $('#spnext').onclick = () => { U.playing = false; api()?.step(1); };
  $('#spscrub').oninput = e => { U.playing = false; api()?.play(false); api()?.seek(+e.target.value); };
  for (const b of el.querySelectorAll('[data-spd]')) b.onclick = () => { U.speed = +b.dataset.spd; api()?.speed(U.speed); sync(); };
  $('#sploop').onclick = () => { U.loop = !U.loop; api()?.loop(U.loop); sync(); };
  $('#spcs').onclick = () => { U.cam = 'shot'; api()?.cam('shot'); sync(); };
  $('#spco').onclick = () => { U.cam = 'orbit'; api()?.cam('orbit'); sync(); };
  $('#spcr').onclick = () => { api()?.resetCam(); };
  $('#splight').onclick = () => setLight(true); $('#spfull').onclick = () => setLight(false);
  $('#spon').onclick = () => { U.onion = !U.onion; onion(); };
  $('#spgof').onchange = e => { U.ghostOf = e.target.value; onion(); };
  $('#spn').oninput = e => { U.n = +e.target.value; onion(); };
  $('#spchars').onclick = e => { const b = e.target.closest('[data-hide]'); if (b) hide(b.dataset.hide); };
  $('#spcars').onclick = e => { const b = e.target.closest('[data-hide]'); if (b) hide(b.dataset.hide); };
  $('#spca').onclick = () => { for (const k of [...U.hidden]) if (!k.startsWith('car:')) hide(k, false); };
  $('#spva').onclick = () => { const keys = (cur?.cars || []).map(c => 'car:' + c.i), all = keys.every(k => U.hidden.has(k)); for (const k of keys) hide(k, !all); };
  document.addEventListener('keydown', e => {
    if (!el.classList.contains('open') || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range') return;
    if (e.key === ' ') { e.preventDefault(); $('#spplay').click(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); $('#spprev').click(); } else if (e.key === 'ArrowRight') { e.preventDefault(); $('#spnext').click(); } else if (e.key === 'Escape') toggle(false);
  });
}
const setLight = on => { U.light = on; api()?.light(on); sync(); };
const onion = () => { api()?.onion({ on: U.onion, n: U.n, id: U.ghostOf }); sync(); };
function hide(key, on = !U.hidden.has(key)) { if (on) U.hidden.add(key); else U.hidden.delete(key); api()?.hide(key, on); sync(); }

function shotList() {
  $('#spshots').innerHTML = data.shots.map(s => `<button class="sh${cur?.id === s.id ? ' on' : ''}" data-shot="${s.id}"><b>${s.id}</b><span>${((s.f1 - s.f0) / data.fps).toFixed(1)}s</span>
    <small>khung ${s.f0}–${s.f1 - 1} · ${s.chars.length} người${s.cars.length ? ` · ${s.cars.length} xe` : ''}${s.scene !== data.shots[0].scene && s.scene ? ' · ' + esc(s.scene.split('/').pop()) : ''}</small></button>`).join('');
}
const carsOf = (s, k) => [...new Set(data.shots.filter(x => x.sceneUrl === s.sceneUrl).flatMap(x => x.cars.filter(c => c.kind === k).map(c => c.i)))];
const vehPick = k => { const v = data.vehicles[k]; return U.veh[k] ?? v?.passed?.ver ?? 'previs'; };
async function applyVeh(k) { const v = data.vehicles[k], ver = vehPick(k), m = v?.versions?.find(x => x.ver === ver); await frameWin?.SP.api.heroPick(k, m ? `${data.url}${m.lod1}` : null, carsOf(cur, k)); }
function vehLabel(s) {   // which model each vehicle kind of the shot uses: a hero version that passed its tester, else the scene's own
  const kinds = [...new Set(s.cars.map(c => c.kind))];
  return kinds.map(k => {
    const v = data.vehicles[k], inScene = s.hero[k], n = s.cars.filter(c => c.kind === k).length;
    const use = v?.passed ? `<b>hero ${v.passed.ver}</b> (qua tester)` : inScene ? `<b>bản trong cảnh</b> (hero ${inScene})` : '<b>bản previs của cảnh</b>';
    const why = v && !v.passed ? ` · mới nhất ${v.newest}: ${v.newestStatus ? esc(v.newestStatus) : 'chưa có status'}, chưa qua tester` : '';
    const sel = `<select data-veh="${esc(k)}" aria-label="Bản xe ${esc(k)}"><option value="previs">previs (khối của cảnh)</option>${(v?.versions || []).slice().reverse().map(x => `<option value="${x.ver}"${vehPick(k) === x.ver ? ' selected' : ''}>${x.ver} · ${x.passed ? 'đã qua' : 'đang soát'}</option>`).join('')}</select>`;
    return `<div class="lab">${KIND[k] || esc(k)} ×${n}: ${use}${why}<br>${sel}</div>`;
  }).join('') || '<div class="lab">Shot này không có xe.</div>';
}
function lists() {
  const s = cur; if (!s) return;
  const live = api()?.info().chars || [];
  const chars = s.chars.filter(c => live.includes(c.id) || c.take);
  $('#spchars').innerHTML = chars.map(c => { const k = 'char:' + c.id, t = c.take, newer = t && t.newestOnDisk && t.newestOnDisk > t.ver;
    return `<div class="it${U.hidden.has(k) ? ' off' : ''}" data-hide="${k}" role="button" title="${t ? esc(t.path) : 'không có take trong lane'}">${ic('eye')}<b>${esc(c.id)}</b><small class="${newer ? 'new' : ''}">${t ? `${esc(t.step)} ${t.ver}${newer ? ` · có ${t.newestOnDisk}` : ''}` : 'không có take'}</small></div>`; }).join('')
    + (s.extras ? `<div class="it${U.hidden.has('extras') ? ' off' : ''}" data-hide="extras" role="button">${ic('eye')}<b>Người qua đường</b><small>${s.extras} bộ đồ</small></div>` : '');
  $('#spveh').innerHTML = vehLabel(s);
  const vs = $('#spveh').querySelectorAll('[data-veh]'); for (const e of vs) { if (vehPick(e.dataset.veh) === 'previs') e.value = 'previs'; e.onchange = async () => { U.veh[e.dataset.veh] = e.value; await applyVeh(e.dataset.veh); }; }
  $('#spcars').innerHTML = s.cars.length > 40 ? `<div class="lab">${s.cars.length} xe: dùng "Ẩn hết" / "Hiện hết".</div>` : `<div class="row">${s.cars.map(c => `<button class="btn chip${U.hidden.has('car:' + c.i) ? ' off' : ' on'}" data-hide="car:${c.i}" title="${esc(KIND[c.kind] || c.kind)}">${esc(c.id)}</button>`).join('')}</div>`;
  const g = $('#spgof'); g.innerHTML = chars.filter(c => live.includes(c.id)).map(c => `<option value="${esc(c.id)}"${c.id === U.ghostOf ? ' selected' : ''}>${esc(c.id)}</option>`).join('');
  if (!chars.some(c => c.id === U.ghostOf)) { U.ghostOf = g.value || null; api()?.onion({ id: U.ghostOf }); }
}
function sync() {
  if (!el) return;
  $('#spplay').innerHTML = ic(U.playing ? 'pause' : 'play');
  for (const b of el.querySelectorAll('[data-spd]')) b.classList.toggle('on', +b.dataset.spd === U.speed);
  $('#sploop').classList.toggle('on', U.loop); $('#spcs').classList.toggle('on', U.cam === 'shot'); $('#spco').classList.toggle('on', U.cam === 'orbit'); $('#spcr').disabled = U.cam !== 'orbit';
  $('#splight').classList.toggle('on', U.light); $('#spfull').classList.toggle('on', !U.light);
  $('#spon').textContent = U.onion ? 'Bật' : 'Tắt'; $('#spon').style.color = U.onion ? 'var(--acc-t)' : ''; $('#spnl').textContent = `±${U.n} khung`;
  for (const b of el.querySelectorAll('#spshots [data-shot]')) b.classList.toggle('on', b.dataset.shot === cur?.id);
  for (const b of el.querySelectorAll('[data-hide]')) { const off = U.hidden.has(b.dataset.hide); b.classList.toggle('off', off); if (b.classList.contains('chip')) b.classList.toggle('on', !off); }
  const ok = !!api(); for (const b of el.querySelectorAll('.tb button, .col.r button, .col.r select, .col.r input')) b.disabled = !ok;
}
function onFrame(f) {   // called by the frame on every animation frame; the DOM is written at most ~12 times a second
  const now = performance.now(); if (now - uiT < 80) return; uiT = now;
  if (!cur) return; const sc = $('#spscrub'); if (document.activeElement !== sc) sc.value = Math.round(f.x);
  $('#spfrm').textContent = `khung ${Math.round(f.x)} · ${((f.x - cur.f0) / data.fps).toFixed(2)}s`;
  const fp = $('#spfps'); fp.textContent = `FPS ${f.stat.fps} · ${f.stat.ms} ms`; fp.classList.toggle('low', f.stat.fps > 0 && f.stat.fps < 30);
  if (U.playing !== f.playing) { U.playing = f.playing; sync(); }
}
const loading = (msg, bad = false) => { const l = $('#spld'); l.hidden = !msg; l.textContent = msg || ''; l.classList.toggle('bad', bad); };
function waitFrame() {   // the frame sets SP.ready once the scene module has run (or SP.error); polled, no sleep
  return new Promise((res, rej) => { const t0 = performance.now(); const go = () => { const w = $('#spf').contentWindow, sp = w?.SP;
    if (sp?.ready) return res(w); if (sp?.error || w?.SP_ERROR) return rej(new Error(sp?.error || w.SP_ERROR)); if (performance.now() - t0 > 180000) return rej(new Error('cảnh tải quá 3 phút'));
    setTimeout(go, 250); }; go(); });
}
async function pick(id) {
  const s = data.shots.find(x => x.id === id); if (!s) return;
  if (!s.sceneUrl) return loading('Phim nằm ngoài thư viện: cảnh previs chưa phát được (xem INTEGRATE-player.md).', true);
  cur = s; U.playing = false; shotList(); sync(); $('#spscene').innerHTML = `Cảnh previs diễn xuất: <b>${esc(s.scene.split('/').pop())}</b>`;
  if (sceneUrl !== s.sceneUrl) {
    sceneUrl = s.sceneUrl; frameWin = null; sync(); loading(`ĐANG TẢI CẢNH ${s.scene.split('/').pop()}…`);
    $('#spf').src = `${new URL('shot-frame.html', import.meta.url).href}#scene=${encodeURIComponent(new URL(s.sceneUrl, location.origin).href)}`;
    try { frameWin = await waitFrame(); } catch (e) { frameWin = null; sceneUrl = null; return loading('Lỗi tải cảnh:\n' + e.message, true); }
    if (cur !== s) return;
    const A = frameWin.SP.api; frameWin.SP.onFrame = onFrame;
    A.loop(U.loop); A.speed(U.speed); A.cam(U.cam); await A.light(U.light); for (const k of U.hidden) A.hide(k, true);
    const heroes = Object.entries(data.vehicles).filter(([, v]) => v.passed?.glb).map(([kind, v]) => ({ kind, glb: `${data.url}${v.passed.glb}`, cars: [...new Set(data.shots.filter(x => x.sceneUrl === s.sceneUrl).flatMap(x => x.cars.filter(c => c.kind === kind).map(c => c.i)))] }));
    for (const k of Object.keys(U.veh)) await applyVeh(k);
    if (heroes.length) $('#spmsg').textContent = 'xe hero: ' + JSON.stringify(await A.hero(heroes));
    const info = A.info(), maxI = Math.max(-1, ...data.shots.flatMap(x => x.cars.map(c => c.i)));
    if (info.cars <= maxI) $('#spmsg').textContent = `cảnh có ${info.cars} xe, danh sách cần ${maxI + 1}: nút ẩn xe có thể lệch`;
  }
  loading(null); api().setShot(s.f0, s.f1, data.fps); api().onion({ on: U.onion, n: U.n, id: U.ghostOf });
  const sc = $('#spscrub'); sc.min = s.f0; sc.max = s.f1 - 1; sc.value = s.f0; lists(); onion(); sync();
}

export async function toggle(on = !el?.classList.contains('open')) {
  if (!el) build();
  el.classList.toggle('open', on); document.getElementById('shot')?.classList.toggle('on', on);
  if (!on) { U.playing = false; api()?.play(false); return; }
  film = new URLSearchParams(location.search).get('film');
  if (!film) { loading('Mở Creator với ?film=<id> để phát shot.', true); return; }
  $('#spfilm').textContent = film;
  if (!data) { loading('ĐANG ĐỌC DANH SÁCH SHOT…');
    const scn = new URLSearchParams(location.search).get('scene'), r = await fetch(`/creator-api/shots?film=${encodeURIComponent(film)}${scn ? '&scene=' + encodeURIComponent(scn) : ''}`), j = await r.json(); if (!r.ok) return loading('Lỗi: ' + (j.error || r.status), true);
    data = j; shotList(); loading('Chọn một shot bên trái'); }
  sync();
}
// test + script hooks
window.CREATOR_SHOT = { toggle, pick, get data() { return data; }, get cur() { return cur; }, get frame() { return frameWin; }, get ui() { return { ...U, hidden: [...U.hidden] }; } };
