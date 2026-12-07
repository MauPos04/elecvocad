import { tr } from './lang';
import { BufferGeometry, ExtrudeGeometry, Mesh, Vector3 } from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { assertValidPositions, normalizeGeometry } from './geometry-utils';

function collectPositions(geos: BufferGeometry[]): Float32Array {
  const parts = geos.map((g) => normalizeGeometry(g).getAttribute('position').array as Float32Array);
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Float32Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

/** OBJ text → one triangle soup (all objects merged into a single shape). */
export function parseOBJ(text: string): Float32Array {
  const group = new OBJLoader().parse(text);
  group.updateMatrixWorld(true);
  const geos: BufferGeometry[] = [];
  group.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh && m.geometry.getAttribute('position')) geos.push(m.geometry.clone().applyMatrix4(m.matrixWorld));
  });
  if (!geos.length) throw new Error('El archivo OBJ no contiene caras.');
  const out = collectPositions(geos);
  assertValidPositions(out, 'obj');
  return out;
}

export function scalePositions(p: Float32Array, k: number): Float32Array {
  if (k === 1) return p;
  const out = new Float32Array(p.length);
  for (let i = 0; i < p.length; i++) out[i] = p[i] * k;
  return out;
}

const UNIT_MM: Record<string, number> = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96, '': 25.4 / 96 };

/** Millimetres per SVG user unit (96 px = 1 in when no physical size is given). */
export function svgUnitScale(svg: Element): number {
  const width = svg.getAttribute('width') ?? '';
  const vb = (svg.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  const m = /^\s*([\d.]+)\s*(mm|cm|in|pt|pc|px)?\s*$/.exec(width);
  if (m && vb.length === 4 && vb[2] > 0) return (Number(m[1]) * UNIT_MM[m[2] ?? '']) / vb[2];
  if (m) return UNIT_MM[m[2] ?? ''];
  return UNIT_MM.px;
}

/** Reject SVGs with active or external content instead of trying to render them. */
export function validateSVG(text: string): Document {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error(tr('SVG no válido.', 'Invalid SVG.'));
  const root = doc.documentElement;
  if (root.nodeName.toLowerCase() !== 'svg') throw new Error(tr('SVG no válido.', 'Invalid SVG.'));
  for (const el of Array.from(doc.getElementsByTagName('*'))) {
    const tag = el.nodeName.toLowerCase();
    if (['script', 'foreignobject', 'iframe', 'image', 'use'].includes(tag)) throw new Error(tr(`Elemento no soportado en el SVG: <${tag}>`, `Unsupported element in the SVG: <${tag}>`));
    for (const a of Array.from(el.attributes)) {
      if (/^on/i.test(a.name)) throw new Error(tr('El SVG contiene código (atributos on*).', 'The SVG contains code (on* attributes).'));
      if (/href$/i.test(a.name) && !a.value.startsWith('#')) throw new Error('El SVG contiene referencias externas.');
    }
  }
  return doc;
}

/** SVG contours → solid extruded `height` mm (Y flipped so the drawing reads correctly from above). */
export function svgToPositions(text: string, height = 10): Float32Array {
  const doc = validateSVG(text);
  const k = svgUnitScale(doc.documentElement);
  if (!Number.isFinite(k) || k <= 0) throw new Error(tr('El SVG tiene un tamaño no válido.', 'The SVG has an invalid size.'));
  const data = new SVGLoader().parse(text);
  const geos: BufferGeometry[] = [];
  for (const path of data.paths) {
    const style = path.userData?.style as { fill?: string } | undefined;
    if (style && style.fill === 'none') continue;
    for (const shape of SVGLoader.createShapes(path)) {
      const g = new ExtrudeGeometry(shape, { depth: height / k, bevelEnabled: false, curveSegments: 24 });
      g.scale(k, -k, k);
      geos.push(flipWinding(g));
    }
  }
  if (!geos.length) throw new Error('No se encontraron contornos.');
  const out = collectPositions(geos);
  assertValidPositions(out, 'svg');
  return out;
}

/** The Y flip mirrors the geometry; swap two vertices per triangle to keep normals outward. */
function flipWinding(g: BufferGeometry): BufferGeometry {
  const n = normalizeGeometry(g);
  const p = n.getAttribute('position');
  const a = new Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i + 1);
    p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
    p.setXYZ(i + 2, a.x, a.y, a.z);
  }
  n.computeVertexNormals();
  return n;
}
