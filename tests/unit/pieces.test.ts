import { describe, expect, it } from 'vitest';
import { addPrimitive, findObject, group, setTransform } from '../../src/core/ops';
import { MemoryPieceStore, PieceLibrary, instantiatePiece, normalizePiece } from '../../src/core/pieces';
import { emptyDocument, type DocumentState } from '../../src/core/types';

function twoBoxes(): { doc: DocumentState; ids: string[] } {
  let doc = emptyDocument();
  const a = addPrimitive(doc, 'box', { position: [50, 30, 0] }); doc = a.doc;
  const b = addPrimitive(doc, 'cylinder', { position: [70, 30, 0] }); doc = b.doc;
  doc = setTransform(doc, b.id, { position: [70, 30, 20] });
  return { doc, ids: [a.id, b.id] };
}

describe('Mis piezas', () => {
  it('normalises a selection: centred on x/y, base on z = 0, size measured', () => {
    const { doc, ids } = twoBoxes();
    const objs = ids.map((id) => findObject(doc.objects, id)!);
    const { objects, size } = normalizePiece(objs);
    expect(size).toEqual([40, 20, 40]);
    expect(objects[0].transform.position).toEqual([-10, 0, 0]);
    expect(objects[1].transform.position).toEqual([10, 0, 20]);
    // originals untouched
    expect(objs[0].transform.position).toEqual([50, 30, 0]);
  });

  it('saves, lists, renames and deletes pieces with unique names', async () => {
    const lib = new PieceLibrary(new MemoryPieceStore(), 'Pieza');
    const { doc, ids } = twoBoxes();
    const objs = ids.map((id) => findObject(doc.objects, id)!);
    const p1 = await lib.save(objs, 'Casita', 'data:image/png;base64,AAA');
    const p2 = await lib.save(objs, 'Casita');
    expect(p2.name).toBe('Casita (2)');
    const blank = await lib.save(objs, '   ');
    expect(blank.name).toBe('Pieza');
    expect((await lib.list()).map((p) => p.name)).toHaveLength(3);
    expect(await lib.rename(p2.id, 'Casita')).toBe('Casita (2)');
    expect(await lib.rename(p2.id, 'Torre')).toBe('Torre');
    expect((await lib.get(p1.id))?.thumb).toBe('data:image/png;base64,AAA');
    await lib.remove(p1.id);
    expect((await lib.list()).map((p) => p.name).sort()).toEqual(['Pieza', 'Torre']);
  });

  it('stores a deep copy (later edits to the scene do not change the piece)', async () => {
    const lib = new PieceLibrary(new MemoryPieceStore());
    const { doc, ids } = twoBoxes();
    const objs = ids.map((id) => findObject(doc.objects, id)!);
    const p = await lib.save(objs, 'A');
    objs[0].transform.position[0] = 999;
    expect((await lib.get(p.id))!.objects[0].transform.position[0]).toBe(-10);
  });

  it('reinserts a piece with fresh ids at a given spot, groups included', async () => {
    const lib = new PieceLibrary(new MemoryPieceStore());
    const base = twoBoxes();
    const g = group(base.doc, base.ids, 'union');
    const grp = findObject(g.doc.objects, g.id!)!;
    const p = await lib.save([grp], 'Grupo');
    const r1 = instantiatePiece(g.doc, p, [5, 5, 0]);
    const r2 = instantiatePiece(r1.doc, p);
    expect(r1.ids).toHaveLength(1);
    expect(r1.ids[0]).not.toBe(grp.id);
    expect(r2.ids[0]).not.toBe(r1.ids[0]);
    const inserted = findObject(r1.doc.objects, r1.ids[0])!;
    expect(inserted.kind).toBe('group');
    if (inserted.kind === 'group' && grp.kind === 'group') {
      expect(inserted.children.map((c) => c.id)).not.toEqual(grp.children.map((c) => c.id));
    }
    expect(r2.doc.objects).toHaveLength(3);
  });

  it('rejects an empty selection', () => {
    expect(() => normalizePiece([])).toThrow();
  });
});
