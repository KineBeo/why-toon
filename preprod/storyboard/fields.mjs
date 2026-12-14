// The 24 fields every panel carries, written from board.json + the derived numbers (lib.mjs). One place: board.html, tab.html, shotlist.csv and check.mjs all read it.
// Labels are English caps (data-kw); the values are plain text (HTML escaping is the writer's job).
import { fmt } from './lib.mjs';
const arrow = a => a > 0 ? 'right' : a < 0 ? 'left' : 'to the lens';
export function continuity(p, prev, B) {
  const faces = `faces ${arrow(p.axis)}`, eye = p.actors.length >= 2 ? `eye line ${p.speaker || p.actors[0].id} to ${p.actors.find(a => a.id !== (p.speaker || p.actors[0].id)).id}, ${arrow(p.axis)}` : `eye line ${arrow(p.axis)}`;
  const issues = [];
  let vs = 'first panel';
  if (prev) {
    const same = p.actorKey === prev.actorKey && p.place === prev.place;
    vs = `vs ${prev.id}: ` + (p.place !== prev.place ? `place change (${prev.place} to ${p.place})` : p.actorKey !== prev.actorKey ? 'other cast' : (p.axis && prev.axis && p.axis !== prev.axis ? ((p.axisReason || '').trim() ? 'crosses the axis, reason given' : 'CROSSES THE AXIS') : 'same side of the axis'));
    for (const a of new Set([...p.propsInfo.map(x => x.actor), ...prev.propsInfo.map(x => x.actor)])) {
      for (const o of prev.propsInfo.filter(x => x.actor === a)) { const n = p.propsInfo.find(x => x.actor === a && x.object === o.object);
        if (!n) { if (p.place === prev.place && p.actors.some(x => x.id === a) && !(p.propReason || '').trim()) issues.push(`${a}: ${o.object} vanishes`); }
        else { if (n.hand !== o.hand) issues.push(`${a}: ${o.object} changes hand ${o.hand} to ${n.hand}`); if (n.colour !== o.colour) issues.push(`${a}: ${o.object} changes colour ${o.colour} to ${n.colour}`); } }
      if (p.place === prev.place) for (const n of p.propsInfo.filter(x => x.actor === a)) if (!prev.propsInfo.find(x => x.actor === a && x.object === n.object) && prev.actors.some(x => x.id === a) && !(p.propReason || '').trim()) issues.push(`${a}: ${n.object} appears from nowhere`);
    }
  }
  return { text: `${faces}; ${eye}; ${vs}; props ${issues.length ? issues.join(', ') : 'same hand and colour as before'}`, issues };
}
export function fieldsOf(p, prev, D) {
  const L = p.lineRow, B = D.B, si = p.subjectInfo, bi = p.beatInfo, mv = p.motion, em = L.emphFrac == null ? null : L.emphFrac * L.sec, V = {};
  const mood = { R02: 'calm', R03: 'content', R05: 'laughing', R06: 'smug', R08: 'shock', R10: 'worried', R13: 'glaring', R15: 'doubt', R24: 'sly', R25: 'smug', R04: 'grinning', R18: 'resolved', R01: 'deadpan' };
  V['PANEL'] = `${String(p.no).padStart(2, '0')} ${p.id}`;
  V['LINE'] = `${p.line} (${L.beat || '-'})`;
  V['VO'] = L.text;
  V['TIMING'] = `${fmt(p.secStart, 2)}-${fmt(p.secEnd, 2)} s (est.)`;
  V['EMPHASIS'] = L.emphasis.length ? `${L.emphasis[0]} @ ${em == null ? '?' : fmt(L.start + em, 2)} s (est.)` : '-';
  V['SHOT SIZE'] = `${p.size || '-'}${L.size ? ` (script ${L.size})` : ''}`;
  V['INSERT'] = p.insert && p.insert.is ? `yes: ${p.insert.object}` : 'no';
  V['CAMERA ANGLE'] = `${p.angle}, elevation ${p.elDeg} deg`;
  V['OTS / 3/4 VIEW'] = p.viewInfo ? `${p.viewInfo.kind} (declared ${p.view || '-'}; viewing angles ${p.viewInfo.degs} deg)` : 'one person: n/a';
  V['CAMERA MOVE'] = `${p.move} (measured ${mv.comps.length ? mv.comps.join('+') : 'none'})`;
  V['TRANSITION'] = p.transitionOut;
  V['RULE OF THIRDS'] = si ? `${si.label} ${fmt(si.thirdDx * 100)} % of width from a third line` : '-';
  V['HEADROOM'] = p.headroom == null ? '-' : `${fmt(p.headroom * 100)} % of height above ${si.label}`;
  V['SUBTITLE ZONE'] = p.subtitleInfo.blocked ? `blocked${p.subtitleInfo.who.length ? ' by ' + p.subtitleInfo.who.join(', ') : ''}` : 'clear';
  const dl = p.depthInfo.layers; V['DEPTH STAGING'] = ['FG', 'MG', 'BG'].map(k => `${k}: ${dl[k].join(', ') || 'none'}`).join(' | ');
  V['ACTION NOTE'] = p.note;
  V['ACTING BEAT'] = bi.ok ? `${bi.pose} (${bi.file.replace('acting/', '')} key ${bi.key}), ${bi.offsetS >= 0 ? '+' : ''}${fmt(bi.offsetS, 2)} s from "${bi.word}"` : `MISSING: ${bi.why}`;
  V['EXPRESSION'] = bi.ok ? `${bi.faceCode} ${bi.faceName.toLowerCase()} (${(p.mood || mood[bi.faceCode] || '-')})` : '-';
  V['PROPS'] = p.propsInfo.length ? p.propsInfo.map(x => `${x.object} (${x.actor}, ${x.hand === 'world' ? 'on the set' : x.hand === 'seat' ? 'seated' : x.hand + ' hand'}, ${x.colour || '-'})`).join('; ') : 'none';
  V['CONTINUITY'] = continuity(p, prev, B).text;
  { const shoulder = p.viewInfo?.kind === 'OTS' ? p.cards.filter(c => c.visible && c.viewDeg > 90) : []; V['CARD VIEW'] = `${Math.max(0, ...p.cards.filter(c => c.visible && !shoulder.includes(c)).map(c => c.viewDeg))} deg (max, limit ${B.checks.cardViewMaxDeg})${shoulder.length ? `; ${shoulder.map(c => c.id).join(', ')} is the OTS shoulder seen from behind (${Math.round(shoulder[0].viewDeg)} deg, no face)` : ''}`; }
  const l = p.lightInfo; V['LIGHT'] = l ? `${l.name} (sun ${l.elevDeg} deg, ${l.kelvin} K)` : '-';
  V['PLACE'] = p.place;
  V['MISSING'] = (p.missing || []).join('; ');
  return V;
}

// the shot list as rows (header first): the CSV is written from this and check.mjs rebuilds it to compare (no hand typing)
export function shotRows(D) {
  const F = D.panels.map((p, i) => fieldsOf(p, D.panels[i - 1] || null, D)), KEYS = Object.keys(F[0]);
  const rows = [['no', 'id', 'line', 'sec_start', 'sec_end', 'size', 'angle', 'move', 'transition', 'place', ...KEYS]];
  D.panels.forEach((p, i) => rows.push([p.no, p.id, p.line, fmt(p.secStart, 2), fmt(p.secEnd, 2), p.size || '', p.angle, p.move, p.transitionOut, p.place, ...KEYS.map(k => F[i][k])]));
  return { rows, fields: F, keys: KEYS };
}
