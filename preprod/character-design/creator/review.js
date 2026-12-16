import { install } from './creator-api.js';

const FILM = new URLSearchParams(location.search).get('film') || '';
const COLS = [
  { s: 'In Progress', c: '#d9822b', k: '1' },
  { s: 'In Review', c: '#3e63dd', k: '2' },
  { s: 'Retake', c: '#e5484d', k: '3' },
  { s: 'Approved', c: '#30a46c', k: '4' },
];
const DECIDED = new Set(['Retake', 'Approved']);
const STEP = { '01-block': 'Block', '02-pose': 'Pose', '03-pose': 'Pose', '04-spline': 'Spline', '04-block': 'Block', '05-spline': 'Spline', '06-polish': 'Polish' };
const MODEL_KIND = { hero: 'Hero model', 'vehicle-seed': 'Seed car' };
const SPEEDS = [0.1, 0.25, 0.5, 1, 2];
const VIEWS = [['front', 'Front'], ['side', 'Side'], ['3/4', '3/4'], ['top', 'Top']];
const NOTE_MAX = 2000, UNDO_MS = 5000, HEAD_H = 52, BAR_H = 96;
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const ago = iso => { if (!iso) return ''; const s = (Date.now() - Date.parse(iso)) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(iso).toLocaleDateString(); };
const hue = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'testid') e.dataset.testid = v; else if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}

export async function boot() {
  document.head.append(el('link', { rel: 'stylesheet', href: 'review.css' }));
  const C = install(window.CREATOR || (window.CREATOR = {}));
  C.setInsets({ top: 56, bottom: BAR_H });
  const url = new URLSearchParams(location.search);
  const S = {
    tab: ['board', 'chars', 'shots'].includes(url.get('rvtab')) ? url.get('rvtab') : 'board',
    kind: url.get('rvkind') || 'all', shot: url.get('rvshot') || 'all',
    cat: null, loadError: null, open: null, queue: [], speed: store.get('rv.speed', 1), loop: true, ghost: store.get('rv.ghost', true), turntable: false,
    autoNext: store.get('rv.autonext', true), reviewer: store.get('rv.reviewer', 'kai'), help: false, modal: null, stats: false, undo: null,
  };
  const head = el('header', { id: 'rv-head', testid: 'rv-head' }), root = el('div', { id: 'review', 'data-mode': 'board' }), toasts = el('div', { class: 'rv-toasts', 'aria-live': 'polite' });
  document.body.append(head, root, toasts);

  const items = () => !S.cat ? [] : [...S.cat.acting.map(i => ({ ...i, kind: 'acting', title: `${i.shot} ${i.character}`, group: i.shot })), ...S.cat.models.map(i => ({ ...i, kind: 'model', mkind: i.kind, title: i.name, group: 'models' }))];
  const order = list => list.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'acting' ? -1 : 1) || natural(a.group, b.group) || natural(a.title, b.title));
  const shots = () => [...new Set((S.cat?.acting || []).map(a => a.shot))].sort(natural);
  const visible = () => order(items().filter(i => (S.kind === 'all' || S.kind === i.kind) && (S.shot === 'all' || (i.kind === 'acting' && i.shot === S.shot))));
  const find = id => items().find(i => i.id === id);
  const raw = it => (it.kind === 'model' ? S.cat.models : S.cat.acting).find(x => x.id === it.id);
  const posterKey = it => `rv.poster:${FILM}:${it.id}@${it.version}`;
  const isNew = it => it.reviewedVersion && it.reviewedVersion !== it.version;

  function toast(msg, { bad = false, action = null, ms = bad ? 8000 : 2600 } = {}) {
    const t = el('div', { class: `rv-toast${bad ? ' bad' : ''}`, role: bad ? 'alert' : 'status', testid: bad ? 'rv-toast-error' : 'rv-toast' }, el('span', {}, msg));
    if (action) t.append(el('button', { class: 'rv-btn sm', testid: 'rv-undo', onclick: () => { t.remove(); action.run(); } }, action.label));
    t.append(el('button', { class: 'rv-x', 'aria-label': 'Dismiss', onclick: () => t.remove() }, '×'));
    toasts.append(t); setTimeout(() => t.remove(), ms); return t;
  }

  async function loadCatalog() {
    try {
      if (!FILM) throw new Error('No film in the URL. Open the page with ?film=<id>.');
      const r = await fetch(`/creator-api/catalog?film=${encodeURIComponent(FILM)}`), j = await r.json().catch(() => null);
      if (!r.ok || !j?.acting) throw new Error(j?.error || `catalog: HTTP ${r.status}`);
      S.cat = j; S.loadError = null;
    } catch (e) { S.cat = null; S.loadError = String(e.message || e); }
  }

  async function postStatus(it, status, note, by) {
    const r = await fetch(`/creator-api/status?film=${encodeURIComponent(FILM)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: it.id, kind: it.kind, status, note, by }) });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
    return j;
  }

  let writing = Promise.resolve();
  function setStatus(id, status, { note = '', by = S.reviewer, undoable = true } = {}) {
    const it = find(id);
    if (!it) return Promise.reject(new Error(`No review item "${id}"`));
    if (!COLS.some(c => c.s === status)) return Promise.reject(new Error(`Unknown status "${status}"`));
    note = String(note || '').trim();
    if (status === 'Retake' && !note) return Promise.reject(new Error('A Retake needs a note that says what to fix'));
    if (note.length > NOTE_MAX) return Promise.reject(new Error(`The note is ${note.length} characters; the limit is ${NOTE_MAX}`));
    if (it.status === status && it.note === note) return Promise.resolve({ unchanged: true });
    const r = raw(it), prev = { status: r.status, note: r.note, by: r.by, at: r.at, reviewedVersion: r.reviewedVersion };
    Object.assign(r, { status, note, by, at: new Date().toISOString(), reviewedVersion: it.version }); render();
    const job = writing.then(() => postStatus(it, status, note, by)).then(rec => {
      Object.assign(r, { status: rec.status, note: rec.note, by: rec.by, at: rec.at, reviewedVersion: rec.version }); render();
      if (undoable) {
        S.undo = { id, prev };
        toast(`${it.title} ${it.version}: ${status}`, { ms: UNDO_MS, action: { label: 'Undo', run: () => undo() } });
      }
      return rec;
    }, e => { Object.assign(r, prev); render(); toast(`Could not save status of ${it.title}: ${e.message}`, { bad: true }); throw e; });
    writing = job.catch(() => {});
    return job;
  }
  function undo() {
    const u = S.undo; if (!u) return Promise.resolve(null); S.undo = null;
    return setStatus(u.id, u.prev.status, { note: u.prev.status === 'Retake' ? u.prev.note || 'retake (restored by undo)' : '', undoable: false }).then(rec => { toast(`Undone: ${find(u.id).title} is ${u.prev.status} again`); return rec; });
  }

  function askNote(it) {
    return new Promise(res => {
      const f = C.transport.ready && S.open?.kind === 'acting' ? C.transport.frame - C.transport.range[0] + 1 : null;
      const ta = el('textarea', { testid: 'rv-note', placeholder: 'What should the animator fix?', maxlength: NOTE_MAX, rows: 4, 'aria-label': 'Retake note' });
      const count = el('span', { class: 'rv-count', testid: 'rv-note-count' }, `0 / ${NOTE_MAX}`);
      const tag = f != null ? el('label', { class: 'rv-check' }, el('input', { type: 'checkbox', checked: true, testid: 'rv-note-frame' }), ` Start with "frame ${f}:"`) : null;
      const send = el('button', { class: 'rv-btn danger', type: 'submit', disabled: true, testid: 'rv-note-send' }, 'Send to Retake');
      const close = v => { S.modal = null; m.remove(); res(v); };
      const form = el('form', { onsubmit: e => { e.preventDefault(); const t = ta.value.trim(); if (!t) return; close(tag?.querySelector('input').checked ? `frame ${f}: ${t}` : t); } },
        el('h3', {}, `Retake ${it.title} ${it.version}`), el('p', {}, 'A Retake needs a note. The animator reads it in the dailies.'), ta,
        el('div', { class: 'row' }, tag, el('span', { class: 'rv-sp' }), count),
        el('div', { class: 'row end' }, el('button', { type: 'button', class: 'rv-btn', testid: 'rv-note-cancel', onclick: () => close(null) }, 'Cancel'), send));
      ta.oninput = () => { const n = ta.value.length; count.textContent = `${n} / ${NOTE_MAX}`; count.classList.toggle('max', n >= NOTE_MAX); send.disabled = !ta.value.trim(); };
      const m = el('div', { class: 'rv-modal', role: 'dialog', 'aria-modal': 'true', testid: 'rv-note-dialog' }, form);
      S.modal = { cancel: () => close(null), submit: () => form.requestSubmit() };
      document.body.append(m); ta.focus();
    });
  }
  async function decide(it, status) {
    if (S.modal) return;
    if (it.kind === 'model' && S.open?.id === it.id && S.open.viewVersion && S.open.viewVersion !== it.version) { toast(`Status applies to the latest version ${it.version}. Switch back to ${it.version} to decide.`, { bad: true }); return; }
    let note = '';
    if (status === 'Retake') { note = await askNote(it); if (note == null) return; }
    try { await setStatus(it.id, status, { note }); } catch { return; }
    if (S.open?.id === it.id && S.autoNext && DECIDED.has(status)) setTimeout(() => { if (S.open?.id === it.id && !S.modal) step(1); }, 450);
  }

  function setUrl(push) {
    const q = new URLSearchParams(location.search);
    const set = (k, v, def) => v && v !== def ? q.set(k, v) : q.delete(k);
    set('rvtab', S.tab, 'board'); set('rvkind', S.kind, 'all'); set('rvshot', S.shot, 'all'); set('rvopen', S.open?.id, null);
    const u = `?${q}`; if (u === location.search) return;
    history[push ? 'pushState' : 'replaceState'](null, '', u);
  }
  function setFilter(kind = S.kind, shot = S.shot) {
    S.kind = kind; S.shot = kind === 'model' ? 'all' : shot; setUrl(false); render();
  }

  function themeToggle(want) {
    const now = document.documentElement.dataset.theme || 'dark', next = want || (now === 'dark' ? 'light' : 'dark');
    if (next === now) return;
    if (window.CREATOR?.KIT) { document.getElementById('theme')?.click(); return; }
    const k = 'creator.layout.v1', v = store.get(k, {}); v.theme = next; store.set(k, v); document.documentElement.dataset.theme = next;
  }

  function header() {
    const all = items(), done = all.filter(i => DECIDED.has(i.status)).length;
    const tabs = el('nav', { class: 'rv-tabs', 'aria-label': 'Views' }, [['board', 'Review'], ['shots', 'Shots'], ['chars', 'Characters']].map(([k, n]) =>
      el('button', { class: S.tab === k ? 'on' : '', testid: `rv-tab-${k}`, 'aria-current': S.tab === k ? 'page' : null, onclick: () => setTab(k) }, n)));
    const prog = S.cat && S.tab === 'board' ? el('div', { class: 'rv-prog', testid: 'rv-progress', title: COLS.map(c => `${c.s}: ${all.filter(i => i.status === c.s).length}`).join(', ') },
      el('b', {}, `${done}/${all.length} reviewed`),
      el('div', { class: 'rv-stack' }, COLS.map(c => { const n = all.filter(i => i.status === c.s).length; return n ? el('i', { style: `--c:${c.c};flex:${n}` }) : null; })),
      el('span', {}, `${all.filter(i => i.status === 'Approved').length} approved`)) : null;
    head.replaceChildren(...[el('div', { class: 'rv-brand' }, 'WHY TOON'), tabs, prog, el('span', { class: 'rv-sp' }),
      el('button', { class: 'rv-icon', testid: 'rv-help-open', title: 'Keyboard shortcuts (?)', 'aria-label': 'Keyboard shortcuts', onclick: () => help(true) }, '?'),
      el('button', { class: 'rv-icon', testid: 'rv-theme', title: 'Light / dark theme', 'aria-label': 'Toggle theme', onclick: () => { themeToggle(); header(); } }, document.documentElement.dataset.theme === 'light' ? '☾' : '☀')].filter(Boolean));
  }

  function poster(it) {
    const src = it.kind === 'model' ? (it.poster ? `/creator-film/${encodeURIComponent(FILM)}/${it.poster}` : null) : store.get(posterKey(it), null);
    if (src) return el('img', { class: 'rv-poster', src, alt: '', loading: 'lazy' });
    const label = it.kind === 'model' ? it.name.replace(/^car-seed-/, 'seed ').slice(0, 8) : it.character.replace(/[-_]/g, ' ').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    return el('div', { class: 'rv-poster ph', style: `--h:${hue(it.kind === 'model' ? it.name : it.character)}` }, label);
  }
  function card(it) {
    const sub = it.kind === 'acting' ? `${STEP[it.step] || it.step}${it.format === 'legacy' ? ' (legacy)' : ''}` : MODEL_KIND[it.mkind] || it.mkind;
    const who = it.at ? `${it.by || 'unknown'}, ${ago(it.at)}` : null;
    const c = el('button', { class: 'rv-card', draggable: 'true', style: `--c:${COLS.find(x => x.s === it.status).c}`, testid: `rv-card-${it.id}`, 'data-id': it.id, 'data-status': it.status, title: 'Open to review. Drag to another column to change status.', onclick: () => openCard(it.id) },
      poster(it),
      el('span', { class: 'm' }, el('span', { class: 't' }, it.title), el('span', { class: 's' }, sub, who ? ` · ${who}` : ''), it.note && it.status === 'Retake' ? el('span', { class: 'n' }, it.note) : null),
      el('span', { class: 'rv-tags' }, el('span', { class: 'rv-ver' }, it.version), isNew(it) ? el('span', { class: 'rv-new', title: `Last reviewed ${it.reviewedVersion}` }, 'NEW') : null));
    c.ondragstart = e => { drag = it.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it.id); c.classList.add('drag'); };
    c.ondragend = () => { drag = null; c.classList.remove('drag'); root.querySelectorAll('.rv-col.over').forEach(x => x.classList.remove('over')); };
    return c;
  }

  let drag = null;
  root.addEventListener('dragover', e => { if (!drag) return; e.preventDefault(); const col = e.target.closest('.rv-col'); e.dataTransfer.dropEffect = col ? 'move' : 'none'; root.querySelectorAll('.rv-col').forEach(x => x.classList.toggle('over', x === col)); });
  root.addEventListener('drop', e => {
    if (!drag) return; e.preventDefault();
    const id = drag, col = e.target.closest('.rv-col'); drag = null; root.querySelectorAll('.rv-col.over').forEach(x => x.classList.remove('over'));
    if (!col) return toast('Drop the card onto a column to change its status.');
    const it = find(id); if (it.status === col.dataset.status) return toast(`${it.title} is already ${it.status}.`);
    decide(it, col.dataset.status);
  });

  function filters() {
    const all = items(), n = k => all.filter(i => k === 'all' || i.kind === k).length;
    const kind = el('div', { class: 'rv-seg', role: 'group', 'aria-label': 'Kind' }, [['all', 'All'], ['acting', 'Acting'], ['model', 'Models']].map(([k, label]) =>
      el('button', { class: S.kind === k ? 'on' : '', 'aria-pressed': String(S.kind === k), testid: `rv-kind-${k}`, onclick: () => setFilter(k, S.shot) }, label, el('em', {}, String(n(k))))));
    const shotChips = el('div', { class: 'rv-shots', role: 'group', 'aria-label': 'Shot' }, el('button', { class: S.shot === 'all' ? 'on' : '', testid: 'rv-shot-all', disabled: S.kind === 'model', onclick: () => setFilter(S.kind === 'model' ? 'all' : S.kind, 'all') }, 'All shots'),
      shots().map(s => { const list = S.cat.acting.filter(a => a.shot === s), d = list.filter(a => DECIDED.has(a.status)).length;
        return el('button', { class: `${S.shot === s ? 'on' : ''}${d === list.length ? ' done' : ''}`, testid: `rv-shot-${s}`, disabled: S.kind === 'model', title: S.kind === 'model' ? 'Models have no shot' : `${d} of ${list.length} reviewed`, onclick: () => setFilter(S.kind === 'model' ? 'all' : S.kind, s) }, s, el('em', {}, `${d}/${list.length}`)); }));
    return el('div', { class: 'rv-filters' }, kind, shotChips);
  }

  function renderBoard() {
    if (S.loadError) {
      root.replaceChildren(el('div', { class: 'rv-banner', role: 'alert', testid: 'rv-load-error' }, el('b', {}, 'The review catalog could not be loaded.'), el('span', {}, S.loadError), el('span', {}, 'Nothing is shown and no status can be changed until it loads.'),
        el('button', { class: 'rv-btn acc', testid: 'rv-retry', onclick: async () => { await loadCatalog(); render(); } }, 'Retry')));
      return;
    }
    if (!S.cat) { root.replaceChildren(el('div', { class: 'rv-loading', testid: 'rv-board-loading' }, el('i', { class: 'rv-spin' }), 'Loading review catalog…')); return; }
    const v = visible();
    const board = el('div', { class: 'rv-board', testid: 'rv-board' }, COLS.map(col => {
      const mine = v.filter(i => i.status === col.s), list = el('div', { class: 'rv-list' });
      let g = null;
      for (const it of mine) { if (it.group !== g) { g = it.group; list.append(el('div', { class: 'rv-group' }, g === 'models' ? 'Models' : g.toUpperCase(), el('em', {}, String(mine.filter(x => x.group === g).length)))); } list.append(card(it)); }
      if (!mine.length) list.append(el('div', { class: 'rv-empty' }, v.length ? `Nothing ${col.s.toLowerCase()} here. Drag a card here or press ${col.k} in the viewer.` : ''));
      return el('section', { class: 'rv-col', style: `--c:${col.c}`, 'data-status': col.s, testid: `rv-col-${col.s.toLowerCase().replace(' ', '-')}` },
        el('header', {}, el('b', {}, col.s), el('em', { testid: `rv-count-${col.s.toLowerCase().replace(' ', '-')}` }, String(mine.length))), list);
    }));
    const empty = !v.length ? el('div', { class: 'rv-banner soft', testid: 'rv-filter-empty' }, el('span', {}, 'No cards match this filter.'), el('button', { class: 'rv-btn', onclick: () => setFilter('all', 'all') }, 'Show all')) : null;
    root.replaceChildren(...[filters(), empty, board].filter(Boolean));
  }

  let bar = {};
  function navList() { const q = S.queue.length ? S.queue : visible().map(i => i.id); return q; }
  function step(d) {
    const q = navList(), i = q.indexOf(S.open?.id); if (!q.length) return;
    const n = q[(i + d + q.length) % q.length]; if (n && n !== S.open?.id) openCard(n, { keepQueue: true });
  }
  function openCard(id, { keepQueue = false, push = true } = {}) {
    const it = find(id); if (!it) { toast(`No review item "${id}"`, { bad: true }); return false; }
    if (!keepQueue || !S.queue.includes(id)) S.queue = visible().map(i => i.id);
    if (!S.queue.includes(id)) S.queue = [id, ...S.queue];
    S.open = { id, kind: it.kind, viewVersion: it.version, t0: performance.now() };
    if (it.kind === 'acting') C.openActing(id, it); else C.openModel(id, { version: it.version });
    setUrl(push); render(); return true;
  }
  function closeCard({ push = true } = {}) {
    if (!S.open) return; C.transport.pause(); C.closeStage(); S.open = null; S.queue = []; setUrl(push); render();
    requestAnimationFrame(() => root.querySelector('.rv-card:focus-visible, .rv-card')?.blur());
  }

  function renderViewer() {
    const it = find(S.open.id), q = navList(), pos = q.indexOf(it.id) + 1, model = it.kind === 'model', st = C.stageState;
    const statBtns = el('div', { class: 'rv-stat', role: 'group', 'aria-label': 'Status' }, COLS.map(c => el('button', { class: it.status === c.s ? 'on' : '', style: `--c:${c.c}`, 'aria-pressed': String(it.status === c.s), testid: `rv-status-${c.s.toLowerCase().replace(' ', '-')}`, onclick: () => decide(it, c.s) }, c.s, el('kbd', {}, c.k))));
    const meta = model ? `${MODEL_KIND[it.mkind] || it.mkind} · ${S.open.viewVersion}` : `${STEP[it.step] || it.step} · ${it.version}${it.format === 'legacy' ? ' · legacy take' : ''}`;
    const last = it.at ? el('div', { class: 'rv-last', testid: 'rv-last-decision', title: it.note || '' }, `${it.status} by ${it.by || 'unknown'}, ${ago(it.at)}${it.note ? `: ${it.note}` : ''}`) : null;
    const top = el('div', { class: 'rv-viewer-top', testid: 'rv-viewer-top' },
      el('button', { class: 'rv-btn', testid: 'rv-back', title: 'Back to the board (Esc)', onclick: () => closeCard() }, '‹ Board'),
      el('div', { class: 'rv-nav' }, el('button', { class: 'rv-icon', testid: 'rv-prev', title: 'Previous ([)', 'aria-label': 'Previous', onclick: () => step(-1) }, '‹'), el('span', { testid: 'rv-pos' }, `${pos} / ${q.length}`), el('button', { class: 'rv-icon', testid: 'rv-next', title: 'Next (])', 'aria-label': 'Next', onclick: () => step(1) }, '›')),
      el('div', { class: 'rv-title' }, el('h2', {}, it.title, isNew(it) ? el('span', { class: 'rv-new' }, 'NEW') : null), el('div', { class: 'rv-sub' }, meta), last),
      model ? versionPicker(it) : null, el('span', { class: 'rv-sp' }),
      el('label', { class: 'rv-check', title: 'After Approved or Retake, open the next card' }, el('input', { type: 'checkbox', checked: S.autoNext, testid: 'rv-autonext', onchange: e => { S.autoNext = e.target.checked; store.set('rv.autonext', S.autoNext); } }), ' Auto-next'),
      statBtns,
      el('button', { class: 'rv-icon', testid: 'rv-help-open', title: 'Keyboard shortcuts (?)', 'aria-label': 'Keyboard shortcuts', onclick: () => help(true) }, '?'));
    const views = el('div', { class: 'rv-views', role: 'group', 'aria-label': 'Camera' }, VIEWS.map(([k, n]) => el('button', { class: 'rv-btn sm', testid: `rv-view-${k.replace('/', '')}`, onclick: () => C.setView(k) }, n)),
      el('button', { class: 'rv-btn sm', testid: 'rv-view-frame', title: 'Frame the character at this frame (F)', onclick: () => C.setView('frame') }, 'Frame'));
    const overlay = st.status === 'loading' ? el('div', { class: 'rv-stage-msg', testid: 'rv-stage-loading' }, el('i', { class: 'rv-spin' }), el('span', {}, `Loading ${it.title}…`), bar.elapsed = el('small', {}, ''))
      : st.status === 'error' ? el('div', { class: 'rv-stage-msg bad', role: 'alert', testid: 'rv-stage-error' }, el('b', {}, `${it.title} could not be shown`), el('pre', {}, String(st.error).slice(0, 600)),
        el('div', { class: 'row' }, el('button', { class: 'rv-btn acc', testid: 'rv-stage-retry', onclick: () => openCard(it.id, { keepQueue: true, push: false }) }, 'Retry'), el('button', { class: 'rv-btn', onclick: () => closeCard() }, 'Back to board'))) : null;
    const ready = st.status === 'ready';
    bar = { elapsed: bar.elapsed };
    let tb;
    if (model) {
      tb = el('div', { class: 'rv-bar', testid: 'rv-transport' }, views,
        el('span', { class: 'rv-sp' }),
        el('button', { class: `rv-btn${S.turntable ? ' on' : ''}`, testid: 'rv-turntable', 'aria-pressed': String(S.turntable), disabled: !ready, title: 'Spin the model (T). Dragging pauses the spin.', onclick: () => { S.turntable = !S.turntable; C.setTurntable(S.turntable); renderViewer(); } }, 'Turntable'));
    } else {
      bar.play = el('button', { class: 'rv-btn acc play', testid: 'rv-play', disabled: !ready, title: 'Play / pause (Space)', 'aria-label': 'Play or pause', onclick: togglePlay }, '▶');
      bar.scrub = el('input', { type: 'range', class: 'rv-scrub', testid: 'rv-scrub', 'aria-label': 'Timeline', disabled: !ready, step: 1, oninput: e => C.transport.seek(+e.target.value) });
      bar.rd = el('span', { class: 'rd', testid: 'rv-timecode' }, '');
      bar.speed = el('div', { class: 'rv-seg sm', role: 'group', 'aria-label': 'Speed' }, SPEEDS.map(x => el('button', { class: S.speed === x ? 'on' : '', testid: `rv-speed-${x}`, 'aria-pressed': String(S.speed === x), onclick: () => setSpeed(x) }, `${x}×`)));
      bar.fps = S.stats ? el('span', { class: 'rv-fps', testid: 'rv-fps' }, '') : null;
      tb = el('div', { class: 'rv-bar', testid: 'rv-transport' },
        el('div', { class: 'row' }, el('button', { class: 'rv-icon', testid: 'rv-step-back', disabled: !ready, title: 'Back 1 frame (←, Shift ← 10)', 'aria-label': 'Back one frame', onclick: () => C.transport.step(-1) }, '◀|'), bar.play,
          el('button', { class: 'rv-icon', testid: 'rv-step-fwd', disabled: !ready, title: 'Forward 1 frame (→, Shift → 10)', 'aria-label': 'Forward one frame', onclick: () => C.transport.step(1) }, '|▶'), bar.scrub, bar.rd),
        el('div', { class: 'row' }, views, el('span', { class: 'rv-sp' }), bar.fps, bar.speed,
          el('button', { class: `rv-btn sm${S.loop ? ' on' : ''}`, testid: 'rv-loop', 'aria-pressed': String(S.loop), onclick: () => { S.loop = !S.loop; C.setLoop(S.loop); renderViewer(); } }, 'Loop'),
          it.vehicle || C.stageState.info?.vehicles?.length ? el('button', { class: `rv-btn sm${S.ghost ? ' on' : ''}`, testid: 'rv-ghost', 'aria-pressed': String(S.ghost), title: 'See through the vehicle (V)', onclick: () => { S.ghost = !S.ghost; store.set('rv.ghost', S.ghost); C.setGhost(S.ghost); renderViewer(); } }, 'Ghost vehicle') : null));
    }
    root.replaceChildren(top, el('div', { class: 'rv-mid' }, overlay), tb); syncBar();
  }
  function versionPicker(it) {
    const vs = it.versions?.length ? it.versions : [it.version];
    const s = el('select', { class: 'rv-sel', testid: 'rv-version', title: 'Version', onchange: e => { S.open.viewVersion = e.target.value; C.openModel(it.id, { version: e.target.value }); renderViewer(); } }, vs.map(v => el('option', { value: v }, v === it.version ? `${v} (latest)` : v)));
    s.value = S.open.viewVersion; return s;
  }
  const fmt = (f, fps) => { const s = Math.max(0, f) / fps; return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${String(Math.floor((s % 1) * 100)).padStart(2, '0')}`; };
  function syncBar() {
    if (!S.open || !bar.play || !C.transport.ready) return;
    const T = C.transport, [a, b] = T.range, f = T.frame, fps = T.fps || 30;
    bar.play.textContent = T.playing ? '❚❚' : '▶';
    bar.scrub.min = a; bar.scrub.max = b; if (document.activeElement !== bar.scrub || !T.playing) bar.scrub.value = f;
    bar.rd.textContent = `frame ${f - a + 1} / ${b - a + 1}  ${fmt(f - a, fps)}  shot ${f}`;
    if (bar.fps) bar.fps.textContent = T.stat ? `${T.stat.fps} fps · ${T.stat.ms} ms` : '';
  }
  function setSpeed(x) { S.speed = x; store.set('rv.speed', x); C.transport.speed = x; if (S.open) renderViewer(); }
  function togglePlay() { const T = C.transport; if (!T.ready || S.open?.kind !== 'acting') return; T.playing ? T.pause() : T.play(); syncBar(); }

  let lastSync = 0;
  C.on('frame', () => {
    if (!S.open || S.open.kind !== 'acting') return;
    const now = performance.now(); if (now - lastSync > 30 || !C.transport.playing) { lastSync = now; syncBar(); }
  });
  C.on('loading', () => { if (S.open) renderViewer(); });
  C.on('loaded', () => {
    if (!S.open) return;
    C.transport.speed = S.speed; C.setLoop(S.loop); if (S.ghost) C.setGhost(true); if (S.turntable) C.setTurntable(true);
    renderViewer();
    const it = find(S.open.id), id = it.id;
    setTimeout(() => { if (S.open?.id !== id) return; const d = C.snapshot(192); if (d) { store.set(posterKey(it), d); } }, 400);
  });
  C.on('error', () => { if (S.open) renderViewer(); });
  setInterval(() => { if (S.open && C.stageState.status === 'loading' && bar.elapsed) bar.elapsed.textContent = `${((performance.now() - C.stageState.since) / 1000).toFixed(1)} s`; }, 200);

  const KEYS = [
    ['Board', [['Enter', 'Open the focused card'], ['?', 'This help'], ['Drag a card', 'Change status (the viewer is the main way)']]],
    ['Viewer', [['1 2 3 4', 'Set In Progress, In Review, Retake, Approved (Undo for 5 s)'], ['[  ]', 'Previous / next card in the filter'], ['Space', 'Play / pause'], ['← →', 'Step 1 frame (Shift: 10)'], ['J K L', 'Step back / pause / play'], ['F', 'Frame the character'], ['C', 'Next camera angle'], ['V', 'Ghost vehicle'], ['T', 'Turntable (models)'], ['I', 'Show FPS'], ['Esc', 'Close the top layer: help, note, then the viewer']]],
  ];
  function help(on) {
    S.help = on; document.getElementById('rv-help')?.remove(); if (!on) return;
    const name = el('input', { class: 'rv-in', value: S.reviewer, testid: 'rv-reviewer', 'aria-label': 'Reviewer name', maxlength: 40, onchange: e => { S.reviewer = e.target.value.trim() || 'kai'; store.set('rv.reviewer', S.reviewer); } });
    document.body.append(el('div', { id: 'rv-help', class: 'rv-modal', role: 'dialog', 'aria-modal': 'true', testid: 'rv-help', onclick: e => { if (e.target.id === 'rv-help') help(false); } },
      el('form', { onsubmit: e => { e.preventDefault(); help(false); } }, el('h3', {}, 'Keyboard shortcuts'),
        KEYS.map(([t, rows]) => el('div', { class: 'rv-keys' }, el('h4', {}, t), rows.map(([k, d]) => el('div', {}, el('kbd', {}, k), el('span', {}, d))))),
        el('label', { class: 'rv-field' }, 'Decisions are saved as', name),
        el('div', { class: 'row end' }, el('button', { class: 'rv-btn acc', testid: 'rv-help-close' }, 'Close')))));
  }

  function setTab(t, { push = true } = {}) {
    if (t === S.tab && !S.open) return;
    if (S.open) closeCard({ push: false });
    const was = S.tab; S.tab = t;
    if (was === 'shots' && t !== 'shots') window.CREATOR_SHOT?.toggle(false);
    if (t === 'shots') import('./shot-player.js').then(m => m.toggle(true));
    setUrl(push); render();
  }
  document.addEventListener('keydown', e => { if (S.tab === 'shots' && !S.open) e.stopPropagation(); });
  addEventListener('creator-shot', e => { if (!e.detail.open && S.tab === 'shots') setTab('board'); });

  function render() {
    const mode = S.open ? 'viewer' : S.tab;
    root.dataset.mode = mode; document.body.dataset.rv = mode; root.hidden = mode === 'chars' || mode === 'shots';
    header();
    if (mode === 'viewer') renderViewer(); else if (mode === 'board') renderBoard();
  }

  addEventListener('popstate', () => {
    const q = new URLSearchParams(location.search), id = q.get('rvopen'), tab = q.get('rvtab') || 'board';
    S.kind = q.get('rvkind') || 'all'; S.shot = q.get('rvshot') || 'all';
    if (id && id !== S.open?.id) { if (S.tab !== 'board') setTab('board', { push: false }); openCard(id, { push: false }); }
    else if (!id && S.open) closeCard({ push: false });
    if (tab !== S.tab) setTab(tab, { push: false }); else render();
  });

  const typing = t => /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'range' && t.type !== 'checkbox';
  addEventListener('keydown', e => {
    const k = e.key;
    if (S.help) { if (k === 'Escape' || k === '?') { help(false); e.preventDefault(); } if (!typing(e.target)) e.preventDefault(); e.stopPropagation(); return; }
    if (S.modal) { if (k === 'Escape') { S.modal.cancel(); e.preventDefault(); } else if (k === 'Enter' && (e.metaKey || e.ctrlKey)) { S.modal.submit(); e.preventDefault(); } e.stopPropagation(); return; }
    if (S.tab === 'chars' && !S.open) return;
    if (S.tab === 'shots' && !S.open) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (typing(e.target)) { if (k === 'Escape') e.target.blur(); e.stopPropagation(); return; }
    let used = true;
    if (k === '?') help(true);
    else if (!S.open) used = false;
    else {
      const T = C.transport, it = find(S.open.id);
      if (k === 'Escape') closeCard();
      else if (k === '[') step(-1); else if (k === ']') step(1);
      else if (k >= '1' && k <= '4') decide(it, COLS[+k - 1].s);
      else if (k === ' ') togglePlay();
      else if (k === 'ArrowLeft' || k === 'ArrowRight') T.step((k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : 1));
      else if (k === 'j' || k === 'J') { if (T.ready) { T.pause(); T.step(-1); } }
      else if (k === 'k' || k === 'K') T.pause();
      else if (k === 'l' || k === 'L') { if (T.ready && !T.playing) T.play(); }
      else if (k === 'f' || k === 'F') C.setView('frame');
      else if (k === 'c' || k === 'C') { const i = VIEWS.findIndex(([v]) => v === (S.view || '3/4')); S.view = VIEWS[(i + 1) % VIEWS.length][0]; C.setView(S.view); }
      else if (k === 'v' || k === 'V') { S.ghost = !S.ghost; store.set('rv.ghost', S.ghost); C.setGhost(S.ghost); renderViewer(); }
      else if (k === 't' || k === 'T') { if (it.kind === 'model') { S.turntable = !S.turntable; C.setTurntable(S.turntable); renderViewer(); } }
      else if (k === 'i' || k === 'I') { S.stats = !S.stats; renderViewer(); }
      else used = false;
      syncBar();
    }
    if (used) e.preventDefault();
    if (S.tab === 'board' || S.open) e.stopPropagation();
  }, true);

  window.REVIEW = {
    state: () => JSON.parse(JSON.stringify({ tab: S.tab, filter: { kind: S.kind, shot: S.shot }, open: S.open && { ...S.open, position: navList().indexOf(S.open.id) + 1, of: navList().length }, stage: { ...C.stageState, info: undefined }, transport: C.transport.ready ? { frame: C.transport.frame, range: C.transport.range, playing: C.transport.playing, speed: C.transport.speed, fps: C.transport.fps } : null, loadError: S.loadError, reviewer: S.reviewer, undo: S.undo && S.undo.id, counts: Object.fromEntries(COLS.map(c => [c.s, items().filter(i => i.status === c.s).length])), total: items().length })),
    items: ({ visibleOnly = false } = {}) => (visibleOnly ? visible() : order(items())).map(({ id, kind, title, status, version, by, at, note, shot = null }) => ({ id, kind, title, status, version, by, at, note, shot })),
    open: id => openCard(id), close: () => closeCard(), next: () => step(1), prev: () => step(-1),
    setStatus: (id, status, o = {}) => setStatus(id, status, { by: 'agent', ...o }), undo,
    filter: ({ kind = S.kind, shot = S.shot } = {}) => setFilter(kind, shot), tab: t => setTab(t), view: v => C.setView(v),
    reload: async () => { await loadCatalog(); render(); }, render,
  };

  const th = url.get('rvtheme'); if (th) themeToggle(th);
  render();
  await loadCatalog();
  render();
  if (S.tab === 'shots') import('./shot-player.js').then(m => m.toggle(true));
  if (url.get('rvopen')) openCard(url.get('rvopen'), { push: false });
}
