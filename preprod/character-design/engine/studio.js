// The studio set the model sheets use (shadow-catcher floor, hidden sky, gradient backdrop), shared by the film page and the creator.
export function dressStudio(THREE, { scene, light, SD, ground = true }) {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(SD.floorM, SD.floorM), new THREE.ShadowMaterial({ color: SD.floorColor, opacity: SD.floorOpacity })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; if (ground) scene.add(g);
  light.sky.visible = false;
  scene.traverse(o => { if (o.isMesh && o.position.z < SD.backdropZ) o.visible = false; });
  const BD = SD.backdrop, c = document.createElement('canvas'); c.width = BD.widthPx; c.height = BD.heightPx; const gg = c.getContext('2d'), gr = gg.createLinearGradient(0, 0, 0, BD.heightPx);
  gr.addColorStop(0, BD.top); gr.addColorStop(1, BD.bottom); gg.fillStyle = gr; gg.fillRect(0, 0, BD.widthPx, BD.heightPx);
  const bt = new THREE.CanvasTexture(c); bt.colorSpace = THREE.SRGBColorSpace; scene.background = bt;
  return g;
}
