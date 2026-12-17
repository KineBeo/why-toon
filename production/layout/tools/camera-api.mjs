// G82 G68 G78 G3 (tier 1): the camera of a layout shot is read from the locked previs data.json; this API has no call that edits a frame.
// export: writes cameras.json as a copy of the previs camera. check: refuses any frame that differs from the previs (tol 1e-9, key cam.tol).
import { sha256, fail, parseArgs, readJson, need, out, isMain, dist, filmPath } from './_t1.mjs';
import fs from 'node:fs';

const GATE = 'G82';
// The only frames allowed to differ from the previs, by frame range: S1 frame 0 under the hook (G3). Nowhere else.
export const HOOK_EXCEPTIONS = [{ shot: 'S1', from: 0, to: 0 }];
export const TOL = 1e-9;

export function readPrevisCameras(previsPath, expectSha) {
  const raw = fs.readFileSync(filmPath(previsPath));
  if (expectSha && sha256(raw) !== expectSha) fail('G68', `previs sha256 ${sha256(raw)} is not the locked ${expectSha}`);
  const A = JSON.parse(raw).A;
  if (!A?.cam || !A.segs || !A.segIds) fail(GATE, 'previs data.json has no A.cam, A.segs, A.segIds');
  return A.cam.map((c, f) => ({ frame: f, shot: A.segIds[A.segs[f]], pos: c.pos, target: c.target, focalMm: c.focalMm }));
}

const exempt = (c, hook) => hook && HOOK_EXCEPTIONS.some((e) => e.shot === c.shot && c.frame >= e.from && c.frame <= e.to);

export function checkCameras(previs, cams, { hook = false, tol = TOL } = {}) {
  const bad = [];
  if (!Array.isArray(cams) || cams.length !== previs.length) return [`camera count ${cams?.length} is not the previs frame count ${previs.length}`];
  for (const p of previs) {
    const c = cams[p.frame];
    if (!c || exempt(p, hook)) continue;
    const d = dist(c.pos, p.pos) + dist(c.target, p.target) + Math.abs(c.focalMm - p.focalMm);
    if (!(d <= tol)) bad.push(`frame ${p.frame} (${p.shot}) differs from the previs by ${d}`);
  }
  return bad;
}

if (isMain(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = parseArgs(rest, ['previs', 'sha', 'out', 'cameras', 'hook', 'tol'], GATE);
  need(a, ['previs'], GATE);
  const previs = readPrevisCameras(a.previs, a.sha);
  if (cmd === 'export') {
    need(a, ['out'], GATE);
    out(a.out, previs);
    console.log(`PASS ${GATE} wrote ${previs.length} frames from the previs`);
  } else if (cmd === 'check') {
    need(a, ['cameras'], GATE);
    const bad = checkCameras(previs, readJson(a.cameras, GATE, 'cameras'), { hook: a.hook === '1', tol: a.tol ? Number(a.tol) : TOL });
    if (bad.length) fail(GATE, `${bad.length} frames differ from the locked previs; first: ${bad[0]}`);
    console.log(`PASS ${GATE} every frame equals the locked previs`);
  } else fail(GATE, 'usage: camera-api.mjs export|check --previs data.json [--sha H] (--out F | --cameras F [--hook 1])');
}
