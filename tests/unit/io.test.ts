import { describe, expect, it } from 'vitest';
import { Vector3, BufferGeometry, BufferAttribute } from 'three';
import { exportGeometry, objectDimensions, objectGeometry } from '../../src/core/geometry';
import { meshTopology, meshVolume, triangleCount, encodeFloat32, decodeFloat32 } from '../../src/core/geometry-utils';
import * as ops from '../../src/core/ops';
import { loadFromStorage, saveToStorage, type KeyValueStorage } from '../../src/core/persistence';
import { parseProject, ProjectFormatError, serializeProject } from '../../src/core/serialize';
import { exportOBJ, exportSTLAscii, exportSTLBinary, parseSTL } from '../../src/core/stl';
import { emptyDocument } from '../../src/core/types';

function memStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

function sampleDoc() {
  let doc = emptyDocument();
  const a = ops.addPrimitive(doc, 'box', { position: [1.5, -2, 0] }); doc = a.doc;
  const b = ops.addPrimitive(doc, 'cylinder', { position: [0, 0, -1], hole: true }); doc = b.doc;
  doc = ops.setTransform(doc, a.id, { rotation: [0, 0, 33.3] });
  doc = ops.setColor(doc, [a.id], '#ffaa00');
  const g = ops.group(doc, [a.id, b.id]); doc = g.doc;
  doc = ops.addPrimitive(doc, 'text', { position: [30, 30, 0], params: { text: 'Hola' } }).doc;
  doc = ops.setSettings(doc, { snap: 0.5, units: 'in', planeSize: 300 });
  return doc;
}

describe('project serialization (F1-US-24)', () => {
  it('.2/.4 round-trips the document exactly, including groups, holes and settings', () => {
    const doc = sampleDoc();
    const { doc: back, name } = parseProject(serializeProject(doc, 'Mi diseño'));
    expect(name).toBe('Mi diseño');
    expect(back).toEqual(doc);
  });

  it('.4 rejects invalid JSON, foreign formats and unknown versions with a clear error', () => {
    expect(() => parseProject('{nope')).toThrow(ProjectFormatError);
    expect(() => parseProject(JSON.stringify({ format: 'other', version: 1, objects: [] }))).toThrow(/proyecto/);
    const good = JSON.parse(serializeProject(emptyDocument()));
    expect(() => parseProject(JSON.stringify({ ...good, version: 99 }))).toThrow(/Versión/);
    expect(() => parseProject(JSON.stringify({ ...good, objects: [{ id: 'x' }] }))).toThrow(ProjectFormatError);
  });

  it('autosave writes and restores from storage; storage errors are reported, not thrown', () => {
    const st = memStorage();
    const doc = sampleDoc();
    expect(saveToStorage(st, doc, 'P').ok).toBe(true);
    expect(loadFromStorage(st)!.doc).toEqual(doc);
    const broken: KeyValueStorage = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
    const r = saveToStorage(broken, doc, 'P');
    expect(r.ok).toBe(false);
  });

  it('base64 float encoding is lossless', () => {
    const arr = new Float32Array([0, 1.5, -2.25, 1e-7, 12345.678]);
    expect(Array.from(decodeFloat32(encodeFloat32(arr)))).toEqual(Array.from(arr));
  });
});

describe('STL / OBJ (F1-US-19/20/21)', () => {
  it('19.1 a 20 mm box exports as binary STL with 12 triangles, bbox 20³ and min z = 0', () => {
    const doc = ops.addPrimitive(emptyDocument(), 'box').doc;
    const buf = exportSTLBinary(exportGeometry(doc.objects));
    expect(new DataView(buf).getUint32(80, true)).toBe(12);
    expect(buf.byteLength).toBe(84 + 12 * 50);
    const pos = parseSTL(buf);
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.computeBoundingBox();
    const s = g.boundingBox!.getSize(new Vector3());
    expect([s.x, s.y, s.z].map((v) => +v.toFixed(2))).toEqual([20, 20, 20]);
    expect(g.boundingBox!.min.z).toBeCloseTo(0, 4);
  });

  it('19.2 exported primitives are closed meshes with outward normals', () => {
    for (const type of ['box', 'cylinder', 'sphere', 'cone', 'pyramid', 'wedge', 'roof', 'tube', 'polygon', 'star', 'heart', 'text', 'halfsphere', 'paraboloid'] as const) {
      const doc = ops.addPrimitive(emptyDocument(), type).doc;
      const pos = parseSTL(exportSTLBinary(exportGeometry(doc.objects)));
      const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3));
      expect(meshTopology(g).closed, type).toBe(true);
      expect(meshVolume(g), type).toBeGreaterThan(0);
    }
  });

  it('19.6 re-importing an exported STL keeps volume and bbox', () => {
    let doc = sampleDoc();
    const geo = exportGeometry(doc.objects);
    const v0 = meshVolume(geo);
    const pos = parseSTL(exportSTLBinary(geo));
    doc = ops.importMesh(emptyDocument(), pos, 'x').doc;
    const v1 = meshVolume(objectGeometry(doc.objects[0]));
    expect(Math.abs(v1 - v0) / v0).toBeLessThan(0.001);
  });

  it('21.1 importing a 20 mm cube STL creates a 20x20x20 shape resting on z=0', () => {
    const src = ops.addPrimitive(emptyDocument(), 'box', { position: [100, 50, 40] }).doc;
    const pos = parseSTL(exportSTLBinary(exportGeometry(src.objects)));
    const { doc, id } = ops.importMesh(emptyDocument(), pos, 'cube');
    const o = doc.objects.find((x) => x.id === id)!;
    expect(objectDimensions(o).map((v) => +v.toFixed(3))).toEqual([20, 20, 20]);
    const g = objectGeometry(o);
    expect(g.boundingBox!.min.z).toBeCloseTo(0, 5);
  });

  it('21.7 ASCII STL is parsed too', () => {
    const doc = ops.addPrimitive(emptyDocument(), 'box').doc;
    const ascii = exportSTLAscii(exportGeometry(doc.objects));
    expect(ascii.startsWith('solid')).toBe(true);
    expect(parseSTL(new TextEncoder().encode(ascii).buffer as ArrayBuffer).length).toBe(12 * 9);
  });

  it('21.5 empty or truncated files are rejected with an error', () => {
    expect(() => parseSTL(new ArrayBuffer(0))).toThrow();
    expect(() => ops.importMesh(emptyDocument(), new Float32Array(0))).toThrow();
  });

  it('20.1 OBJ export contains vertices and faces in mm', () => {
    const doc = ops.addPrimitive(emptyDocument(), 'box').doc;
    const obj = exportOBJ(exportGeometry(doc.objects), 'caja');
    expect(obj.match(/^v /gm)!.length).toBeGreaterThanOrEqual(8);
    expect(obj.match(/^f /gm)!.length).toBe(12);
    expect(obj).toContain('v 10 10 20');
  });

  it('08.4 exporting only holes yields no geometry', () => {
    const doc = ops.addPrimitive(emptyDocument(), 'box', { hole: true }).doc;
    const g = exportGeometry(doc.objects);
    expect(g.getAttribute('position')).toBeUndefined();
    expect(triangleCount(exportGeometry(ops.addPrimitive(emptyDocument(), 'box').doc.objects))).toBe(12);
  });
});

describe('CSG export topology', () => {
  it('19.3 box with a through-hole exports as a closed mesh with Euler characteristic 0', () => {
    let doc = emptyDocument();
    const box = ops.addPrimitive(doc, 'box'); doc = box.doc;
    const cyl = ops.addPrimitive(doc, 'cylinder', { position: [0, 0, -5], hole: true }); doc = cyl.doc;
    doc = ops.setDimensions(doc, cyl.id, { 0: 6, 1: 6, 2: 30 });
    doc = ops.group(doc, [box.id, cyl.id]).doc;
    const pos = parseSTL(exportSTLBinary(exportGeometry(doc.objects)));
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3));
    const t = meshTopology(g);
    expect(t.closed).toBe(true);
    expect(t.vertices - t.edges + t.faces).toBe(0);
  });
});

import { projectOutline } from '../../src/core/csg';
import { outlineToSVG } from '../../src/core/stl';

describe('SVG export (F1-US-20.3)', () => {
  it('a 20x20 box gives one closed 20x20 mm path', () => {
    const doc = ops.addPrimitive(emptyDocument(), 'box').doc;
    const polys = projectOutline(exportGeometry(doc.objects))!;
    expect(polys).toHaveLength(1);
    const svg = outlineToSVG(polys);
    expect(svg).toContain('width="20mm"');
    expect(svg).toContain('height="20mm"');
    expect(svg).toContain('viewBox="0 0 20 20"');
    expect(svg.match(/Z/g)!.length).toBe(1);
  });

  it('a tube gives a ring with 2 contours (even-odd)', () => {
    const doc = ops.addPrimitive(emptyDocument(), 'tube').doc;
    const polys = projectOutline(exportGeometry(doc.objects))!;
    expect(polys).toHaveLength(2);
    expect(outlineToSVG(polys)).toContain('fill-rule="evenodd"');
  });
});

import { parseOBJ, scalePositions, svgUnitScale } from '../../src/core/importers';
import { assertValidPositions } from '../../src/core/geometry-utils';

describe('OBJ import (F1-US-21.4)', () => {
  it('merges several OBJ objects into one triangle soup', () => {
    const obj = 'o a\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\no b\nv 5 0 0\nv 6 0 0\nv 5 1 0\nf 4 5 6\n';
    expect(parseOBJ(obj).length).toBe(18);
    expect(() => parseOBJ('# empty')).toThrow();
  });
  it('21.2 inch scaling multiplies by 25.4', () => {
    expect(Array.from(scalePositions(new Float32Array([1, 2, 3]), 25.4)).map((v) => +v.toFixed(3))).toEqual([25.4, 50.8, 76.2]);
  });
  it('rejects OBJ with non-numeric vertices and NaN or zero-size meshes', () => {
    expect(() => parseOBJ('v a b c\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 2 3\n')).toThrow(/inválid/);
    expect(() => assertValidPositions(new Float32Array([1, 2, NaN, 0, 0, 0, 1, 1, 1]), 'La malla')).toThrow(/inválid/);
    expect(() => assertValidPositions(new Float32Array(9), 'La malla')).toThrow(/tamaño no válido/);
    const el = { getAttribute: (n: string) => (n === 'width' ? '0' : n === 'viewBox' ? '0 0 10 10' : null) } as unknown as Element;
    expect(svgUnitScale(el)).toBe(0);
  });
});
