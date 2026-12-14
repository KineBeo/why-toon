// A ballpoint pen: the pencil's stick in pen colours. Frame: +z toward the tip, origin at the grip (props/pen.json).
import { stick } from './pencil.js';

const COLOURS = { barrel: 0x2f5fa8, wood: 0xcfd3da, lead: 0x1c1c22, end: 0x1f3f78 };
const LAYOUT = { segments: 12, coneShare: 0.16, leadShare: 0.25, endShare: 0.08 };

export const build = (K, ctx) => stick(ctx.spec, ctx, COLOURS, LAYOUT);
