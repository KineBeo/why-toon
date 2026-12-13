// G10 SWAP-GROUND: every block of the oracle swap list is a real asset in the rendered frame, standing on its ground.
// Renders the shot keyframes (G10_FRAMES in schemas/params.json, else S2-S5 key frames) through production/light-render.mjs twice:
// with the swap (filler-swap.js in the runner) and with ?noswap=1 (the grey blocks), then measures:
//   COVER    listed blocks that have an asset, of those still in the runner; and 0 block meshes left in any shot camera,
//            found by their world box, never by name (a renamed grey block is still caught)
//   PIXELS   mean |RGB| difference inside each asset's screen box, swap vs block render; floor SWAP_PIXEL_FLOOR (oracle additions)
//   CONTACT  gap between each asset's base and the ground under it: m (CONTACT_GAP cm) and shot-camera px (CONTACT_GAP_PX)
//   HASH     geometry hash per asset kind against the approved hashes (oracle additions swap.asset_hashes)
// Runner: --runner DIR, else $G10_RUNNER, else <film>/e2e-out/b21/world (world-prod has no swap hook yet; see the b21 report).
//   node tools/run.mjs check G10 --stage proxy
//   node tools/checks/G10.mjs --mutants [--out DIR]   control + ?fsmut=1 (a renamed grey block, a far building lifted 5 cm), proof pictures
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readJSON, writeJSON, rowResult, evDir, A, sh, python, sha256, REPO, parseArgs, makeCtx } from '../lib/core.mjs';

const PY = path.join(REPO, 'tools/checks/g10_swap.py'), FRAMES = [618, 982, 1220, 1624];
const additions = ctx => readJSON(path.join(REPO, 'topics', ctx.topic.topic, 'oracle.additions.json'));
const lim = (ctx, id) => { const t = (additions(ctx).thresholds || []).find(x => x.id === id); if (!t) throw new Error(`threshold ${id} not in oracle additions`); if (!t.source) throw new Error(`threshold ${id} has no source`); return t; };
const runnerOf = (ctx, a = {}) => path.resolve(a.runner || process.env.G10_RUNNER || ctx.P('e2e-out/b21/world'));

export function render(ctx, runner, out, q = '') {
  const r = sh(process.execPath, [path.join(REPO, 'production/light-render.mjs'), `--film=${ctx.film}`, `--topic=${ctx.topicFile}`, `--runner=${runner}`, `--list=${FRAMES.join(',')}`, `--q=${q}`, `--out=${out}`], { cwd: runner, timeout: 600e3 });
  if (r.code) throw new Error(`light-render ${q || 'swap'} failed: ${(r.stdout + r.stderr).slice(-400)}`);
  return out;
}

export function judge(ctx, swapDir, blockDir) {
  const L = readJSON(path.join(swapDir, 'light.json')), add = additions(ctx), list = add.swap.blocks.map(b => b.id);
  const cover = lim(ctx, 'SWAP_COVER'), floor = lim(ctx, 'SWAP_PIXEL_FLOOR'), gapCm = lim(ctx, 'CONTACT_GAP'), gapPx = lim(ctx, 'CONTACT_GAP_PX');
  const f0 = Object.values(L.frames)[0].swap, absent = new Set(f0.absent), withAsset = new Set(f0.withAsset);
  const present = list.filter(id => !absent.has(id)), missing = present.filter(id => !withAsset.has(id)), notInWorld = list.filter(id => !f0.ids.includes(id));
  const r = sh(python(ctx.film), [PY, 'measure', '--swap', swapDir, '--block', blockDir, '--probe', path.join(swapDir, 'light.json')]);
  if (r.code) throw new Error('g10_swap.py measure failed: ' + r.stderr.slice(-400));
  const px = JSON.parse(r.stdout);
  const frames = Object.entries(L.frames).map(([f, v]) => {
    const s = v.swap, faults = [];
    for (const b of s.blocks) if (b.box) faults.push({ box: b.box, what: `khối xám ${b.id} (tên '${b.name}')` });
    for (const x of s.assets) if (x.gap_m != null && (Math.abs(x.gap_m) * 100 > gapCm.value || x.gap_px > gapPx.value)) faults.push({ box: x.box, what: `${x.id} hở ${(x.gap_m * 100).toFixed(1)} cm / ${x.gap_px.toFixed(1)} px` });
    if (floor.value != null) for (const p of px.filter(p => p.frame === +f && p.diff < floor.value)) faults.push({ box: p.box, what: `${p.id} giống khối (${p.diff.toFixed(1)})` });
    return { frame: +f, shot: v.shot, blocks: s.blocks, assets: s.assets, faults };
  });
  const blocksSeen = frames.flatMap(f => f.blocks.map(b => `${f.shot}:${b.id}(${b.name})`));
  const gaps = frames.flatMap(f => f.assets.filter(x => x.gap_m != null).map(x => ({ ...x, shot: f.shot })));
  const worstM = gaps.reduce((a, b) => (Math.abs(b.gap_m) > Math.abs(a.gap_m) ? b : a), { gap_m: 0, gap_px: 0, id: '-' }), worstPx = gaps.reduce((a, b) => (b.gap_px > a.gap_px ? b : a), { gap_px: 0, id: '-' });
  const diffs = px.map(p => p.diff).sort((a, b) => a - b), q = k => diffs.length ? diffs[Math.min(diffs.length - 1, Math.floor(k * diffs.length))] : NaN;
  const coverPct = present.length ? 100 * (present.length - missing.length) / present.length : 0;
  const byKind = {}; for (const [k, v] of Object.entries(L.swap_info.hashes || {})) byKind[k] = crypto.createHash('sha256').update(v.join(',')).digest('hex').slice(0, 16);
  const approved = add.swap.asset_hashes || null, warnIf = (ok, t) => (ok ? true : t.warn_only_until_signed ? 'WARN' : false);
  const asserts = [
    A('SWAP-GROUND.A9-G3-COVER', coverPct >= cover.value && !blocksSeen.length, `${present.length - missing.length}/${present.length} blocks in the runner have an asset (${coverPct.toFixed(0)} %)${missing.length ? ' missing ' + missing.join(',') : ''}; ${blocksSeen.length} block meshes in a shot camera${blocksSeen.length ? ': ' + blocksSeen.slice(0, 4).join(', ') : ''}${notInWorld.length ? `; ${notInWorld.length} oracle ids not in the runner list` : ''}${absent.size ? `; ${absent.size} listed blocks no longer in the runner (${[...absent].join(',')})` : ''}`, `${cover.value} % and 0 blocks seen`),
    A('SWAP-GROUND.PIXELS', floor.value == null ? 'WARN' : diffs.every(d => d >= floor.value), `${diffs.length} asset boxes, mean |RGB| diff min ${q(0).toFixed(1)} p10 ${q(0.1).toFixed(1)} median ${q(0.5).toFixed(1)} max ${q(1).toFixed(1)}`, floor.value == null ? 'SWAP_PIXEL_FLOOR not signed (chờ Kai ký)' : `≥ ${floor.value}`),
    A('SWAP-GROUND.A9-G4-CONTACT', warnIf(gaps.every(x => Math.abs(x.gap_m) * 100 <= gapCm.value && x.gap_px <= gapPx.value), gapCm), `${gaps.length} contacts, worst ${(worstM.gap_m * 100).toFixed(1)} cm (${worstM.id}), worst ${worstPx.gap_px.toFixed(1)} px (${worstPx.id})`, `≤ ${gapCm.value} cm and ≤ ${gapPx.value} px${gapCm.warn_only_until_signed ? ' (WARN until signed)' : ''}`),
    A('SWAP-GROUND.HASH', approved ? Object.entries(byKind).every(([k, h]) => approved[k] === h) : 'WARN', Object.entries(byKind).map(([k, h]) => `${k} ${h}`).join(', '), approved ? 'equals swap.asset_hashes' : 'swap.asset_hashes not signed (chờ Kai ký)'),
  ];
  return { asserts, frames, px, byKind, coverPct, present: present.length, missing, absent: [...absent], blocksSeen, worstM, worstPx, diffs: { n: diffs.length, min: q(0), p10: q(0.1), median: q(0.5), max: q(1) }, limits: { cover, floor, gapCm, gapPx } };
}

export async function run(ctx) {
  const d = evDir(ctx, 'G10'), runner = runnerOf(ctx);
  if (!fs.existsSync(path.join(runner, 'filler-swap.js'))) return rowResult('G10', { asserts: [A('SWAP-GROUND.INPUT', false, `no filler-swap.js in ${runner}`, 'a runner with the swap hook')], samples: { n: 0, expected: FRAMES.length, what: 'shot keyframes' } });
  const sw = render(ctx, runner, path.join(d, 'swap')), bl = render(ctx, runner, path.join(d, 'block'), 'noswap=1'), j = judge(ctx, sw, bl);
  writeJSON(path.join(d, 'g10-measure.json'), j);
  return rowResult('G10', { asserts: j.asserts, samples: { n: j.frames.length, expected: FRAMES.length, what: 'shot keyframes S2-S5' }, evidence: [path.join(d, 'g10-measure.json')] });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const a = parseArgs(process.argv.slice(2)), film = a.film || process.env.FILM || path.resolve(REPO, '..');
  const ctx = makeCtx({ film, topic: a.topic, stage: 'qc', out: a.out || path.join(film, 'e2e-out/b21') }), O = path.resolve(a.out || path.join(ctx.film, 'e2e-out/b21')), runner = runnerOf(ctx, a);
  const R = p => path.join(O, 'render', p), status = j => j.asserts.reduce((s, x) => (x.status === 'FAIL' ? 'FAIL' : s === 'FAIL' ? s : x.status === 'WARN' ? 'WARN' : s), 'PASS');
  if (!a.reuse) { render(ctx, runner, R('swap')); render(ctx, runner, R('noswap'), 'noswap=1'); if (a.mutants) render(ctx, runner, R('fsmut'), 'fsmut=1'); }
  const ctl = judge(ctx, R('swap'), R('noswap')); console.log(`CONTROL ${status(ctl)}`); for (const x of ctl.asserts) console.log(`  [${x.status}] ${x.tag}: ${x.measured} (limit ${x.limit})`);
  const cases = [];
  if (a.mutants) {
    const m = judge(ctx, R('fsmut'), R('noswap')), info = readJSON(path.join(R('fsmut'), 'light.json')).swap_info.mutant;
    const cov = m.asserts.find(x => x.tag.endsWith('COVER')), con = m.asserts.find(x => x.tag.endsWith('CONTACT'));
    cases.push([`renamed grey block (${info.grey} renamed 'taxi_real', left grey)`, cov.status === 'FAIL' && m.blocksSeen.some(s => s.includes(info.grey)), cov.measured]);
    { const has = (j, id) => j.frames.some(f => f.faults.some(x => x.what.startsWith(id + ' hở'))), gapsOf = (j, id) => j.frames.flatMap(f => f.assets.filter(x => x.id === id && x.gap_m != null)).map(x => `${(x.gap_m * 100).toFixed(1)} cm ${x.gap_px.toFixed(1)} px`).join(', ');
      cases.push([`floating asset (${info.lift} lifted 5 cm)`, con.status !== 'PASS' && has(m, info.lift) && !has(ctl, info.lift), `control ${gapsOf(ctl, info.lift)}; mutant ${gapsOf(m, info.lift)}`]); }
    for (const [n, ok, msg] of cases) console.log(`MUTANT ${n}: ${ok ? 'CAUGHT' : 'MISSED'} (${msg})`);
    console.log(`MUTANTS caught ${cases.filter(c => c[1]).length} of ${cases.length}`);
    writeJSON(path.join(O, 'g10-mutant.json'), { frames: m.frames.map(f => ({ ...f })), asserts: m.asserts });
  }
  writeJSON(path.join(O, 'swap-diff.json'), { what: 'mean |RGB| difference (0-255) inside each asset screen box, swap vs block render, same frame and light', frames: FRAMES, distribution: ctl.diffs, per_asset: ctl.px });
  const st = status(ctl), res = path.join(O, 'g10-result.json');
  writeJSON(res, { status: st, dirs: { swap: R('swap'), block: R('noswap') }, frames: ctl.frames, hashes: ctl.byKind, asserts: ctl.asserts, mutants: cases.map(([n, ok, msg]) => ({ n, caught: ok, msg })),
    lines: [`Đã thay: ${ctl.present - ctl.missing.length}/${ctl.present} khối còn trong world (giới hạn ${ctl.limits.cover.value} %); khối xám còn thấy trong camera: ${ctl.blocksSeen.length} (giới hạn 0)${ctl.absent.length ? `; ${ctl.absent.length} khối trong danh sách đã không còn trong world (${ctl.absent.join(', ')})` : ''}`,
      `Khác pixel trong hộp asset so với khối xám: ${ctl.diffs.n} hộp, thấp nhất ${ctl.diffs.min.toFixed(1)}, trung vị ${ctl.diffs.median.toFixed(1)} (thang 0-255). Ngưỡng sàn: chưa ký, chờ Kai ký`,
      `Chạm đất: hở lớn nhất ${(ctl.worstM.gap_m * 100).toFixed(1)} cm, ${ctl.worstPx.gap_px.toFixed(1)} px (giới hạn ${ctl.limits.gapCm.value} cm, ${ctl.limits.gapPx.value} px). Mã hình asset: chờ Kai ký`,
      cases.length ? `Bẫy (?fsmut=1): bắt ${cases.filter(c => c[1]).length}/${cases.length}: khối xám đổi tên, nhà xa nhấc 5 cm` : 'Bẫy: chưa chạy'] });
  const commit = sh('git', ['-C', REPO, 'rev-parse', '--short', 'HEAD']).stdout.trim();
  const footer = `$ node tools/checks/G10.mjs --mutants   commit ${commit}   filler-swap.js sha256 ${sha256(path.join(runner, 'filler-swap.js')).slice(0, 16)}   swap-diff.json sha256 ${sha256(path.join(O, 'swap-diff.json')).slice(0, 16)}`;
  for (const [cmd, extra, out] of [['proof', ['--res', res, '--footer', footer], 'g10-swap.png'], ['sheet', ['--swap', R('swap'), '--probe', path.join(R('swap'), 'light.json')], 'g10-assets.png']]) {
    const r = sh(python(ctx.film), [PY, cmd, ...extra, '--out', path.join(O, out)]); if (r.code) console.error(r.stderr.slice(-600)); else console.log(cmd, path.join(O, out)); }
  process.exit(st !== 'FAIL' && cases.every(c => c[1]) ? 0 : 1);
}
