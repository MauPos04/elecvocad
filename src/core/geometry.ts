import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  Path,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { csgEngine, intersectAll, subtract, unionAll } from './csg';
import { textGeometry } from './font';
import { sketchSolid } from './sketch';
import { decodeFloat32, normalizeGeometry, stripDegenerateTriangles } from './geometry-utils';
import { transformToMatrix } from './math';
import type { GroupMode, PrimitiveObject, SceneObject, Vec3 } from './types';

const HALF_PI = Math.PI / 2;

/** Unit-size primitive in local space: centred in XY, base resting on z = 0. */
export function primitiveGeometry(obj: Pick<PrimitiveObject, 'primitive' | 'params'>, scale: Vec3 = [1, 1, 1]): BufferGeometry {
  const seg = Math.max(3, Math.min(128, Math.round(obj.params.segments ?? 32)));
  let g: BufferGeometry;
  switch (obj.primitive) {
    case 'box': {
      const [sx, sy, sz] = scale.map((v) => Math.abs(v) || 1);
      const r = clampBevel(obj.params.radius ?? 0, [sx, sy, sz]);
      if (r > 0) {
        // Built at real size so the radius is exact in mm, then normalised back to unit size.
        g = new RoundedBoxGeometry(sx, sy, sz, 4, r);
        g.scale(1 / sx, 1 / sy, 1 / sz);
      } else {
        g = new BoxGeometry(1, 1, 1);
      }
      g.translate(0, 0, 0.5);
      break;
    }
    case 'cylinder':
      g = new CylinderGeometry(0.5, 0.5, 1, seg);
      g.rotateX(HALF_PI);
      g.translate(0, 0, 0.5);
      break;
    case 'cone':
      g = new ConeGeometry(0.5, 1, seg);
      g.rotateX(HALF_PI);
      g.translate(0, 0, 0.5);
      break;
    case 'sphere':
      g = new SphereGeometry(0.5, seg, Math.max(2, Math.round(seg / 2)));
      g.translate(0, 0, 0.5);
      break;
    case 'torus': {
      const ratio = clampRatio(obj.params.ratio ?? 0.3);
      const r = 0.5 * ratio;
      g = new TorusGeometry(0.5 - r, r, Math.max(3, Math.round(seg / 2)), seg);
      g.translate(0, 0, r);
      break;
    }
    case 'wedge': {
      const s = new Shape([new Vector2(-0.5, 0), new Vector2(0.5, 0), new Vector2(-0.5, 1)]);
      g = new ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
      g.rotateX(HALF_PI);
      g.translate(0, 0.5, 0);
      break;
    }
    case 'pyramid':
      g = new ConeGeometry(Math.SQRT1_2, 1, 4);
      g.rotateY(Math.PI / 4);
      g.rotateX(HALF_PI);
      g.translate(0, 0, 0.5);
      break;
    case 'tube': {
      const ratio = clampRatio(obj.params.ratio ?? 0.6);
      const outer = new Shape();
      outer.absarc(0, 0, 0.5, 0, Math.PI * 2, false);
      const inner = new Path();
      inner.absarc(0, 0, 0.5 * ratio, 0, Math.PI * 2, true);
      outer.holes.push(inner);
      g = new ExtrudeGeometry(outer, { depth: 1, bevelEnabled: false, curveSegments: Math.max(3, Math.round(seg / 4)) });
      break;
    }
    case 'roof': {
      const s = new Shape([new Vector2(-0.5, 0), new Vector2(0.5, 0), new Vector2(0, 1)]);
      g = new ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
      g.rotateX(HALF_PI);
      g.translate(0, 0.5, 0);
      break;
    }
    case 'halfsphere': {
      const pts: Vector2[] = [new Vector2(0, 0)];
      const n = Math.max(2, Math.round(seg / 4));
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * HALF_PI;
        pts.push(new Vector2(0.5 * Math.cos(a), Math.sin(a)));
      }
      pts[pts.length - 1].x = 0;
      g = new LatheGeometry(pts, seg);
      g.rotateX(HALF_PI);
      break;
    }
    case 'paraboloid': {
      const pts: Vector2[] = [new Vector2(0, 0)];
      const n = 12;
      for (let i = 0; i <= n; i++) {
        const h = i / n;
        pts.push(new Vector2(0.5 * Math.sqrt(1 - h), h));
      }
      g = new LatheGeometry(pts, seg);
      g.rotateX(HALF_PI);
      break;
    }
    case 'polygon':
      g = new CylinderGeometry(0.5, 0.5, 1, Math.max(3, Math.min(64, Math.round(obj.params.segments ?? 6))));
      g.rotateX(HALF_PI);
      g.translate(0, 0, 0.5);
      break;
    case 'star': {
      const points = Math.max(3, Math.min(32, Math.round(obj.params.sides ?? 5)));
      const inner = 0.5 * clampRatio(obj.params.ratio ?? 0.45);
      const pts: Vector2[] = [];
      for (let i = 0; i < points * 2; i++) {
        const r = i % 2 === 0 ? 0.5 : inner;
        const a = Math.PI / 2 + (i * Math.PI) / points;
        pts.push(new Vector2(r * Math.cos(a), r * Math.sin(a)));
      }
      g = new ExtrudeGeometry(new Shape(pts), { depth: 1, bevelEnabled: false });
      break;
    }
    case 'gear': {
      // Simplified spur gear (trapezoidal teeth) in unit space: outer diameter 1 = module × (teeth + 2).
      const z = gearTeeth(obj.params.sides);
      const ra = 0.5;
      const rr = (0.5 * (z - 2.5)) / (z + 2);
      const p = (2 * Math.PI) / z;
      const pts: Vector2[] = [];
      const at = (r: number, a: number) => pts.push(new Vector2(r * Math.cos(a), r * Math.sin(a)));
      for (let i = 0; i < z; i++) {
        const c = i * p;
        at(rr, c - 0.3 * p);
        at(ra, c - 0.13 * p);
        at(ra, c);
        at(ra, c + 0.13 * p);
        at(rr, c + 0.3 * p);
        at(rr, c + 0.5 * p);
      }
      g = new ExtrudeGeometry(new Shape(pts), { depth: 1, bevelEnabled: false });
      break;
    }
    case 'heart': {
      const s = new Shape();
      s.moveTo(0, -0.5);
      s.bezierCurveTo(-0.15, -0.35, -0.5, -0.12, -0.5, 0.15);
      s.bezierCurveTo(-0.5, 0.42, -0.2, 0.55, 0, 0.3);
      s.bezierCurveTo(0.2, 0.55, 0.5, 0.42, 0.5, 0.15);
      s.bezierCurveTo(0.5, -0.12, 0.15, -0.35, 0, -0.5);
      g = new ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 16 });
      break;
    }
    case 'text':
      g = textGeometry(obj.params.text ?? 'Hola');
      break;
    case 'capsule': {
      // Round ends measured in mm (built from the real height), unit radius 0.5 in plan.
      const [sx, sy, sz] = scale.map((v) => Math.abs(v) || 1);
      const cap = Math.min(Math.min(sx, sy) / 2, sz / 2);
      const n = Math.max(3, Math.round(seg / 4));
      const pts: Vector2[] = [new Vector2(0, 0)];
      for (let i = 1; i <= n; i++) { const a = -HALF_PI + (i / n) * HALF_PI; pts.push(new Vector2(0.5 * Math.cos(a), (cap + cap * Math.sin(a)) / sz)); }
      for (let i = 0; i <= n; i++) { const a = (i / n) * HALF_PI; pts.push(new Vector2(0.5 * Math.cos(a), (sz - cap + cap * Math.sin(a)) / sz)); }
      pts[pts.length - 1].x = 0;
      g = new LatheGeometry(pts, seg);
      g.rotateX(HALF_PI);
      break;
    }
    case 'nut': {
      // Hexagonal nut: across-corners 1 (X), across-flats 1 after normalising (Y; regular at the default 20 × 17.321 size),
      // round hole of `ratio` × across-flats.
      const ratio = clampRatio(obj.params.ratio ?? 0.5);
      const outer = new Shape();
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; (i ? outer.lineTo.bind(outer) : outer.moveTo.bind(outer))(0.5 * Math.cos(a), 0.5 * Math.sin(a)); }
      outer.closePath();
      const hole = new Path();
      hole.absarc(0, 0, 0.5 * Math.cos(Math.PI / 6) * ratio, 0, Math.PI * 2, true);
      outer.holes.push(hole);
      g = new ExtrudeGeometry(outer, { depth: 1, bevelEnabled: false, curveSegments: Math.max(4, Math.round(seg / 4)) });
      g.scale(1, 1 / Math.cos(Math.PI / 6), 1);
      break;
    }
    case 'arrow': {
      const w = 0.5 * clampRatio(obj.params.ratio ?? 0.4);
      g = new ExtrudeGeometry(new Shape([new Vector2(-0.5, -w / 2), new Vector2(0.1, -w / 2), new Vector2(0.1, -0.5), new Vector2(0.5, 0), new Vector2(0.1, 0.5), new Vector2(0.1, w / 2), new Vector2(-0.5, w / 2)]), { depth: 1, bevelEnabled: false });
      break;
    }
    case 'cross': {
      const a = 0.5 * clampRatio(obj.params.ratio ?? 0.34);
      g = new ExtrudeGeometry(new Shape([[-a, -0.5], [a, -0.5], [a, -a], [0.5, -a], [0.5, a], [a, a], [a, 0.5], [-a, 0.5], [-a, a], [-0.5, a], [-0.5, -a], [-a, -a]].map(([x, y]) => new Vector2(x, y))), { depth: 1, bevelEnabled: false });
      break;
    }
    case 'sketch': {
      // Drawn outline in real millimetres, normalised to a unit box (the object's scale gives the real size).
      g = sketchSolid(obj.params);
      if (!g.getAttribute('position')) g = new BoxGeometry(1, 1, 1);
      g.computeBoundingBox();
      const size = g.boundingBox!.getSize(new Vector3());
      g.scale(1 / (size.x || 1), 1 / (size.y || 1), 1 / (size.z || 1));
      break;
    }
    default:
      throw new Error(`Unknown primitive: ${String((obj as PrimitiveObject).primitive)}`);
  }
  const out = stripDegenerateTriangles(normalizeGeometry(g));
  // Re-centre in XY and rest on z = 0 so every primitive follows the same convention.
  out.computeBoundingBox();
  const bb = out.boundingBox!;
  out.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -bb.min.z);
  out.computeBoundingBox();
  return out;
}

/** Bevel radius limited to half of the smallest dimension (minus a hair to keep faces). */
export function clampBevel(r: number, dims: Vec3): number {
  if (!Number.isFinite(r) || r <= 0) return 0;
  return Math.min(r, Math.min(...dims) / 2 - 1e-3);
}

function clampRatio(r: number): number {
  return Math.min(0.95, Math.max(0.05, r));
}

/**
 * Geometry caches keyed by what actually defines the shape (not by the object), so moving,
 * rotating or recolouring an object never rebuilds its geometry or re-runs CSG.
 */
const primCache = new Map<string, BufferGeometry>();
const meshCache = new Map<string, BufferGeometry>();
const groupCache = new WeakMap<SceneObject[], Map<string, BufferGeometry>>();
const MAX_CACHE = 400;

function remember(map: Map<string, BufferGeometry>, key: string, g: BufferGeometry) {
  if (map.size >= MAX_CACHE) map.delete(map.keys().next().value as string);
  map.set(key, g);
}

/** Only rounded boxes and capsules depend on the real size (round ends in mm). */
function primitiveKey(obj: PrimitiveObject): string {
  const sized = (obj.primitive === 'box' && (obj.params.radius ?? 0) > 0) || obj.primitive === 'capsule';
  return JSON.stringify([obj.primitive, obj.params, sized ? obj.transform.scale.map(Math.abs) : 0]);
}

/** Local geometry of any scene object (groups are evaluated with CSG). Cached by shape definition. */
export function objectGeometry(obj: SceneObject): BufferGeometry {
  let g: BufferGeometry | undefined;
  if (obj.kind === 'primitive') {
    const key = primitiveKey(obj);
    g = primCache.get(key);
    if (!g) { g = primitiveGeometry(obj, obj.transform.scale); g.computeBoundingBox(); remember(primCache, key, g); }
  } else if (obj.kind === 'mesh') {
    g = meshCache.get(obj.positions);
    if (!g) {
      g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(decodeFloat32(obj.positions), 3));
      g.computeVertexNormals();
      g.computeBoundingBox();
      remember(meshCache, obj.positions, g);
    }
  } else {
    const mode = obj.mode ?? 'union';
    let byMode = groupCache.get(obj.children);
    if (!byMode) { byMode = new Map(); groupCache.set(obj.children, byMode); }
    g = byMode.get(mode);
    if (!g) { g = groupGeometry(obj.children, mode); g.computeBoundingBox(); byMode.set(mode, g); }
  }
  return g;
}

/** Union of solid children minus union of hole children. A group made only of holes is the union of its holes. */
export function groupGeometry(children: SceneObject[], mode: GroupMode = 'union'): BufferGeometry {
  const solids: BufferGeometry[] = [];
  const holes: BufferGeometry[] = [];
  for (const c of children) {
    if (c.hidden) continue;
    const g = worldGeometry(c);
    (c.hole ? holes : solids).push(g);
  }
  if (mode === 'bundle') {
    // Bundles keep children separate: no fusion and holes do not cut.
    const parts = (solids.length ? solids : holes).map(normalizeGeometry);
    if (parts.length === 0) return new BufferGeometry();
    return parts.length === 1 ? parts[0] : mergeGeometries(parts, false)!;
  }
  if (solids.length === 0) return unionAll(holes);
  if (mode === 'intersect') {
    const inter = intersectAll(solids);
    return holes.length ? subtract(inter, unionAll(holes)) : inter;
  }
  const solid = unionAll(solids);
  if (holes.length === 0) return solid;
  return subtract(solid, unionAll(holes));
}

export function localBounds(obj: SceneObject): Box3 {
  const g = objectGeometry(obj);
  if (!g.boundingBox) g.computeBoundingBox();
  return g.boundingBox!.clone();
}

/** Visible dimensions (mm) = local bbox size × scale. */
export function objectDimensions(obj: SceneObject): Vec3 {
  const size = localBounds(obj).getSize(new Vector3());
  const s = obj.transform.scale;
  return [size.x * Math.abs(s[0]), size.y * Math.abs(s[1]), size.z * Math.abs(s[2])];
}

export function worldGeometry(obj: SceneObject, parent?: Matrix4): BufferGeometry {
  const m = transformToMatrix(obj.transform);
  if (parent) m.premultiply(parent);
  const g = objectGeometry(obj).clone().applyMatrix4(m);
  // Mirrored transforms flip triangle winding; restore outward orientation.
  if (m.determinant() < 0) flipWinding(g);
  return g;
}

function flipWinding(g: BufferGeometry) {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1);
    p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
    p.setXYZ(i + 2, x, y, z);
  }
  g.computeVertexNormals();
}

export function worldBounds(obj: SceneObject): Box3 {
  const box = localBounds(obj);
  return box.applyMatrix4(transformToMatrix(obj.transform));
}

/** Exact world bbox (uses vertices, not transformed local bbox). */
export function exactWorldBounds(obj: SceneObject): Box3 {
  const g = worldGeometry(obj);
  g.computeBoundingBox();
  return g.boundingBox!.clone();
}

/** Merge solid top-level objects into one world-space geometry for export. Holes are not exported. */
export function exportGeometry(objects: SceneObject[]): BufferGeometry {
  const parts = objects.filter((o) => !o.hole && !o.hidden).map((o) => normalizeGeometry(worldGeometry(o)));
  if (parts.length === 0) return new BufferGeometry();
  if (parts.length === 1) return parts[0];
  // Fuse overlapping solids into one watertight piece when the robust engine is available.
  if (csgEngine() === 'manifold') {
    try { return unionAll(parts); } catch { /* fall through to a plain merge */ }
  }
  return mergeGeometries(parts, false)!;
}

/** Gear teeth are limited to 6–60. */
export function gearTeeth(v: number | undefined): number {
  return Math.max(6, Math.min(60, Math.round(v ?? 12)));
}
