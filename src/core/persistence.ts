import { APP_ID } from '../config';
import { parseProject, serializeProject } from './serialize';
import type { DocumentState } from './types';

export const AUTOSAVE_KEY = `${APP_ID}:autosave`;

export interface KeyValueStorage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export function saveToStorage(storage: KeyValueStorage, doc: DocumentState, name: string): { ok: true } | { ok: false; error: string } {
  try {
    storage.setItem(AUTOSAVE_KEY, serializeProject(doc, name));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export function loadFromStorage(storage: KeyValueStorage): { doc: DocumentState; name: string } | null {
  try {
    const raw = storage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    return parseProject(raw);
  } catch {
    return null;
  }
}
