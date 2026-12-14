// The kit's prop-making library (02/12): the generic tools the code-built props share, moved out of the hall props
// (hall/lib.js, hall/sculpt.js, hall/paint.js) and the copies castle.js, outdoor/outdoor.js, fx/allout-sculpt.js,
// fx/allout-props.js and sets/outdoor-paint.js kept, without a change (test/unit/stick-craft-identity.test.mjs holds every
// prop they build to its fingerprint from before the move). A prop's own maker (a frog, a jar, a column) stays with the prop.
//   math.js      v3, clamp01, mix, smooth, hash, noise
//   sdf.js       signed distances (sph, ell, rcone, rbox, torusY), smooth blends (smin, smax), turns (rotX, rotY, rotZ)
//   nets.js      a field to a mesh: surfaceNets, netsBudget, sculptBudget, trisOf, surfaceNetsVec (castle and all-out)
//   bake.js      sphereUV, bakeSphere, paintVerts: a sculpt painted from its own field
//   canvas.js    canvas, texOf, css, INK, normalFrom, once, canDraw
//   textures.js  brushwork, vary, ink, stoneBlocks, planks, velvet, ironTex, flameTex, glowTex
//   material.js  painted, flat, metal, castPainted, glowMat, markGlow
//   mesh.js      mesh, lathe, extrude, boxUV, flameGeo, settle
export * from './math.js';
export * from './sdf.js';
export * from './nets.js';
export * from './bake.js';
export * from './canvas.js';
export * from './textures.js';
export * from './material.js';
export * from './mesh.js';
export * from '../trees/orange-tree.js';
