import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { exactWorldBounds, objectDimensions, objectGeometry, exportGeometry } from '../../src/core/geometry';
import { meshVolume } from '../../src/core/geometry-utils';
import * as ops from '../../src/core/ops';
import { emptyDocument, type DocumentState, type SceneObject } from '../../src/core/types';

const get = (d: DocumentState, id: string) => d.objects.find((o) => o.id === id)!;
const size = (o: SceneObject) => exactWorldBounds(o).getSize(new Vector3());

describe('add / transform', () => {
  it('F1-US-01.1 new box is 20x20x20 centred on the drop point and resting on z=0', () => {
    const { doc, id } = ops.addPrimitive(emptyDocument(), 'box', { position: [40, 40, 0] });
    const b = exactWorldBounds(get(doc, id));
    expect(b.getCenter(new Vector3()).toArray().slice(0, 2)).toEqual([40, 40]);
    expect(b.min.z).toBeCloseTo(0, 6);
    expect(objectDimensions(get(doc, id))).toEqual([20, 20, 20]);
  });

  it('F1-US-05.3 setting width to 35.5 keeps the centre', () => {
    let { doc, id } = ops.addPrimitive(emptyDocument(), 'box', { position: [5, 5, 0] });
    doc = ops.setDimensions(doc, id, { 0: 35.5 });
    const o = get(doc, id);
    expect(objectDimensions(o)[0]).toBeCloseTo(35.5, 6);
    expect(exactWorldBounds(o).getCenter(new Vector3()).x).toBeCloseTo(5, 6);
  });

  it('F1-US-05.4 invalid dimensions are ignored', () => {
    const { doc, id } = ops.addPrimitive(emptyDocument(), 'box');
    for (const v of [0, -5, NaN]) expect(ops.setDimensions(doc, id, { 0: v })).toBe(doc);
  });

  it('F1-US-06.3 rotating a 40x20x10 box 90° about Z swaps width and depth', () => {
    let { doc, id } = ops.addPrimitive(emptyDocument(), 'box');
    doc = ops.setDimensions(doc, id, { 0: 40, 1: 20, 2: 10 });
    doc = ops.setTransform(doc, id, { rotation: [0, 0, 90] });
    const s = size(get(doc, id));
    expect(s.x).toBeCloseTo(20, 2);
    expect(s.y).toBeCloseTo(40, 2);
    expect(s.z).toBeCloseTo(10, 2);
  });

  it('F1-US-07.1 drop to plane keeps X/Y and sets base to z=0', () => {
    let { doc, id } = ops.addPrimitive(emptyDocument(), 'box', { position: [3, 4, 25] });
    doc = ops.dropToPlane(doc, [id]);
    const o = get(doc, id);
    expect(exactWorldBounds(o).min.z).toBeCloseTo(0, 6);
    expect(o.transform.position.slice(0, 2)).toEqual([3, 4]);
  });

  it('F1-US-04.2 translate moves by the given delta', () => {
    let { doc, id } = ops.addPrimitive(emptyDocument(), 'box');
    doc = ops.translate(doc, [id], [0.1, 0, 0]);
    doc = ops.translate(doc, [id], [0.1, 0, 0]);
    expect(get(doc, id).transform.position[0]).toBeCloseTo(0.2, 9);
  });
});

describe('duplicate, align, mirror', () => {
  it('F1-US-13.1 duplicate creates an exact copy in place', () => {
    let { doc, id } = ops.addPrimitive(emptyDocument(), 'box');
    const r = ops.duplicate(doc, [id]);
    doc = r.doc;
    expect(doc.objects).toHaveLength(2);
    expect(get(doc, r.ids[0]).transform).toEqual(get(doc, id).transform);
    expect(r.ids[0]).not.toBe(id);
  });

  it('F1-US-13.2 duplicate-and-repeat makes a linear pattern every 30 mm', () => {
    let { doc, id } = ops.addPrimitive(emptyDocument(), 'box');
    const origT = get(doc, id).transform;
    let r = ops.duplicate(doc, [id]);
    doc = ops.translate(r.doc, r.ids, [30, 0, 0]);
    let pairs = [{ id: r.ids[0], from: origT }];
    for (let i = 0; i < 4; i++) {
      const before = get(doc, pairs[0].id).transform;
      r = ops.repeatTransform(doc, pairs);
      doc = r.doc;
      pairs = [{ id: r.ids[0], from: before }];
    }
    const xs = doc.objects.map((o) => o.transform.position[0]).sort((a, b) => a - b);
    expect(xs).toEqual([0, 30, 60, 90, 120, 150]);
  });

  it('F1-US-13.3 repeating a 45° rotation 6 times yields 8 pieces around 360°', () => {
    let { doc, id } = ops.addPrimitive(emptyDocument(), 'box', { position: [0, 0, 0] });
    const origT = get(doc, id).transform;
    let r = ops.duplicate(doc, [id]);
    doc = ops.setTransform(r.doc, r.ids[0], { rotation: [0, 0, 45] });
    let pairs = [{ id: r.ids[0], from: origT }];
    for (let i = 0; i < 6; i++) {
      const before = get(doc, pairs[0].id).transform;
      r = ops.repeatTransform(doc, pairs);
      doc = r.doc;
      pairs = [{ id: r.ids[0], from: before }];
    }
    expect(doc.objects).toHaveLength(8);
    const angles = doc.objects.map((o) => ((o.transform.rotation[2] % 360) + 360) % 360).sort((a, b) => a - b);
    angles.forEach((a, i) => expect(a).toBeCloseTo(i * 45, 2));
  });

  it('F1-US-14.1 align min X moves B onto A', () => {
    let doc = emptyDocument();
    const a = ops.addPrimitive(doc, 'box', { position: [10, 0, 0] }); doc = a.doc;
    const b = ops.addPrimitive(doc, 'box', { position: [60, 0, 0] }); doc = b.doc;
    doc = ops.align(doc, [a.id, b.id], 0, 'min');
    expect(exactWorldBounds(get(doc, b.id)).min.x).toBeCloseTo(0, 6);
    expect(get(doc, a.id).transform.position[0]).toBe(10);
  });

  it('F1-US-14.3 with a pinned shape only the others move relative to it', () => {
    let doc = emptyDocument();
    const a = ops.addPrimitive(doc, 'box', { position: [60, 0, 0] }); doc = a.doc;
    const b = ops.addPrimitive(doc, 'box', { position: [10, 0, 0] }); doc = b.doc;
    const c = ops.addPrimitive(doc, 'box', { position: [-30, 0, 0] }); doc = c.doc;
    doc = ops.align(doc, [a.id, b.id, c.id], 0, 'max', a.id);
    expect(get(doc, a.id).transform.position[0]).toBe(60);
    expect(exactWorldBounds(get(doc, b.id)).max.x).toBeCloseTo(70, 6);
    expect(exactWorldBounds(get(doc, c.id)).max.x).toBeCloseTo(70, 6);
  });

  it('F1-US-14.2 align centre Z matches mid heights and leaves X/Y', () => {
    let doc = emptyDocument();
    const a = ops.addPrimitive(doc, 'box', { position: [0, 0, 0] }); doc = a.doc;
    const b = ops.addPrimitive(doc, 'box', { position: [50, 7, 30] }); doc = b.doc;
    doc = ops.align(doc, [a.id, b.id], 2, 'center');
    const ca = exactWorldBounds(get(doc, a.id)).getCenter(new Vector3());
    const cb = exactWorldBounds(get(doc, b.id)).getCenter(new Vector3());
    expect(ca.z).toBeCloseTo(cb.z, 6);
    expect(get(doc, b.id).transform.position.slice(0, 2)).toEqual([50, 7]);
  });

  it('F1-US-14 align needs at least 2 shapes', () => {
    const { doc, id } = ops.addPrimitive(emptyDocument(), 'box');
    expect(ops.align(doc, [id], 0, 'min')).toBe(doc);
  });

  it('F1-US-15.1/15.2 mirroring a wedge flips the slope, keeps the bbox; twice restores it', () => {
    let { doc, id } = ops.addPrimitive(emptyDocument(), 'wedge');
    const before = exactWorldBounds(get(doc, id));
    const m1 = ops.mirror(doc, [id], 0);
    const after = exactWorldBounds(get(m1, id));
    expect(after.min.toArray().map((v) => +v.toFixed(3))).toEqual(before.min.toArray().map((v) => +v.toFixed(3)));
    expect(after.max.toArray().map((v) => +v.toFixed(3))).toEqual(before.max.toArray().map((v) => +v.toFixed(3)));
    expect(get(m1, id).transform.scale.some((s) => s < 0)).toBe(true);
    expect(meshVolume(exportGeometry(m1.objects))).toBeGreaterThan(0);
    const m2 = ops.mirror(m1, [id], 0);
    const t2 = get(m2, id).transform;
    const t0 = get(doc, id).transform;
    t2.position.forEach((v, i) => expect(v).toBeCloseTo(t0.position[i], 6));
    doc = m2;
    expect(meshVolume(exportGeometry(doc.objects))).toBeCloseTo(4000, 1);
  });

  it('F1-US-15.4 mirror in Z keeps the shape between its original heights', () => {
    let { doc, id } = ops.addPrimitive(emptyDocument(), 'cone', { position: [0, 0, 10] });
    doc = ops.mirror(doc, [id], 2);
    const b = exactWorldBounds(get(doc, id));
    expect(b.min.z).toBeCloseTo(10, 4);
    expect(b.max.z).toBeCloseTo(30, 4);
  });
});

describe('groups', () => {
  it('F1-US-16.1 box minus centred Ø6x30 hole ≈ 7434.5 mm³ (±0.5%)', () => {
    let doc = emptyDocument();
    const box = ops.addPrimitive(doc, 'box'); doc = box.doc;
    const cyl = ops.addPrimitive(doc, 'cylinder', { position: [0, 0, -5], hole: true, params: { segments: 64 } }); doc = cyl.doc;
    doc = ops.setDimensions(doc, cyl.id, { 0: 6, 1: 6, 2: 30 });
    const g = ops.group(doc, [box.id, cyl.id]);
    const v = meshVolume(objectGeometry(get(g.doc, g.id!)));
    expect(Math.abs(v - 7434.5) / 7434.5).toBeLessThan(0.005);
  });

  it('F1-US-16.2 two solid boxes overlapping 10 mm → 12000 mm³', () => {
    let doc = emptyDocument();
    const a = ops.addPrimitive(doc, 'box'); doc = a.doc;
    const b = ops.addPrimitive(doc, 'box', { position: [10, 0, 0] }); doc = b.doc;
    const g = ops.group(doc, [a.id, b.id]);
    expect(meshVolume(objectGeometry(get(g.doc, g.id!)))).toBeCloseTo(12000, 0);
  });

  it('F1-US-08.3 a hole that does not overlap leaves the solid unchanged', () => {
    let doc = emptyDocument();
    const a = ops.addPrimitive(doc, 'box'); doc = a.doc;
    const b = ops.addPrimitive(doc, 'box', { position: [60, 0, 0], hole: true }); doc = b.doc;
    const g = ops.group(doc, [a.id, b.id]);
    expect(meshVolume(objectGeometry(get(g.doc, g.id!)))).toBeCloseTo(8000, 1);
  });

  it('F1-US-16.3 bundle keeps children distinct (no fusion)', () => {
    let doc = emptyDocument();
    const a = ops.addPrimitive(doc, 'box'); doc = a.doc;
    const b = ops.addPrimitive(doc, 'box', { position: [10, 0, 0] }); doc = b.doc;
    const g = ops.group(doc, [a.id, b.id], 'bundle');
    const grp = get(g.doc, g.id!);
    expect(grp.kind === 'group' && grp.mode).toBe('bundle');
    expect(meshVolume(objectGeometry(grp))).toBeCloseTo(16000, 0); // two separate boxes
    const u = ops.ungroup(g.doc, g.id!);
    expect(u.doc.objects).toHaveLength(2);
  });

  it('F1-US-16.4 intersection keeps only the overlap', () => {
    let doc = emptyDocument();
    const a = ops.addPrimitive(doc, 'box'); doc = a.doc;
    const b = ops.addPrimitive(doc, 'sphere', { position: [10, 0, 0] }); doc = b.doc;
    let g = ops.group(doc, [a.id, b.id]);
    const d2 = ops.setGroupMode(g.doc, g.id!, 'intersect');
    const v = meshVolume(objectGeometry(get(d2, g.id!)));
    const sphere = meshVolume(objectGeometry(get(doc, b.id))) * 8000;
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(Math.min(8000, sphere));
    g = { doc: d2, id: g.id };
  });

  it('F1-US-16.5 ungroup removes only the outer layer', () => {
    let doc = emptyDocument();
    const a = ops.addPrimitive(doc, 'box'); doc = a.doc;
    const b = ops.addPrimitive(doc, 'box', { position: [30, 0, 0] }); doc = b.doc;
    const c = ops.addPrimitive(doc, 'box', { position: [60, 0, 0] }); doc = c.doc;
    const g1 = ops.group(doc, [a.id, b.id]); doc = g1.doc;
    const g2 = ops.group(doc, [g1.id!, c.id]); doc = g2.doc;
    expect(doc.objects).toHaveLength(1);
    let u = ops.ungroup(doc, g2.id!);
    expect(u.doc.objects.map((o) => o.kind).sort()).toEqual(['group', 'primitive']);
    u = ops.ungroup(u.doc, g1.id!);
    expect(u.doc.objects).toHaveLength(3);
    const xs = u.doc.objects.map((o) => o.transform.position[0]).sort((x, y) => x - y);
    xs.forEach((x, i) => expect(x).toBeCloseTo([0, 30, 60][i], 6));
  });

  it('F1-US-16.8 a group can become a hole and cut others', () => {
    let doc = emptyDocument();
    const base = ops.addPrimitive(doc, 'box'); doc = base.doc;
    doc = ops.setDimensions(doc, base.id, { 0: 60, 1: 60, 2: 10 });
    const a = ops.addPrimitive(doc, 'box', { position: [-10, 0, 0] }); doc = a.doc;
    const b = ops.addPrimitive(doc, 'box', { position: [10, 0, 0] }); doc = b.doc;
    const inner = ops.group(doc, [a.id, b.id]); doc = inner.doc;
    doc = ops.setHole(doc, [inner.id!], true);
    const outer = ops.group(doc, [base.id, inner.id!]);
    const v = meshVolume(objectGeometry(get(outer.doc, outer.id!)));
    expect(v).toBeCloseTo(60 * 60 * 10 - 40 * 20 * 10, 0);
  });

  it('F1-US-08.5 changing a child to hole recalculates the group', () => {
    let doc = emptyDocument();
    const a = ops.addPrimitive(doc, 'box'); doc = a.doc;
    const b = ops.addPrimitive(doc, 'box', { position: [10, 0, 0] }); doc = b.doc;
    const g = ops.group(doc, [a.id, b.id]);
    const grp = get(g.doc, g.id!);
    if (grp.kind !== 'group') throw new Error();
    const changed = { ...grp, children: grp.children.map((c, i) => (i === 1 ? { ...c, hole: true } : c)) };
    expect(meshVolume(objectGeometry(changed))).toBeCloseTo(4000, 0);
  });

  it('group requires at least 2 shapes; ungroup restores world transforms of rotated groups', () => {
    let doc = emptyDocument();
    const a = ops.addPrimitive(doc, 'box', { position: [10, 0, 0] }); doc = a.doc;
    expect(ops.group(doc, [a.id]).id).toBeNull();
    const b = ops.addPrimitive(doc, 'box', { position: [-10, 0, 0] }); doc = b.doc;
    const g = ops.group(doc, [a.id, b.id]); doc = g.doc;
    doc = ops.setTransform(doc, g.id!, { rotation: [0, 0, 90] });
    const u = ops.ungroup(doc, g.id!);
    const pa = get(u.doc, a.id).transform.position;
    expect(pa[0]).toBeCloseTo(0, 6);
    expect(pa[1]).toBeCloseTo(10, 6);
    expect(get(u.doc, a.id).transform.rotation[2]).toBeCloseTo(90, 6);
  });
});

describe('flags and settings', () => {
  it('F1-US-17.2 hidden objects are not exported; show all reveals them', () => {
    let { doc, id } = ops.addPrimitive(emptyDocument(), 'box');
    doc = ops.setFlag(doc, [id], 'hidden', true);
    expect(exportGeometry(doc.objects).getAttribute('position')).toBeUndefined();
    doc = ops.showAll(doc);
    expect(get(doc, id).hidden).toBe(false);
  });

  it('F1-US-17.1 locked objects are filtered from edits', () => {
    let { doc, id } = ops.addPrimitive(emptyDocument(), 'box');
    doc = ops.setFlag(doc, [id], 'locked', true);
    expect(ops.editableIds(doc, [id])).toEqual([]);
  });

  it('F1-US-12.4 plane size outside 10–1000 is rejected', () => {
    const doc = emptyDocument();
    expect(ops.setSettings(doc, { planeSize: 5 })).toBe(doc);
    expect(ops.setSettings(doc, { planeSize: 1001 })).toBe(doc);
    expect(ops.setSettings(doc, { planeSize: 300 }).settings.planeSize).toBe(300);
  });

  it('F1-US-09.2 invalid colour is rejected', () => {
    const { doc, id } = ops.addPrimitive(emptyDocument(), 'box');
    expect(ops.setColor(doc, [id], '#GG')).toBe(doc);
    expect(get(ops.setColor(doc, [id], '#ffaa00'), id).color).toBe('#ffaa00');
  });
});

describe('group anchoring', () => {
  it('group position is the base centre of its solid parts (holes below the plane do not shift it)', () => {
    let doc = emptyDocument();
    const box = ops.addPrimitive(doc, 'box'); doc = box.doc;
    const cyl = ops.addPrimitive(doc, 'cylinder', { position: [0, 0, -5], hole: true }); doc = cyl.doc;
    const g = ops.group(doc, [box.id, cyl.id]);
    expect(get(g.doc, g.id!).transform.position).toEqual([0, 0, 0]);
  });
});

import { addNote, setNoteText, removeNote, isValidNoteText } from '../../src/core/ops';
import { exportGeometry as exportGeo } from '../../src/core/geometry';
import { parseProject as parseP, serializeProject as serializeP } from '../../src/core/serialize';

describe('notes (F1-US-17.3–17.5)', () => {
  it('.3 max 140 characters or 5 lines; the 141st character or 6th line is rejected', () => {
    expect(isValidNoteText('a'.repeat(140))).toBe(true);
    expect(isValidNoteText('a'.repeat(141))).toBe(false);
    expect(isValidNoteText('1\n2\n3\n4\n5')).toBe(true);
    expect(isValidNoteText('1\n2\n3\n4\n5\n6')).toBe(false);
    let { doc, id } = addNote(emptyDocument(), [10, 0, 0]);
    doc = setNoteText(doc, id, 'Agujero de 3 mm');
    expect(doc.notes![0].text).toBe('Agujero de 3 mm');
    expect(setNoteText(doc, id, 'x'.repeat(141))).toBe(doc);
  });
  it('.5 notes are not exported and do not follow shapes; they persist in the project file', () => {
    let doc = ops.addPrimitive(emptyDocument(), 'box').doc;
    const before = exportGeo(doc.objects).getAttribute('position').count;
    const r = addNote(doc, [0, 0, 20], 'tapa');
    doc = ops.translate(r.doc, [doc.objects[0].id], [30, 0, 0]);
    expect(doc.notes![0].position).toEqual([0, 0, 20]);
    expect(exportGeo(doc.objects).getAttribute('position').count).toBe(before);
    const back = parseP(serializeP(doc, 'n')).doc;
    expect(back.notes).toEqual(doc.notes);
    expect(removeNote(back, r.id).notes).toEqual([]);
  });
});
