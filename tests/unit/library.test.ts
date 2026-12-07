import { describe, expect, it } from 'vitest';
import { MemoryProjectStore, ProjectLibrary, uniqueName } from '../../src/core/library';

describe('project library (F1-US-24.3)', () => {
  it('uniqueName resolves empty and repeated names with (2), (3)', () => {
    expect(uniqueName('Pieza', [], 'Sin título')).toBe('Pieza');
    expect(uniqueName('Pieza', ['pieza'], 'Sin título')).toBe('Pieza (2)');
    expect(uniqueName('Pieza', ['Pieza', 'Pieza (2)'], 'Sin título')).toBe('Pieza (3)');
    expect(uniqueName('  ', ['Sin título'], 'Sin título')).toBe('Sin título (2)');
  });

  it('create, rename, duplicate, delete', async () => {
    const lib = new ProjectLibrary(new MemoryProjectStore(), 'Sin título');
    expect(await lib.save('a', 'Llavero', '{}')).toBe('Llavero');
    expect(await lib.save('b', 'Llavero', '{"x":1}')).toBe('Llavero (2)');
    expect(await lib.save('a', 'Llavero', '{"y":2}')).toBe('Llavero'); // saving itself keeps its own name
    expect(await lib.rename('b', 'Caja')).toBe('Caja');
    expect(await lib.rename('b', 'Llavero')).toBe('Llavero (2)');
    const dup = await lib.duplicate('a');
    expect(dup.name).toBe('Llavero (3)');
    expect((await lib.get(dup.id))!.data).toBe('{"y":2}');
    await lib.remove('a');
    expect((await lib.list()).map((p) => p.name).sort()).toEqual(['Llavero (2)', 'Llavero (3)']);
  });
});
