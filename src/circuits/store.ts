/** Circuit document store: immutable snapshots with undo/redo (≥ 200 steps), selection and change events. */
import type { CircuitDoc } from './model';
import { emptyCircuit } from './model';

export type Sel = { parts: string[]; wires: string[] };

export class CircuitStore {
  private past: { label: string; doc: CircuitDoc; t: number }[] = [];
  private future: { label: string; doc: CircuitDoc }[] = [];
  private listeners = new Set<(why: 'doc' | 'sel') => void>();
  doc: CircuitDoc;
  sel: Sel = { parts: [], wires: [] };
  constructor(doc: CircuitDoc = emptyCircuit(), private limit = 200) { this.doc = doc; }

  subscribe(l: (why: 'doc' | 'sel') => void) { this.listeners.add(l); return () => this.listeners.delete(l); }
  private emit(why: 'doc' | 'sel') { for (const l of this.listeners) l(why); }

  /** Apply a change. `merge` folds it into the previous step when it has the same label (typing). */
  run(label: string, fn: (d: CircuitDoc) => CircuitDoc, opts: { sel?: Sel; merge?: boolean } = {}): boolean {
    const next = fn(this.doc);
    if (next === this.doc) { if (opts.sel) this.select(opts.sel); return false; }
    const last = this.past.at(-1);
    if (!(opts.merge && last && last.label === label && Date.now() - last.t < 3000)) {
      this.past.push({ label, doc: this.doc, t: Date.now() });
      if (this.past.length > this.limit) this.past.shift();
    } else last.t = Date.now();
    this.future = [];
    this.doc = next;
    if (opts.sel) this.sel = opts.sel;
    this.sanitize();
    this.emit('doc');
    return true;
  }
  select(sel: Sel) { this.sel = { parts: [...new Set(sel.parts)], wires: [...new Set(sel.wires)] }; this.sanitize(); this.emit('sel'); }
  undo(): string | null {
    const e = this.past.pop();
    if (!e) return null;
    this.future.push({ label: e.label, doc: this.doc });
    this.doc = e.doc; this.sanitize(); this.emit('doc');
    return e.label;
  }
  redo(): string | null {
    const e = this.future.pop();
    if (!e) return null;
    this.past.push({ label: e.label, doc: this.doc, t: 0 });
    this.doc = e.doc; this.sanitize(); this.emit('doc');
    return e.label;
  }
  /** Replace the document without history (opening a project). */
  load(doc: CircuitDoc) { this.past = []; this.future = []; this.doc = doc; this.sel = { parts: [], wires: [] }; this.emit('doc'); }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  private sanitize() {
    const p = new Set(this.doc.parts.map((x) => x.id)), w = new Set(this.doc.wires.map((x) => x.id));
    this.sel = { parts: this.sel.parts.filter((x) => p.has(x)), wires: this.sel.wires.filter((x) => w.has(x)) };
  }
}
