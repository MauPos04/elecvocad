import type { DocumentState } from './types';

export interface HistoryEntry { label: string; doc: DocumentState }

/** Memento-style undo/redo over immutable documents (structural sharing keeps it cheap). */
export class History {
  private past: HistoryEntry[] = [];
  private future: HistoryEntry[] = [];
  constructor(public present: DocumentState, private readonly limit = 200) {}

  /** Record a new state. No-op if the command did not change the document. */
  push(label: string, next: DocumentState): boolean {
    if (next === this.present) return false;
    this.past.push({ label, doc: this.present });
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
    this.present = next;
    return true;
  }

  undo(): string | null {
    const e = this.past.pop();
    if (!e) return null;
    this.future.push({ label: e.label, doc: this.present });
    this.present = e.doc;
    return e.label;
  }

  redo(): string | null {
    const e = this.future.pop();
    if (!e) return null;
    this.past.push({ label: e.label, doc: this.present });
    this.present = e.doc;
    return e.label;
  }

  reset(doc: DocumentState) {
    this.past = [];
    this.future = [];
    this.present = doc;
  }

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  get undoLabel() { return this.past.at(-1)?.label ?? null; }
  get redoLabel() { return this.future.at(-1)?.label ?? null; }
}
