export function install(C) {
  const film = new URLSearchParams(location.search).get('film') || C.filmId || '';
  const listeners = {}, emit = (e, d) => { for (const f of listeners[e] || []) f(d); };
  let fr = null, win = null, timer = 0;
  const api = () => win?.STAGE?.ready ? win.STAGE : null;
  function mount(query) {
    clearInterval(timer); fr?.remove();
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
  C.openActing = id => mount(`acting=${encodeURIComponent(id)}`);
  C.openShot = async shot => { const cat = await fetch(`/creator-api/catalog?film=${encodeURIComponent(film)}`).then(r => r.json()); const ids = cat.acting.filter(a => a.shot === String(shot).toLowerCase()).map(a => a.id); mount(`acting=${ids.map(encodeURIComponent).join(',')}`); };
  C.openModel = (id, o = {}) => mount(`model=${encodeURIComponent(id)}${o.version ? `&version=${o.version}` : ''}`);
  C.closeStage = () => { clearInterval(timer); fr?.remove(); fr = null; win = null; };
}
