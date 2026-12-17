// G82 G68 G78 G3 (tier 1): the camera of a layout shot is read from the locked previs data.json; this API has no call that edits a frame.
// export: writes cameras.json as a copy of the previs camera. check: refuses any frame that differs from the previs by more than params keys cam.tol (m) and cam.fov_tol (degree).
// The previs must be pinned with a sha256 in deps.json; there is no tolerance or hash argument.
import { fail, parseArgs, readJson, readJsonOpt, need, out, isMain, dist, context, lockedPrevis, paramOpt } from './_lib.mjs';

const GATE = 'G82';
// The only frames allowed to differ from the previs, by frame range: S1 frame 0 under the hook (G3). Nowhere else.
export const HOOK_EXCEPTIONS = [{ shot: 'S1', from: 0, to: 0 }];
const fovDeg = (mm) => (2 * Math.atan(18 / mm) * 180) / Math.PI;
const finite = (c) => c && [...(c.pos ?? []), ...(c.target ?? []), c.focalMm].length === 7 && [...c.pos, ...c.target, c.focalMm].every((v) => typeof v === 'number' && Number.isFinite(v));

export function readPrevisCameras(c, previsPath) {
  const { D, sha } = lockedPrevis(c, previsPath, GATE);
  const A = D.A;
  return { sha, cams: A.cam.map((k, f) => ({ frame: f, shot: A.segIds[A.segs[f]], pos: k.pos, target: k.target, focalMm: k.focalMm })) };
}

export function tolerances(params) {
  const t = paramOpt(params, 'cam.tol'), ft = paramOpt(params, 'cam.fov_tol');
  for (const [k, v] of [['cam.tol', t], ['cam.fov_tol', ft]]) if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) fail(GATE, `params.json key ${k} is not a number: the camera tolerance is read from params only`);
  return { tol: t, fovTol: ft };
}

const exempt = (c, hook) => hook && HOOK_EXCEPTIONS.some((e) => e.shot === c.shot && c.frame >= e.from && c.frame <= e.to);

export function checkCameras(previs, cams, { hook = false, tol, fovTol } = {}) {
  if (!(tol >= 0) || !(fovTol >= 0)) fail(GATE, 'checkCameras needs tol and fovTol from params.json');
  const bad = [];
  if (!Array.isArray(cams) || cams.length !== previs.length) return [`camera count ${cams?.length} is not the previs frame count ${previs.length}`];
  for (const p of previs) {
    const c = cams[p.frame];
    if (exempt(p, hook)) continue;
    if (!finite(c)) { bad.push(`frame ${p.frame} (${p.shot}) has a missing or non-numeric camera`); continue; }
    const dp = dist(c.pos, p.pos), dt = dist(c.target, p.target), df = Math.abs(fovDeg(c.focalMm) - fovDeg(p.focalMm));
    if (!(dp <= tol && dt <= tol && df <= fovTol)) bad.push(`frame ${p.frame} (${p.shot}) differs from the previs: position ${dp} m, target ${dt} m, fov ${df} deg (tolerance ${tol} m, ${fovTol} deg)`);
  }
  return bad;
}

if (isMain(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = parseArgs(rest, ['film', 'tree', 'previs', 'out', 'cameras', 'hook'], GATE);
  need(a, ['previs'], GATE);
  const c = context(a, GATE);
  const { cams: previs } = readPrevisCameras(c, a.previs);
  if (cmd === 'export') {
    need(a, ['out'], GATE);
    out(a.out, previs);
    console.log(`PASS ${GATE} wrote ${previs.length} frames from the previs`);
  } else if (cmd === 'check') {
    need(a, ['cameras'], GATE);
    const params = readJsonOpt(c.at('params')) ?? fail(GATE, 'cannot read params.json');
    const bad = checkCameras(previs, readJson(a.cameras, GATE, 'cameras'), { hook: a.hook === '1', ...tolerances(params) });
    if (bad.length) fail(GATE, `${bad.length} frames differ from the locked previs; first: ${bad[0]}`);
    console.log(`scanned ${previs.length}`);
    console.log(`PASS ${GATE} every frame equals the locked previs`);
  } else fail(GATE, 'usage: camera-api.mjs export|check [--film R] [--tree T] --previs data.json (--out F | --cameras F [--hook 1])');
}
