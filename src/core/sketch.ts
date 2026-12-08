/**
 * Sketches (1.9.0): freehand drawings, polylines and curves drawn on the workplane, turned into solids by
 * extruding them straight up or revolving them around their left edge. Points are kept as drawn (in the
 * drawing's own millimetres) so the outline can be smoothed, widened or switched between extrude and revolve
 * later; the solid is normalised to a unit box like every other primitive and sized by the object's scale.
 */
import { BufferAttribute, BufferGeometry, ExtrudeGeometry, LatheGeometry, Shape, ShapeUtils, Vector2 } from 'three';
import { meshVolume } from './geometry-utils';
import type { PrimitiveParams, Vec3 } from './types';

export type Pt = [number, number];

/** Most points kept in a sketch (freehand strokes are simplified first). */
export const SKETCH_MAX_POINTS = 600;
export const SKETCH_MIN_WIDTH = 0.2;

/** Flat [x, y, …] list → points; non-finite pairs dropped, repeated points removed. */
export function toPoints(flat: number[] | undefined): Pt[] {
  const out: Pt[] = [];
  if (!Array.isArray(flat)) return out;
  for (let i = 0; i + 1 < flat.length && out.length < SKETCH_MAX_POINTS; i += 2) {
    const x = flat[i], y = flat[i + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const last = out[out.length - 1];
    if (last && Math.hypot(last[0] - x, last[1] - y) < 1e-6) continue;
    out.push([x, y]);
  }
  return out;
}
export const flatten = (pts: Pt[]): number[] => pts.flatMap(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);

/** Ramer–Douglas–Peucker simplification (used for freehand strokes). */
export function simplify(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3 || tol <= 0) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      const d = len < 1e-12 ? Math.hypot(px - ax, py - ay) : Math.abs(dy * px - dx * py + bx * ay - by * ax) / len;
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol && bi > 0) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Catmull–Rom curve through the points (centripetal enough for hand drawings), `per` samples per span. */
export function smoothPoints(pts: Pt[], closed: boolean, per = 8): Pt[] {
  const n = pts.length;
  if (n < 3) return pts.slice();
  const at = (i: number): Pt => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const out: Pt[] = [];
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

/** Closed outline around an open line of the given width (mitred joints, limited at sharp turns). */
export function strokeOutline(pts: Pt[], width: number): Pt[] {
  const n = pts.length;
  if (n < 2) return [];
  const hw = Math.max(SKETCH_MIN_WIDTH, width) / 2;
  const left: Pt[] = [], right: Pt[] = [];
  const dir = (a: Pt, b: Pt): Pt => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  for (let i = 0; i < n; i++) {
    const d0 = i > 0 ? dir(pts[i - 1], pts[i]) : dir(pts[0], pts[1]);
    const d1 = i < n - 1 ? dir(pts[i], pts[i + 1]) : d0;
    let mx = -(d0[1] + d1[1]), my = d0[0] + d1[0];
    const ml = Math.hypot(mx, my);
    if (ml < 1e-9) { mx = -d0[1]; my = d0[0]; } else { mx /= ml; my /= ml; }
    // Miter length = hw / cos(half turn), limited to 3 × hw so hairpins stay sane.
    const cos = Math.max(1 / 3, mx * -d0[1] + my * d0[0]);
    const k = hw / cos;
    left.push([pts[i][0] + mx * k, pts[i][1] + my * k]);
    right.push([pts[i][0] - mx * k, pts[i][1] - my * k]);
  }
  return [...left, ...right.reverse()];
}

/** The closed outline a sketch describes (smoothed, widened), counter-clockwise; [] when it has no area. */
export function sketchOutline(params: PrimitiveParams): Pt[] {
  let pts = toPoints(params.points);
  const closed = params.closed !== false;
  if (pts.length < (closed ? 3 : 2)) return [];
  if (params.smooth) pts = smoothPoints(pts, closed);
  let loop = closed ? pts : strokeOutline(pts, params.width ?? 2);
  if (loop.length < 3) return [];
  if (Math.abs(ShapeUtils.area(loop.map(([x, y]) => new Vector2(x, y)))) < 1e-9) return [];
  if (ShapeUtils.isClockWise(loop.map(([x, y]) => new Vector2(x, y)))) loop = loop.slice().reverse();
  return loop;
}

export const revolveAngle = (a: number | undefined) => Math.max(10, Math.min(360, Number.isFinite(a) ? Number(a) : 360));

let latheFlipCache: boolean | null = null;
/** Three's lathe winding for a counter-clockwise profile, measured once (outward when the volume is positive). */
function latheFlip(): boolean {
  if (latheFlipCache === null) {
    const g = new LatheGeometry([new Vector2(1, 0), new Vector2(2, 0), new Vector2(2, 1), new Vector2(1, 1), new Vector2(1, 0)], 12);
    latheFlipCache = meshVolume(g.toNonIndexed()) < 0;
  }
  return latheFlipCache;
}

function flipAll(arr: number[]) {
  for (let i = 0; i < arr.length; i += 9) for (let k = 0; k < 3; k++) { const t = arr[i + 3 + k]; arr[i + 3 + k] = arr[i + 6 + k]; arr[i + 6 + k] = t; }
}

/** Solid from a sketch in real millimetres (extrude height 1 mm; the caller normalises). Y is "up" before the final rotation for revolve. */
export function sketchSolid(params: PrimitiveParams): BufferGeometry {
  const loop = sketchOutline(params);
  if (!loop.length) return new BufferGeometry();
  if (params.op !== 'revolve') {
    return new ExtrudeGeometry(new Shape(loop.map(([x, y]) => new Vector2(x, y))), { depth: 1, bevelEnabled: false });
  }
  // Revolve around the vertical line through the outline's leftmost point: radius = x − minX, height = y.
  const minX = Math.min(...loop.map((p) => p[0]));
  const prof = loop.map(([x, y]) => new Vector2(Math.max(0, x - minX), y));
  const len = (revolveAngle(params.angle) * Math.PI) / 180;
  const full = len >= 2 * Math.PI - 1e-6;
  const segs = Math.max(8, Math.round(64 * (len / (2 * Math.PI))));
  const lathe = new LatheGeometry([...prof, prof[0]], segs, 0, full ? 2 * Math.PI : len).toNonIndexed();
  const pos = Array.from(lathe.getAttribute('position').array as ArrayLike<number>);
  if (latheFlip()) flipAll(pos);
  if (!full) {
    // Caps at both ends so the partial solid stays closed; outward = against the sweep at the start, along it at the end.
    const tris = ShapeUtils.triangulateShape(prof, []);
    for (const [phi, sign] of [[0, -1], [len, 1]] as const) {
      const out = [Math.cos(phi) * sign, 0, -Math.sin(phi) * sign];
      const v = (p: Vector2) => [Math.sin(phi) * p.x, p.y, Math.cos(phi) * p.x];
      for (const [a, b, c] of tris) {
        const A = v(prof[a]), B = v(prof[b]), C = v(prof[c]);
        const n = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])];
        const ok = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0;
        pos.push(...A, ...(ok ? B : C), ...(ok ? C : B));
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.rotateX(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

/**
 * Real size (mm) of a new sketch solid: the outline's width and depth for extrude (with the given height),
 * or the revolved solid's bounding box.
 */
export function sketchSize(params: PrimitiveParams, height = 10): Vec3 {
  const g = sketchSolid(params);
  if (!g.getAttribute('position')) return [0, 0, 0];
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return params.op === 'revolve' ? [r(b.max.x - b.min.x), r(b.max.y - b.min.y), r(b.max.z - b.min.z)] : [r(b.max.x - b.min.x), r(b.max.y - b.min.y), height];
}

/** Workplane-local centre of the outline's bounding box (where a new sketch object is placed). */
export function sketchCentre(params: PrimitiveParams): Pt {
  const loop = sketchOutline(params);
  if (!loop.length) return [0, 0];
  const xs = loop.map((p) => p[0]), ys = loop.map((p) => p[1]);
  if (params.op === 'revolve') return [Math.min(...xs), (Math.min(...ys) + Math.max(...ys)) / 2];
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}
