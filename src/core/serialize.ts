import { APP_ID, APP_NAME } from '../config';
import type { DocumentState, Note, SceneObject } from './types';
import { DEFAULT_SETTINGS } from './types';

export const PROJECT_FORMAT = `${APP_ID}-project`;
export const PROJECT_VERSION = 1;
export const PROJECT_EXTENSION = `.${APP_ID}.json`;

/**
 * Optional project sections owned by other workspaces (e.g. the circuit editor).
 * Each extension stores its data under its own key; files without it load the extension's empty state.
 */
export interface ProjectExtension {
  key: string;
  save(): unknown;
  /** Validate and apply; throw to reject the file. `undefined` means "absent". */
  load(data: unknown): void;
}
const extensions = new Map<string, ProjectExtension>();
const extListeners = new Set<() => void>();
export function registerProjectExtension(ext: ProjectExtension): void { extensions.set(ext.key, ext); }
export function onProjectExtensionChange(fn: () => void): void { extListeners.add(fn); }
export function notifyProjectExtensionChange(): void { for (const fn of extListeners) fn(); }
/** Reset every extension to its empty state (new project). */
export function resetProjectExtensions(): void { for (const ext of extensions.values()) ext.load(undefined); }

export interface ProjectFile {
  format: string;
  version: number;
  name: string;
  savedAt: string;
  settings: DocumentState['settings'];
  objects: SceneObject[];
  notes?: Note[];
  [extension: string]: unknown;
}

export function serializeProject(doc: DocumentState, name = 'Proyecto sin título'): string {
  const file: ProjectFile = {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    name,
    savedAt: new Date().toISOString(),
    settings: doc.settings,
    objects: doc.objects,
    ...(doc.notes && doc.notes.length ? { notes: doc.notes } : {}),
  };
  for (const ext of extensions.values()) { const v = ext.save(); if (v !== undefined) file[ext.key] = v; }
  return JSON.stringify(file);
}

export class ProjectFormatError extends Error {}

const PRIMS = new Set(['box', 'cylinder', 'sphere', 'cone', 'torus', 'wedge', 'pyramid', 'tube', 'roof', 'halfsphere', 'paraboloid', 'polygon', 'star', 'heart', 'gear', 'text']);

function isVec3(v: unknown): v is [number, number, number] {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function validateObject(o: unknown, path: string): SceneObject {
  if (!o || typeof o !== 'object') throw new ProjectFormatError(`${path}: objeto inválido`);
  const x = o as Record<string, unknown>;
  if (typeof x.id !== 'string' || !x.id) throw new ProjectFormatError(`${path}: falta id`);
  if (typeof x.name !== 'string') throw new ProjectFormatError(`${path}: falta nombre`);
  if (typeof x.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(x.color)) throw new ProjectFormatError(`${path}: color inválido`);
  if (typeof x.hole !== 'boolean') throw new ProjectFormatError(`${path}: campo hole inválido`);
  const t = x.transform as Record<string, unknown> | undefined;
  if (!t || !isVec3(t.position) || !isVec3(t.rotation) || !isVec3(t.scale)) throw new ProjectFormatError(`${path}: transformación inválida`);
  switch (x.kind) {
    case 'primitive':
      if (typeof x.primitive !== 'string' || !PRIMS.has(x.primitive)) throw new ProjectFormatError(`${path}: forma desconocida`);
      if (!x.params || typeof x.params !== 'object') throw new ProjectFormatError(`${path}: parámetros inválidos`);
      break;
    case 'mesh':
      if (typeof x.positions !== 'string') throw new ProjectFormatError(`${path}: malla inválida`);
      break;
    case 'group':
      if (!Array.isArray(x.children) || x.children.length === 0) throw new ProjectFormatError(`${path}: grupo sin hijos`);
      if (x.mode !== undefined && !['union', 'bundle', 'intersect'].includes(x.mode as string)) throw new ProjectFormatError(`${path}: tipo de grupo inválido`);
      x.children.forEach((c, i) => validateObject(c, `${path}.children[${i}]`));
      break;
    default:
      throw new ProjectFormatError(`${path}: tipo desconocido`);
  }
  return o as SceneObject;
}

export function parseProject(text: string): { doc: DocumentState; name: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ProjectFormatError('El archivo no es JSON válido.');
  }
  const f = data as Partial<ProjectFile>;
  if (!f || f.format !== PROJECT_FORMAT) throw new ProjectFormatError(`No es un proyecto de ${APP_NAME}.`);
  if (typeof f.version !== 'number' || f.version > PROJECT_VERSION) {
    throw new ProjectFormatError('Versión de proyecto no compatible.');
  }
  if (!Array.isArray(f.objects)) throw new ProjectFormatError('El proyecto no tiene lista de objetos.');
  const objects = f.objects.map((o, i) => validateObject(o, `objects[${i}]`));
  const s = (f.settings ?? {}) as Partial<DocumentState['settings']>;
  const settings = {
    snap: typeof s.snap === 'number' && s.snap >= 0 ? s.snap : DEFAULT_SETTINGS.snap,
    rotationSnap: typeof s.rotationSnap === 'number' && s.rotationSnap >= 0 ? s.rotationSnap : DEFAULT_SETTINGS.rotationSnap,
    units: s.units === 'in' ? ('in' as const) : ('mm' as const),
    planeSize: typeof s.planeSize === 'number' && s.planeSize >= 10 && s.planeSize <= 1000 ? s.planeSize : DEFAULT_SETTINGS.planeSize,
  };
  const notes: Note[] = [];
  if (f.notes !== undefined) {
    if (!Array.isArray(f.notes)) throw new ProjectFormatError('Notas inválidas.');
    f.notes.forEach((n, i) => {
      const x = n as unknown as Record<string, unknown>;
      if (!x || typeof x.id !== 'string' || typeof x.text !== 'string' || !isVec3(x.position)) throw new ProjectFormatError(`notes[${i}]: nota inválida`);
      notes.push({ id: x.id, text: x.text.slice(0, 140), position: x.position });
    });
  }
  for (const ext of extensions.values()) {
    try { ext.load(f[ext.key]); } catch (e) { throw new ProjectFormatError(`${ext.key}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  return { doc: { objects, settings, ...(notes.length ? { notes } : {}) }, name: typeof f.name === 'string' ? f.name : 'Proyecto' };
}
