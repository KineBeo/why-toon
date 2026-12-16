// Film picker of the Creator. The selected film lives in the URL (?film=<id>), so a reload keeps it.
// States: none (no film found), one (picked by itself), many (searchable list), error (the film in the URL is missing or broken).
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const go = id => { const q = new URLSearchParams(location.search); q.set('film', id); location.search = q.toString(); };

function sheet(html) {
  let el = document.getElementById('films'); if (!el) { el = document.createElement('div'); el.id = 'films'; document.body.append(el); }
  el.innerHTML = `<div class="fp" role="dialog" aria-label="Chọn phim">${html}</div>`; el.hidden = false; return el;
}
function listView(list, { title, note = '', current = null, closable = false }) {
  const ok = list.filter(f => !f.error);
  const el = sheet(`<div class="fp-h"><svg class="ic"><use href="#i-film"/></svg><b>${esc(title)}</b>${closable ? '<button class="ibtn" id="fpclose" aria-label="Đóng"><span>✕</span></button>' : ''}</div>
    ${note}<input id="fpq" class="fp-q" placeholder="Tìm phim theo tên…" autocomplete="off" aria-label="Tìm phim">
    <div class="fp-n" id="fpn"></div><ul class="fp-l" id="fpl"></ul>`);
  const q = el.querySelector('#fpq'), ul = el.querySelector('#fpl'), n = el.querySelector('#fpn');
  const draw = () => {
    const t = q.value.trim().toLowerCase(), hit = list.filter(f => !t || f.id.toLowerCase().includes(t) || f.root.toLowerCase().includes(t));
    n.textContent = `${hit.length} / ${list.length} phim · ${ok.length} dùng được`;
    ul.innerHTML = hit.map(f => `<li><button class="fp-i${f.error ? ' bad' : ''}${f.id === current ? ' on' : ''}" data-id="${esc(f.id)}" ${f.error ? 'disabled' : ''} title="${esc(f.root)}">
      <span class="fp-t">${esc(f.id)}</span><span class="fp-s">${f.error ? 'LỖI · ' + esc(f.error) : f.characters + ' nhân vật'}</span><span class="fp-p">${esc(f.root)}</span></button></li>`).join('') || '<li class="fp-e">Không có phim nào khớp.</li>';
  };
  q.addEventListener('input', draw); ul.addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) go(b.dataset.id); });
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = ul.querySelector('button[data-id]:not([disabled])'); if (b) go(b.dataset.id); } });
  el.querySelector('#fpclose')?.addEventListener('click', () => { el.hidden = true; });
  draw(); q.focus(); return el;
}
const howTo = dirs => `<p class="fp-m">Một phim là một thư mục có <code>production/animation/tree.json</code>, nhân vật nằm trong <code>production/assets/characters/casts/</code>.
  Đặt thư mục phim vào một trong các chỗ sau rồi tải lại trang, hoặc chạy <code>serve.mjs --films &lt;thư mục&gt;</code>:</p><ul class="fp-d">${dirs.map(d => `<li><code>${esc(d)}</code></li>`).join('') || '<li>(chưa có thư mục phim nào)</li>'}</ul>`;

// resolves to the selected film { id, root, ... }; never resolves while the user still has to pick. Memoized: app.js and review.js share one answer.
let picked;
export const pickFilm = () => picked ??= choose();
async function choose() {
  const r = await (await fetch('/creator-api/films')).json(), list = r.films, want = new URLSearchParams(location.search).get('film');
  const hold = () => new Promise(() => {}), loadEl = document.getElementById('load'); const stop = () => { loadEl?.classList.add('gone'); return hold(); };
  window.CREATOR_FILMS = { list, dirs: r.dirs };
  if (want) {
    const f = list.find(x => x.id === want);
    if (f && !f.error) { chip(f, list); return f; }
    window.CREATOR_FILMS.state = 'error';
    listView(list, { title: 'Không mở được phim', note: `<div class="fp-err" role="alert"><b>${esc(want)}</b>: ${f ? 'phim bị hỏng · ' + esc(f.error) : 'không tìm thấy phim này trong các thư mục phim'}. Chọn phim khác bên dưới.</div>` });
    return stop();
  }
  const ok = list.filter(x => !x.error);
  if (!list.length && !r.dirs.length) { window.CREATOR_FILMS.state = 'core'; return { id: null, root: null }; }   // no film folders at all (a test server): the core alone, as before the picker
  if (!list.length) { window.CREATOR_FILMS.state = 'none'; sheet(`<div class="fp-h"><svg class="ic"><use href="#i-film"/></svg><b>Chưa có phim nào</b></div>${howTo(r.dirs)}`); return stop(); }
  if (ok.length === 1 && list.length === 1) { window.CREATOR_FILMS.state = 'one'; const q = new URLSearchParams(location.search); q.set('film', ok[0].id); history.replaceState(null, '', `?${q}`); chip(ok[0], list); return ok[0]; }
  window.CREATOR_FILMS.state = 'many'; listView(list, { title: 'Chọn phim để mở nhân vật' }); return stop();
}
function chip(f, list) {
  const t = document.getElementById('tools'), b = document.createElement('button');
  b.className = 'btn fchip'; b.id = 'filmchip'; b.title = `Phim: ${f.root} · bấm để đổi phim`; b.innerHTML = `<svg class="ic"><use href="#i-film"/></svg>${esc(f.id)}`;
  b.addEventListener('click', () => listView(list, { title: 'Đổi phim', current: f.id, closable: true }));
  t?.prepend(b);
}
