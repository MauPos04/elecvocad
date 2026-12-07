import { History } from './history';
import type { DocumentState } from './types';
import { emptyDocument } from './types';

export type Listener = (s: EditorStore) => void;

/** Editor state: document (with undo/redo) plus selection (not part of history). */
export class EditorStore {
  readonly history: History;
  selection: string[] = [];
  private listeners = new Set<Listener>();

  constructor(doc: DocumentState = emptyDocument()) {
    this.history = new History(doc);
  }

  get doc(): DocumentState { return this.history.present; }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private emit() { for (const l of this.listeners) l(this); }

  /** Run a named command. Returns true if the document changed. */
  run(label: string, fn: (doc: DocumentState) => DocumentState, selection?: string[]): boolean {
    const changed = this.history.push(label, fn(this.doc));
    if (selection) this.selection = selection;
    this.sanitizeSelection();
    if (changed || selection) this.emit();
    return changed;
  }

  select(ids: string[]) {
    this.selection = [...new Set(ids)];
    this.sanitizeSelection();
    this.emit();
  }

  toggleSelect(id: string) {
    this.select(this.selection.includes(id) ? this.selection.filter((s) => s !== id) : [...this.selection, id]);
  }

  undo(): string | null {
    const l = this.history.undo();
    if (l) { this.sanitizeSelection(); this.emit(); }
    return l;
  }

  redo(): string | null {
    const l = this.history.redo();
    if (l) { this.sanitizeSelection(); this.emit(); }
    return l;
  }

  load(doc: DocumentState) {
    this.history.reset(doc);
    this.selection = [];
    this.emit();
  }

  private sanitizeSelection() {
    const ids = new Set(this.doc.objects.map((o) => o.id));
    this.selection = this.selection.filter((s) => ids.has(s));
  }
}
