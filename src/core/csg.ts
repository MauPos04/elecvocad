/**
 * CSG engine adapter. All boolean operations in the app go through this module, so callers
 * never depend on a specific library.
 *
 * - Primary engine: manifold-3d (Apache-2.0, WASM; vendored in /vendor/manifold-3d). Produces watertight (manifold) output.
 *   It must be initialised once with `initCsg()` (async WASM load); after that every call is synchronous.
 * - Fallback engine: three-bvh-csg (MIT, pure JS). Used before manifold is ready, or when an
 *   input mesh is not manifold (e.g. an imported STL with gaps), so the app never crashes.
 */
import { BufferAttribute, BufferGeometry } from 'three';
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg';
import type { Manifold, ManifoldToplevel } from '../../vendor/manifold-3d/manifold';
import { normalizeGeometry } from './geometry-utils';

type Op = 'union' | 'difference' | 'intersection';

let wasm: ManifoldToplevel | null = null;
let initPromise: Promise<boolean> | null = null;

/** Load manifold-3d. Resolves to true when the robust engine is active. Safe to call many times. */
export function initCsg(locateFile?: (path: string) => string): Promise<boolean> {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const mod = await import('../../vendor/manifold-3d/manifold.js');
        const factory = (mod.default ?? mod) as unknown as (opts?: object) => Promise<ManifoldToplevel>;
        wasm = await factory(locateFile ? { locateFile } : undefined);
        wasm.setup();
        return true;
      } catch (e) {
        console.warn('manifold-3d unavailable, using fallback CSG engine', e);
        wasm = null;
        return false;
      }
    })();
  }
  return initPromise;
}

export function csgEngine(): 'manifold' | 'bvh' { return wasm ? 'manifold' : 'bvh'; }

// ---------- manifold engine ----------
const WELD = 1e5; // weld vertices closer than 1e-5 mm

function toManifold(geo: BufferGeometry): Manifold {
  const w = wasm!;
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.getAttribute('position');
  const map = new Map<string, number>();
  const verts: number[] = [];
  const tris: number[] = [];
  const vid = (i: number) => {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = `${Math.round(x * WELD)},${Math.round(y * WELD)},${Math.round(z * WELD)}`;
    let v = map.get(k);
    if (v === undefined) { v = verts.length / 3; map.set(k, v); verts.push(x, y, z); }
    return v;
  };
  for (let i = 0; i < p.count; i += 3) {
    const a = vid(i), b = vid(i + 1), c = vid(i + 2);
    if (a === b || b === c || a === c) continue; // drop degenerate triangles (poles, apexes)
    tris.push(a, b, c);
  }
  const mesh = new w.Mesh({ numProp: 3, vertProperties: new Float32Array(verts), triVerts: new Uint32Array(tris) });
  mesh.merge();
  const m = new w.Manifold(mesh);
  if (m.status() !== 'NoError') {
    const s = m.status();
    m.delete();
    throw new Error(`Malla no manifold (${s})`);
  }
  return m;
}

function fromManifold(m: Manifold): BufferGeometry {
  const mesh = m.getMesh();
  const np = mesh.numProp;
  const tv = mesh.triVerts;
  const vp = mesh.vertProperties;
  const out = new Float32Array(tv.length * 3);
  for (let i = 0; i < tv.length; i++) {
    out[i * 3] = vp[tv[i] * np];
    out[i * 3 + 1] = vp[tv[i] * np + 1];
    out[i * 3 + 2] = vp[tv[i] * np + 2];
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

function manifoldReduce(geos: BufferGeometry[], op: Op): BufferGeometry {
  const ms = geos.map(toManifold);
  try {
    let res: Manifold;
    if (op === 'union') res = wasm!.Manifold.union(ms);
    else if (op === 'intersection') res = wasm!.Manifold.intersection(ms);
    else res = wasm!.Manifold.difference(ms);
    const g = fromManifold(res);
    res.delete();
    return g;
  } finally {
    ms.forEach((m) => m.delete());
  }
}

// ---------- fallback engine ----------
let evaluator: Evaluator | null = null;
function getEvaluator(): Evaluator {
  if (!evaluator) {
    evaluator = new Evaluator();
    evaluator.attributes = ['position', 'normal'];
    evaluator.useGroups = false;
  }
  return evaluator;
}

function brush(geo: BufferGeometry): Brush {
  const b = new Brush(normalizeGeometry(geo));
  b.updateMatrixWorld();
  return b;
}

function bvhReduce(geos: BufferGeometry[], op: Op): BufferGeometry {
  const ev = getEvaluator();
  const code = op === 'union' ? ADDITION : op === 'intersection' ? INTERSECTION : SUBTRACTION;
  let acc = brush(geos[0]);
  for (let i = 1; i < geos.length; i++) {
    acc = ev.evaluate(acc, brush(geos[i]), code);
    acc.updateMatrixWorld();
  }
  return normalizeGeometry(acc.geometry);
}

function reduce(geos: BufferGeometry[], op: Op): BufferGeometry {
  const nonEmpty = geos.filter((g) => g.getAttribute('position') && g.getAttribute('position').count > 0);
  if (op === 'difference' && (nonEmpty.length === 0 || nonEmpty[0] !== geos[0])) return new BufferGeometry();
  if (nonEmpty.length === 0) return new BufferGeometry();
  if (nonEmpty.length === 1) return op === 'intersection' && geos.length > 1 ? new BufferGeometry() : normalizeGeometry(nonEmpty[0]);
  if (wasm) {
    try {
      return normalizeGeometry(manifoldReduce(nonEmpty, op));
    } catch (e) {
      console.warn('manifold CSG failed, falling back', e);
    }
  }
  return bvhReduce(nonEmpty, op);
}

export function unionAll(geos: BufferGeometry[]): BufferGeometry { return reduce(geos, 'union'); }
export function intersectAll(geos: BufferGeometry[]): BufferGeometry { return reduce(geos, 'intersection'); }
export function subtract(a: BufferGeometry, b: BufferGeometry): BufferGeometry { return reduce([a, b], 'difference'); }

/**
 * Outline of a solid projected onto the XY plane, as closed polygons ([x, y] points).
 * Needs the manifold engine; returns null when it is not available or the mesh is not manifold.
 */
export function projectOutline(geo: BufferGeometry): [number, number][][] | null {
  if (!wasm || !geo.getAttribute('position')) return null;
  let m: Manifold | null = null;
  try {
    m = toManifold(geo);
    const cs = m.project();
    const polys = cs.toPolygons() as unknown as [number, number][][];
    cs.delete();
    return polys.map((p) => p.map(([x, y]) => [x, y] as [number, number]));
  } catch {
    return null;
  } finally {
    m?.delete();
  }
}

/**
 * Cross-section of a solid at height `z` (1.9.0, laser cutting), as closed polygons ([x, y] points).
 * Needs the manifold engine; returns null when it is not available or the mesh is not manifold.
 */
export function sliceOutline(geo: BufferGeometry, z: number): [number, number][][] | null {
  if (!wasm || !geo.getAttribute('position')) return null;
  let m: Manifold | null = null;
  try {
    m = toManifold(geo);
    const cs = m.slice(z);
    const polys = cs.toPolygons() as unknown as [number, number][][];
    cs.delete();
    return polys.map((p) => p.map(([x, y]) => [x, y] as [number, number]));
  } catch {
    return null;
  } finally {
    m?.delete();
  }
}
