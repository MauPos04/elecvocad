/** Local project library: every project lives in the browser (IndexedDB), never on a server. */
import { tr } from './lang';

export interface ProjectRecord { id: string; name: string; updated: number; data: string }
export type ProjectMeta = Omit<ProjectRecord, 'data'>;

export interface ProjectStore {
  list(): Promise<ProjectRecord[]>;
  get(id: string): Promise<ProjectRecord | undefined>;
  put(rec: ProjectRecord): Promise<void>;
  delete(id: string): Promise<void>;
}

export class MemoryProjectStore implements ProjectStore {
  private m = new Map<string, ProjectRecord>();
  async list() { return [...this.m.values()].map((r) => ({ ...r })); }
  async get(id: string) { const r = this.m.get(id); return r && { ...r }; }
  async put(rec: ProjectRecord) { this.m.set(rec.id, { ...rec }); }
  async delete(id: string) { this.m.delete(id); }
}

export class IdbProjectStore implements ProjectStore {
  private db: Promise<IDBDatabase>;
  constructor(dbName: string) {
    this.db = new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('projects', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  private async tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.db;
    return new Promise((resolve, reject) => {
      const t = db.transaction('projects', mode);
      const r = fn(t.objectStore('projects'));
      t.oncomplete = () => resolve(r.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  list() { return this.tx('readonly', (s) => s.getAll() as IDBRequest<ProjectRecord[]>); }
  get(id: string) { return this.tx('readonly', (s) => s.get(id) as IDBRequest<ProjectRecord | undefined>); }
  async put(rec: ProjectRecord) { await this.tx('readwrite', (s) => s.put(rec)); }
  async delete(id: string) { await this.tx('readwrite', (s) => s.delete(id)); }
}

/** Empty or repeated names get a " (2)", " (3)"… suffix. */
export function uniqueName(name: string, taken: string[], fallback: string): string {
  const base = name.trim() || fallback;
  const set = new Set(taken.map((n) => n.toLowerCase()));
  if (!set.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) {
    const c = `${base} (${i})`;
    if (!set.has(c.toLowerCase())) return c;
  }
}

export function newProjectId(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export class ProjectLibrary {
  constructor(private store: ProjectStore, private fallbackName: string) {}

  async list(): Promise<ProjectMeta[]> {
    return (await this.store.list()).map(({ id, name, updated }) => ({ id, name, updated })).sort((a, b) => b.updated - a.updated);
  }
  get(id: string) { return this.store.get(id); }
  async names(exceptId?: string) { return (await this.store.list()).filter((r) => r.id !== exceptId).map((r) => r.name); }

  /** Save (create or overwrite) a project; returns the name actually stored. */
  async save(id: string, name: string, data: string): Promise<string> {
    const finalName = uniqueName(name, await this.names(id), this.fallbackName);
    await this.store.put({ id, name: finalName, updated: Date.now(), data });
    return finalName;
  }
  async rename(id: string, name: string): Promise<string> {
    const rec = await this.store.get(id);
    if (!rec) throw new Error(tr('Proyecto no encontrado', 'Project not found'));
    const finalName = uniqueName(name, await this.names(id), this.fallbackName);
    await this.store.put({ ...rec, name: finalName, updated: Date.now() });
    return finalName;
  }
  async duplicate(id: string): Promise<ProjectMeta> {
    const rec = await this.store.get(id);
    if (!rec) throw new Error(tr('Proyecto no encontrado', 'Project not found'));
    const copy = { id: newProjectId(), name: uniqueName(rec.name, await this.names(), this.fallbackName), updated: Date.now(), data: rec.data };
    await this.store.put(copy);
    return { id: copy.id, name: copy.name, updated: copy.updated };
  }
  remove(id: string) { return this.store.delete(id); }
}
