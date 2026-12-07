import { describe, expect, it } from 'vitest';
import { groupGeometry, objectGeometry, exportGeometry } from '../../src/core/geometry';
import { meshVolume } from '../../src/core/geometry-utils';
import { addPrimitive, group, setHole, setDimensions } from '../../src/core/ops';
import { emptyDocument } from '../../src/core/types';

describe('CSG via groups', () => {
  it('box minus a through-hole cylinder removes the cylinder volume', () => {
    let doc = emptyDocument();
    const box = addPrimitive(doc, 'box'); doc = box.doc;
    const cyl = addPrimitive(doc, 'cylinder', { position: [0, 0, -1] }); doc = cyl.doc;
    doc = setDimensions(doc, cyl.id, { 0: 10, 1: 10, 2: 22 });
    doc = setHole(doc, [cyl.id], true);
    const g = group(doc, [box.id, cyl.id]);
    expect(g.id).not.toBeNull();
    const grp = g.doc.objects[0];
    const vol = meshVolume(objectGeometry(grp));
    const hole = Math.PI * 25 * 20; // r=5, h=20 inside the box (polygonal approx.)
    expect(vol).toBeLessThan(8000 - hole * 0.95);
    expect(vol).toBeGreaterThan(8000 - hole * 1.05);
  });

  it('union of two overlapping boxes counts the overlap once', () => {
    let doc = emptyDocument();
    const a = addPrimitive(doc, 'box'); doc = a.doc;
    const b = addPrimitive(doc, 'box', { position: [10, 0, 0] }); doc = b.doc;
    const g = group(doc, [a.id, b.id]);
    expect(meshVolume(objectGeometry(g.doc.objects[0]))).toBeCloseTo(30 * 20 * 20, 0);
  });

  it('a group made only of holes stays a hole', () => {
    let doc = emptyDocument();
    const a = addPrimitive(doc, 'box', { hole: true }); doc = a.doc;
    const b = addPrimitive(doc, 'sphere', { hole: true, position: [5, 0, 0] }); doc = b.doc;
    const g = group(doc, [a.id, b.id]);
    expect(g.doc.objects[0].hole).toBe(true);
    expect(exportGeometry(g.doc.objects).getAttribute('position')).toBeUndefined();
  });

  it('groupGeometry with no holes is a plain union', () => {
    let doc = emptyDocument();
    doc = addPrimitive(doc, 'box').doc;
    expect(meshVolume(groupGeometry(doc.objects))).toBeCloseTo(8000, 1);
  });
});

import { csgEngine, unionAll } from '../../src/core/csg';
import { BufferGeometry as BG, BufferAttribute as BA } from 'three';
import { primitiveGeometry } from '../../src/core/geometry';

describe('CSG engine', () => {
  it('uses manifold-3d after init', () => {
    expect(csgEngine()).toBe('manifold');
  });

  it('falls back gracefully when an input mesh is open (not manifold)', () => {
    const box = primitiveGeometry({ primitive: 'box', params: {} });
    const p = box.getAttribute('position');
    const open = new BG();
    open.setAttribute('position', new BA(Float32Array.from((p.array as Float32Array).slice(0, p.array.length - 9)), 3));
    open.computeVertexNormals();
    const shifted = box.clone().translate(0.5, 0, 0);
    expect(() => unionAll([open, shifted])).not.toThrow();
  });
});
