#!/usr/bin/env node
// Lookdev calibration renders of one asset: lookdev/<v>/<asset>/grey-ball.png, chrome-ball.png, chart.png (the lookdev tester renders them; this tool only measures).
//   G120 grey ball: mean linear luma of the lit side (brightest quarter of the ball pixels) <= look.s06.k04_ball_check.n1 percent, no ball pixel above n2 percent (p99.9).
//        The 18 percent floor of the gate text has no params key (open gap). Chrome ball: the sun is the only clipped region (luma >= 250), any second clipped blob fails.
//   G121 colour chart: a 6 x 4 grid filling chart.png; per patch the median of the centre 40 percent, mean delta E (CIE76 in Lab) against the 24 classic patch values in sRGB, within look.s06.k05_chart_delta.n4 to .n2.
import fs from 'node:fs';
import { setup, pn, fail, done, wrongGate, readImage, planes, pct, mean, components, srgbToLab, f3 } from './_img2.mjs';

const USAGE = `usage: node measure/chart.mjs <film-root> G120|G121 asset:<id> <vNNN>   |   --film <root> --asset <id> --version <vNNN> --gate <G>
Exit 0 + "PASS <G> ..." or exit 1 + "FAIL <G> <reason>". Ball renders have a flat background colour in the top-left pixel; chart.png is cropped to the chart.`;
const S = setup('G120', USAGE);
wrongGate(S.G, 'chart', ['G120', 'G121']);
if (S.kind !== 'asset') fail(S.G, `scope must be asset:<id>, got ${S.kind}`);
const { G, params } = S;
const get = (n) => { const p = S.c.at('lookdev_asset', { version: S.version, asset: S.val, rest: n }); if (!fs.existsSync(p)) fail(G, `no render ${n} for ${S.val} at ${p}`); return readImage(p, S.c, G); };
const ballMask = (img) => {
  const bg = [img.rgba[0], img.rgba[1], img.rgba[2]], m = new Uint8Array(img.w * img.h);
  for (let i = 0; i < m.length; i++) if (Math.abs(img.rgba[i * 4] - bg[0]) + Math.abs(img.rgba[i * 4 + 1] - bg[1]) + Math.abs(img.rgba[i * 4 + 2] - bg[2]) > 12) m[i] = 1;
  return m;
};
const bad = [], lines = [];
if (G === 'G120') {
  const cap = pn(params, 'look.s06.k04_ball_check.n1', G), never = pn(params, 'look.s06.k04_ball_check.n2', G);
  const grey = get('grey-ball.png'), gm = ballMask(grey), lin = planes(grey).lin, vals = [];
  for (let i = 0; i < gm.length; i++) if (gm[i]) vals.push(lin[i]);
  if (vals.length < 100) fail(G, `${S.val} grey ball has under 100 pixels`);
  const cut = pct(vals, 75), lit = mean(vals.filter((v) => v >= cut)) * 100, top = pct(vals, 99.9) * 100;
  lines.push(`grey ball lit side ${f3(lit)} % (ceiling ${cap}), max ${f3(top)} % (never above ${never})`);
  if (lit > cap) bad.push(`${S.val} grey ball lit side ${f3(lit)} % is over ${cap} % (look.s06.k04_ball_check.n1)`);
  if (top > never) bad.push(`${S.val} grey ball reaches ${f3(top)} %, never above ${never} % (look.s06.k04_ball_check.n2)`);
  const ch = get('chrome-ball.png'), cm = ballMask(ch), l8 = planes(ch).l8, hot = new Uint8Array(cm.length);
  for (let i = 0; i < cm.length; i++) if (cm[i] && l8[i] >= 250) hot[i] = 1;
  const blobs = components(hot, ch.w, ch.h, 1);
  lines.push(`chrome ball ${blobs.length} clipped regions`);
  if (blobs.length > 1) bad.push(`${S.val} chrome ball has ${blobs.length} clipped regions, the sun must be the only one`);
} else {
  const [lo, hi] = [pn(params, 'look.s06.k05_chart_delta.n4', G), pn(params, 'look.s06.k05_chart_delta.n2', G)];
  const REF = [[115, 82, 68], [194, 150, 130], [98, 122, 157], [87, 108, 67], [133, 128, 177], [103, 189, 170], [214, 126, 44], [80, 91, 166], [193, 90, 99], [94, 60, 108], [157, 188, 64], [224, 163, 46], [56, 61, 150], [70, 148, 73], [175, 54, 60], [231, 199, 31], [187, 86, 149], [8, 133, 161], [243, 243, 242], [200, 200, 200], [160, 160, 160], [122, 122, 121], [85, 85, 85], [52, 52, 52]];
  const img = get('chart.png'), cw = img.w / 6, chh = img.h / 4, de = [];
  REF.forEach((ref, k) => {
    const cx = (k % 6) * cw, cy = Math.floor(k / 6) * chh, ch = [[], [], []];
    for (let y = Math.floor(cy + chh * 0.3); y < cy + chh * 0.7; y++) for (let x = Math.floor(cx + cw * 0.3); x < cx + cw * 0.7; x++) for (let q = 0; q < 3; q++) ch[q].push(img.rgba[(y * img.w + x) * 4 + q]);
    const got = ch.map((a) => pct(a, 50)), A = srgbToLab(...got), B = srgbToLab(...ref);
    de.push(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]));
  });
  const md = mean(de);
  lines.push(`chart mean delta E ${f3(md)} (${lo} to ${hi}), worst patch ${f3(Math.max(...de))}`);
  if (md < lo || md > hi) bad.push(`${S.val} chart mean delta E ${f3(md)} is outside ${lo} to ${hi} (look.s06.k05_chart_delta)`);
}
done(G, 'chart', [`${S.val} ${lines.join('; ')}`], bad);
