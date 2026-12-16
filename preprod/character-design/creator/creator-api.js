export function install(C) {
  const film = new URLSearchParams(location.search).get('film') || C.filmId || '';
  const listeners = {}, emit = (e, d) => { for (const f of listeners[e] || []) f(d); };
  let fr = null, win = null, timer = 0;
  let legacy = null;
  const api = () => legacy || (win?.STAGE?.ready ? win.STAGE : null);
  function mount(query) {
    clearInterval(timer); fr?.remove(); legacy = null;
    fr = document.createElement('iframe'); fr.id = 'creator-stage-frame'; fr.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;z-index:5;background:#2b2e33';
    fr.src = `stage.html?film=${encodeURIComponent(film)}&${query}`; (document.getElementById('stage') || document.body).append(fr); win = fr.contentWindow;
    let hooked = false;
    timer = setInterval(() => {
      const S = fr?.contentWindow?.STAGE; win = fr?.contentWindow; if (!S) return;
      if (S.error) { clearInterval(timer); emit('error', S.error); return; }
      if (S.ready && !hooked) { hooked = true; S.on('frame', f => emit('frame', f)); emit('loaded', S.info); emit('frame', S.frame); clearInterval(timer); }
    }, 50);
  }
  const t = {
    play: () => api()?.play(), pause: () => api()?.pause(), seek: f => api()?.seek(f), step: d => api()?.step(d),
    get fps() { return api()?.fps ?? 30; }, get frame() { return api()?.frame ?? 0; }, get range() { return api()?.range ?? [0, 0]; }, get playing() { return !!api()?.playing; },
    get stat() { return api()?.stat; },
  };
  C.transport = t;
  C.on = (e, fn) => { (listeners[e] ||= []).push(fn); };
  async function mountLegacy(item) {
    clearInterval(timer); fr?.remove(); legacy = null;
    const shots = await fetch(`/creator-api/shots?film=${encodeURIComponent(film)}`).then(r => r.json()), sh = shots.shots.find(x => x.id.toLowerCase() === item.shot);
    if (!sh?.sceneUrl) { emit('error', `legacy take ${item.id}: no scene for shot ${item.shot}`); return; }
    fr = document.createElement('iframe'); fr.id = 'creator-stage-frame'; fr.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;z-index:5;background:#0e0f11';
    fr.src = `shot-frame.html#scene=${encodeURIComponent(new URL(sh.sceneUrl, location.origin).href)}&acting=1`; (document.getElementById('stage') || document.body).append(fr);
    const mine = fr; let hooked = false;
    timer = setInterval(() => {
      const w = mine.contentWindow, sp = w?.SP; if (!sp) return;
      if (sp.error || w.SP_ERROR) { clearInterval(timer); emit('error', sp.error || w.SP_ERROR); return; }
      if (!sp.ready || hooked) return; hooked = true; clearInterval(timer);
      const A = sp.api, f0 = item.frames[0], f1 = item.frames[1]; A.setShot(f0, f1 + 1, 30); A.loop(true);
      const L = { ready: true, kind: 'legacy', fps: 30, range: [f0, f1], playing: false, stat: sp.stat, x: f0, listeners: [],
        get frame() { return Math.round(sp.stat.x ?? this.x); },
        play() { A.play(true); L.playing = true; }, pause() { A.play(false); L.playing = false; }, seek(f) { L.pause(); A.seek(f); }, step(d) { L.pause(); A.step(d); },
        on(e, fn) { if (e === 'frame') L.listeners.push(fn); } };
      sp.onFrame = ({ x, playing, stat }) => { L.x = x; L.playing = playing; L.stat = stat; for (const fn of L.listeners) fn(Math.round(x)); emit('frame', Math.round(x)); };
      legacy = L; emit('loaded', { id: item.id, legacy: true }); emit('frame', f0);
    }, 100);
  }
  C.openActing = async id => {
    const cat = await fetch(`/creator-api/catalog?film=${encodeURIComponent(film)}`).then(r => r.json()), item = cat.acting.find(a => a.id === id);
    if (item?.format === 'legacy') return mountLegacy(item);
    mount(`acting=${encodeURIComponent(id)}`);
  };
  C.openShot = async shot => { const cat = await fetch(`/creator-api/catalog?film=${encodeURIComponent(film)}`).then(r => r.json()); const ids = cat.acting.filter(a => a.shot === String(shot).toLowerCase()).map(a => a.id); mount(`acting=${ids.map(encodeURIComponent).join(',')}`); };
  C.openModel = (id, o = {}) => mount(`model=${encodeURIComponent(id)}${o.version ? `&version=${o.version}` : ''}`);
  C.closeStage = () => { clearInterval(timer); fr?.remove(); fr = null; win = null; };
}
