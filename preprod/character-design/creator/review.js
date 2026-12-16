const Q = new URLSearchParams(location.search), FILM = Q.get('film') || '';
const COLS = [
  { s: 'In Progress', vi: 'đang làm', c: '#d9822b', k: '1' },
  { s: 'In Review', vi: 'chờ soát', c: '#3e63dd', k: '2' },
  { s: 'Retake', vi: 'làm lại', c: '#e5484d', k: '3' },
  { s: 'Approved', vi: 'đã duyệt', c: '#30a46c', k: '4' },
];
const LEG = { passed: 'Approved', review: 'In Review' };
const norm = s => LEG[s] || (COLS.some(c => c.s === s) ? s : 'In Review');
const el = (t, a = {}, ...kids) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) k === 'class' ? e.className = v : k.startsWith('on') ? e[k] = v : e.setAttribute(k, v); for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
const kindColor = { acting: '#8e4ec6', model: '#12a594' };

const MOCK = {
  acting: [
    ['s9', 'braess', '06-polish', 'v002'], ['s9', 'taxi-driver', '05-spline', 'v001'], ['s9', 'trucker', '06-polish', 'v003'],
    ['s11', 'braess', '04-block', 'v001'], ['s11', 'commuter', '06-polish', 'v002'], ['s12', 'braess', '06-polish', 'v004'], ['s12', 'cop', '03-pose', 'v001'],
  ].map(([shot, character, step, version], i) => ({ id: `${shot}/${character}`, shot, character, step, version, format: 'take-v1', dir: '', status: ['In Progress', 'In Review', 'Retake', 'Approved'][i % 4], props: [], vehicle: null, frames: [2600, 2870] })),
  models: [['hero', 'truck', 'v012'], ['hero', 'taxi', 'v006'], ['hero', 'hydrant', 'v003'], ['vehicle-seed', 'bus', 'v002'], ['vehicle-seed', 'van', 'v001']]
    .map(([kind, name, version], i) => ({ id: `${kind}/${name}`, kind, name, version, dir: '', glb: 'model.glb', status: ['In Review', 'Approved', 'In Progress', 'In Review', 'Retake'][i] })),
};
let mocked = false;
async function loadCatalog() {
  try { const r = await fetch(`/creator-api/catalog?film=${encodeURIComponent(FILM)}`); if (!r.ok) throw 0; const j = await r.json(); if (!j || !j.acting) throw 0; return j; }
  catch { mocked = true; return structuredClone(MOCK); }
}
async function postStatus(item, kind, status, note) {
  if (mocked) return true;
  try { const r = await fetch(`/creator-api/status?film=${encodeURIComponent(FILM)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: item.id, kind, status, note }) }); return r.ok; } catch { return false; }
}

function mockCreator() {
  const ls = {}; const T = { fps: 30, frame: 2600, range: [2600, 2870], _t: null, speed: 1,
    play() { this.pause(); this._t = setInterval(() => this.step(1), 1000 / (this.fps * this.speed)); },
    pause() { clearInterval(this._t); this._t = null; },
    seek(f) { this.frame = Math.max(this.range[0], Math.min(this.range[1], f)); emit('frame', this.frame); },
    step(d) { this.seek(this.frame + d); } };
  const emit = (e, v) => (ls[e] || []).forEach(f => f(v));
  const stage = () => { const l = document.getElementById('load'); if (l) l.style.display = 'none'; let c = document.getElementById('rv-mockstage'); if (!c) { c = el('div', { id: 'rv-mockstage', style: 'position:absolute;inset:0;display:grid;place-items:center;font-size:28px;color:var(--dim);pointer-events:none' }); document.getElementById('stage').append(c); } return c; };
  const open = (label, range) => { T.range = range; T.seek(range[0]); stage().textContent = label; setTimeout(() => emit('loaded', label), 50); };
  return { transport: T, on: (e, f) => (ls[e] = ls[e] || []).push(f),
    openActing: id => open(`acting ${id} (mock)`, [2600, 2870]), openShot: id => open(`shot ${id} (mock)`, [2600, 2870]),
    openModel: (id, o) => open(`model ${id} ${o && o.version || ''} (mock)`, [0, 120]) };
}

export async function boot() {
  const css = el('link', { rel: 'stylesheet', href: 'review.css' }); document.head.append(css);
  for (let i = 0; i < 300 && !(window.CREATOR && window.CREATOR.openActing); i++) await new Promise(r => setTimeout(r, 100));
  if (!window.CREATOR || !window.CREATOR.openActing) window.CREATOR = mockCreator();
  const C = window.CREATOR;
  const S = { cat: await loadCatalog(), kind: 'all', shot: 'all', open: null, playing: false, loop: true, speed: 1, shuttle: 0, fpsRead: 0, tab: 'board' };
  const root = el('div', { id: 'review', 'data-mode': 'board' }); document.body.append(root);
  const hasStatus = it => ({ ...it, status: norm(it.status) });
  S.cat.acting = S.cat.acting.map(hasStatus); S.cat.models = S.cat.models.map(hasStatus);
  const items = () => [...S.cat.acting.map(i => ({ ...i, kind: 'acting', _it: i })), ...S.cat.models.map(i => ({ ...i, kind: 'model', _it: i }))];
  const shots = () => [...new Set(S.cat.acting.map(a => a.shot))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const visible = () => items().filter(i => (S.kind === 'all' || S.kind === i.kind) && (S.shot === 'all' || (i.kind === 'acting' && i.shot === S.shot)));
  const toast = m => { const t = el('div', { class: 'rv-toast' }, m); document.body.append(t); setTimeout(() => t.remove(), 2200); };

  const askNote = it => new Promise(res => {
    const ta = el('textarea', { placeholder: 'Ghi chú ngắn: cần sửa gì? (what to fix)', maxlength: 300 });
    const m = el('div', { class: 'rv-modal' }, el('form', { onsubmit: e => { e.preventDefault(); m.remove(); res(ta.value.trim() || 'retake'); } },
      el('h3', {}, `Retake: ${it.id} ${it.version}`), el('p', {}, 'Một ghi chú ngắn cho animator.'), ta,
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'rv-btn', onclick: () => { m.remove(); res(null); } }, 'Cancel'), el('button', { class: 'rv-btn acc' }, 'Send to Retake'))));
    document.body.append(m); ta.focus();
    m.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { m.remove(); res(null); } };
  });
  async function setStatus(it, status) {
    if (it.status === status) return;
    let note = '';
    if (status === 'Retake') { note = await askNote(it); if (note == null) return; }
    const prev = it._it.status; it._it.status = status; it.status = status; render();
    const ok = await postStatus(it, it.kind, status, note);
    if (!ok) { it._it.status = prev; it.status = prev; render(); toast('Could not save status'); } else toast(`${it.id} ${it.version}: ${status}`);
  }

  function card(it) {
    const label = it.kind === 'acting' ? it.character : it.name;
    const sub = it.kind === 'acting' ? `${it.shot} · ${it.step}` : it.kind === 'model' ? (it.kind === 'model' && it._it.kind) : '';
    const c = el('div', { class: 'rv-card', draggable: 'true', title: 'Click to open, drag to move' },
      el('div', { class: 'rv-ico', style: `--k:${kindColor[it.kind]}` }, it.kind === 'acting' ? 'A' : 'M'),
      el('div', { class: 'm' }, el('div', { class: 't' }, label), el('div', { class: 's' }, sub.replace(' · ', ' / '))),
      el('span', { class: 'rv-ver' }, it.version));
    c.ondragstart = e => { e.dataTransfer.setData('text/plain', `${it.kind}|${it.id}`); c.classList.add('drag'); };
    c.ondragend = () => c.classList.remove('drag');
    c.onclick = () => openCard(it);
    return c;
  }

  function renderBoard() {
    const v = visible();
    const sel = el('select', { class: 'rv-sel', onchange: e => { S.shot = e.target.value; render(); } }, el('option', { value: 'all' }, 'All shots'), shots().map(s => el('option', { value: s }, s)));
    sel.value = S.shot;
    const seg = el('div', { class: 'rv-seg' }, [['all', 'All'], ['acting', 'Acting'], ['model', 'Models']].map(([k, n]) => el('button', { class: S.kind === k ? 'on' : '', onclick: () => { S.kind = k; if (k === 'model') S.shot = 'all'; render(); } }, n)));
    const top = el('div', { class: 'rv-top' }, el('h1', {}, 'WHY TOON Review'), tabs(), el('div', { class: 'rv-sp' }), mocked ? el('span', { class: 'rv-mock' }, 'mock data') : null, seg, sel,
      el('button', { class: 'rv-btn', title: 'Light / dark', onclick: () => document.getElementById('theme') && document.getElementById('theme').click() }, 'Theme'));
    const board = el('div', { class: 'rv-board' }, COLS.map(col => {
      const list = el('div', { class: 'rv-list' }), mine = v.filter(i => i.status === col.s);
      mine.forEach(i => list.append(card(i))); if (!mine.length) list.append(el('div', { class: 'rv-empty' }, 'Drop cards here'));
      const c = el('section', { class: 'rv-col', style: `--c:${col.c}` }, el('header', {}, el('b', {}, col.s), el('i', {}, col.vi), el('em', {}, String(mine.length))), list);
      c.ondragover = e => { e.preventDefault(); c.classList.add('over'); }; c.ondragleave = () => c.classList.remove('over');
      c.ondrop = e => { e.preventDefault(); c.classList.remove('over'); const [k, id] = e.dataTransfer.getData('text/plain').split('|'); const it = items().find(i => i.kind === k && i.id === id); if (it) setStatus(it, col.s); };
      return c;
    }));
    root.replaceChildren(top, board);
  }
  const tabs = () => el('div', { class: 'rv-tabs' }, el('button', { class: 'on' }, 'Review board'), el('button', { onclick: () => { S.tab = 'chars'; root.hidden = true; document.body.dataset.rv = 'chars'; showBack(); } }, 'Characters'));
  function showBack() { let b = document.getElementById('rv-back'); if (!b) { b = el('button', { id: 'rv-back', class: 'rv-btn acc', style: 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:60', onclick: () => { b.remove(); root.hidden = false; S.tab = 'board'; render(); } }, 'Review board'); document.body.append(b); } }

  const fmt = f => { const fps = C.transport.fps || 30, s = f / fps; return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${String(Math.floor((s % 1) * 100)).padStart(2, '0')}`; };
  function openCard(it) {
    S.open = it; S.speed = 1; S.shuttle = 0; S.playing = false;
    if (it.kind === 'acting') C.openActing(it.id); else C.openModel(it.id, { version: it.version });
    render();
  }
  function closeCard() { stopShuttle(); try { C.transport.pause(); } catch {} S.open = null; S.playing = false; render(); }

  let shT = null;
  function stopShuttle() { clearInterval(shT); shT = null; S.shuttle = 0; }
  function setSpeed(x) { S.speed = x; try { C.transport.speed = x; C.transport.rate = x; } catch {} if (S.playing) { C.transport.pause(); C.transport.play(); } syncBar(); }
  function togglePlay() { stopShuttle(); S.playing = !S.playing; S.playing ? C.transport.play() : C.transport.pause(); syncBar(); }
  function shuttle(dir) {
    if (dir === 0) { stopShuttle(); S.playing = false; C.transport.pause(); return syncBar(); }
    if (dir > 0 && !shT && !S.playing) { S.playing = true; C.transport.play(); return syncBar(); }
    S.shuttle = S.shuttle && Math.sign(S.shuttle) === dir ? S.shuttle + dir : dir; if (Math.abs(S.shuttle) > 4) S.shuttle = dir * 4;
    if (S.playing) { C.transport.pause(); S.playing = false; }
    clearInterval(shT); const n = Math.abs(S.shuttle); shT = setInterval(() => C.transport.step(dir * n), 1000 / (C.transport.fps || 30)); syncBar();
  }

  let bar = {};
  function renderViewer() {
    const it = S.open, [a, b] = C.transport.range || [0, 100];
    const stat = el('div', { class: 'rv-stat' }, COLS.map(c => el('button', { class: it.status === c.s ? 'on' : '', style: `--c:${c.c}`, onclick: () => { setStatus(it, c.s); } }, c.s, el('kbd', {}, c.k))));
    const top = el('div', { class: 'rv-viewer-top' }, el('button', { class: 'rv-btn', onclick: closeCard }, 'Back to board  Esc'),
      el('div', {}, el('h2', {}, it.kind === 'acting' ? `${it.character} / ${it.shot}` : `${it.name}`), el('div', { class: 'sub' }, it.kind === 'acting' ? `${it.step} ${it.version}` : `${it._it.kind} model`)),
      it.kind === 'model' ? versionPicker(it) : null, el('div', { class: 'rv-sp', style: 'flex:1' }), stat);
    bar.play = el('button', { class: 'ib play', title: 'Play / pause (Space)', onclick: togglePlay }, '▶');
    bar.scrub = el('input', { type: 'range', min: a, max: b, step: 1, value: C.transport.frame || a, oninput: e => { stopShuttle(); C.transport.seek(+e.target.value); } });
    bar.rd = el('span', { class: 'rd' }, '');
    bar.fps = el('span', { class: 'fps' }, '-- fps');
    bar.speed = el('select', { class: 'rv-sel', title: 'Speed', onchange: e => setSpeed(+e.target.value) }, [0.25, 0.5, 1, 2].map(x => el('option', { value: x }, `${x}x`)));
    bar.speed.value = '1';
    bar.loop = el('button', { class: 'ib on', title: 'Loop', onclick: () => { S.loop = !S.loop; syncBar(); } }, '⟲');
    const tb = el('div', { class: 'rv-bar' }, el('button', { class: 'ib', title: 'Back 1 frame (Left)', onclick: () => C.transport.step(-1) }, '◀|'), bar.play,
      el('button', { class: 'ib', title: 'Forward 1 frame (Right)', onclick: () => C.transport.step(1) }, '|▶'), bar.scrub, bar.rd, bar.speed, bar.loop, bar.fps);
    const hint = el('div', { class: 'rv-hint' }, 'Space play  ·  ← → frame  ·  J K L shuttle  ·  1-4 status  ·  Esc back'.replace(/ · /g, '   '));
    root.replaceChildren(top, el('div', { class: 'rv-mid' }), tb, hint); syncBar();
  }
  function versionPicker(it) {
    const all = S.cat.models.filter(m => m.id === it.id), vs = [...new Set([it.version, ...all.map(m => m.version), ...(it._it.versions || [])])].sort().reverse();
    const s = el('select', { class: 'rv-sel', title: 'Version', onchange: e => { it.version = e.target.value; C.openModel(it.id, { version: it.version }); renderViewer(); } }, vs.map(v => el('option', { value: v }, v)));
    s.value = it.version; return s;
  }
  function syncBar() {
    if (!S.open || !bar.play) return;
    const T = C.transport, [a, b] = T.range || [0, 100];
    bar.play.textContent = S.playing ? '❚❚' : '▶'; bar.loop.classList.toggle('on', S.loop);
    bar.scrub.min = a; bar.scrub.max = b; bar.scrub.value = T.frame;
    bar.rd.textContent = `${T.frame} / ${b}  ${fmt(T.frame - a)}`;
    bar.fps.textContent = `${S.fpsRead || 0} / ${T.fps || 30} fps`;
  }
  let n = 0, t0 = performance.now();
  const onFrame = () => {
    n++; const now = performance.now(); if (now - t0 > 500) { S.fpsRead = Math.round(n * 1000 / (now - t0)); n = 0; t0 = now; }
    if (!S.open) return; const T = C.transport, [a, b] = T.range || [0, 100];
    if (T.frame >= b && S.playing) { if (S.loop) T.seek(a); else { S.playing = false; T.pause(); } }
    if (T.frame <= a && S.shuttle < 0 && S.loop) T.seek(b);
    syncBar();
  };
  C.on('frame', onFrame);
  C.on('loaded', () => { if (S.open) { renderViewer(); } });
  C.on('error', e => toast(`Player error: ${e && e.message || e}`));

  addEventListener('keydown', e => {
    if (!S.open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.key !== 'Escape' && e.target.type !== 'range') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key; let used = true;
    if (k === ' ') togglePlay(); else if (k === 'ArrowLeft') { stopShuttle(); C.transport.step(e.shiftKey ? -10 : -1); } else if (k === 'ArrowRight') { stopShuttle(); C.transport.step(e.shiftKey ? 10 : 1); }
    else if (k === 'j' || k === 'J') shuttle(-1); else if (k === 'k' || k === 'K') shuttle(0); else if (k === 'l' || k === 'L') shuttle(1);
    else if (k >= '1' && k <= '4') setStatus(S.open, COLS[+k - 1].s).then(() => { if (S.open) renderViewer(); });
    else if (k === 'Escape') closeCard(); else used = false;
    if (used) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  function render() {
    if (S.open) { root.dataset.mode = 'viewer'; document.body.dataset.rv = 'viewer'; renderViewer(); } else { root.dataset.mode = 'board'; document.body.dataset.rv = 'board'; renderBoard(); }
  }
  window.REVIEW = { state: S, open: id => { const it = items().find(i => i.id === id); if (it) openCard(it); }, render };
  render();
  if (Q.get('rvopen')) window.REVIEW.open(Q.get('rvopen'));
  if (Q.get('rvtheme')) document.documentElement.dataset.theme = Q.get('rvtheme');
}
