import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { objectDimensions, primitiveGeometry, exportGeometry, objectGeometry } from '../../src/core/geometry';
import { meshTopology, meshVolume, triangleCount } from '../../src/core/geometry-utils';
import { addPrimitive, SHAPE_DEFAULTS } from '../../src/core/ops';
import { emptyDocument, type PrimitiveType } from '../../src/core/types';

const ALL: PrimitiveType[] = ['box', 'cylinder', 'sphere', 'cone', 'torus', 'wedge', 'pyramid', 'tube', 'text'];

describe('primitives', () => {
  it.each(ALL)('%s builds a non-empty geometry resting on z=0 and centred in XY', (type) => {
    const g = primitiveGeometry({ primitive: type, params: SHAPE_DEFAULTS[type].params });
    expect(triangleCount(g)).toBeGreaterThan(0);
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    expect(bb.min.z).toBeCloseTo(0, 5);
    expect((bb.min.x + bb.max.x) / 2).toBeCloseTo(0, 5);
    expect((bb.min.y + bb.max.y) / 2).toBeCloseTo(0, 5);
    expect(g.getAttribute('normal')).toBeTruthy();
    expect(g.index).toBeNull();
  });

  it('unit box has volume 1 and default box is 20 mm', () => {
    const g = primitiveGeometry({ primitive: 'box', params: {} });
    expect(meshVolume(g)).toBeCloseTo(1, 5);
    const { doc, id } = addPrimitive(emptyDocument(), 'box');
    const o = doc.objects.find((x) => x.id === id)!;
    expect(objectDimensions(o)).toEqual([20, 20, 20]);
  });

  it('closed primitives have positive volume (outward normals)', () => {
    for (const t of ['box', 'cylinder', 'sphere', 'cone', 'wedge', 'pyramid', 'tube', 'torus', 'text'] as PrimitiveType[]) {
      const v = meshVolume(primitiveGeometry({ primitive: t, params: SHAPE_DEFAULTS[t].params }));
      expect(v, t).toBeGreaterThan(0);
    }
  });

  it('wedge volume is half of its box', () => {
    expect(meshVolume(primitiveGeometry({ primitive: 'wedge', params: {} }))).toBeCloseTo(0.5, 5);
  });

  it('pyramid base is 1x1 and volume 1/3', () => {
    const g = primitiveGeometry({ primitive: 'pyramid', params: {} });
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new Vector3());
    expect(size.x).toBeCloseTo(1, 5);
    expect(size.y).toBeCloseTo(1, 5);
    expect(meshVolume(g)).toBeCloseTo(1 / 3, 5);
  });

  it('text geometry grows with the string length and handles accents', () => {
    const a = objectGeometry({ id: 'a', kind: 'primitive', primitive: 'text', params: { text: 'A' }, name: '', color: '#000000', hole: false, transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } });
    const b = objectGeometry({ id: 'b', kind: 'primitive', primitive: 'text', params: { text: 'Año 2026' }, name: '', color: '#000000', hole: false, transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } });
    expect(b.boundingBox!.max.x - b.boundingBox!.min.x).toBeGreaterThan(a.boundingBox!.max.x - a.boundingBox!.min.x);
    expect(meshVolume(b)).toBeGreaterThan(0);
  });

  it('export geometry skips holes', () => {
    let doc = emptyDocument();
    doc = addPrimitive(doc, 'box').doc;
    doc = addPrimitive(doc, 'cylinder', { hole: true, position: [50, 0, 0] }).doc;
    const g = exportGeometry(doc.objects);
    expect(meshVolume(g)).toBeCloseTo(8000, 1);
  });

  it('half-sphere and paraboloid exported alone have 0 zero-area triangles', () => {
    const area = (g: ReturnType<typeof exportGeometry>) => {
      const p = g.getAttribute('position');
      let zero = 0;
      for (let i = 0; i < p.count; i += 3) {
        const ax = p.getX(i), ay = p.getY(i), az = p.getZ(i);
        const bx = p.getX(i + 1), by = p.getY(i + 1), bz = p.getZ(i + 1);
        const cx = p.getX(i + 2), cy = p.getY(i + 2), cz = p.getZ(i + 2);
        const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
        const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
        const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.hypot(nx, ny, nz) / 2 <= 1e-9) zero++;
      }
      return zero;
    };
    for (const type of ['halfsphere', 'paraboloid'] as const) {
      const doc = addPrimitive(emptyDocument(), type).doc;
      const g = exportGeometry(doc.objects);
      expect(area(g), type).toBe(0);
      expect(meshTopology(g).closed, type).toBe(true);
      expect(meshTopology(g).degenerate, type).toBe(0);
      expect(meshVolume(g), type).toBeGreaterThan(0);
    }
  });
});

describe('box bevel (F1-US-02.3/.4)', () => {
  it('a 3 mm bevel rounds edges: 7500 < volume < 8000 and size stays 20 mm', () => {
    let { doc, id } = addPrimitive(emptyDocument(), 'box', { params: { radius: 3 } });
    const o = doc.objects.find((x) => x.id === id)!;
    const g = exportGeometry([o]);
    const v = meshVolume(g);
    expect(v).toBeGreaterThan(7500);
    expect(v).toBeLessThan(8000);
    expect(objectDimensions(o).map((d) => +d.toFixed(3))).toEqual([20, 20, 20]);
    void doc;
  });

  it('an oversized bevel is clamped to half of the smallest dimension', async () => {
    const { clampBevel } = await import('../../src/core/geometry');
    expect(clampBevel(50, [20, 10, 30])).toBeCloseTo(5, 2);
    expect(clampBevel(-1, [20, 20, 20])).toBe(0);
  });

  it('F1-US-02.1 cylinder with 6 sides keeps its 20 mm height', () => {
    const { doc, id } = addPrimitive(emptyDocument(), 'cylinder', { params: { segments: 6 } });
    const o = doc.objects.find((x) => x.id === id)!;
    expect(objectDimensions(o)[2]).toBeCloseTo(20, 6);
    expect(triangleCount(objectGeometry(o))).toBe(6 * 4);
  });
});

import { setDimensions, setParams } from '../../src/core/ops';
describe('gear generator (F1-US-27)', () => {
  const tipCount = (doc: ReturnType<typeof emptyDocument>) => {
    const o = doc.objects[0];
    const g = exportGeometry(doc.objects);
    const pos = g.getAttribute('position');
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    void o;
    // gear axis = centre of the tip circle; for any tooth count the tips are the farthest points
    const cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.y + bb.max.y) / 2;
    let rmax = 0;
    for (let i = 0; i < pos.count; i++) rmax = Math.max(rmax, Math.hypot(pos.getX(i) - cx, pos.getY(i) - cy));
    const angles = new Set<number>();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) - cx, y = pos.getY(i) - cy;
      if (Math.hypot(x, y) > rmax * 0.97) angles.add(Math.round((Math.atan2(y, x) * 180) / Math.PI));
    }
    // each tooth tip is a narrow arc: group neighbouring 5° buckets
    const sorted = [...angles].sort((a, b) => a - b);
    let clusters = 0;
    sorted.forEach((a, i) => { if (i === 0 || a - sorted[i - 1] > 6) clusters++; });
    if (sorted.length > 1 && sorted[0] + 360 - sorted[sorted.length - 1] <= 6) clusters--;
    return clusters;
  };

  it('.1 12 teeth, module 2, 5 mm thick → closed mesh with 12 teeth and 5 mm thickness', () => {
    const { doc } = addPrimitive(emptyDocument(), 'gear');
    const o = doc.objects[0];
    const dims = objectDimensions(o);
    expect(dims[0]).toBeCloseTo(2 * (12 + 2), 3); // module 2
    expect(dims[2]).toBeCloseTo(5, 3);
    expect(meshTopology(exportGeometry(doc.objects)).closed).toBe(true);
    expect(tipCount(doc)).toBe(12);
  });

  it('.2 teeth outside 6–60 are clamped', () => {
    expect(primitiveGeometry({ primitive: 'gear', params: { sides: 2 } }).getAttribute('position').count)
      .toBe(primitiveGeometry({ primitive: 'gear', params: { sides: 6 } }).getAttribute('position').count);
  });

  it('.3 changing parameters 20 times leaves exactly the last gear', () => {
    let { doc } = addPrimitive(emptyDocument(), 'gear');
    const id = doc.objects[0].id;
    for (let i = 0; i < 20; i++) {
      const z = 8 + i;
      doc = setDimensions(setParams(doc, id, { sides: z }), id, { 0: 2 * (z + 2), 1: 2 * (z + 2) });
    }
    let ref = addPrimitive(emptyDocument(), 'gear').doc;
    const rid = ref.objects[0].id;
    ref = setDimensions(setParams(ref, rid, { sides: 27 }), rid, { 0: 58, 1: 58 });
    expect(meshVolume(exportGeometry(doc.objects))).toBeCloseTo(meshVolume(exportGeometry(ref.objects)), 3);
    expect(tipCount(doc)).toBe(27);
  });
});
