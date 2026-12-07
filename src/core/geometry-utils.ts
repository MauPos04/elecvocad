import { tr } from './lang';
import { BufferAttribute, BufferGeometry } from 'three';

/**
 * Normalise to a non-indexed geometry with only `position` and `normal` attributes,
 * which is what CSG, merging and exporters expect.
 */
export function normalizeGeometry(src: BufferGeometry): BufferGeometry {
  let g = src.index ? src.toNonIndexed() : src.clone();
  const out = new BufferGeometry();
  const pos = g.getAttribute('position');
  if (!pos) return out;
  out.setAttribute('position', new BufferAttribute(Float32Array.from(pos.array as ArrayLike<number>), 3));
  const nrm = g.getAttribute('normal');
  if (nrm && nrm.count === pos.count) {
    out.setAttribute('normal', new BufferAttribute(Float32Array.from(nrm.array as ArrayLike<number>), 3));
  } else {
    out.computeVertexNormals();
  }
  g = out;
  return g;
}

/** Signed volume of a closed triangle mesh (mm^3). */
export function meshVolume(geo: BufferGeometry): number {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.getAttribute('position');
  let v = 0;
  for (let i = 0; i < p.count; i += 3) {
    const ax = p.getX(i), ay = p.getY(i), az = p.getZ(i);
    const bx = p.getX(i + 1), by = p.getY(i + 1), bz = p.getZ(i + 1);
    const cx = p.getX(i + 2), cy = p.getY(i + 2), cz = p.getZ(i + 2);
    v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return v;
}

export function triangleCount(geo: BufferGeometry): number {
  return geo.index ? geo.index.count / 3 : geo.getAttribute('position').count / 3;
}

export function encodeFloat32(arr: Float32Array): string {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

export function decodeFloat32(b64: string): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

/**
 * Closed-mesh check on welded vertices: every edge must be shared by exactly two triangles
 * with opposite orientation. Returns details useful for tests and import warnings.
 */
export function meshTopology(geo: BufferGeometry, eps = 1e-4): { closed: boolean; vertices: number; edges: number; faces: number; degenerate: number } {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.getAttribute('position');
  const ids = new Map<string, number>();
  const vid = (i: number) => {
    const k = `${Math.round(p.getX(i) / eps)},${Math.round(p.getY(i) / eps)},${Math.round(p.getZ(i) / eps)}`;
    let v = ids.get(k);
    if (v === undefined) { v = ids.size; ids.set(k, v); }
    return v;
  };
  const edges = new Map<string, number>();
  let faces = 0;
  let degenerate = 0;
  for (let i = 0; i < p.count; i += 3) {
    const a = vid(i), b = vid(i + 1), c = vid(i + 2);
    if (a === b || b === c || a === c) { degenerate++; continue; }
    faces++;
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const k = `${u}>${v}`;
      edges.set(k, (edges.get(k) ?? 0) + 1);
    }
  }
  let closed = true;
  const undirected = new Set<string>();
  for (const [k, n] of edges) {
    const [u, v] = k.split('>').map(Number);
    const back = edges.get(`${v}>${u}`) ?? 0;
    if (n !== 1 || back !== 1) closed = false;
    undirected.add(u < v ? `${u}-${v}` : `${v}-${u}`);
  }
  return { closed, vertices: ids.size, edges: undirected.size, faces, degenerate };
}

/** Drop triangles whose area is ≤ `minArea` (mm² in the geometry's current units). */
export function stripDegenerateTriangles(geo: BufferGeometry, minArea = 1e-9): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute('position');
  if (!pos) return geo;
  const nrm = g.getAttribute('normal');
  const pOut: number[] = [];
  const nOut: number[] = [];
  const minTwice = minArea * 2;
  for (let i = 0; i < pos.count; i += 3) {
    const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i);
    const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1);
    const cx = pos.getX(i + 2), cy = pos.getY(i + 2), cz = pos.getZ(i + 2);
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.hypot(nx, ny, nz) <= minTwice) continue;
    pOut.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    if (nrm) {
      for (let k = 0; k < 3; k++) nOut.push(nrm.getX(i + k), nrm.getY(i + k), nrm.getZ(i + k));
    }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(pOut), 3));
  if (nOut.length === pOut.length) out.setAttribute('normal', new BufferAttribute(new Float32Array(nOut), 3));
  else out.computeVertexNormals();
  return out;
}

const MAX_EXTENT = 1e8;

/** Reject NaN/Inf coordinates and zero- or absurd-sized meshes with a clear error. */
export type MeshSource = 'mesh' | 'stl' | 'obj' | 'svg';
const SOURCE_ES: Record<MeshSource, string> = { mesh: 'La malla', stl: 'El archivo STL', obj: 'El archivo OBJ', svg: 'El archivo SVG' };
const SOURCE_EN: Record<MeshSource, string> = { mesh: 'The mesh', stl: 'The STL file', obj: 'The OBJ file', svg: 'The SVG file' };

export function assertValidPositions(arr: Float32Array, source: MeshSource = 'mesh'): void {
  const es = SOURCE_ES[source], en = SOURCE_EN[source];
  if (arr.length < 9 || arr.length % 9 !== 0) throw new Error(tr(`${es} no contiene triángulos válidos.`, `${en} has no valid triangles.`));
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (!Number.isFinite(v)) throw new Error(tr(`${es} contiene valores inválidos.`, `${en} contains invalid values.`));
    if (Math.abs(v) > MAX_EXTENT) throw new Error(tr(`${es} tiene un tamaño no válido.`, `${en} has an invalid size.`));
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (!(max - min > 0) || max - min > MAX_EXTENT) throw new Error(tr(`${es} tiene un tamaño no válido.`, `${en} has an invalid size.`));
}

