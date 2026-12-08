/**
 * Local version history (1.9.0): snapshots of a project kept in this browser (IndexedDB), never on a server.
 * A snapshot is the same JSON as a saved project file, so restoring one goes through the ordinary file checks.
 */
export interface VersionRecord {
  id: string;
  projectId: string;
  /** Project name when the snapshot was taken. */
  name: string;
  /** Optional label typed by the user; empty for automatic snapshots. */
  label: string;
  auto: boolean;
  at: number;
  /** Number of top-level shapes (shown in the list). */
  shapes: number;
  data: string;
}
export type VersionMeta = Omit<VersionRecord, 'data'>;

export interface VersionBackend {
  all(): Promise<VersionRecord[]>;
  put(rec: VersionRecord): Promise<void>;
  delete(id: string): Promise<void>;
}

export class MemoryVersionBackend implements VersionBackend {
  private m = new Map<string, VersionRecord>();
  async all() { return [...this.m.values()].map((r) => ({ ...r })); }
  async put(rec: VersionRecord) { this.m.set(rec.id, { ...rec }); }
  async delete(id: string) { this.m.delete(id); }
}

export class IdbVersionBackend implements VersionBackend {
  private db: Promise<IDBDatabase>;
  constructor(dbName: string) {
    this.db = new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('versions', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  private async tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.db;
    return new Promise((resolve, reject) => {
      const t = db.transaction('versions', mode);
      const r = fn(t.objectStore('versions'));
      t.oncomplete = () => resolve(r.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  all() { return this.tx('readonly', (s) => s.getAll() as IDBRequest<VersionRecord[]>); }
  async put(rec: VersionRecord) { await this.tx('readwrite', (s) => s.put(rec)); }
  async delete(id: string) { await this.tx('readwrite', (s) => s.delete(id)); }
}

/** Snapshots kept per project; the oldest automatic ones go first, labelled ones are kept while possible. */
export const MAX_VERSIONS = 30;
/** Automatic snapshots are taken at most this often while editing. */
export const AUTO_INTERVAL_MS = 5 * 60 * 1000;
/** A snapshot larger than this is refused (big imported meshes); the user is told why. */
export const MAX_VERSION_BYTES = 8 * 1024 * 1024;

let seq = 0;
const newVersionId = () => `v-${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export type SnapshotResult = { ok: true; version: VersionMeta } | { ok: false; reason: 'same' | 'too-big' | 'too-soon' };

export class VersionHistory {
  constructor(private backend: VersionBackend, private now: () => number = () => Date.now()) {}

  async list(projectId: string): Promise<VersionMeta[]> {
    return (await this.backend.all()).filter((r) => r.projectId === projectId).sort((a, b) => b.at - a.at || (b.id > a.id ? 1 : -1))
      .map(({ data: _d, ...meta }) => meta);
  }

  async get(id: string): Promise<VersionRecord | undefined> {
    return (await this.backend.all()).find((r) => r.id === id);
  }

  /**
   * Take a snapshot. Identical content to the newest snapshot is not stored twice; automatic snapshots also
   * wait `AUTO_INTERVAL_MS` after the previous one.
   */
  async snapshot(projectId: string, name: string, data: string, shapes: number, opts: { label?: string; auto?: boolean } = {}): Promise<SnapshotResult> {
    if (data.length > MAX_VERSION_BYTES) return { ok: false, reason: 'too-big' };
    const mine = (await this.backend.all()).filter((r) => r.projectId === projectId).sort((a, b) => b.at - a.at);
    const last = mine[0];
    const label = (opts.label ?? '').trim().slice(0, 60);
    if (last && sameContent(last.data, data) && !label) return { ok: false, reason: 'same' };
    if (opts.auto && last && this.now() - last.at < AUTO_INTERVAL_MS) return { ok: false, reason: 'too-soon' };
    const rec: VersionRecord = { id: newVersionId(), projectId, name, label, auto: !!opts.auto, at: this.now(), shapes, data };
    await this.backend.put(rec);
    // Prune: keep MAX_VERSIONS, dropping automatic snapshots before labelled ones, oldest first.
    const all = [rec, ...mine];
    if (all.length > MAX_VERSIONS) {
      const extra = all.length - MAX_VERSIONS;
      const victims = [...all].reverse().sort((a, b) => Number(!!b.auto) - Number(!!a.auto) || a.at - b.at).slice(0, extra);
      for (const v of victims) await this.backend.delete(v.id);
    }
    const { data: _d, ...meta } = rec;
    return { ok: true, version: meta };
  }

  remove(id: string) { return this.backend.delete(id); }

  /** Drop every snapshot of a project (when the project itself is deleted). */
  async clear(projectId: string) {
    for (const r of await this.backend.all()) if (r.projectId === projectId) await this.backend.delete(r.id);
  }
}

/** Project files carry a save time; two snapshots with the same content but different times are the same. */
export function sameContent(a: string, b: string): boolean {
  const strip = (s: string) => s.replace(/"savedAt":"[^"]*",?/, '');
  return strip(a) === strip(b);
}
