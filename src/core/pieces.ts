/**
 * «Mis piezas» (design v2, P1): a selection or group saved as a reusable piece.
 * Pieces live only in this browser (IndexedDB), never on a server.
 */
import { tr } from './lang';
import { worldBounds } from './geometry';
import { uniqueName } from './library';
import { paste } from './ops';
import type { DocumentState, SceneObject, Vec3 } from './types';

export interface PieceRecord {
  id: string;
  name: string;
  created: number;
  updated: number;
  /** Objects normalised so the piece sits centred on the origin, resting on z = 0. */
  objects: SceneObject[];
  /** Bounding box size in mm. */
  size: Vec3;
  /** PNG data URL (optional; rendered on save when WebGL is available). */
  thumb?: string;
}

export interface PieceStore {
  list(): Promise<PieceRecord[]>;
  get(id: string): Promise<PieceRecord | undefined>;
  put(rec: PieceRecord): Promise<void>;
  delete(id: string): Promise<void>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export class MemoryPieceStore implements PieceStore {
  private m = new Map<string, PieceRecord>();
  async list() { return [...this.m.values()].map(clone); }
  async get(id: string) { const r = this.m.get(id); return r && clone(r); }
  async put(rec: PieceRecord) { this.m.set(rec.id, clone(rec)); }
  async delete(id: string) { this.m.delete(id); }
}

export class IdbPieceStore implements PieceStore {
  private db: Promise<IDBDatabase>;
  constructor(dbName: string) {
    this.db = new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('pieces', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  private async tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.db;
    return new Promise((resolve, reject) => {
      const t = db.transaction('pieces', mode);
      const r = fn(t.objectStore('pieces'));
      t.oncomplete = () => resolve(r.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  list() { return this.tx('readonly', (s) => s.getAll() as IDBRequest<PieceRecord[]>); }
  get(id: string) { return this.tx('readonly', (s) => s.get(id) as IDBRequest<PieceRecord | undefined>); }
  async put(rec: PieceRecord) { await this.tx('readwrite', (s) => s.put(rec)); }
  async delete(id: string) { await this.tx('readwrite', (s) => s.delete(id)); }
}

export function newPieceId(): string {
  return `pz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/**
 * Deep-copies the objects and shifts them so their joint bounding box is centred
 * on x/y = 0 with its base on z = 0. Hidden flags are cleared; locks are kept.
 */
export function normalizePiece(objects: SceneObject[]): { objects: SceneObject[]; size: Vec3 } {
  if (objects.length === 0) throw new Error(tr('Pieza vacía', 'Empty piece'));
  const copies = clone(objects).map((o) => ({ ...o, hidden: undefined }) as SceneObject);
  let min: Vec3 = [Infinity, Infinity, Infinity];
  let max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const o of copies) {
    const b = worldBounds(o);
    if (b.isEmpty()) continue;
    min = [Math.min(min[0], b.min.x), Math.min(min[1], b.min.y), Math.min(min[2], b.min.z)];
    max = [Math.max(max[0], b.max.x), Math.max(max[1], b.max.y), Math.max(max[2], b.max.z)];
  }
  if (!Number.isFinite(min[0])) { min = [0, 0, 0]; max = [0, 0, 0]; }
  const shift: Vec3 = [-(min[0] + max[0]) / 2, -(min[1] + max[1]) / 2, -min[2]];
  for (const o of copies) {
    const p = o.transform.position;
    o.transform = { ...o.transform, position: [round(p[0] + shift[0]), round(p[1] + shift[1]), round(p[2] + shift[2])] };
  }
  return { objects: copies, size: [round(max[0] - min[0]), round(max[1] - min[1]), round(max[2] - min[2])] };
}

/** Inserts a piece into a document with fresh ids, its base centre at `at`. */
export function instantiatePiece(doc: DocumentState, piece: Pick<PieceRecord, 'objects'>, at: Vec3 = [0, 0, 0]): { doc: DocumentState; ids: string[] } {
  const moved = clone(piece.objects).map((o) => {
    const p = o.transform.position;
    return { ...o, transform: { ...o.transform, position: [round(p[0] + at[0]), round(p[1] + at[1]), round(p[2] + at[2])] as Vec3 } };
  });
  return paste(doc, moved);
}

export class PieceLibrary {
  constructor(private store: PieceStore, private fallbackName = 'Pieza') {}

  async list(): Promise<PieceRecord[]> {
    return (await this.store.list()).sort((a, b) => b.updated - a.updated);
  }
  get(id: string) { return this.store.get(id); }
  private async names(exceptId?: string) { return (await this.store.list()).filter((r) => r.id !== exceptId).map((r) => r.name); }

  /** Saves the given objects as a new piece. */
  async save(objects: SceneObject[], name: string, thumb?: string): Promise<PieceRecord> {
    const { objects: norm, size } = normalizePiece(objects);
    const now = Date.now();
    const rec: PieceRecord = { id: newPieceId(), name: uniqueName(name, await this.names(), this.fallbackName), created: now, updated: now, objects: norm, size, thumb };
    await this.store.put(rec);
    return rec;
  }
  async rename(id: string, name: string): Promise<string> {
    const rec = await this.store.get(id);
    if (!rec) throw new Error(tr('Pieza no encontrada', 'Piece not found'));
    const finalName = uniqueName(name, await this.names(id), this.fallbackName);
    await this.store.put({ ...rec, name: finalName, updated: Date.now() });
    return finalName;
  }
  async setThumb(id: string, thumb: string): Promise<void> {
    const rec = await this.store.get(id);
    if (rec) await this.store.put({ ...rec, thumb });
  }
  remove(id: string) { return this.store.delete(id); }
}
