/**
 * 3D editor tools (1.9.0): drawings turned into solids, placing shapes on faces, measuring, and quick group
 * editing. Pure document operations like the rest of `ops.ts`.
 */
import { Matrix4, Vector3 } from 'three';
import { addPrimitive, group, selectionBounds, ungroup } from './ops';
import { cleanVec, matrixToTransform, transformToMatrix } from './math';
import { flatten, sketchCentre, sketchSize, type Pt } from './sketch';
import type { DocumentState, GroupMode, PrimitiveParams, SceneObject, Vec3 } from './types';

/** Orthonormal frame with Z along `normal`, X kept as close to world X as possible. */
export function faceFrame(origin: Vector3, normal: Vector3): Matrix4 {
  const z = normal.clone().normalize();
  const ref = Math.abs(z.dot(new Vector3(1, 0, 0))) > 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const y = z.clone().cross(ref).normalize();
  const x = y.clone().cross(z).normalize();
  const m = new Matrix4().makeBasis(x, y, z);
  m.setPosition(origin.x, origin.y, origin.z);
  return m;
}

/**
 * Put the selection on a face: its world "down" turns to point into the face and the centre of its base lands
 * on `point`. Shapes keep their arrangement (they move as one).
 */
export function placeOnFace(doc: DocumentState, ids: string[], point: Vec3, normal: Vec3): DocumentState {
  const sel = ids.filter((id) => doc.objects.some((o) => o.id === id && !o.locked));
  if (!sel.length) return doc;
  const b = selectionBounds(doc.objects, sel);
  const base = new Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.min.z);
  const n = new Vector3(...normal);
  if (n.lengthSq() < 1e-12) return doc;
  const m = faceFrame(new Vector3(...point), n).multiply(new Matrix4().makeTranslation(-base.x, -base.y, -base.z));
  const set = new Set(sel);
  return { ...doc, objects: doc.objects.map((o) => (set.has(o.id) ? { ...o, transform: matrixToTransform(m.clone().multiply(transformToMatrix(o.transform))) } : o)) };
}

export interface Measurement { a: Vec3; b: Vec3; distance: number; dx: number; dy: number; dz: number }
export function measure(a: Vec3, b: Vec3): Measurement {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return { a, b, distance: r(Math.hypot(dx, dy, dz)), dx: r(Math.abs(dx)), dy: r(Math.abs(dy)), dz: r(Math.abs(dz)) };
}

export interface SketchInput { points: Pt[]; closed: boolean; smooth?: boolean; width?: number; op?: 'extrude' | 'revolve'; angle?: number }

/**
 * New sketch solid from points drawn on a workplane (`frame` = workplane matrix, points in its local mm).
 * Extruded drawings stand `height` mm tall on the plane; revolved ones stand up around the drawing's left edge.
 * Returns null when the drawing has no area (fewer than three points, or a line of zero length).
 */
export function addSketch(doc: DocumentState, input: SketchInput, frame: Matrix4 = new Matrix4(), height = 10, name?: string): { doc: DocumentState; id: string } | null {
  const params: PrimitiveParams = {
    points: flatten(input.points), closed: input.closed, smooth: !!input.smooth, op: input.op ?? 'extrude',
    ...(input.closed ? {} : { width: input.width ?? 2 }),
    ...(input.op === 'revolve' ? { angle: input.angle ?? 360 } : {}),
  };
  const size = sketchSize(params, height);
  if (!(size[0] > 1e-6 && size[1] > 1e-6 && size[2] > 1e-6)) return null;
  const [cx, cy] = sketchCentre(params);
  const pos = new Vector3(cx, cy, 0).applyMatrix4(frame);
  const r = addPrimitive(doc, 'sketch', { params, name, position: cleanVec([pos.x, pos.y, pos.z]) });
  const rot = matrixToTransform(frame).rotation;
  const objects = r.doc.objects.map((o) => (o.id === r.id ? { ...o, transform: { ...o.transform, rotation: rot, scale: size } } : o));
  return { doc: { ...r.doc, objects }, id: r.id };
}

/** What quick group editing needs to put a group back together. */
export interface OpenGroup { name: string; color: string; hole: boolean; mode: GroupMode; ids: string[]; transparent?: boolean; locked?: boolean }

/** Open a group for editing: its parts become top-level shapes (same place on screen). */
export function openGroup(doc: DocumentState, id: string): { doc: DocumentState; open: OpenGroup } | null {
  const g = doc.objects.find((o) => o.id === id);
  if (!g || g.kind !== 'group' || g.locked) return null;
  const r = ungroup(doc, id);
  return { doc: r.doc, open: { name: g.name, color: g.color, hole: g.hole, mode: g.mode ?? 'union', ids: r.ids, transparent: g.transparent } };
}

/**
 * Close the group again with the parts that still exist plus the shapes added while it was open (`added`).
 * With fewer than two parts left the shapes simply stay ungrouped.
 */
export function closeGroup(doc: DocumentState, open: OpenGroup, added: string[] = []): { doc: DocumentState; id: string | null } {
  const ids = [...open.ids, ...added].filter((id, i, a) => a.indexOf(id) === i && doc.objects.some((o) => o.id === id));
  const r = group(doc, ids, open.mode);
  if (!r.id) return r;
  const objects = r.doc.objects.map((o): SceneObject => (o.id === r.id ? { ...o, name: open.name, color: open.color, hole: open.hole, ...(open.transparent ? { transparent: true } : {}) } : o));
  return { doc: { ...r.doc, objects }, id: r.id };
}
