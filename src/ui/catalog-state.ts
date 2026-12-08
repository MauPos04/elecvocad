/** Catalogue state (design v2, P1): tabs, favourites and usage counts, persisted locally. */
import type { PrimitiveParams, PrimitiveType } from '../core/types';
import { t } from './i18n';

export const CATALOG_KEY = 'elecvocad:catalog';

export type CatalogTab = 'basicas' | 'texto' | 'conectores' | 'circuitos' | 'piezas';
export const CATALOG_TABS: CatalogTab[] = ['basicas', 'texto', 'conectores', 'circuitos', 'piezas'];

export interface CatalogItem {
  /** Stable id; primitives use their type (keeps data-testid="shape-<type>"). */
  id: string;
  type: PrimitiveType;
  tab: CatalogTab;
  /** Optional preset parameters (e.g. text presets). */
  params?: PrimitiveParams;
  /** Optional display name override (otherwise the shape name). */
  name?: string;
}

/**
 * All sixteen shapes (1.4.0, ADR 0014). Box and cylinder stay first: they are what an enclosure for a circuit needs;
 * the cylinder doubles as a hole.
 */
export const BASIC_SHAPES: PrimitiveType[] = ['box', 'cylinder', 'sphere', 'cone', 'pyramid', 'wedge', 'roof', 'halfsphere', 'torus', 'tube', 'paraboloid', 'polygon', 'star', 'heart', 'gear', 'text', 'capsule', 'nut', 'arrow', 'cross'];
const BASIC = BASIC_SHAPES;

export const CATALOG_ITEMS: CatalogItem[] = [
  ...BASIC.map((type) => ({ id: type, type, tab: 'basicas' as const })),
  // The greeting preset follows the UI language ("Hola" / "Hello"); its id stays stable for favourites and usage counts.
  { id: 'text-hola', type: 'text', tab: 'texto', get params() { return { text: t('helloText') }; }, get name() { return t('helloText'); } },
  { id: 'text-abc', type: 'text', tab: 'texto', params: { text: 'ABC' }, name: 'ABC' },
  { id: 'text-123', type: 'text', tab: 'texto', params: { text: '123' }, name: '123' },
];

export interface CatalogPrefs {
  tab: CatalogTab;
  fav: string[];
  used: Record<string, number>;
  sort: 'default' | 'used';
}

export const defaultPrefs = (): CatalogPrefs => ({ tab: 'basicas', fav: [], used: {}, sort: 'default' });

type StorageLike = Pick<Storage, 'getItem' | 'setItem'> | null;

export function loadCatalogPrefs(storage: StorageLike): CatalogPrefs {
  const d = defaultPrefs();
  try {
    const raw = storage?.getItem(CATALOG_KEY);
    if (!raw) return d;
    const v = JSON.parse(raw) as Partial<CatalogPrefs>;
    return {
      tab: CATALOG_TABS.includes(v.tab as CatalogTab) ? (v.tab as CatalogTab) : d.tab,
      fav: Array.isArray(v.fav) ? v.fav.filter((x): x is string => typeof x === 'string') : [],
      used: v.used && typeof v.used === 'object' ? Object.fromEntries(Object.entries(v.used).filter(([, n]) => typeof n === 'number' && n > 0)) : {},
      sort: v.sort === 'used' ? 'used' : 'default',
    };
  } catch { return d; }
}

export function saveCatalogPrefs(storage: StorageLike, p: CatalogPrefs): void {
  try { storage?.setItem(CATALOG_KEY, JSON.stringify(p)); } catch { /* quota / private mode */ }
}

export function toggleFavorite(p: CatalogPrefs, id: string): CatalogPrefs {
  return { ...p, fav: p.fav.includes(id) ? p.fav.filter((f) => f !== id) : [...p.fav, id] };
}

export function recordUse(p: CatalogPrefs, id: string): CatalogPrefs {
  return { ...p, used: { ...p.used, [id]: (p.used[id] ?? 0) + 1 } };
}

/** Accent/case-insensitive match on the display name or id. */
export function normalizeText(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function filterItems(items: CatalogItem[], query: string, nameOf: (i: CatalogItem) => string): CatalogItem[] {
  const q = normalizeText(query);
  if (!q) return items;
  return items.filter((i) => normalizeText(nameOf(i)).includes(q) || i.id.includes(q));
}

/** Stable sort: by usage (desc) when sort = 'used'; catalogue order otherwise. */
export function sortItems(items: CatalogItem[], p: CatalogPrefs): CatalogItem[] {
  if (p.sort !== 'used') return items;
  return items.map((it, i) => ({ it, i })).sort((a, b) => (p.used[b.it.id] ?? 0) - (p.used[a.it.id] ?? 0) || a.i - b.i).map((x) => x.it);
}
