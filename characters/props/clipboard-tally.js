// Frame: +y up the long edge, +x across the board, +z out of the paper face. Origin: the right-hand grip, right edge at mid height.
// Sizes come from props/clipboard.json dims (metres, each with a src); COLOURS, INK and LAYOUT hold the authored drawing.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const COLOURS = { board: 0x8a6a46, paper: 0xc8d0dc, clip: 0x6b7078, line: 0x3a3d46, mark: 0xb04a42, tally: 0x2b2e38 };
const INK = { body: [0.0012, 0.0036], paper: [0.0006, 0.0018], text: [0.0004, 0.0012] };
const LAYOUT = { paperInset: 0.1, paperLift: 0.0015, clipOverhang: 0.012, lineRows: 6, lineStart: 0.08, lineStep: 0.1, lineHeight: 0.004, lineShare: 0.7, markRow: 3, markShare: 0.45, round: 0.002 };

export function build(K, { toon, inked, spec }) {
  const D = Object.fromEntries(Object.entries(spec.dims).map(([k, v]) => [k, v.m])), g = new THREE.Group(); g.name = spec.name;
  const box = (w, h, d, colour, at, ink) => { const m = inked(new RoundedBoxGeometry(w, h, d, 2, Math.min(LAYOUT.round, d / 2)), toon(colour), ...ink); m.position.set(...at); g.add(m); return m; };
  const cx = D.width / 2, board = box(D.width, D.height, D.thickness, COLOURS.board, [cx, 0, -D.thickness / 2], INK.body);
  const pw = D.width * (1 - LAYOUT.paperInset), ph = D.height * (1 - LAYOUT.paperInset) - D.clipHeight, paperY = -D.clipHeight / 2, lift = LAYOUT.paperLift * 2;
  box(pw, ph, lift, COLOURS.paper, [cx, paperY, LAYOUT.paperLift], INK.paper);
  for (let i = 0; i < LAYOUT.lineRows; i++) {
    const y = paperY + ph / 2 - (LAYOUT.lineStart + LAYOUT.lineStep * i) * ph, mark = i === LAYOUT.markRow, share = mark ? LAYOUT.markShare : LAYOUT.lineShare;
    box(pw * share, D.height * LAYOUT.lineHeight, lift, mark ? COLOURS.mark : COLOURS.line, [cx - pw * (1 - share) / 2, y, lift], INK.text);
  }
  // tally marks: groups of four upright strokes struck through by a diagonal, drawn where the pencil ticks (socket tally = [0.15, -0.06])
  { const TL = { groups: 2, strokes: 4, gapX: 0.011, groupGapX: 0.07, w: 0.0032, startX: cx - pw * 0.34, y0: paperY - ph * 0.12, rowGap: 0.05 };
    for (let r = 0; r < TL.groups; r++) { const y = TL.y0 - r * TL.rowGap, x0 = TL.startX;
      for (let i = 0; i < TL.strokes; i++) box(TL.w, D.tallyStroke, lift, COLOURS.tally, [x0 + i * TL.gapX, y, lift * 1.6], INK.text);
      const s = inked(new RoundedBoxGeometry(TL.strokes * TL.gapX + 0.02, TL.w, lift, 2, lift / 2), toon(COLOURS.tally), ...INK.text); s.position.set(x0 + (TL.strokes - 1) * TL.gapX / 2, y, lift * 1.8); s.rotation.z = 0.5; g.add(s); } }
  box(D.clipWidth, D.clipHeight, D.thickness + LAYOUT.clipOverhang, COLOURS.clip, [cx, D.height / 2 - D.clipHeight / 2, 0], INK.body);
  g.userData.sockets = Object.fromEntries(Object.entries(spec.sockets).map(([k, v]) => [k, new THREE.Vector3(...v)]));
  g.userData.measure = g; g.userData.parts = { body: board.userData.mesh };
  g.userData.tris = 0; g.traverse(o => { if (o.isMesh && o.geometry.index) g.userData.tris += o.geometry.index.count / 3; });
  return g;
}
