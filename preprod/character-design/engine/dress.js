import { makeRig } from './rig.js';
import { buildLook } from './build.js';
import { resolveBody, resolveFaceShape } from './resolve.js';
import { faceLine } from './clearance.js';
import { archetypeDefaults, castRefs, partFile, partKey, resolveCostume } from './costume.js';

// One cast object in, one dressed figure out: the same chain the film uses (resolveBody -> makeRig -> resolveCostume -> faceLine -> buildLook).
// ctx: { STYLE, EXPRESSIONS, rules (resolved look rules), toon, inked, scene, read(relPathFromCharacters) -> Promise<json> }
export function makeDresser(ctx) {
  const parts = new Map();
  let layering = null;   // style/layering.json (AC-6 G9), or ctx.layeringFile (the layering test's planted copy)
  let wear = null;       // style/wear.json (AC-6 G11), or ctx.wearFile (the wear test's planted copy)
  let gaits = null;      // style/gait.json (AC-6 G12)
  let skin = null;       // style/skin.json (AC-6 G13), or ctx.skinFile (the skin test's planted copy)
  const part = (kind, id) => { const k = partKey(kind, id); if (!parts.has(k)) parts.set(k, ctx.read(partFile(kind, id))); return parts.get(k); };
  return async function dress(cast) {
    const { STYLE, EXPRESSIONS, rules, toon, inked, scene } = ctx;
    const BODY = resolveBody(STYLE, cast), PARTS = Object.fromEntries(await Promise.all(castRefs(cast).map(async r => [partKey(r.kind, r.id), await part(r.kind, r.id)])));
    layering ||= ctx.read(ctx.layeringFile || 'style/layering.json');
    const look = resolveCostume(STYLE.palette, PARTS, cast, archetypeDefaults(BODY), await layering).look;
    if (cast.wear) {
      const states = (wear ||= await ctx.read(ctx.wearFile || 'style/wear.json')).states, decals = states[cast.wear.state];
      if (!decals) throw new Error(`cast ${cast.id}: wear state "${cast.wear.state}" is not in style/wear.json (${Object.keys(states).join(', ')})`);
      if (decals.length) look.wear = { decals, amount: cast.wear.amount ?? 1, draw: wear.draw };
    }
    if (cast.skin?.length) {
      const S = (skin ||= await ctx.read(ctx.skinFile || 'style/skin.json')), bad = cast.skin.find(m => !S.kinds[m.kind]);
      if (bad) throw new Error(`cast ${cast.id}: skin kind "${bad.kind}" is not in style/skin.json (${Object.keys(S.kinds).join(', ')})`);
      look.skinMarks = { marks: cast.skin, kinds: S.kinds, draw: S.draw };
    }
    let gait = null;
    if (cast.gait) {
      const G = (gaits ||= await ctx.read('style/gait.json')), style = G.styles[cast.gait];
      if (!style) throw new Error(`cast ${cast.id}: gait "${cast.gait}" is not in style/gait.json (${Object.keys(G.styles).join(', ')})`);
      gait = { ...style, fullSpeed: G.fullSpeed, speedWindowS: G.speedWindowS };
    }
    const rig = makeRig(BODY.params); scene.add(rig.root);
    const line = faceLine({ shape: resolveFaceShape(STYLE, look.faceShape).params, rows: EXPRESSIONS.rows, clearance: STYLE.clearance, shell: rules.shape.head.faceShellRadius });
    const before = new Set(scene.children);
    const body = await buildLook(rig, look, scene, { toon, inked, rules, faceLine: line });
    const added = scene.children.filter(o => !before.has(o));
    const dispose = () => {
      for (const root of [rig.root, ...added]) {
        scene.remove(root);
        root.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) if (!m.userData.ink) { m.map?.dispose(); m.alphaMap?.dispose(); m.dispose(); } });
      }
    };
    return { rig, body, dispose, gait };
  };
}
