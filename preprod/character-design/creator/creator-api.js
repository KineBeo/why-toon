let shared = null;

function create(filmOf) {
  const listeners = {}, emit = (e, d) => { for (const f of listeners[e] || []) f(d); };
  const state = { status: 'idle', id: null, kind: null, error: null, since: 0 };
  const insets = { top: 0, bottom: 0 };
  let fr = null, timer = 0, seq = 0, legacy = null, speed = 1;
  const host = () => document.getElementById('stage') || document.body;
  const api = () => legacy || (fr?.contentWindow?.STAGE?.ready ? fr.contentWindow.STAGE : null);
  const getJson = async u => { const r = await fetch(u); const j = await r.json().catch(() => null); if (!r.ok) throw new Error(j?.error || `${u}: HTTP ${r.status}`); return j; };
  const catalog = () => getJson(`/creator-api/catalog?film=${encodeURIComponent(filmOf())}`);

  function setState(status, extra = {}) { Object.assign(state, { status, error: null }, extra); emit(status === 'ready' ? 'loaded' : status, status === 'ready' ? state.info : status === 'error' ? state.error : state); }
  function fail(tok, err) { if (tok !== seq) return; clearInterval(timer); setState('error', { error: String(err?.message || err) }); }
  function frame(src, bg) {
    clearInterval(timer); fr?.remove(); legacy = null;
    fr = document.createElement('iframe'); fr.id = 'creator-stage-frame'; fr.dataset.testid = 'stage-frame';
    fr.style.cssText = `position:absolute;left:0;right:0;top:${insets.top}px;bottom:${insets.bottom}px;width:100%;height:calc(100% - ${insets.top + insets.bottom}px);border:0;z-index:5;background:${bg}`;
    fr.src = src; host().append(fr); return fr;
  }
  function begin(id, kind) { const tok = ++seq; setState('loading', { id, kind, since: performance.now(), info: null }); return tok; }

  const stageWin = () => fr?.dataset.kind === 'stage' ? fr.contentWindow?.STAGE?.load && fr.contentWindow : null;
  function mount(tok, query) {
    const warm = stageWin();
    let mine = fr;
    if (warm) { fr.style.visibility = ''; warm.STAGE.load(`film=${encodeURIComponent(filmOf())}&${query}`); }
    else { mine = frame(`stage.html?film=${encodeURIComponent(filmOf())}&${query}`, '#2b2e33'); mine.dataset.kind = 'stage'; }
    clearInterval(timer);
    const mt = timer = setInterval(() => {
      if (tok !== seq) return clearInterval(mt);
      const S = mine.contentWindow?.STAGE; if (!S) return;
      if (S.error) return fail(tok, S.error);
      if (!S.ready) return;
      clearInterval(mt); S.setSpeed?.(speed); S.on('frame', f => emit('frame', f));
      setState('ready', { info: S.info }); emit('frame', S.frame);
    }, 50);
  }

  async function mountLegacy(tok, item) {
    const shots = await getJson(`/creator-api/shots?film=${encodeURIComponent(filmOf())}`), sh = shots.shots.find(x => x.id.toLowerCase() === item.shot);
    if (tok !== seq) return;
    if (!sh?.sceneUrl) throw new Error(`No scene data for shot ${item.shot}: /creator-api/shots has no sceneUrl for it, so this legacy take cannot be shown.`);
    const mine = frame(`shot-frame.html#scene=${encodeURIComponent(new URL(sh.sceneUrl, location.origin).href)}&acting=1`, '#2b2e33');
    const f0 = item.frames?.[0] ?? sh.f0, f1 = item.frames?.[1] ?? sh.f1 - 1;
    timer = setInterval(() => {
      if (tok !== seq) return clearInterval(timer);
      const w = mine.contentWindow, sp = w?.SP; if (!sp && !w?.SP_ERROR) return;
      if (sp?.error || w.SP_ERROR) return fail(tok, sp?.error || w.SP_ERROR);
      if (!sp.ready) return;
      clearInterval(timer);
      const A = sp.api; A.setShot(f0, f1 + 1, 30); A.loop(true); A.speed(speed); A.frameActing?.(item.character);
      const L = { ready: true, kind: 'legacy', fps: 30, range: [f0, f1], playing: false, x: f0,
        get frame() { return Math.round(L.x); }, get stat() { return sp.stat; }, get speed() { return speed; },
        play() { A.play(true); L.playing = true; }, pause() { A.play(false); L.playing = false; }, seek(f) { L.pause(); L.x = f; A.seek(f); }, step(d) { L.pause(); A.step(d); L.x = Math.round(A.state.x); },
        setSpeed(s) { A.speed(s); }, setLoop(on) { A.loop(on); }, setView(v) { A.frameActing?.(item.character, v); }, setGhost() {}, setTurntable() {}, snapshot: w2 => sp.snapshot?.(w2) || null };
      let lastF = null;
      sp.onFrame = ({ x, playing }) => { L.x = x; L.playing = playing; const f = Math.round(x); if (f !== lastF) { lastF = f; emit('frame', f); } };
      legacy = L; setState('ready', { info: { id: item.id, legacy: true, chars: [item.character] } }); emit('frame', f0);
    }, 100);
  }

  const transport = {
    play: () => api()?.play(), pause: () => api()?.pause(), seek: f => api()?.seek(f), step: d => api()?.step(d),
    get fps() { return api()?.fps ?? 30; }, get frame() { return api()?.frame ?? 0; }, get range() { return api()?.range ?? [0, 0]; },
    get playing() { return !!api()?.playing; }, get stat() { return api()?.stat; }, get ready() { return !!api(); },
    get speed() { return speed; }, set speed(s) { speed = +s || 1; api()?.setSpeed?.(speed); },
  };

  return {
    transport, stageState: state,
    on: (e, fn) => { (listeners[e] ||= []).push(fn); },
    setInsets(o) { Object.assign(insets, o); if (fr) { fr.style.top = `${insets.top}px`; fr.style.bottom = `${insets.bottom}px`; fr.style.height = `calc(100% - ${insets.top + insets.bottom}px)`; } },
    setView: v => api()?.setView?.(v), setLoop: on => api()?.setLoop?.(on), setGhost: on => api()?.setGhost?.(on), setTurntable: on => api()?.setTurntable?.(on),
    snapshot: w => api()?.snapshot?.(w) || null,
    async openActing(id, item) {
      const tok = begin(id, 'acting');
      try {
        item ||= (await catalog()).acting.find(a => a.id === id);
        if (tok !== seq) return;
        if (!item) throw new Error(`No acting take "${id}" in the catalog.`);
        if (item.format === 'legacy') await mountLegacy(tok, item); else mount(tok, `acting=${encodeURIComponent(id)}`);
      } catch (e) { fail(tok, e); }
    },
    async openShot(shot) {
      const tok = begin(`shot:${shot}`, 'acting');
      try { const ids = (await catalog()).acting.filter(a => a.shot === String(shot).toLowerCase() && a.format !== 'legacy').map(a => a.id); if (tok !== seq) return; if (!ids.length) throw new Error(`Shot ${shot} has no take-v1 acting.`); mount(tok, `acting=${ids.map(encodeURIComponent).join(',')}`); } catch (e) { fail(tok, e); }
    },
    openModel(id, o = {}) { const tok = begin(id, 'model'); mount(tok, `model=${encodeURIComponent(id)}${o.version ? `&version=${encodeURIComponent(o.version)}` : ''}`); },
    closeStage() {
      seq++; clearInterval(timer); legacy = null;
      if (stageWin()) { fr.contentWindow.STAGE.unload(); fr.style.visibility = 'hidden'; } else { fr?.remove(); fr = null; } setState('idle', { id: null, kind: null });
    },
  };
}

export function install(C) {
  shared ||= create(() => new URLSearchParams(location.search).get('film') || C.filmId || '');
  return Object.assign(C, shared);
}
