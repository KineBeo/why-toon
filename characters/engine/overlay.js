// A flat ground overlay a shot lays over its place (stage.overlay): a painted asphalt tile, repeated every tileM metres, on a
// rectangle just above the ground, so a shot can cover what it does not want under a wheeled prop (scribbled seams, spills)
// without touching the place. Every size, colour and count comes from the shot.
export function makeGroundOverlay({ THREE, look, kit, rng }, O) {
  const r = rng(O.seed), N = O.texturePx;
  const tex = kit.texOf(kit.canvas(N, N, (c, w, h) => {
    c.fillStyle = O.color; c.fillRect(0, 0, w, h);
    for (let i = 0; i < O.speckles; i++) { c.fillStyle = O.speckle[i % O.speckle.length]; c.globalAlpha = O.speckleAlpha * r(); c.fillRect(r() * w, r() * h, 1 + r() * O.specklePx, 1 + r() * O.specklePx); }
    c.globalAlpha = 1;
    kit.brushwork(c, w, h, r, O.brush);
    c.strokeStyle = O.crackColor; c.lineWidth = O.crackWidthPx; c.lineCap = 'round';
    for (let i = 0; i < O.cracks; i++) { let x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < O.crackSegments; k++) { x += (r() - 0.5) * O.crackPx; y += (r() - 0.5) * O.crackPx; c.lineTo(x, y); } c.stroke(); }
  }), { repeat: [O.size[0] / O.tileM, O.size[1] / O.tileM] });
  const mat = look.toon(new THREE.Color(1, 1, 1), { map: tex, polygonOffset: true, polygonOffsetFactor: O.polygonOffset }, null, 'groundOverlay', { gloss: O.gloss });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(O.size[0], O.size[1]), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(O.center[0], O.lift, O.center[1]); m.receiveShadow = true;
  return m;
}
