import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { GATE_DIR, readJson } from './lib/specs.mjs';
import { runGate } from './gate.mjs';
import { MUTANTS as CAR_MUTANTS } from './mutants-aventador.mjs';
import { MUTANTS as TAXI_MUTANTS } from './mutants-taxi.mjs';
import { filmFromArgs } from '../creator/films.mjs';

const STAGING = path.resolve(GATE_DIR, '..');
const TMP = path.join(STAGING, '.gate-tmp');
const SKIP = new Set(['tools', '.gate-tmp', 'node_modules']);
const SKIP_PATH = /\/faces\/(src|decals)(\/|$)/;

function freshCopy(name) {
  const dir = path.join(TMP, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const name of fs.readdirSync(STAGING)) if (!SKIP.has(name)) fs.cpSync(path.join(STAGING, name), path.join(dir, name), { recursive: true, dereference: true, filter: src => !/\.(mp4|jpg)$/.test(src) && !SKIP_PATH.test(src) });
  const F = filmFromArgs();   // the film's casts and takes (--film <dir> or LEMO_FILM) join the copy: the core keeps none since Part 2 step 7
  if (F) for (const [src, sub] of [[F.casts, 'casts'], [F.acting, 'acting']]) if (fs.existsSync(src)) fs.cpSync(src, path.join(dir, sub), { recursive: true, dereference: true, force: false, errorOnExist: false });
  if (!fs.existsSync(path.join(TMP, 'world'))) fs.symlinkSync(path.resolve(STAGING, '../../world'), path.join(TMP, 'world'));   // AC-13: the copy holds real files (film files are symlinks since move B: a mutant must never write through one); world is the core's world shim (the Creator moved to preprod/, so ../world no longer exists)
  return dir;
}
const venvRoot = dir => (fs.existsSync(path.join(dir, '.venv')) || dir === path.dirname(dir) ? dir : venvRoot(path.dirname(dir)));
const PY = path.join(venvRoot(STAGING), '.venv/bin/python');
const editor = dir => ({
  deliver: (name, filter) => {
    const out = fs.mkdtempSync(path.join(dir, 'delivered-'));
    execFileSync(PY, [path.join(dir, 'audio/mix.py')], { env: { ...process.env, GATE_OUT: out }, stdio: 'pipe' });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(out, 'mix.wav'), '-af', filter, '-c:a', 'aac', '-b:a', '192k', path.join(out, name)]);
    const p = path.join(dir, 'shots/die-bitch.json'), o = readJson(p); o.delivered = path.relative(dir, path.join(out, name)); fs.writeFileSync(p, JSON.stringify(o, null, 1));
  },
  json: (rel, fn) => { const p = path.join(dir, rel), o = readJson(p); fn(o); fs.writeFileSync(p, JSON.stringify(o, null, 1)); },
  remove: rel => fs.rmSync(path.join(dir, rel)),
  text: (rel, find, to) => { const p = path.join(dir, rel), s = fs.readFileSync(p, 'utf8'); if (!s.includes(find)) throw new Error(`mutant text not found in ${rel}: ${find}`); fs.writeFileSync(p, s.replace(find, to)); },
});
const key = (track, t) => track.findIndex(k => k[0] === t);

const insertKey = (track, k) => { const i = track.findIndex(x => typeof x[0] === 'number' && x[0] > k[0]); track.splice(i < 0 ? track.length : i, 0, k); };

export const MUTANTS = [
  { layer: 'L0', check: 'unknown track, field, part or palette names', what: 'track "lean" misspelt "leen"', edit: e => e.json('acting/die-bitch.json', a => { a.tracks.leen = a.tracks.lean; delete a.tracks.lean; }) },
  { layer: 'L0', check: 'wrong units or types', what: 'a yaw key written in degrees (52 instead of 0.9)', edit: e => e.json('acting/die-bitch.json', a => { a.tracks.yaw[2][1] = 52; }) },
  { layer: 'L0', check: 'keys out of time order', what: 'a yaw key at 1.0 s after one at 1.95 s', edit: e => e.json('acting/die-bitch.json', a => { a.tracks.yaw[2][0] = 1.0; }) },
  { layer: 'L0', check: 'face code without a decal', what: 'face code R16 typed R99', edit: e => e.json('acting/die-bitch.json', a => { a.tracks.face[0][1] = 'R99'; }) },
  { layer: 'L0', check: 'face code without a decal', what: 'the baby face shape given eyes 3 x the adult size (range 0.7 to 1.4)', edit: e => e.json('style/face.json', f => { f.shapes.baby.params.eyeSize.value = 3; }) },
  { layer: 'L0', check: 'face code without a decal', what: 'one blink texture of the cast face shape deleted (faces/tex/adult/R22_b.png)', edit: e => e.remove('faces/tex/adult/R22_b.png') },
  { layer: 'L0', check: 'face code without a decal', what: 'the cast names a face shape that does not exist ("giant")', edit: e => e.json('casts/dutch.json', c => { c.face.shape = 'giant'; }) },
  { layer: 'L0', check: 'unknown track, field, part or palette names', what: 'the adult archetype default hair names a palette colour that does not exist ("hair-purple")', edit: e => e.json('style/body.json', b => { b.archetypes.adult.partSlots = { hair: { color: { value: 'hair-purple', unit: 'palette colour name', range: null, src: 'mutant: a default colour that is not in the palette' } } }; }) },
  { layer: 'L0', check: 'time names a voice mark', what: 'time "Die-0.03" typed "Dye-0.03"', edit: e => e.json('acting/die-bitch.json', a => { const k = a.tracks.face.find(k => k[0] === 'Die-0.03'); k[0] = 'Dye-0.03'; }) },
  { layer: 'L0', check: 'socket or contact names a point', what: 'support hand told to hold "guardd"', edit: e => e.json('acting/die-bitch.json', a => { a.tracks.handL[0][1] = 'guardd'; }) },
  { layer: 'L0', check: 'unknown track, field, part or palette names', what: 'the cast names a shirt part that does not exist ("camoo")', edit: e => e.json('casts/dutch.json', c => { c.shirt.part = 'camoo'; }) },
  { layer: 'L0', check: 'unknown track, field, part or palette names', what: 'the cast names a palette colour that does not exist ("bandana-purple")', edit: e => e.json('casts/dutch.json', c => { c.headwear = { part: 'bandana', slots: { color: 'bandana-purple' } }; }) },
  { layer: 'L0', check: 'socket or contact names a point', what: 'a part attaches to a rig socket that does not exist ("tail")', edit: e => e.json('parts/shirt/camo.json', p => { p.socket = 'tail'; }) },
  { layer: 'L0', check: 'wrong units or types', what: 'the die-bitch clip no longer lists the adult body type (composition)', edit: e => e.json('acting/die-bitch.json', a => { a.allowedArchetypes = ['baby']; }) },
  { layer: 'L0', check: 'wrong units or types', what: 'the AK needs a body 1.7 m tall, the cast is 1.65 m (composition)', edit: e => e.json('props/ak.json', p => { p.minBodyHeight = 1.7; }) },
  { layer: 'L0', check: 'prop without declared size', what: 'prop loses its realSize', edit: e => e.json('props/ak.json', p => { delete p.realSize; }) },
  { layer: 'L1', check: 'no style-rule number', what: 'a tolerance of 0.05 written into a contact', edit: e => e.json('acting/die-bitch.json', a => { a.intent.contacts[0].tolerance = 0.05; }) },
  { layer: 'L1', check: 'no character-specific value in engine', what: "Dutch's camo green #6f7a4a pasted into toon.js", edit: e => e.text('engine/toon.js', "export function makeToon(look) {", "const SHIRT = '#6f7a4a';\nexport function makeToon(look) {") },
  { layer: 'L1', check: 'every threshold carries a src', what: 'src deleted from the footSkate threshold', patchT: T => { delete T.footSkate.src; } },
  { layer: 'L0', check: 'wrong units or types', what: 'an adult cast with headSize 1.5 (Kai found this one slipped through)', edit: e => e.json('casts/dutch.json', c => { c.body.headSize = 1.5; }) },
  { layer: 'L0', check: 'wrong units or types', what: 'a 1.5 x bigger head declared as an adult (proportion override above the adult range)', edit: e => e.json('casts/dutch.json', c => { c.proportions = { headRadius: 0.2175 }; }) },
  { layer: 'L0', check: 'wrong units or types', what: 'the unit deleted from a style rule', edit: e => e.json('style/look.json', l => { delete l.studio.floorOpacity.unit; }) },
  { layer: 'L0', check: 'wrong units or types', what: 'a style rule moved outside its own range (breathing period 9 s against range 2-6)', edit: e => e.json('style/acting.json', a => { a.breathe.periodS.value = 9; }) },
  { layer: 'L0', check: 'wrong units or types', what: 'an outline weight moved outside its range (head thickMeshUnits 0.5 against 0.0625-0.25)', edit: e => e.json('style/look.json', l => { l.outline.head.thickMeshUnits.value = 0.5; }) },
  { layer: 'L0', check: 'wrong units or types', what: 'a part size moved outside its range (boot soleHeight 0.2 m against 0.009-0.036)', edit: e => e.json('parts/feet/boots.json', p => { p.sizes.soleHeight.value = 0.2; }) },
  { layer: 'L0', check: 'wrong units or types', what: 'a head or torso shape value moved outside its range (torso profileTaper 0.6 against 0.05-0.3)', edit: e => e.json('style/look.json', l => { l.shape.torso.profileTaper.value = 0.6; }) },
  { layer: 'L0', check: 'unknown track, field, part or palette names', what: 'the cast overrides a boot size to a value outside the part range (soleHeight 0.2 against 0.009-0.036)', edit: e => e.json('casts/dutch.json', c => { c.feet = { part: 'boots', sizes: { soleHeight: 0.2 } }; }) },
  { layer: 'L0', check: 'unknown track, field, part or palette names', what: 'the cast names an archetype that does not exist ("giant")', edit: e => e.json('casts/dutch.json', c => { c.archetype = 'giant'; }) },
  { layer: 'L0', check: 'unknown track, field, part or palette names', what: 'the archetype chain loops (adult extends child)', edit: e => e.json('style/body.json', b => { b.archetypes.adult.extends = 'child'; }) },
  { layer: 'L0', check: 'unknown track, field, part or palette names', what: 'a style rule name misspelt in style/acting.json ("periodSec")', edit: e => e.json('style/acting.json', a => { a.breathe.periodSec = a.breathe.periodS; delete a.breathe.periodS; }) },
  { layer: 'L1', check: 'no character-specific value in engine', what: 'the leg proportion 0.46 written into rig.js instead of read from the style', edit: e => e.text('engine/rig.js', 'hipY: pr.hipHeight * H', 'hipY: 0.46 * H') },
  { layer: 'L1', check: 'every threshold carries a src', what: 'the guards line deleted from the footSkate threshold', patchT: T => { delete T.footSkate.guards; } },
  { layer: 'L2', check: 'contacts: hand stays on its prop point', what: 'grip socket moved 5 cm', edit: e => e.json('props/ak.json', p => { p.sockets.grip = [0, 0.05, 0]; }) },
  { layer: 'L2', check: 'reach: arm no longer', what: 'support hand sent 1.6 arm lengths from the shoulder', cleanT: T => { T.reach.maxArm = 1.2; }, edit: e => e.json('acting/die-bitch.json', a => { a.tracks.handL[0][1] = [0.3, 0, 1.6]; }) },
  { layer: 'L2', check: 'reach: leg no longer', what: 'stance spread 2.9 hip widths, 0.6 m stagger', cleanT: T => { T.reach.maxLeg = 1.05; }, edit: e => e.json('acting/die-bitch.json', a => { a.tracks.stance[a.tracks.stance.length - 1][1] = [2.9, 0.6, 0]; a.tracks.stance[a.tracks.stance.length - 2][1] = [2.9, 0.6, 0]; }) },
  { layer: 'L2', check: 'contacts: planted foot on the ground', what: 'a 10 cm hop inside a planted interval', edit: e => e.json('acting/die-bitch.json', a => { insertKey(a.tracks.stance, [2.6, [1.15, 0.06, 0.1], 'eio']); insertKey(a.tracks.stance, [2.9, [1.15, 0.06, 0], 'eio']); }) },
  { layer: 'L2', check: 'foot skating', what: 'stagger changed 0.24 m inside a planted interval', edit: e => e.json('acting/die-bitch.json', a => { insertKey(a.tracks.stance, [2.6, [1.15, 0.3, 0], 'eio']); insertKey(a.tracks.stance, [2.9, [1.15, 0.06, 0], 'eio']); }) },
  { layer: 'L2', check: 'joint limits', what: 'head turned 2.0 rad (115 deg) on the neck', edit: e => e.json('acting/die-bitch.json', a => { insertKey(a.tracks.head, [3.0, [2.0, 0.02, 0], 'eio']); insertKey(a.tracks.head, [3.1, [0.0, 0.02, 0], 'eio']); }) },
  { layer: 'L2', check: 'pops: joint angular speed', what: 'torso leans 0.9 rad in one frame at 1.0 s, no snap', edit: e => e.json('acting/die-bitch.json', a => { insertKey(a.tracks.lean, [1.0, 0, 'eio']); insertKey(a.tracks.lean, [1.034, 0.9, 'eio']); insertKey(a.tracks.lean, [1.1, 0, 'eio']); }) },
  { layer: 'L2', check: 'pops: elbow swing', what: 'gun hand jumps 0.7 arm lengths in one frame at 1.0 s', edit: e => e.json('acting/die-bitch.json', a => { insertKey(a.tracks.handR, [1.0, [-0.02, -0.6, 0.36], 'eio']); insertKey(a.tracks.handR, [1.034, [0.5, 0.1, 0.5], 'eio']); insertKey(a.tracks.handR, [1.1, [-0.02, -0.6, 0.36], 'eio']); }) },
  { layer: 'L2', check: 'volume: sx*sy*sz stays 1', what: 'head squash 1.3 without volume kept (scale 1,s,1)', edit: e => e.text('engine/rig.js', 'headShape.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s))', 'headShape.scale.set(1, s, 1)') },
  { layer: 'L2', check: 'interpenetration: deepest capsule overlap', what: 'gun pulled into the belly (hand 0.4 arm lengths below and 0.05 ahead of the shoulder)', cleanT: T => { T.interpenetration.maxDepth = 0.06; }, edit: e => e.json('acting/die-bitch.json', a => { a.tracks.handR[0][1] = [0, -0.45, 0.02]; }) },
  { layer: 'L2', check: 'interpenetration: prop above ground', what: 'gun hand 2 arm lengths below the shoulder with the barrel aimed down', edit: e => e.json('acting/die-bitch.json', a => { a.tracks.handR[0][1] = [-0.02, -2.0, 0.1]; a.tracks.aim[0][1] = [1.0, -1.5, 0.3]; }) },
  { layer: 'L2', check: 'floating point', what: 'staging spot 1e6 m away', edit: e => e.json('acting/die-bitch.json', a => { a.position = [1e6, 3.4]; }) },
  { layer: 'L2', check: 'camera: head inside the safe frame', what: 'every camera key aimed 1.4 m to the side', edit: e => e.json('shots/camera.json', c => { c.shot.keys.forEach(k => { k.target[0] += 1.4; }); }) },
  { layer: 'L2', check: 'camera: whips last', what: 'a snap whip of 3 frames (2.95 to 3.05 s)', cleanT: (T, S) => { S.rules.camera.whipFrames.min = 4; }, edit: e => e.json('shots/camera.json', c => { c.shot.keys[4].t = 3.05; c.shot.keys[3].t = 2.95; }) },
  { layer: 'L2', check: 'camera: face decal faces the camera', what: 'camera swung round to look at the back of the head', edit: e => e.json('shots/camera.json', c => { c.shot.keys.forEach(k => { k.az += 2.3; }); }) },
  { layer: 'L2', check: 'event timing: tied event', what: 'burst 3 frames late (tch+0.27)', edit: e => e.json('acting/die-bitch.json', a => { a.events.find(v => v.type === 'burst').t = 'tch+0.27'; }) },
  { layer: 'L2', check: 'event timing: voice marks rise', what: 'marks "bitch" and "end" swapped', edit: e => e.json('voice/words.json', v => { const x = v.marks.bitch; v.marks.bitch = v.marks.end; v.marks.end = x; }) },
  { layer: 'L2', check: 'prop scale', what: 'declared size 0.97 m for a 0.877 m gun (prop 10 % off)', withProp: true, edit: e => e.json('props/ak.json', p => { p.realSize.length = 0.97; }) },
  { layer: 'L2', check: 'look: every cast builds', what: 'chest rig part loses its vestScale size, so the vest lathe is NaN (the review F2 fault: L0-L3 never built the look)', edit: e => e.json('parts/outerwear/chest-rig.json', p => { delete p.sizes.vestScale; }) },
  { layer: 'L2', check: 'look: every cast builds', what: 'a cast file naming an archetype that does not exist, checked with L2 only (it must not pass unbuilt)', edit: e => e.json('casts/farmhand.json', c => { c.id = 'ghost'; c.archetype = 'giant'; }) },
  { layer: 'L3', check: 'retarget', what: 'support-hand point 20 cm farther out: short arms cannot reach it', cleanT: T => { T.reach.maxArm = 1.3; T.reach.maxLeg = 1.1; T.interpenetration.maxDepth = 0.1; }, edit: e => e.json('props/ak.json', p => { p.sockets.guard = [0, 0.066, 0.5]; }) },
  { layer: 'L3', check: 'retarget', what: 'the adult armScale range widened to 0.6 (L3 samples every corner of the range, so short arms are tried)', cleanT: T => { T.reach.maxArm = 1.3; T.reach.maxLeg = 1.1; T.interpenetration.maxDepth = 0.1; }, edit: e => e.json('style/body.json', b => { b.archetypes.adult.scales.armScale.range = [0.6, 1.15]; }) },
  { layer: 'L3', check: 'time scaling', what: 'burst time typed as a number (4.79) instead of tch+0.17', edit: e => e.json('acting/die-bitch.json', a => { a.events.find(v => v.type === 'burst').t = 4.79; }) },
  { layer: 'L4', check: 'render probe: no empty or black frame', what: 'the composer render call removed', edit: e => e.text('engine/main.js', '  post.composer.render();\n}', '}') },
  { layer: 'L4', check: 'render probe: frame has contrast', what: 'canvas contrast filter 0.05', edit: e => e.text('index.html', 'canvas{display:block}', 'canvas{display:block;filter:contrast(0.05)}') },
  { layer: 'L4', check: 'render probe: subject mask share', what: 'camera 30 m away on every key', edit: e => e.json('shots/camera.json', c => { c.shot.keys.forEach(k => { k.dist = 30; }); }) },
  { layer: 'L4', check: 'render probe: shadow-side ink', what: 'ink hull thickness the same on both sides', edit: e => e.text('engine/toon.js', 'transformed += normal * mix(uThick, uThin, lit);', 'transformed += normal * uThick;') },
  { layer: 'L4', check: 'audio: integrated loudness', what: 'a delivered film whose audio skipped the master, 6 LU too quiet (-20 LUFS)', edit: e => e.deliver('quiet.m4a', 'loudnorm=I=-20:TP=-3') },
  { layer: 'L4', check: 'audio: true peak', what: 'a delivered film mastered to a -0.1 dB ceiling instead of the limiter', cleanT: (T, S) => { S.rules.audio.truePeakMaxDb = -1.0; }, edit: e => e.deliver('hot.m4a', 'loudnorm=I=-14:TP=-0.1') },
  { layer: 'L4', check: 'audio: every sound onset', what: 'rack sound 3 frames late', edit: e => e.text('audio/mix.py', "add(fx, metal(1.0), ev('rack')[0]['t'], .38, -.1)", "add(fx, metal(1.0), ev('rack')[0]['t'] + .1, .38, -.1)") },
  { shot: 'drive-drift', layer: 'L0', check: 'wrong units or types', what: 'a baby put in the Aventador: its seated reach does not fit the wheel and pedals (composition)', edit: e => e.json('shots/drive-drift.json', s => { s.cast = 'casts/archetype-baby.json'; }) },
  { shot: 'drive-drift', layer: 'L2', check: 'contacts: hand stays on its prop point', what: 'right hand sent to the left grip of the steering wheel', edit: e => e.json('acting/drive-drift.json', a => { a.tracks.handR[0][1] = 'gripL'; }) },
  { shot: 'drive-drift', layer: 'L2', check: 'mount: hip joints sit on the mount socket', what: 'the engine stops pinning the hips to the seat (root at the socket, hips at standing height)', edit: e => e.text('engine/player.js', 'rig.root.parent.worldToLocal(mid); P.x -= mid.x; P.y -= mid.y; P.z -= mid.z;', 'rig.root.parent.worldToLocal(mid);') },
  { shot: 'drive-drift', layer: 'L2', check: 'interpenetration: body capsules vs prop solids', what: 'seat socket lowered 12 cm: the body sinks into the car floor', edit: e => e.json('props/aventador-rig.json', p => { p.sockets.seat[1] = 0.18; }) },
  { shot: 'drive-drift', layer: 'L2', check: 'vehicle: every tyre touches the road', what: 'front-left hub raised 6 cm: that tyre floats', edit: e => e.json('props/aventador-rig.json', p => { p.vehicle.wheels.FL.at[1] += 0.06; }) },
  { shot: 'drive-drift', layer: 'L2', check: 'vehicle: wheel spin times radius', what: 'the engine spins the wheels at half of v/r', edit: e => e.text('engine/vehicle.js', 'w.spin.rotation.set(S.dist / w.radius, 0, 0)', 'w.spin.rotation.set(S.dist / (2 * w.radius), 0, 0)') },
  { shot: 'drive-drift', layer: 'L2', check: 'vehicle: drift slip angle inside', what: 'slip peak 0.9 rad (52 deg) against the declared 25-40 deg', edit: e => e.json('shots/drive-drift.json', s => { s.propMotion.slip[2][1] = 0.9; s.propMotion.slip[3][1] = 0.85; }) },
  { shot: 'drive-drift', layer: 'L2', check: 'camera: prop centre inside the safe frame', what: 'every drive camera key aimed 6 m to the side of the car', edit: e => e.json('shots/camera-drive.json', c => { c.drive.keys.forEach(k => { k.target[0] += 6; }); }) },
  { shot: 'drive-drift', layer: 'L2', check: 'camera: prop whole inside the frame', what: 'every drive camera key pulled in to 40 % of its distance: the car is cropped on most frames', edit: e => e.json('shots/camera-drive.json', c => { c.drive.keys.forEach(k => { k.dist *= 0.4; }); }) },
  { shot: 'drive-drift', layer: 'L2', check: 'vehicle: every tyre touches the road', what: 'propMotion removed from the vehicle shot: no frame carries a moving car, so nothing is checked', edit: e => e.json('shots/drive-drift.json', s => { delete s.propMotion; }) },
  { shot: 'drive-drift', layer: 'L2', check: 'vehicle: wheel spin times radius', what: 'propMotion removed from the vehicle shot: no frame carries a moving car, so nothing is checked', edit: e => e.json('shots/drive-drift.json', s => { delete s.propMotion; }) },
  { shot: 'drive-drift', layer: 'L2', check: 'vehicle: drift slip angle inside', what: 'propMotion removed from the vehicle shot: no frame carries a moving car, so nothing is checked', edit: e => e.json('shots/drive-drift.json', s => { delete s.propMotion; }) },
  { shot: 'drive-drift', layer: 'L2', check: 'vehicle: longitudinal acceleration', what: 'launch to 18.5 m/s in 0.8 s (about 2.4 g) against the style maximum 1.2 g', edit: e => e.json('shots/drive-drift.json', s => { s.propMotion.speed = s.propMotion.speed.filter(k => k[0] !== 'launch+0.4').map(k => k[0] === 'launch+2.2' ? ['launch+0.8', 18.5, 'lin'] : k); }) },
  { shot: 'drive-drift', layer: 'L2', check: 'vehicle: every tyre touches the road', what: 'the rear tyre mesh sculpted 4 cm smaller than its rig radius (geometry, not the rig, sinks the check)', edit: e => e.text('props/aventador.js', 'cache[key] ||= { tyre: tyreGeo(w, D),', 'cache[key] ||= { tyre: tyreGeo(w.z < 0 ? { ...w, radius: w.radius - 0.04 } : w, D),') },
  { shot: 'drive-drift', layer: 'L4', check: 'audio: every sound onset', what: 'tyre screech 3 frames after the flick', edit: e => e.text('audio/drive-drift.py', "add(fx, screech(dur), EV['flick'], .55, -.3)", "add(fx, screech(dur), EV['flick'] + .1, .55, -.3)") },
  { shot: 'axe-chop', layer: 'L0', check: 'wrong units or types', what: 'a baby given the felling axe (composition: the axe is for adult and elder only)', edit: e => e.json('shots/axe-chop.json', s => { s.cast = 'casts/archetype-baby.json'; }) },
  { shot: 'axe-chop', layer: 'L2', check: 'fell: both hands on the axe handle mesh', what: 'lead-hand grip socket moved 8 cm off the handle sideways (the hand follows the socket, the mesh does not)', edit: e => e.json('props/felling-axe.json', p => { p.sockets.gripLead[0] = 0.08; }) },
  { shot: 'axe-chop', layer: 'L2', check: 'fell: axe blade edge meets the notch apex', what: 'tree moved 15 cm toward the chopper', edit: e => e.json('shots/axe-chop.json', s => { s.worldProps[0].at[0] -= 0.15; }) },
  { shot: 'axe-chop', layer: 'L2', check: 'foot skating: planted foot drift', what: 'stance stagger changed to 30 cm in the middle of the second swing', edit: e => e.json('acting/axe-chop.json', a => { a.tracks.stance.push(['chopB-0.5', a.tracks.stance[0][1]], ['chopB', [a.tracks.stance[0][1][0], 0.3, 0], 'eio']); }) },
  { shot: 'axe-chop', layer: 'L2', check: 'fell: notch depth (from the band mesh) never decreases', what: 'notch key at the third impact set to 2 cm, below the 6 cm of the second', edit: e => e.json('shots/axe-chop.json', s => { const n = s.worldProps[0].fell.notch; n[5][1] = 0.02; n[6][1] = 0.02; }) },
  { shot: 'axe-chop', layer: 'L2', check: 'fell: crown tilt (mesh top vs hinge) rises every frame', what: 'the engine reverses gravity once the tree passes 0.3 rad: the crown swings back up', edit: e => e.text('engine/fell.js', 'w += g * Math.sin(a) * dt;', 'w += (a > 0.3 ? -3 : 1) * g * Math.sin(a) * dt;') },
  { shot: 'axe-chop', layer: 'L2', check: 'fell: falling crown never sinks into the ground', what: 'the crown crush no longer holds the leaves on the leaf bed: the squashed crown sinks into the ground', edit: e => e.text('props/orange-tree.js', 'Math.max(floor, floor + (v.y - floor) * ky)', 'floor + (v.y - floor) * ky') },
  { shot: 'axe-chop', layer: 'L2', check: 'fell: a felled body ends at rest in its declared pose', what: 'the landing capped at 0.9 rad (52 deg): the tree stays propped on its crown', edit: e => e.json('props/orange-tree.json', p => { p.fall.restRad = 0.9; }) },
  { shot: 'axe-chop', layer: 'L2', check: 'fell: the felled body bounces the declared number', what: 'the engine drops the bounce: the trunk stops dead at its rest angle', edit: e => e.text('engine/fell.js', 'w = -M.restitution * w;', 'w = 0;') },
  { shot: 'axe-chop', layer: 'L4', check: 'visibility: subject not hidden by the scene', what: 'a 1.2 x 2.4 m grey box stands halfway between the camera and Hollis on every frame', edit: e => e.text('engine/main.js', '  scene.updateMatrixWorld();\n  post.composer.render();', '  { const h = rig.J.headCenter.getWorldPosition(V()), b = window.BOX ||= scene.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 0.2), new THREE.MeshBasicMaterial({ color: 0x777777 }))).children.at(-1); b.position.copy(cam.position).lerp(h, 0.5); b.position.y = h.y - 0.7; b.lookAt(cam.position.x, b.position.y, cam.position.z); }\n  scene.updateMatrixWorld();\n  post.composer.render();') },
  { shot: 'axe-chop', layer: 'L4', check: 'audio: every sound onset', what: 'the creak 3 frames after its creak event', edit: e => e.text('audio/axe-chop.py', 'add(fx, creak(f - c + .1), c, .5, 0)', 'add(fx, creak(f - c + .1), c + .1, .5, 0)') },
  { shot: 'axe-chop', layer: 'L2', check: 'fell: crown touches the ground within 1 frame', what: 'land mark 0.1 s (3 frames) after the crown reaches the ground', edit: e => e.json('voice/axe-chop.json', v => { v.marks.land += 0.1; }) },
  { shot: 'axe-chop', layer: 'L2', check: 'fell: the tree falls away from the chopper', what: 'tree turned 180 deg: the notch faces away and the crown falls toward the chopper', edit: e => e.json('shots/axe-chop.json', s => { s.worldProps[0].yaw += Math.PI; }) },
  { shot: 'axe-chop', layer: 'L2', check: 'fell: the tree (standing or falling) never cuts into the character', what: 'tree moved 0.9 m toward the chopper: the trunk stands in his body', edit: e => e.json('shots/axe-chop.json', s => { s.worldProps[0].at[0] -= 0.9; }) },
  { shot: 'axe-chop', layer: 'L2', check: 'camera: chopper and the tree', what: 'every chop camera key pulled in to half its distance', edit: e => e.json('shots/camera-chop.json', c => { c.chop.keys.forEach(k => { k.dist *= 0.5; }); }) },
  { shot: 'axe-chop', layer: 'L2', check: 'fell: a felled world prop is checked', what: 'worldProps removed from the shot: no tree is built, so nothing is checked', edit: e => e.json('shots/axe-chop.json', s => { delete s.worldProps; }) },
  { shot: 'axe-chop', layer: 'L4', check: 'audio: every sound onset', what: 'axe thunk and chips 3 frames after every impact', edit: e => e.text('audio/axe-chop.py', 'add(fx, chop(1.0 - .05 * i), t, .62, -.1); add(fx, chips(), t + .01, .12, -.25)', 'add(fx, chop(1.0 - .05 * i), t + .1, .62, -.1); add(fx, chips(), t + .11, .12, -.25)') },
  { shot: 'sf-doubt-2', layer: 'L0', check: 'actors: unique ids', what: 'the second actor given the id of the first ("taxidriver")', edit: e => e.json('shots/sf-doubt-2.json', s => { s.actors[0].id = 'taxidriver'; }) },
  { shot: 'sf-doubt-2', layer: 'L0', check: 'actors: unique ids', what: 'the second actor names a cast file that does not exist (casts/enginer.json)', edit: e => e.json('shots/sf-doubt-2.json', s => { s.actors[0].cast = 'casts/enginer.json'; }) },
  { shot: 'sf-doubt-2', layer: 'L0', check: 'actors: unique ids', what: 'the second actor mounted on a prop (acting.mount set on a supporting actor)', edit: e => e.json('acting/sf-doubt-engineer.json', a => { a.mount = 'seat'; }) },
  { shot: 'sf-doubt-2', layer: 'L0', check: 'wrong units or types [actor taxidriver]', what: 'the engineer mark written in centimetres ([850, -12500] against the +-500 m range)', edit: e => e.json('shots/sf-doubt-2.json', s => { s.actors[0].mark = [850, -12500]; }) },
  { shot: 'sf-doubt-2', layer: 'L0', check: 'unknown track, field, part or palette names [actor engineer]', what: 'the engineer eyewear slot names the necktie, an accessory part (kind mismatch)', edit: e => e.json('casts/engineer.json', c => { c.eyewear = { part: 'necktie' }; }) },
  { shot: 'sf-doubt-2', layer: 'L0', check: 'unknown track, field, part or palette names [actor taxidriver]', what: 'the taxi driver cast names a moustache part that does not exist ("moustach")', edit: e => e.json('casts/taxidriver.json', c => { c.facialhair = { part: 'moustach' }; }) },
  { shot: 'sf-doubt-2', layer: 'L0', check: 'wrong units or types [actor taxidriver]', what: 'the ivy cap crown radius 9 head radii (range 0.53 to 2.12)', edit: e => e.json('parts/headwear/ivy-cap.json', p => { p.sizes.crownRadius.value = 9; }) },
  { shot: 'sf-doubt-2', layer: 'L2', check: 'actors: no two actors stand inside each other', what: 'the engineer mark moved onto the taxi driver mark', edit: e => e.json('shots/sf-doubt-2.json', s => { s.actors[0].mark = [-0.15, -12.6]; }) },
  { shot: 'sf-doubt-2', layer: 'L2', check: 'contacts: hand stays on its prop point [actor engineer]', what: 'clipboard grip socket moved 5 cm (the taxi driver rows stay green)', edit: e => e.json('props/clipboard.json', p => { p.sockets.gripTrail = [0.05, 0, 0]; }), withProp: true },
  { shot: 'sf-doubt-2', layer: 'L2', check: 'reach: arm no longer than its length [actor engineer]', what: 'the engineer right hand sent 1.6 arm lengths in front of the shoulder', edit: e => e.json('acting/sf-doubt-engineer.json', a => { a.tracks.handR = [[0, [-0.05, -0.42, 1.6]]]; }) },
  { shot: 'sf-doubt-2', layer: 'L2', check: 'camera: head inside the safe frame (share of frames) [actor engineer]', what: 'the engineer stands 6 m to the right of the camera target, outside the frame', edit: e => e.json('shots/sf-doubt-2.json', s => { s.actors[0].mark = [6, -12.5]; }) },
  { shot: 'sf-doubt-2', layer: 'L2', check: 'prop scale: measured size equals declared size [actor engineer]', what: 'declared size 0.4 m for a 0.315 m clipboard', edit: e => e.json('props/clipboard.json', p => { p.realSize.length = 0.4; }), withProp: true },
  { shot: 'sf-doubt-2', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh [actor engineer]', what: 'the round glasses lose their ringRadius size, the rims are NaN', edit: e => e.json('parts/eyewear/round-glasses.json', p => { delete p.sizes.ringRadius; }) },
  { shot: 'sf-doubt-2', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh [actor taxidriver]', what: 'the driver jacket loses its fullness size, the garment shell is NaN', edit: e => e.json('parts/outerwear/driver-jacket.json', p => { delete p.sizes.fullness; }) },
  { shot: 'sf-doubt-2', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh [actor engineer]', what: 'the side-part hair loses its frontDeg size, the hair shell is NaN', edit: e => e.json('parts/hair/side-part.json', p => { delete p.sizes.frontDeg; }) },
  { shot: 'sf-doubt-2', layer: 'L2', check: 'sleeve: a sleeve is wider than the arm it covers [actor taxidriver]', what: 'the driver jacket sleeveFullness 0.9: the sleeve tube is thinner than the arm and hides inside it', edit: e => e.json('parts/outerwear/driver-jacket.json', p => { p.sizes.sleeveFullness.value = 0.9; }) },
  { shot: 'sf-doubt-2', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh [actor taxidriver]', what: 'the driver jacket loses its lapelWidth size, the lapel panels are NaN', edit: e => e.json('parts/outerwear/driver-jacket.json', p => { delete p.sizes.lapelWidth; }) },
  { layer: 'L1', check: 'no character-specific value in engine', what: 'the button radius 0.0065 m written into wardrobe.js instead of read from the part file', edit: e => e.text('engine/wardrobe.js', 'Z.buttonRadius * k', '0.0065 * k') },
  { shot: 'idle-taxidriver', layer: 'L2', check: 'cap nape: a nape cover reaches below the cap band', what: 'the ivy cap detail loses its napeDrop size: the nape cover would end at the band', edit: e => e.json('parts/headwear/ivy-cap-detail.json', p => { delete p.sizes.napeDrop; }) },
  { shot: 'idle-taxidriver', layer: 'L2', check: 'cap nape: a nape cover reaches below the cap band', what: 'the ivy cap detail napeDrop 0 (inside its range): nape cover of no length', edit: e => e.json('parts/headwear/ivy-cap-detail.json', p => { p.sizes.napeDrop.value = 0; }) },
  { shot: 'idle-taxidriver', layer: 'L2', check: 'cap nape: a nape cover reaches below the cap band', what: 'the ivy cap detail loses its coverDeg size: the hair would show under the cap', edit: e => e.json('parts/headwear/ivy-cap-detail.json', p => { delete p.sizes.coverDeg; }) },
  { shot: 'idle-taxidriver', layer: 'L1', check: 'no character-specific value in engine', what: 'the cap seam thickness 0.012 head radii written into wardrobe.js instead of read from the part file', edit: e => e.text('engine/wardrobe.js', '() => Z.seamTube,', '() => 0.012,') },
  { shot: 'idle-taxidriver', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the ivy cap detail loses its seamTube size, the seam lines are NaN', edit: e => e.json('parts/headwear/ivy-cap-detail.json', p => { delete p.sizes.seamTube; }) },
  { shot: 'idle-taxidriver', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the ivy cap detail loses its peakCurve size, the peak is NaN', edit: e => e.json('parts/headwear/ivy-cap-detail.json', p => { delete p.sizes.peakCurve; }) },
  { shot: 'idle-taxidriver', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the ivy cap detail loses its bandOutset size, the band is NaN', edit: e => e.json('parts/headwear/ivy-cap-detail.json', p => { delete p.sizes.bandOutset; }) },
  { shot: 'idle-taxidriver', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the moustache detail loses its tuftGap size, the tufts are NaN', edit: e => e.json('parts/facialhair/moustache-detail.json', p => { delete p.sizes.tuftGap; }) },
  { shot: 'idle-taxidriver', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the shell hair loses its frontDeg size (moved out of build.js), the hair shell is NaN', edit: e => e.json('parts/hair/shell.json', p => { delete p.sizes.frontDeg; }) },
  { shot: 'idle-braess', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the sweater detail loses its shirtCollarDrop size, the shirt collar is NaN', edit: e => e.json('parts/outerwear/vneck-sweater-detail.json', p => { delete p.sizes.shirtCollarDrop; }) },
  { shot: 'idle-braess', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the wavy hair detail loses its lockDepth size, the locks are NaN', edit: e => e.json('parts/hair/wavy-detail.json', p => { delete p.sizes.lockDepth; }) },
  { shot: 'idle-braess', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the wavy hair detail loses its sideburnLength size, the sideburns are NaN', edit: e => e.json('parts/hair/wavy-detail.json', p => { delete p.sizes.sideburnLength; }) },
  { shot: 'idle-engineer', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the horn-rimmed glasses detail (the engineer glasses) loses its glintAngle size, the glints are NaN', edit: e => e.json('parts/eyewear/horn-glasses-detail.json', p => { delete p.sizes.glintAngle; }) },
  { shot: 'idle-engineer', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the horn-rimmed glasses detail (the engineer glasses) loses its nosePadAngle size, the nose pads are NaN', edit: e => e.json('parts/eyewear/horn-glasses-detail.json', p => { delete p.sizes.nosePadAngle; }) },
  { shot: 'idle-engineer', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the necktie detail loses its clipHeight size, the tie clip is NaN', edit: e => e.json('parts/accessory/necktie-detail.json', p => { delete p.sizes.clipHeight; }) },
  { shot: 'idle-engineer', layer: 'L2', check: 'pocket tool: a slide rule and a pencil stand out of their pocket', what: 'the suit jacket slide rule 0.04 m long and sunk 0.06 m (both inside their ranges): it ends under the pocket mouth', edit: e => e.json('parts/outerwear/suit-jacket-detail.json', p => { p.sizes.ruleLength.value = 0.04; p.sizes.ruleSink.value = 0.06; }) },
  { shot: 'idle-engineer', layer: 'L2', check: 'pocket tool: a slide rule and a pencil stand out of their pocket', what: 'the suit jacket pencil 0.04 m long and sunk 0.06 m (both inside their ranges): it hides in the pocket', edit: e => e.json('parts/outerwear/suit-jacket-detail.json', p => { p.sizes.pencilLength.value = 0.04; p.sizes.pencilSink.value = 0.06; }) },
  { shot: 'idle-engineer', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the suit jacket loses its weltWidth size, the pocket welt is NaN', edit: e => e.json('parts/outerwear/suit-jacket-detail.json', p => { delete p.sizes.weltWidth; }) },
  { shot: 'idle-engineer', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the suit jacket loses its pencilTip size, the pencil tip is NaN', edit: e => e.json('parts/outerwear/suit-jacket-detail.json', p => { delete p.sizes.pencilTip; }) },
  { shot: 'idle-engineer', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the suit jacket loses its cursorHeight size, the slide rule cursor is NaN', edit: e => e.json('parts/outerwear/suit-jacket-detail.json', p => { delete p.sizes.cursorHeight; }) },
  { shot: 'idle-engineer', layer: 'L1', check: 'no character-specific value in engine', what: 'the welt width 0.06 m written into wardrobe.js instead of read from the part file', edit: e => e.text('engine/wardrobe.js', 'Z.weltWidth * k', '0.06 * k') },
  { shot: 'idle-braess', layer: 'L2', check: 'sleeve: a sleeve is wider than the arm it covers', what: 'the sweater detail sleeveFullness 0.9: the sweater sleeve hides inside the arm', edit: e => e.json('parts/outerwear/vneck-sweater-detail.json', p => { p.sizes.sleeveFullness.value = 0.9; }) },
  { shot: 'sb-pose-L02', layer: 'L2', check: 'seat: hips sit at the declared seat height', what: 'the seated driver hip height track raised to 0.9 leg lengths while the intent still declares the seat at 0.64', edit: e => e.json('acting/sb-L02.json', a => { a.tracks.hipHeight[0][1] = 0.9; }) },
  { shot: 'sb-pose-L11', layer: 'L2', check: 'seat: hips sit at the declared seat height', what: 'the bench seat declared at 0.8 leg lengths while the engineer sits at 0.64', edit: e => e.json('acting/sb-L11.json', a => { a.intent.seats[0].height = 0.8; }) },
  { shot: 'sb-pose-L11', layer: 'L2', check: 'contacts: planted foot on the ground', what: 'the engineer right foot target lifted to 0.2 of the body height above the bench floor (object foot target)', edit: e => e.json('acting/sb-L11.json', a => { a.tracks.footR[0][1].height = 0.2; }) },
  { shot: 'sb-pose-L01', layer: 'L2', check: 'surface: hand rests at the declared surface height', what: 'the left hand track lifted to 0.55 of the body height, 12 percent above the table it declares (0.43)', edit: e => e.json('acting/sb-L01.json', a => { a.tracks.handL[0][1].height = 0.55; }) },
  { shot: 'sb-pose-L10', layer: 'L2', check: 'surface: hand rests at the declared surface height', what: 'the desk declared at 0.6 of the body height while the left hand rests at 0.42', edit: e => e.json('acting/sb-L10.json', a => { a.intent.surfaces[0].height = 0.6; }) },
  { shot: 'sb-pose-L03', layer: 'L2', check: 'touch: tool tip reaches its target', what: 'the clipboard sheet target socket tally moved 5 cm: the pencil tip no longer reaches the sheet on "counting"', edit: e => e.json('props/clipboard.json', p => { p.sockets.tally[0] += 0.05; }) },
  { shot: 'sb-pose-L10', layer: 'L2', check: 'touch: tool tip reaches its target', what: 'the pen tap declared on a paper at 0.6 of the body height while the pen tip meets the desk at 0.42', edit: e => e.json('acting/sb-L10.json', a => { a.intent.touches[0].target = 0.6; }) },
  { shot: 'sb-pose-L03', layer: 'L0', check: 'socket or contact names a point', what: 'the pencil tick names the tool point "pencil.tipp"', edit: e => e.json('acting/sb-L03.json', a => { a.intent.touches[0].tool = 'pencil.tipp'; }) },
  { shot: 'sb-pose-L03', layer: 'L0', check: 'socket or contact names a point', what: 'the clipboard is held by a grip point "gripLeadd" that does not exist', edit: e => e.json('acting/sb-L03.json', a => { a.propGrip = 'gripLeadd'; }) },
  { shot: 'sb-pose-L03', layer: 'L0', check: 'wrong units or types', what: 'the held pencil is told to sit in a hand "M" (R or L)', edit: e => e.json('shots/sb-pose-L03.json', s => { s.held[0].hand = 'M'; }) },
  { shot: 'sb-pose-L07', layer: 'L2', check: 'look: every cast builds with finite geometry and no empty mesh', what: 'the hard hat loses its crownHeight size, the dome is NaN', edit: e => e.json('parts/headwear/hardhat.json', p => { delete p.sizes.crownHeight; }) },
  { shot: 'sb-pose-L07', layer: 'L2', check: 'reach: leg no longer than its length', what: 'the rear foot of the pushing worker sent 0.9 leg lengths behind the hips', edit: e => e.json('acting/sb-L07.json', a => { a.tracks.footR[0][1].forward = -0.9; }) },
  { shot: 'sb-pose-L11', layer: 'L2', check: 'prop scale: measured size equals declared size', what: 'declared size 0.2 m for a 0.12 m coffee cup', edit: e => e.json('props/coffee-cup.json', p => { p.realSize.length = 0.2; }), withProp: true },
  { shot: 'sb-pose-L03', layer: 'L2', check: 'prop scale: measured size equals declared size (held pencil)', what: 'declared size 0.3 m for a 0.17 m pencil (held in the free hand)', edit: e => e.json('props/pencil.json', p => { p.realSize.length = 0.3; }), withProp: true },
  ...CAR_MUTANTS,
  ...TAXI_MUTANTS,
  { layer: 'L5', check: 'regression: stills vs golden, worst mean', what: 'bandana red turned blue in the cast file', edit: e => e.json('casts/dutch.json', c => { c.headwear = { part: 'bandana', slots: { color: 'bandana-blue' } }; }) },
  { layer: 'L5', check: 'regression: stills vs golden, most pixels', what: 'bandana red turned blue in the cast file', edit: e => e.json('casts/dutch.json', c => { c.headwear = { part: 'bandana', slots: { color: 'bandana-blue' } }; }) },
];

const rowOf = (rows, check) => rows.find(r => r.check.includes(check));

let counter = 0;
export async function runProof(filter) {
  const results = [];
  const cleanCache = new Map();
  for (const m of MUTANTS) {
    if (filter && !`${m.shot || 'die-bitch'} ${m.layer} ${m.check}`.includes(filter)) continue;
    const layers = new Set([m.layer]);
    const skipProp = !m.withProp;
    const shotId = m.shot || 'die-bitch';
    const cleanKey = `${shotId}|${m.layer}|${skipProp}|${m.cleanT ? m.cleanT.toString() : ''}`;
    const dir = freshCopy(`mutant-${++counter}`);
    const patchT = m.patchT || null;
    const cleanPatch = (T, S) => { m.cleanT?.(T, S); };
    let clean = cleanCache.get(cleanKey);
    if (!clean) { clean = (await runGate({ root: dir, shotId, layers, keepGoing: true, patchT: cleanPatch, skipProp })).rows; cleanCache.set(cleanKey, clean); }
    const cleanRow = rowOf(clean, m.check);
    if (m.edit) m.edit(editor(dir));
    let mutantRows;
    try { mutantRows = (await runGate({ root: dir, shotId, layers, keepGoing: true, patchT: (T, S) => { cleanPatch(T, S); m.patchT?.(T, S); }, skipProp })).rows; } catch (err) { mutantRows = []; console.log(`crash: ${err.message.split('\n')[0]}`); }
    const mutRow = rowOf(mutantRows, m.check);
    const caught = !!cleanRow?.pass && mutRow && !mutRow.pass;
    results.push({ shot: shotId, layer: m.layer, check: m.check, bar: cleanRow?.bar, what: m.what, clean: cleanRow ? `${cleanRow.value} ${cleanRow.pass ? 'pass' : 'FAIL'}` : 'missing', mutant: mutRow ? `${mutRow.value} ${mutRow.pass ? 'pass' : 'FAIL'}` : 'missing', caught, cleanOverride: !!m.cleanT });
    console.log(`${caught ? 'CAUGHT ' : 'MISSED '} ${shotId} ${m.layer} ${m.check} | clean ${results.at(-1).clean} | mutant ${results.at(-1).mutant}`);
    fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  const n = results.filter(r => r.caught).length;
  console.log(`mutation score: ${n}/${results.length} caught`);
  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const results = await runProof(process.argv[2]);
  if (process.env.GATE_PROOF_JSON) fs.writeFileSync(process.env.GATE_PROOF_JSON, JSON.stringify(results, null, 1));
  process.exit(results.every(r => r.caught) ? 0 : 1);
}
