import { describe, expect, it } from 'vitest';
import * as ops from '../../src/core/ops';
import { EditorStore } from '../../src/core/store';

describe('undo / redo (F1-US-23)', () => {
  it('.1 create, move, group → 3 undos return to empty; redo replays in order', () => {
    const s = new EditorStore();
    let a = '', b = '';
    s.run('add', (d) => { const r = ops.addPrimitive(d, 'box'); a = r.id; return r.doc; });
    s.run('add2', (d) => { const r = ops.addPrimitive(d, 'box', { position: [5, 0, 0] }); b = r.id; return r.doc; });
    s.run('move', (d) => ops.translate(d, [a], [10, 0, 0]));
    s.run('group', (d) => ops.group(d, [a, b]).doc);
    expect(s.doc.objects).toHaveLength(1);
    s.undo(); s.undo(); s.undo();
    expect(s.doc.objects).toHaveLength(1);
    expect(s.doc.objects[0].id).toBe(a);
    s.undo();
    expect(s.doc.objects).toHaveLength(0);
    expect(s.history.canUndo).toBe(false);
    s.redo(); s.redo(); s.redo(); s.redo();
    expect(s.doc.objects).toHaveLength(1);
    expect(s.doc.objects[0].kind).toBe('group');
    expect(s.history.canRedo).toBe(false);
  });

  it('.3 keeps at least 100 steps', () => {
    const s = new EditorStore();
    for (let i = 0; i < 150; i++) s.run('add', (d) => ops.addPrimitive(d, 'box').doc);
    let n = 0;
    while (s.undo()) n++;
    expect(n).toBeGreaterThanOrEqual(100);
  });

  it('.4 a new action after undo discards redo', () => {
    const s = new EditorStore();
    s.run('a', (d) => ops.addPrimitive(d, 'box').doc);
    s.undo();
    expect(s.history.canRedo).toBe(true);
    s.run('b', (d) => ops.addPrimitive(d, 'sphere').doc);
    expect(s.history.canRedo).toBe(false);
  });

  it('no-op commands do not create history entries; selection is sanitised after undo', () => {
    const s = new EditorStore();
    let id = '';
    s.run('a', (d) => { const r = ops.addPrimitive(d, 'box'); id = r.id; return r.doc; });
    s.select([id]);
    expect(s.run('noop', (d) => d)).toBe(false);
    s.undo();
    expect(s.selection).toEqual([]);
  });
});
