// A shot's actors: the hero (the shot's own cast, acting, prop and voice) plus the optional `actors` list.
// A single-cast shot has one actor and is unchanged. Placement is data: `mark` replaces the acting file's position
// and `facing` is added to every key of its yaw track, so no acting file is copied per position.
const stem = p => p.replace(/^.*\//, '').replace(/\.json$/, '');

export function actorsOf(shot) {
  const one = (a, base) => ({ id: a.actorId ?? a.id ?? stem(a.cast), cast: a.cast, acting: a.acting, prop: a.prop, held: a.held, voice: a.voice ?? base.voice, mark: a.mark, facing: a.facing });
  return [one(shot, shot), ...(shot.actors || []).map(a => one(a, shot))];
}

export function actorActing(acting, actor) {
  if (actor.mark === undefined && actor.facing === undefined) return acting;
  const turn = actor.facing ?? 0;
  return { ...acting, position: actor.mark ?? acting.position, tracks: { ...acting.tracks, yaw: acting.tracks.yaw.map(([t, v, e]) => (e === undefined ? [t, v + turn] : [t, v + turn, e])) } };
}

export function actorFindings(shot, exists, read) {
  const out = [], list = actorsOf(shot), seen = new Set();
  for (const a of list) {
    if (seen.has(a.id)) out.push(`actors: id "${a.id}" is used twice`);
    seen.add(a.id);
    for (const h of a.held || []) if (!exists(h.prop)) out.push(`actor "${a.id}": held prop file "${h.prop}" does not exist`);
    for (const k of ['cast', 'acting', 'voice', 'prop']) if (a[k] !== undefined && !exists(a[k])) out.push(`actor "${a.id}": ${k} file "${a[k]}" does not exist`);
    if (a.acting && exists(a.acting) && a !== list[0] && read(a.acting).mount) out.push(`actor "${a.id}": a supporting actor cannot be mounted on a prop (acting.mount)`);
  }
  return out;
}
