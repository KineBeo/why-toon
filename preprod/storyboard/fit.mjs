// node fit.mjs <film-dir> : lays each panel's subject on a third line (the head faces into the frame) and in the upper frame, by sliding the panel's camera key sideways and up (equal held keys move together). Writes board.json back.
// The camera keeps its angle, distance and lens; only the target (and with it the camera) moves in the screen plane. Run it after editing camera keys, then board.mjs.
import fs from 'fs';
import { loadBoard, derive, makeProjector } from './lib.mjs';
const film = process.argv[2]; if (!film) { console.error('usage: node fit.mjs <film-dir>'); process.exit(2); }
const L = loadBoard(film), { board } = L, headY = 0.36, objY = 0.4;
for (let it = 0; it < 4; it++) {
  const D = derive({ board, script: L.script, thr: L.thr });
  for (const p of D.panels) {
    const si = p.subjectInfo; if (!si) continue;
    const src = board.panels.find(q => q.id === p.id), key = p.atFrac < 0.5 ? src.camera.keys[0] : src.camera.keys[src.camera.keys.length - 1];
    const card = p.cards.find(c => c.id === si.label), side = card && Math.abs(card.faceRight) > 0.15 ? (card.faceRight > 0 ? 1 / 3 : 2 / 3) : (si.sx < 0.5 ? 1 / 3 : 2 / 3);
    const P = makeProjector(p.cam, D.W, D.H), dx = (si.sx * D.W - side * D.W) / si.pxPerM, dy = ((si.kind === 'head' ? headY : objY) * D.H - si.sy * D.H) / si.pxPerM;
    const same = src.camera.keys.filter(k => k !== key && k.az === key.az && k.el === key.el && k.dist === key.dist && k.fov === key.fov && k.target.every((v, i) => v === key.target[i]));   // a held framing is several equal keys: they move together
    for (let i = 0; i < 3; i++) { const nv = +(key.target[i] + P.right[i] * dx + P.up[i] * dy).toFixed(3); for (const k of same) k.target[i] = nv; key.target[i] = i === 1 ? Math.max(0, nv) : nv; for (const k of same) if (i === 1) k.target[i] = Math.max(0, nv); }
  }
}
fs.writeFileSync(L.boardFile, JSON.stringify(board, null, 1)); console.log('fit.mjs: panels laid on thirds, written to', L.boardFile);
