// Feature clearance: where the face features sit on the head, read from the face shape (style/face.json) and the expression rows
// (style/expressions.json), so costume parts are placed from the face instead of from copied numbers, and a part that sits on a
// feature is lifted off it. Units: egg units = head radii (the decal spans 2 x faceShellRadius, so 1 unit = half a head width).
import * as THREE from 'three';

const side = (row, name, C) => {
  const b = row.brows, p = { dy: 0, inner: 0, arch: C.browDefaultArchPx.value, ...b.params, ...(b.perSide?.[name] || {}) };
  return { up: -p.dy + Math.abs(p.inner) / 2 + Math.max(p.arch, 0), down: p.dy + Math.abs(p.inner) / 2 + Math.max(-p.arch, 0) };
};

export function faceLine({ shape, rows, clearance: C, shell }) {
  const unit = 2 * shell, px = unit / C.decalPx.value, keep = new Set(C.browRows.value);
  const reach = rows.filter(r => keep.has(r.code)).flatMap(r => ['left', 'right'].map(s => side(r, s, C)));
  const rise = Math.max(...reach.map(r => r.up)), drop = Math.max(...reach.map(r => r.down));
  return {
    eyeX: shape.eyeSpacing * unit / 2, eyeY: shape.eyeHeight * unit,
    browTop: shape.browHeight * unit + shape.browThickness * unit / 2 + rise * px,
    browBottom: shape.browHeight * unit - shape.browThickness * unit / 2 - drop * px,
  };
}

// lowest point of `piece` in head (egg) coordinates
export function lowestIn(egg, piece) {
  egg.updateWorldMatrix(true, false); piece.updateWorldMatrix(true, true);
  const inv = egg.matrixWorld.clone().invert(), v = new THREE.Vector3();
  let low = Infinity;
  piece.traverse(m => { if (!m.isMesh || m.material?.userData?.ink) return; const pos = m.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv); low = Math.min(low, v.y); } });
  return low;
}

// raise `holder` until the lowest point of `piece` is at or above `floor`; returns how far it moved
export function liftAbove(egg, holder, piece, floor) {
  const gap = floor - lowestIn(egg, piece);
  if (gap > 0) holder.position.y += gap;
  return Math.max(gap, 0);
}

// clear `floor` by moving only `piece` (a cap peak): tilt it up about its own pivot first, then raise it by what is left; the holder (crown) stays seated
export function peakAbove(egg, piece, floor, maxUpRad = Math.PI / 4) {
  const tilt0 = piece.rotation.x, low = t => { piece.rotation.x = t; return lowestIn(egg, piece); };
  if (low(tilt0) >= floor) return 0;
  let lo = tilt0 - maxUpRad, hi = tilt0;
  if (low(lo) < floor) hi = lo; else for (let mid = (lo + hi) / 2; mid !== lo && mid !== hi; mid = (lo + hi) / 2) { if (low(mid) >= floor) lo = mid; else hi = mid; }
  piece.rotation.x = low(hi) >= floor ? hi : lo;
  const gap = floor - lowestIn(egg, piece);
  if (gap > 0) piece.position.y += gap;
  return tilt0 - piece.rotation.x + Math.max(gap, 0);
}
