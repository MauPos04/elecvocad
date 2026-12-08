import { describe, expect, it } from 'vitest';
import {
  CATALOG_ITEMS, CATALOG_KEY, defaultPrefs, filterItems, loadCatalogPrefs, recordUse, saveCatalogPrefs, sortItems, toggleFavorite,
} from '../../src/ui/catalog-state';

const mem = () => { const m: Record<string, string> = {}; return { m, s: { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v; } } }; };

describe('catalogue state', () => {
  it('keeps every catalogue primitive in exactly one tab item with its type as id', () => {
    const basics = CATALOG_ITEMS.filter((i) => i.tab === 'basicas');
    expect(basics).toHaveLength(20);
    expect(CATALOG_ITEMS.filter((i) => i.tab === 'texto').every((i) => i.type === 'text')).toBe(true);
    expect(new Set(CATALOG_ITEMS.map((i) => i.id)).size).toBe(CATALOG_ITEMS.length);
  });
  it('persists favourites, usage and sort, and ignores junk', () => {
    const { m, s } = mem();
    let p = defaultPrefs();
    p = toggleFavorite(p, 'box'); p = toggleFavorite(p, 'text'); p = toggleFavorite(p, 'box');
    p = recordUse(recordUse(p, 'text'), 'text');
    p = { ...p, sort: 'used', tab: 'texto' };
    saveCatalogPrefs(s, p);
    expect(JSON.parse(m[CATALOG_KEY]).fav).toEqual(['text']);
    expect(loadCatalogPrefs(s)).toEqual(p);
    m[CATALOG_KEY] = '{"tab":"nope","fav":[1,"x"],"used":{"a":-1,"b":2},"sort":"zzz"}';
    expect(loadCatalogPrefs(s)).toEqual({ tab: 'basicas', fav: ['x'], used: { b: 2 }, sort: 'default' });
    m[CATALOG_KEY] = 'not json';
    expect(loadCatalogPrefs(s)).toEqual(defaultPrefs());
  });
  it('filters accent-insensitively and sorts by usage stably', () => {
    const names: Record<string, string> = { box: 'Caja', cone: 'Cono', torus: 'Toroide', pyramid: 'Pirámide' };
    const items = CATALOG_ITEMS.filter((i) => names[i.id]);
    expect(filterItems(items, 'piramide', (i) => names[i.id]).map((i) => i.id)).toEqual(['pyramid']);
    expect(filterItems(items, '', (i) => names[i.id])).toHaveLength(4);
    const p = { ...recordUse(recordUse(defaultPrefs(), 'torus'), 'torus'), sort: 'used' as const };
    expect(sortItems(items, p).map((i) => i.id)[0]).toBe('torus');
    expect(sortItems(items, defaultPrefs()).map((i) => i.id)).toEqual(items.map((i) => i.id));
  });
  it('1.4.0: the catalogue offers all sixteen shapes again (ADR 0014); 1.9.0 adds capsule, nut, arrow and cross', () => {
    const types = new Set(CATALOG_ITEMS.map((i) => i.type));
    expect(types.size).toBe(20);
    for (const s of ['cone', 'torus', 'pyramid', 'sphere', 'wedge', 'star', 'gear', 'heart', 'paraboloid']) expect(CATALOG_ITEMS.some((i) => i.id === s), s).toBe(true);
  });
});
