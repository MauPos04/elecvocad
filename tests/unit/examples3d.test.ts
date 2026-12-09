import { describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry } from 'three';
import { meshTopology, meshVolume } from '../../src/core/geometry-utils';
import { exportSTLBinary, parseSTL } from '../../src/core/stl';
import { EXAMPLES_3D } from '../../src/core/examples3d';
import { emptyDocument as newDocument } from '../../src/core/types';
import { exactWorldBounds, exportGeometry, worldGeometry } from '../../src/core/geometry';
import type { SceneObject } from '../../src/core/types';
import { BASIC_SHAPES, CATALOG_ITEMS } from '../../src/ui/catalog-state';

const flat = (objs: SceneObject[]): SceneObject[] => objs.flatMap((o) => (o.kind === 'group' ? [o, ...flat(o.children)] : [o]));

describe('F1-US-01.3 (1.4.0) all sixteen shapes in the catalogue again (twenty since 1.9.0); 3D examples', () => {
  it('the catalogue offers every shape type, box and cylinder first', () => {
    const basics = CATALOG_ITEMS.filter((i) => i.tab === 'basicas').map((i) => i.type);
    expect(basics).toEqual(BASIC_SHAPES);
    expect(new Set(basics).size).toBe(20);
    expect(basics.slice(0, 2)).toEqual(['box', 'cylinder']);
  });
  it('six examples (five from 1.4.0, the workbench from 1.9.0); each builds, declares the types it really uses, sits on or above the plane', () => {
    expect(EXAMPLES_3D.map((e) => e.id)).toEqual(['house', 'rocket', 'keychain', 'gears', 'snowman', 'workbench']);
    for (const ex of EXAMPLES_3D) {
      const r = ex.build(newDocument());
      expect(r.ids.length, ex.id).toBeGreaterThan(0);
      expect(r.doc.objects.map((o) => o.id).sort(), ex.id).toEqual([...r.ids].sort());
      const prims = flat(r.doc.objects).filter((o) => o.kind === 'primitive');
      expect([...new Set(prims.map((o) => (o as { primitive: string }).primitive))].sort(), ex.id).toEqual([...ex.uses].sort());
      for (const o of r.doc.objects) expect(exactWorldBounds(o).min.z, `${ex.id} ${o.name}`).toBeGreaterThanOrEqual(-0.01);
      expect(ex.name.es && ex.name.en, ex.id).toBeTruthy();
    }
  });
  it('rocket fins stand with their tall edge against the 16 mm body', () => {
    const r = EXAMPLES_3D.find((e) => e.id === 'rocket')!.build(newDocument());
    const fins = r.doc.objects.filter((o) => o.kind === 'primitive' && o.primitive === 'wedge');
    expect(fins).toHaveLength(4);
    for (const f of fins) {
      const p = worldGeometry(f).attributes.position;
      let top = { z: -Infinity, r: 0 };
      for (let i = 0; i < p.count; i++) if (p.getZ(i) > top.z) top = { z: p.getZ(i), r: Math.hypot(p.getX(i), p.getY(i)) };
      expect(top.z).toBeCloseTo(20, 3);
      expect(top.r).toBeLessThan(9);
    }
  });
  it('every top-level object of every example exports as a closed STL mesh with volume', () => {
    for (const ex of EXAMPLES_3D) for (const o of ex.build(newDocument()).doc.objects) {
      const pos = parseSTL(exportSTLBinary(exportGeometry([o])));
      const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3));
      expect(meshTopology(g).closed, `${ex.id} ${o.name}`).toBe(true);
      expect(meshVolume(g), `${ex.id} ${o.name}`).toBeGreaterThan(10);
    }
  });
  it('together the examples use every catalogue shape', () => {
    const used = new Set(EXAMPLES_3D.flatMap((e) => e.uses));
    for (const s of BASIC_SHAPES) expect(used.has(s), s).toBe(true);
  });
  it('holes are grouped with their solid (house door, key-ring eyes, gear axles)', () => {
    for (const id of ['house', 'keychain', 'gears']) {
      const r = EXAMPLES_3D.find((e) => e.id === id)!.build(newDocument());
      const groups = r.doc.objects.filter((o) => o.kind === 'group');
      expect(groups.length, id).toBeGreaterThan(0);
      for (const g of groups) expect(g.kind === 'group' && g.children.some((c) => c.hole) && g.children.some((c) => !c.hole), id).toBe(true);
      expect(r.doc.objects.some((o) => o.kind === 'primitive' && o.hole), id).toBe(false);
    }
  });
});
