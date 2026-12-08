/**
 * Physics lab (1.11.0, ADR 0021): the data saved with the project and the engine-independent parts of a run.
 * Units: millimetres, grams and seconds (the 3D editor works in mm; Z is up). Speeds in mm/s, angular speeds in °/s.
 * The engine (Rapier, Apache-2.0) is only touched in `physics-sim.ts`, which is loaded on demand.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { matrixToTransform } from './math';
import type { SceneObject, Transform, Vec3 } from './types';

export type PhysRole = 'dynamic' | 'static' | 'off';
export type PhysMaterial = 'wood' | 'plastic' | 'metal' | 'rubber' | 'ice';
export type JointKind = 'hinge' | 'fixed' | 'spring';
export type Axis = 'x' | 'y' | 'z';

/**
 * Generic typical values: density in g/cm³, friction and restitution coefficients (0–1). Rapier combines two
 * surfaces by the average of their coefficients.
 */
export const MATERIALS: Record<PhysMaterial, { density: number; friction: number; restitution: number }> = {
  wood: { density: 0.6, friction: 0.5, restitution: 0.3 },
  plastic: { density: 1.24, friction: 0.35, restitution: 0.4 },
  metal: { density: 7.85, friction: 0.4, restitution: 0.2 },
  rubber: { density: 1.1, friction: 0.9, restitution: 0.8 },
  ice: { density: 0.92, friction: 0.05, restitution: 0.1 },
};
export const MATERIAL_IDS = Object.keys(MATERIALS) as PhysMaterial[];
const ROLES: PhysRole[] = ['dynamic', 'static', 'off'];
const KINDS: JointKind[] = ['hinge', 'fixed', 'spring'];
const AXES: Axis[] = ['x', 'y', 'z'];

export interface PhysBody {
  role: PhysRole;
  material: PhysMaterial;
  /** Initial linear velocity, mm/s. */
  v0?: Vec3;
  /** Initial angular velocity, °/s. */
  w0?: Vec3;
  /** Draw the path of this body's centre. */
  trace?: boolean;
}

export interface PhysJoint {
  id: string;
  kind: JointKind;
  /** Object ids; `b` null joins `a` to the world (the fixed ground frame). */
  a: string;
  b: string | null;
  /** Joint point in world mm at the start (for a spring: the end on `a`). */
  anchor: Vec3;
  /** Spring only: the end on `b` (or in the world), world mm at the start. */
  anchor2?: Vec3;
  /** Hinge axis (world axis at the start). */
  axis: Axis;
  /** Hinge motor: target speed in rpm (positive = counter-clockwise around +axis) and maximum torque in N·m. */
  motor?: { rpm: number; torque: number };
  /** Spring: stiffness N/m, damping N·s/m, rest length mm. */
  spring?: { stiffness: number; damping: number; rest: number };
}

export interface PhysicsSettings {
  /** Gravity, m/s² (pointing down −Z). */
  gravity: number;
  /** Seconds to record. */
  duration: number;
  /** A fixed floor at Z = 0. */
  ground: boolean;
  groundMaterial: PhysMaterial;
}

export interface PhysicsDoc {
  v: 1;
  settings: PhysicsSettings;
  /** Per object id; an object without an entry uses `defaultBody`. */
  bodies: Record<string, PhysBody>;
  joints: PhysJoint[];
}

export const PHYS_LIMITS = { minDuration: 0.5, maxDuration: 20, fps: 60, substeps: 2, maxBodies: 80, maxHullPoints: 1500, maxGravity: 50, maxSpeed: 20000, maxRpm: 600, maxTorque: 50, maxStiffness: 100000, maxDamping: 1000 };
export const DEFAULT_SETTINGS: PhysicsSettings = { gravity: 9.81, duration: 5, ground: true, groundMaterial: 'wood' };

export function emptyPhysics(): PhysicsDoc {
  return { v: 1, settings: { ...DEFAULT_SETTINGS }, bodies: {}, joints: [] };
}

/** The physics of an object: holes and hidden shapes take no part; others default to a plastic dynamic body. */
export function bodyOf(p: PhysicsDoc, obj: SceneObject): PhysBody {
  if (obj.hole || obj.hidden) return { role: 'off', material: 'plastic' };
  return p.bodies[obj.id] ?? { role: 'dynamic', material: 'plastic' };
}

const num = (x: unknown, lo: number, hi: number, what: string): number => {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < lo || x > hi) throw new Error(`physics: ${what}`);
  return x;
};
const vec = (x: unknown, lim: number, what: string): Vec3 => {
  if (!Array.isArray(x) || x.length !== 3) throw new Error(`physics: ${what}`);
  return [num(x[0], -lim, lim, what), num(x[1], -lim, lim, what), num(x[2], -lim, lim, what)];
};
const oneOf = <T extends string>(x: unknown, list: readonly T[], what: string): T => {
  if (!list.includes(x as T)) throw new Error(`physics: ${what}`);
  return x as T;
};
const obj = (x: unknown, what: string): Record<string, unknown> => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error(`physics: ${what}`);
  return x as Record<string, unknown>;
};

/** Validate saved data (throws on anything malformed) and return a clean copy. */
export function validatePhysics(data: unknown): PhysicsDoc {
  const d = obj(data, 'section');
  if (d.v !== 1) throw new Error('physics: version');
  const s = obj(d.settings, 'settings');
  const settings: PhysicsSettings = {
    gravity: num(s.gravity, 0, PHYS_LIMITS.maxGravity, 'gravity'),
    duration: num(s.duration, PHYS_LIMITS.minDuration, PHYS_LIMITS.maxDuration, 'duration'),
    ground: s.ground === undefined ? true : !!s.ground,
    groundMaterial: s.groundMaterial === undefined ? 'wood' : oneOf(s.groundMaterial, MATERIAL_IDS, 'ground material'),
  };
  const bodies: Record<string, PhysBody> = {};
  for (const [id, raw] of Object.entries(obj(d.bodies ?? {}, 'bodies'))) {
    const b = obj(raw, 'body');
    const out: PhysBody = { role: oneOf(b.role, ROLES, 'role'), material: oneOf(b.material, MATERIAL_IDS, 'material') };
    if (b.v0 !== undefined) out.v0 = vec(b.v0, PHYS_LIMITS.maxSpeed, 'v0');
    if (b.w0 !== undefined) out.w0 = vec(b.w0, 36000, 'w0');
    if (b.trace !== undefined) out.trace = !!b.trace;
    bodies[id] = out;
  }
  if (!Array.isArray(d.joints ?? [])) throw new Error('physics: joints');
  const ids = new Set<string>();
  const joints: PhysJoint[] = ((d.joints ?? []) as unknown[]).map((raw) => {
    const j = obj(raw, 'joint');
    if (typeof j.id !== 'string' || !j.id || ids.has(j.id)) throw new Error('physics: joint id');
    ids.add(j.id);
    if (typeof j.a !== 'string' || !j.a) throw new Error('physics: joint a');
    if (j.b !== null && (typeof j.b !== 'string' || !j.b || j.b === j.a)) throw new Error('physics: joint b');
    const out: PhysJoint = { id: j.id, kind: oneOf(j.kind, KINDS, 'joint kind'), a: j.a, b: j.b as string | null, anchor: vec(j.anchor, 1e5, 'anchor'), axis: oneOf(j.axis ?? 'z', AXES, 'axis') };
    if (j.anchor2 !== undefined) out.anchor2 = vec(j.anchor2, 1e5, 'anchor2');
    if (j.motor !== undefined) {
      const m = obj(j.motor, 'motor');
      out.motor = { rpm: num(m.rpm, -PHYS_LIMITS.maxRpm, PHYS_LIMITS.maxRpm, 'rpm'), torque: num(m.torque, 0, PHYS_LIMITS.maxTorque, 'torque') };
    }
    if (j.spring !== undefined) {
      const m = obj(j.spring, 'spring');
      out.spring = { stiffness: num(m.stiffness, 0, PHYS_LIMITS.maxStiffness, 'stiffness'), damping: num(m.damping, 0, PHYS_LIMITS.maxDamping, 'damping'), rest: num(m.rest, 0, 1e5, 'rest') };
    }
    return out;
  });
  return { v: 1, settings, bodies, joints };
}

export const AXIS_VEC: Record<Axis, Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/** Unit conversions from the lab's units to the simulation's (mm, g, s). */
export const UNITS = {
  /** g/cm³ → g/mm³ */
  density: (gcm3: number) => gcm3 / 1000,
  /** m/s² → mm/s² */
  accel: (ms2: number) => ms2 * 1000,
  /** N·m → g·mm²/s² */
  torque: (nm: number) => nm * 1e9,
  /** N/m → g/s² */
  stiffness: (npm: number) => npm * 1000,
  /** N·s/m → g/s */
  damping: (nspm: number) => nspm * 1000,
  /** rpm → rad/s */
  rpm: (rpm: number) => (rpm * 2 * Math.PI) / 60,
  /** °/s → rad/s */
  degs: (d: number) => (d * Math.PI) / 180,
};

/**
 * A recorded run. For each frame and body: position of the body origin (mm), orientation quaternion (x y z w)
 * and linear velocity (mm/s), 10 floats. Every body starts with the identity orientation at `origin`
 * (the object's position), so the object's matrix at frame f is T(p) · R(q) · T(−origin) · start.
 */
export interface Recording {
  fps: number;
  frames: number;
  ids: string[];
  names: string[];
  origin: Vec3[];
  start: Matrix4[];
  /** Centre of each object's bounding box in its own frame, for traces. */
  centre: Vec3[];
  data: Float32Array;
  /** Wall-clock milliseconds the run took. */
  ms: number;
  /** Bodies that fell through or left the scene, joints that were skipped… (message keys with an argument). */
  notes: { key: string; arg: string }[];
}
export const REC_STRIDE = 10;

export function poseMatrix(rec: Recording, body: number, frame: number, target = new Matrix4()): Matrix4 {
  const f = Math.max(0, Math.min(rec.frames - 1, Math.round(frame)));
  const o = (f * rec.ids.length + body) * REC_STRIDE, d = rec.data, [ox, oy, oz] = rec.origin[body];
  target.compose(new Vector3(d[o], d[o + 1], d[o + 2]), new Quaternion(d[o + 3], d[o + 4], d[o + 5], d[o + 6]), new Vector3(1, 1, 1));
  return target.multiply(new Matrix4().makeTranslation(-ox, -oy, -oz)).multiply(rec.start[body]);
}

/** The transform of a body's object at a frame: a rigid motion, so the scale stays exactly the design's. */
export function transformAt(rec: Recording, body: number, frame: number, scale: Vec3): Transform {
  const t = matrixToTransform(poseMatrix(rec, body, frame));
  return { ...t, scale: [...scale] as Vec3 };
}

/** World position of a body's bounding-box centre at a frame. */
export function centreAt(rec: Recording, body: number, frame: number): Vec3 {
  const v = new Vector3(...rec.centre[body]).applyMatrix4(poseMatrix(rec, body, frame));
  return [v.x, v.y, v.z];
}

export function velocityAt(rec: Recording, body: number, frame: number): Vec3 {
  const f = Math.max(0, Math.min(rec.frames - 1, Math.round(frame)));
  const o = (f * rec.ids.length + body) * REC_STRIDE + 7, d = rec.data;
  return [d[o], d[o + 1], d[o + 2]];
}

/** Path of a body's centre, every `step` frames. */
export function tracePath(rec: Recording, body: number, step = 2): Vec3[] {
  const out: Vec3[] = [];
  for (let f = 0; f < rec.frames; f += step) out.push(centreAt(rec, body, f));
  if ((rec.frames - 1) % step) out.push(centreAt(rec, body, rec.frames - 1));
  return out;
}

const r3 = (x: number) => (Math.round(x * 1000) / 1000).toString();
const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** One row per frame and body: time, name, centre position and velocity, speed. */
export function recordingCsv(rec: Recording, header = ['t (s)', 'body', 'x (mm)', 'y (mm)', 'z (mm)', 'vx (mm/s)', 'vy (mm/s)', 'vz (mm/s)', 'speed (mm/s)']): string {
  const rows = [header.map(csvCell).join(',')];
  for (let f = 0; f < rec.frames; f++) {
    for (let b = 0; b < rec.ids.length; b++) {
      const [x, y, z] = centreAt(rec, b, f), [vx, vy, vz] = velocityAt(rec, b, f);
      rows.push([r3(f / rec.fps), csvCell(rec.names[b]), r3(x), r3(y), r3(z), r3(vx), r3(vy), r3(vz), r3(Math.hypot(vx, vy, vz))].join(','));
    }
  }
  return rows.join('\n') + '\n';
}

/** Volume of a closed triangle mesh in mm³ (sum of signed tetrahedra; indexed or not). */
export function meshVolume(g: import('three').BufferGeometry): number {
  const p = g.getAttribute('position'), idx = g.getIndex();
  if (!p) return 0;
  const n = idx ? idx.count : p.count;
  let v = 0;
  for (let i = 0; i + 2 < n; i += 3) {
    const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
    const ax = p.getX(a), ay = p.getY(a), az = p.getZ(a), bx = p.getX(b), by = p.getY(b), bz = p.getZ(b), cx = p.getX(c), cy = p.getY(c), cz = p.getZ(c);
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return Math.abs(v) / 6;
}

/** Mass in grams of a volume in mm³ of a material. */
export function massOf(volumeMm3: number, material: PhysMaterial): number {
  return volumeMm3 * UNITS.density(MATERIALS[material].density);
}
