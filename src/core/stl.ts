import { tr } from './lang';
import { BufferGeometry, Mesh, MeshBasicMaterial } from 'three';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { assertValidPositions, normalizeGeometry } from './geometry-utils';

export function exportSTLBinary(geo: BufferGeometry): ArrayBuffer {
  const mesh = new Mesh(geo, new MeshBasicMaterial());
  const view = new STLExporter().parse(mesh, { binary: true }) as DataView;
  return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer;
}

export function exportSTLAscii(geo: BufferGeometry): string {
  const mesh = new Mesh(geo, new MeshBasicMaterial());
  return new STLExporter().parse(mesh, { binary: false }) as string;
}

export function exportOBJ(geo: BufferGeometry, name = 'design'): string {
  const mesh = new Mesh(geo, new MeshBasicMaterial());
  mesh.name = name;
  return new OBJExporter().parse(mesh);
}

/** Parse a binary or ASCII STL into a non-indexed triangle position array. */
export function parseSTL(data: ArrayBuffer | string): Float32Array {
  let geo: BufferGeometry;
  try {
    geo = new STLLoader().parse(data as ArrayBuffer);
  } catch {
    throw new Error(tr('No se pudo leer el archivo STL.', 'Could not read the STL file.'));
  }
  const g = normalizeGeometry(geo);
  const pos = g.getAttribute('position');
  if (!pos || pos.count < 3) throw new Error(tr('El archivo STL no contiene triángulos.', 'The STL file has no triangles.'));
  const arr = Float32Array.from(pos.array as ArrayLike<number>);
  assertValidPositions(arr, 'stl');
  return arr;
}

function isBinarySTL(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 84) return false;
  const n = new DataView(buf).getUint32(80, true);
  return n <= 1e8 && 84 + n * 50 === buf.byteLength;
}

const CHUNK = 32_768;

/** Parse a binary STL in chunks, yielding to the event loop so the UI can stay responsive. */
async function parseSTLBinaryAsync(buf: ArrayBuffer, onProgress?: (done: number, total: number) => void): Promise<Float32Array> {
  const n = new DataView(buf).getUint32(80, true);
  if (n === 0) throw new Error(tr('El archivo STL no contiene triángulos.', 'The STL file has no triangles.'));
  const src = new DataView(buf);
  const out = new Float32Array(n * 9);
  let o = 0;
  for (let i = 0; i < n; i++) {
    const base = 84 + i * 50 + 12;
    for (let k = 0; k < 9; k++) out[o++] = src.getFloat32(base + k * 4, true);
    if ((i + 1) % CHUNK === 0 || i + 1 === n) {
      onProgress?.(i + 1, n);
      if (i + 1 < n) await new Promise<void>((r) => setTimeout(r, 0));
    }
  }
  assertValidPositions(out, 'stl');
  return out;
}

/**
 * Async STL parse: binary files are read in chunks with progress; ASCII uses the sync parser
 * (typically much smaller). Large-file import time may still exceed 10 s (deferred to v1.1).
 */
export async function parseSTLAsync(data: ArrayBuffer, onProgress?: (done: number, total: number) => void): Promise<Float32Array> {
  if (isBinarySTL(data)) return parseSTLBinaryAsync(data, onProgress);
  onProgress?.(0, 1);
  const out = parseSTL(data);
  onProgress?.(1, 1);
  return out;
}

/** SVG (mm units) of closed outlines; holes are handled with the even-odd fill rule. */
export function outlineToSVG(polys: [number, number][][]): string {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of polys) for (const [x, y] of p) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const w = +(maxX - minX).toFixed(4);
  const h = +(maxY - minY).toFixed(4);
  const f = (n: number) => +n.toFixed(4);
  // SVG Y grows downwards: flip so the drawing matches the top view.
  const d = polys.map((p) => 'M' + p.map(([x, y]) => `${f(x - minX)} ${f(maxY - y)}`).join(' L') + ' Z').join(' ');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">\n  <path d="${d}" fill="black" fill-rule="evenodd"/>\n</svg>\n`;
}
