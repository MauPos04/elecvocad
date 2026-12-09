/**
 * Runs the physics lab with Rapier (`@dimforge/rapier3d-compat`, Apache-2.0, ADR 0021), loaded on demand.
 * World in mm, g and s; `lengthUnit` 100 so the engine's tolerances suit parts of a few centimetres.
 * Every body starts with the identity orientation at its object's position and carries the object's rotated and
 * scaled geometry as colliders, so a hinge axis given in world axes is the same local axis on both bodies.
 * Dynamic bodies collide as convex hulls (one per solid child of a group); fixed bodies as their exact triangles.
 */
import type RAPIER_NS from '@dimforge/rapier3d-compat';
import { BufferGeometry, Matrix4, Vector3 } from 'three';
import { worldGeometry } from './geometry';
import { transformToMatrix } from './math';
import { AXIS_VEC, MATERIALS, PHYS_LIMITS, REC_STRIDE, UNITS, bodyOf, type PhysBody, type PhysicsDoc, type Recording } from './physics';
import type { DocumentState, SceneObject, Vec3 } from './types';

type Rapier = typeof RAPIER_NS;
let loading: Promise<Rapier> | null = null;

/** Load and initialise the engine once (a separate chunk with the WebAssembly inside). */
export function loadRapier(): Promise<Rapier> {
  if (!loading) loading = import('@dimforge/rapier3d-compat').then(async (m) => { const R = (m.default ?? m) as Rapier; await R.init(); return R; });
  return loading;
}

/** Points of a geometry relative to `origin`, without duplicates, thinned to at most `max`. */
function hullPoints(g: BufferGeometry, origin: Vec3, max = PHYS_LIMITS.maxHullPoints): Float32Array {
  const p = g.getAttribute('position');
  const seen = new Set<string>(), out: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - origin[0], y = p.getY(i) - origin[1], z = p.getZ(i) - origin[2];
    const k = `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(x, y, z);
  }
  const n = out.length / 3;
  if (n <= max) return new Float32Array(out);
  const step = n / max, thin: number[] = [];
  for (let i = 0; i < max; i++) { const j = Math.floor(i * step) * 3; thin.push(out[j], out[j + 1], out[j + 2]); }
  return new Float32Array(thin);
}

function boxOf(pts: Float32Array): { c: Vec3; h: Vec3 } {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pts[i + k]); hi[k] = Math.max(hi[k], pts[i + k]); }
  return { c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], h: [Math.max(0.05, (hi[0] - lo[0]) / 2), Math.max(0.05, (hi[1] - lo[1]) / 2), Math.max(0.05, (hi[2] - lo[2]) / 2)] };
}

/** The solid pieces an object collides with, in world mm: a group's visible solid children, else the object. */
function pieces(o: SceneObject): BufferGeometry[] {
  if (o.kind === 'group' && (o.mode ?? 'union') !== 'intersect') {
    const m = transformToMatrix(o.transform);
    const parts = o.children.filter((c) => !c.hole && !c.hidden).map((c) => worldGeometry(c, m));
    if (parts.length) return parts;
  }
  return [worldGeometry(o)];
}

export interface SimOptions { /** Stop after this many wall-clock ms (the recording is cut short). */ maxMs?: number }

export function simulate(R: Rapier, doc: DocumentState, phys: PhysicsDoc, opts: SimOptions = {}): Recording {
  const t0 = performance.now();
  const s = phys.settings;
  const world = new R.World({ x: 0, y: 0, z: -UNITS.accel(s.gravity) });
  const notes: Recording['notes'] = [];
  try {
    world.lengthUnit = 100;
    const fps = PHYS_LIMITS.fps, sub = PHYS_LIMITS.substeps;
    world.timestep = 1 / (fps * sub);
    if (s.ground) {
      const g = world.createRigidBody(R.RigidBodyDesc.fixed());
      const m = MATERIALS[s.groundMaterial];
      world.createCollider(R.ColliderDesc.cuboid(5000, 5000, 5).setTranslation(0, 0, -5).setFriction(m.friction).setRestitution(m.restitution), g);
    }
    const anchorWorld = world.createRigidBody(R.RigidBodyDesc.fixed());
    const handles = new Map<string, { body: RAPIER_NS.RigidBody; origin: Vec3; spec: PhysBody }>();
    const ids: string[] = [], names: string[] = [], origin: Vec3[] = [], start: Matrix4[] = [], centre: Vec3[] = [], dyn: RAPIER_NS.RigidBody[] = [];
    for (const o of doc.objects) {
      const spec = bodyOf(phys, o);
      if (spec.role === 'off') continue;
      if (handles.size >= PHYS_LIMITS.maxBodies) { notes.push({ key: 'physTooMany', arg: String(PHYS_LIMITS.maxBodies) }); break; }
      const at = [...o.transform.position] as Vec3;
      const mat = MATERIALS[spec.material];
      const desc = spec.role === 'dynamic' ? R.RigidBodyDesc.dynamic().setCcdEnabled(true) : R.RigidBodyDesc.fixed();
      desc.setTranslation(at[0], at[1], at[2]);
      if (spec.role === 'dynamic' && spec.v0) desc.setLinvel(spec.v0[0], spec.v0[1], spec.v0[2]);
      if (spec.role === 'dynamic' && spec.w0) desc.setAngvel({ x: UNITS.degs(spec.w0[0]), y: UNITS.degs(spec.w0[1]), z: UNITS.degs(spec.w0[2]) });
      const body = world.createRigidBody(desc);
      let made = 0;
      for (const g of pieces(o)) {
        if (!g.getAttribute('position')?.count) continue;
        let cd: RAPIER_NS.ColliderDesc | null = null;
        if (spec.role === 'static') {
          const p = g.getAttribute('position'), v = new Float32Array(p.count * 3);
          for (let i = 0; i < p.count; i++) { v[i * 3] = p.getX(i) - at[0]; v[i * 3 + 1] = p.getY(i) - at[1]; v[i * 3 + 2] = p.getZ(i) - at[2]; }
          cd = R.ColliderDesc.trimesh(v, Uint32Array.from({ length: p.count }, (_, i) => i));
        } else {
          const pts = hullPoints(g, at);
          cd = pts.length >= 12 ? R.ColliderDesc.convexHull(pts) : null;
          if (!cd) { const b = boxOf(pts.length ? pts : new Float32Array(3)); cd = R.ColliderDesc.cuboid(b.h[0], b.h[1], b.h[2]).setTranslation(b.c[0], b.c[1], b.c[2]); }
        }
        cd.setDensity(UNITS.density(mat.density)).setFriction(mat.friction).setRestitution(mat.restitution);
        world.createCollider(cd, body);
        made++;
      }
      if (!made) { world.removeRigidBody(body); continue; }
      handles.set(o.id, { body, origin: at, spec });
      if (spec.role === 'dynamic') {
        ids.push(o.id); names.push(o.name); origin.push(at); start.push(transformToMatrix(o.transform));
        const box = worldGeometry(o); box.computeBoundingBox();
        const c = box.boundingBox!.getCenter(new Vector3());
        // Centre in the object's own frame (inverse of its start matrix), so it follows the body.
        const lc = c.clone().applyMatrix4(transformToMatrix(o.transform).invert());
        centre.push([lc.x, lc.y, lc.z]);
        dyn.push(body);
      }
    }
    for (const j of phys.joints) {
      const A = handles.get(j.a), B = j.b === null ? null : handles.get(j.b);
      if (!A || (j.b !== null && !B)) { notes.push({ key: 'physJointSkipped', arg: j.id }); continue; }
      const bA = A.body, bB = B ? B.body : anchorWorld, oA = A.origin, oB = B ? B.origin : ([0, 0, 0] as Vec3);
      const loc = (p: Vec3, o: Vec3) => ({ x: p[0] - o[0], y: p[1] - o[1], z: p[2] - o[2] });
      let data: RAPIER_NS.JointData;
      if (j.kind === 'hinge') { const [x, y, z] = AXIS_VEC[j.axis]; data = R.JointData.revolute(loc(j.anchor, oA), loc(j.anchor, oB), { x, y, z }); }
      else if (j.kind === 'fixed') data = R.JointData.fixed(loc(j.anchor, oA), { x: 0, y: 0, z: 0, w: 1 }, loc(j.anchor, oB), { x: 0, y: 0, z: 0, w: 1 });
      else {
        const sp = j.spring ?? { stiffness: 50, damping: 0.5, rest: 0 }, p2 = j.anchor2 ?? j.anchor;
        data = R.JointData.spring(sp.rest, UNITS.stiffness(sp.stiffness), UNITS.damping(sp.damping), loc(j.anchor, oA), loc(p2, oB));
      }
      const joint = world.createImpulseJoint(data, bA, bB, true);
      joint.setContactsEnabled(false);
      if (j.kind === 'hinge' && j.motor && j.motor.torque > 0) {
        const rj = joint as RAPIER_NS.RevoluteImpulseJoint;
        rj.configureMotorModel(R.MotorModel.ForceBased);
        // Rapier drives body 2 relative to body 1 (here the world relative to the part): negate so +rpm turns the part counter-clockwise around +axis.
        rj.configureMotorVelocity(-UNITS.rpm(j.motor.rpm), 1e12);
        rj.setMotorMaxForce(UNITS.torque(j.motor.torque));
      }
    }
    const frames = Math.round(s.duration * fps) + 1, n = ids.length;
    const data = new Float32Array(frames * n * REC_STRIDE);
    const write = (f: number) => {
      for (let b = 0; b < n; b++) {
        const body = dyn[b], o = (f * n + b) * REC_STRIDE, t = body.translation(), q = body.rotation(), v = body.linvel();
        data[o] = t.x; data[o + 1] = t.y; data[o + 2] = t.z; data[o + 3] = q.x; data[o + 4] = q.y; data[o + 5] = q.z; data[o + 6] = q.w; data[o + 7] = v.x; data[o + 8] = v.y; data[o + 9] = v.z;
      }
    };
    write(0);
    let done = frames;
    for (let f = 1; f < frames; f++) {
      for (let k = 0; k < sub; k++) world.step();
      write(f);
      if (opts.maxMs && performance.now() - t0 > opts.maxMs) { done = f + 1; notes.push({ key: 'physCut', arg: (f / fps).toFixed(1) }); break; }
    }
    for (let b = 0; b < n; b++) {
      const z = data[((done - 1) * n + b) * REC_STRIDE + 2];
      if (z < -1000) notes.push({ key: 'physFell', arg: names[b] });
    }
    return { fps, frames: done, ids, names, origin, start, centre, data: done === frames ? data : data.slice(0, done * n * REC_STRIDE), ms: performance.now() - t0, notes };
  } finally {
    world.free();
  }
}
