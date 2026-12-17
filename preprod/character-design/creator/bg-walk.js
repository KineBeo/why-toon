const c01 = x => Math.max(0, Math.min(1, x)), ss = u => u * u * (3 - 2 * u), io = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

export function makeBgWalk(THREE, walkJ) {
  const tr = walkJ.tracks;
  const at = (key, fr) => { const a = tr[key], n = 32, x = ((fr % n) + n) % n, i = Math.floor(x), u = x - i, v0 = a[i][1], v1 = a[i + 1][1];
    return typeof v0 === 'number' ? v0 + (v1 - v0) * u : Array.isArray(v0) ? v0.map((q, j) => q + (v1[j] - q) * u) : { height: v0.height + (v1.height - v0.height) * u }; };
  const glance = (t, n, A) => { const T = 3.6 + 0.9 * (n % 4), x = t / T + n * 0.37, cyc = Math.floor(x), u = x - cyc, dir = (cyc + n) % 2 ? 1 : -1;
    const bump = (a, b) => Math.sin(Math.PI * c01((u - a) / (b - a)));
    return A * dir * (io(c01((u - 0.12) / 0.16)) - io(c01((u - 0.62) / 0.18)) - 0.15 * bump(0.03, 0.13) + 0.1 * bump(0.26, 0.38) - 0.1 * bump(0.78, 0.9)); };
  const pathOf = (p, step) => { const segs = []; let L = 0; for (let i = 1; i < p.pts.length; i++) { const a = p.pts[i - 1], b = p.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push({ a, b, s0: L, l, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }); L += l; }
    const w = Math.min(0.22 * p.v, 0.25 * L), Lb = L - w, E = Math.max(0, 2 * step - w), y0 = segs[0].yaw, y1 = segs[segs.length - 1].yaw;
    const seg = s => segs.find(g => s <= g.s0 + g.l) || segs[segs.length - 1];
    const pt = s => { const g = seg(s), u = c01((s - g.s0) / g.l); return [g.a[0] + (g.b[0] - g.a[0]) * u, g.a[1] + (g.b[1] - g.a[1]) * u]; };
    const body = r => { const rr = ((r % (2 * L)) + 2 * L) % (2 * L), back = rr > L, s = back ? 2 * L - rr : rr;
      const sb = s < w ? (s * s + w * w) / (2 * w) : s > L - w ? L - ((L - s) ** 2 + w * w) / (2 * w) : s, ob = 2 * Lb * Math.floor(r / (2 * L)) + (back ? Lb + (L - w / 2 - sb) : sb - w / 2);
      let yaw = seg(s).yaw + (back ? Math.PI : 0);
      for (let i = 1; i < segs.length; i++) { const d = s - segs[i].s0; if (Math.abs(d) < w) yaw = (back ? Math.PI : 0) + segs[i - 1].yaw + wrapA(segs[i].yaw - segs[i - 1].yaw) * ss((d + w) / (2 * w)); }
      if (Math.abs(rr - L) < w) yaw = y1 + Math.PI * ss((rr - L + w) / (2 * w));
      else if (rr < w || rr > 2 * L - w) { const x = rr < w ? rr : rr - 2 * L; yaw = y0 + Math.PI + Math.PI * ss((x + w) / (2 * w)); }
      const j = Math.round(r / L), so = ob + E * ((j - 1) + ss(c01((r - j * L + w) / (2 * w))));
      const [x, z] = pt(sb); return { x, z, yaw, so }; };
    const inv = (soT, r0) => { let lo = r0 - 1, hi = r0 + 1; while (body(lo).so > soT) lo -= 1; while (body(hi).so < soT) hi += 1;
      for (let it = 0; it < 40; it++) { const mid = (lo + hi) / 2; if (body(mid).so < soT) lo = mid; else hi = mid; } return (lo + hi) / 2; };
    return { body, inv, w }; };

  function walker(ped, n, d) {
    const D = d.rig.D, step = 0.97 * 0.82 * D.legLen;
    return { ped, n, d, step, pm: pathOf(ped, step) };
  }

  function pose(E, t, ov, taxi) {
    const { n, d, ped, pm, step } = E, rig = d.rig, D = rig.D, hx = D.hipX * 1.15, hipsY = D.hipY * 0.985, r = ped.s0 + ped.v * t;
    const B = pm.body(r), yaw = B.yaw, fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), left = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), gx = B.x, gz = B.z;
    let lookW = 0, lookYaw = 0, phW = 0, phH = 0;
    if (ov?.look && taxi?.visible) { const dx = taxi.position.x - gx, dz = taxi.position.z - gz, dist = Math.hypot(dx, dz);
      lookW = ov.look.w * (1 - ss(c01((dist - ov.look.range_m) / 6))); lookYaw = Math.max(-1.1, Math.min(1.1, wrapA(Math.atan2(dx, dz) - yaw))); }
    if (ov?.phone) { phW = ov.phone.hand; phH = ov.phone.head; }
    const swing = ov?.swing_scale, bobS = ov?.bob_scale ?? 1, SW = ov?.sway_scale ?? 1;
    const q = B.so / step + 0.5 * (n % 2), clipQ = 14.75 + 16 * q, bob = (0.967 - at('hipHeight', clipQ)) * D.legLen / D.hipY * 0.45 * bobS;
    const P = { x: gx, z: gz, y: 0, yaw, crouch: 1 - hipsY / D.hipY + bob, lean: 0.06, roll: 0.04 * SW * Math.sin(Math.PI * (q - 0.5)), twist: 0.08 * SW * Math.sin(Math.PI * (q - 0.5)), chestLean: 0.16 + 0.04 * Math.sin(2 * Math.PI * q), bodySquash: 1 - 0.03 * Math.cos(2 * Math.PI * q),
      head: [glance(t, n + 2, 0.3) * (1 - lookW - phH) + lookYaw * lookW + Math.max(-0.7, Math.min(0.7, wrapA(pm.body(r + 0.7 * pm.w).yaw - yaw))), 0.02 + 0.03 * Math.abs(glance(t, n + 2, 1)) + 0.02 * Math.cos(2 * Math.PI * q) + 0.42 * phH + 0.05 * lookW, -0.6 * 0.04 * Math.sin(Math.PI * (q - 0.5))], t, travel: [gx, gz] };
    rig.setBody(P);
    const hmax = Math.sqrt(Math.max(0, (0.95 * D.legLen) ** 2 - (0.6 * step) ** 2)), hy = Math.max(rig.P.hip_R.y, rig.P.hip_L.y) + bob * D.hipY;
    if (hy > hmax) { P.crouch += (hy - hmax) / D.hipY; rig.setBody(P); }
    const hands = [], feet = [];
    const fpW = (kk) => { const sg = kk % 2 === 0 ? -1 : 1, s = (kk - 0.5 * (n % 2)) * step, b = pm.body(pm.inv(s, r)); return [b.x + Math.cos(b.yaw) * sg * hx, b.z - Math.sin(b.yaw) * sg * hx]; };
    for (const [i, side] of [[0, 'R'], [1, 'L']]) { const sh = rig.P[`shoulder_${side}`], kc = 2 * Math.round((q - i) / 2) + i;
      if (Math.abs(q - kc) <= 0.55) { const p = fpW(kc); feet.push(new THREE.Vector3(p[0], 0, p[1])); }
      else { const kp = q > kc ? kc : kc - 2, u = c01((q - kp - 0.55) / 0.9), a = fpW(kp), b = fpW(kp + 2), e = ss(u), h = at(i ? 'footL' : 'footR', (i ? 30.75 : 14.75) + 16 * (q - kp)).height;
        feet.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * e, (h * D.legLen + 0.04) * Math.pow(Math.sin(Math.PI * u), 0.25), a[1] + (b[1] - a[1]) * e)); }
      const wh = at(i ? 'handL' : 'handR', clipQ).slice(), ovd = i ? left : left.clone().negate(); if (swing) { wh[0] *= swing; wh[2] = 0.15 + (wh[2] - 0.15) * swing; }
      const hp = sh.clone().addScaledVector(ovd, (i ? wh[0] : -wh[0]) * D.armLen).addScaledVector(new THREE.Vector3(0, 1, 0), wh[1] * D.armLen).addScaledVector(fwd, (0.2 + 0.35 * (wh[2] - 0.15)) * D.armLen);
      if (phW > 0 && i === 0) hp.lerp(sh.clone().addScaledVector(left, 0.3 * D.armLen).addScaledVector(new THREE.Vector3(0, 1, 0), -0.12 * D.armLen).addScaledVector(fwd, 0.6 * D.armLen), phW);
      hands.push({ pos: hp, quat: null }); }
    const L = D.legLen * 0.99, hy2 = Math.max(rig.P.hip_R.y, rig.P.hip_L.y); if (hy2 > L * 0.97) { P.crouch += (hy2 - L * 0.97) / D.hipY; rig.setBody(P); }
    feet.forEach((fp, i) => { const hip = rig.P[`hip_${'RL'[i]}`], dy = hip.y - fp.y, hz = Math.hypot(fp.x - hip.x, fp.z - hip.z), mh = Math.sqrt(Math.max(0, L * L - dy * dy)); if (hz > mh) { fp.x = hip.x + (fp.x - hip.x) * mh / hz; fp.z = hip.z + (fp.z - hip.z) * mh / hz; } });
    hands.forEach((h, i) => { const sh = rig.P[`shoulder_${'RL'[i]}`], dd = h.pos.distanceTo(sh), lim = D.armLen * 0.99; if (dd > lim) h.pos.sub(sh).multiplyScalar(lim / dd).add(sh); });
    P.hands = hands; P.feet = feet; rig.setLimbs(P); d.body.update(P);
  }
  return { walker, pose };
}
