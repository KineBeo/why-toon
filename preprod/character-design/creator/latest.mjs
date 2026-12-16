import { promises as fs } from "node:fs";
import path from "node:path";

const STATUSES = ["In Progress", "In Review", "Retake", "Approved"];
const LEGACY = { passed: "Approved", review: "In Review" };
const VER = /^v(\d+)$/;

async function readJson(file) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return null;
  }
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

async function stamp(file) {
  try {
    const st = await fs.stat(file);
    return Math.round(st.mtimeMs);
  } catch {
    return 0;
  }
}

async function dirs(dir, re) {
  let list;
  try {
    list = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return list.filter((e) => e.isDirectory() && (!re || re.test(e.name))).map((e) => e.name);
}

function byVersion(a, b) {
  return Number(VER.exec(b)[1]) - Number(VER.exec(a)[1]);
}

function normStatus(raw) {
  if (!raw) return "In Review";
  const s = typeof raw === "object" ? raw.status : raw;
  if (STATUSES.includes(s)) return s;
  if (LEGACY[s]) return LEGACY[s];
  return "In Review";
}

async function readStatus(file) {
  const j = await readJson(file);
  const rec = j && typeof j === "object" ? j : {};
  return { status: j ? normStatus(j) : "In Review", by: rec.by || null, at: rec.at || null, note: rec.note || "", reviewedVersion: rec.version || null };
}

function vehicleOf(...sources) {
  for (const s of sources) {
    if (!s) continue;
    const v = s.vehicle;
    if (v && typeof v === "object" && v.kind) return { kind: v.kind, version: v.version || null };
    if (typeof v === "string") return { kind: v, version: s.vehicle_version || null };
  }
  return null;
}

function propsOf(meta, curves) {
  let keys = null;
  if (meta && Array.isArray(meta.props)) keys = meta.props;
  else if (meta && meta.props && typeof meta.props === "object") keys = Object.keys(meta.props);
  else if (curves && curves.props && typeof curves.props === "object") keys = Object.keys(curves.props);
  return (keys || []).map((k) => String(k).replace(/_/g, "-"));
}

async function actingCatalog(filmRoot) {
  const base = path.join(filmRoot, "production/animation/acting");
  const out = [];
  for (const shot of (await dirs(base)).sort()) {
    const manifest = await readJson(path.join(filmRoot, "production/animation/assembly", shot, "v001/manifest.json"));
    const layers = (manifest && manifest.layers) || [];
    for (const character of (await dirs(path.join(base, shot))).sort()) {
      const charDir = path.join(base, shot, character);
      let found = null;
      const steps = (await dirs(charDir, /^\d+-/)).sort().reverse();
      for (const step of steps) {
        const versions = (await dirs(path.join(charDir, step), VER)).sort(byVersion);
        for (const version of versions) {
          if (await exists(path.join(charDir, step, version, "meta.json"))) {
            found = { step, version };
            break;
          }
        }
        if (found) break;
      }
      if (!found) continue;
      const { step, version } = found;
      const stepRel = `production/animation/acting/${shot}/${character}/${step}`;
      const rel = `${stepRel}/${version}`;
      const dirAbs = path.join(filmRoot, rel);
      const meta = await readJson(path.join(dirAbs, "meta.json"));
      const curves = await readJson(path.join(dirAbs, "curves.json"));
      const layer = layers.find((l) => l.character === character && l.step === step && l.version === version);
      out.push({
        id: `${shot}/${character}`,
        shot,
        character,
        step,
        version,
        format: meta && meta.format === "take-v1" ? "take-v1" : "legacy",
        dir: rel,
        ...(await readStatus(path.join(filmRoot, stepRel, "status.json"))),
        statusFile: `${stepRel}/status.json`,
        props: propsOf(meta, curves),
        vehicle: vehicleOf(meta, curves, layer),
        stamp: Math.max(await stamp(path.join(dirAbs, "meta.json")), await stamp(path.join(dirAbs, "curves.json"))),
        frames: (meta && meta.frame_range) || (curves && curves.frame_range) || null,
      });
    }
  }
  return out;
}

async function modelEntry(filmRoot, kind, name, relBase) {
  const versions = (await dirs(path.join(filmRoot, relBase), VER)).sort(byVersion);
  for (const version of versions) {
    const dirAbs = path.join(filmRoot, relBase, version);
    if (!(await exists(path.join(dirAbs, "model.glb")))) continue;
    const rel = `${relBase}/${version}`;
    return {
      id: `${kind === "hero" ? "hero" : "vehicle"}/${name}`,
      kind,
      name,
      version,
      dir: rel,
      glb: "model.glb",
      stamp: await stamp(path.join(dirAbs, "model.glb")),
      lod1: (await exists(path.join(dirAbs, "lod-1.glb"))) ? "lod-1.glb" : null,
      sockets: (await exists(path.join(dirAbs, "sockets.json"))) ? "sockets.json" : null,
      ...(await readStatus(path.join(dirAbs, "status.json"))),
      versions: (await Promise.all(versions.map(async (v) => ((await exists(path.join(filmRoot, relBase, v, "model.glb"))) ? v : null)))).filter(Boolean),
      poster: (await exists(path.join(dirAbs, "clay/three-quarter.png"))) ? `${rel}/clay/three-quarter.png` : null,
      statusFile: `${rel}/status.json`,
    };
  }
  return null;
}

async function modelCatalog(filmRoot) {
  const out = [];
  const heroBase = path.join(filmRoot, "production/assets/hero");
  for (const name of (await dirs(heroBase)).sort()) {
    const e = await modelEntry(filmRoot, "hero", name, `production/assets/hero/${name}`);
    if (e) out.push(e);
  }
  const vehBase = path.join(filmRoot, "production/assets/models/vehicle");
  for (const name of (await dirs(vehBase, /^car-seed-/)).sort()) {
    const e = await modelEntry(filmRoot, "vehicle-seed", name, `production/assets/models/vehicle/${name}`);
    if (e) out.push(e);
  }
  return out;
}

export async function catalog(filmRoot) {
  return { acting: await actingCatalog(filmRoot), models: await modelCatalog(filmRoot) };
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const NOTE_MAX = 2000;

export async function setStatus(filmRoot, item, status, note, by) {
  if (!STATUSES.includes(status)) throw Object.assign(new Error(`bad status: ${status}`), { code: 400 });
  note = typeof note === "string" ? note.trim() : "";
  if (note.length > NOTE_MAX) throw Object.assign(new Error(`note is ${note.length} characters, the limit is ${NOTE_MAX}`), { code: 400 });
  if (status === "Retake" && !note) throw Object.assign(new Error("a Retake needs a note that says what to fix"), { code: 400 });
  by = String(by || "").trim().slice(0, 40);
  if (!by) throw Object.assign(new Error("by is required: who made this decision"), { code: 400 });
  const at = new Date().toISOString();
  const file = path.join(filmRoot, item.statusFile);
  const record = { ...((await readJson(file)) || {}), status, version: item.version, by, at, note };
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(record, null, 2) + "\n");
  if (status === "Retake") {
    const isActing = item.statusFile.startsWith("production/animation/");
    const dir = isActing
      ? path.join(filmRoot, "production/animation/dailies", `${today()}-creator`)
      : path.join(filmRoot, "production/assets/qc", `${today()}-creator`);
    const notesFile = path.join(dir, "notes.json");
    const list = (await readJson(notesFile)) || [];
    list.push({ id: item.id, version: item.version, status, note, by, at });
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(notesFile, JSON.stringify(list, null, 2) + "\n");
  }
  return record;
}
