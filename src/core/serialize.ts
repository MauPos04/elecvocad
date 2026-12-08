import { tr } from './lang';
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
/**
 * The last project read. A workspace that registers its extension after the project was read (the app restores
 * the autosave before every workspace is built) still gets its section, instead of losing it on the next save.
 */
let lastRead: Record<string, unknown> | null = null;
export function registerProjectExtension(ext: ProjectExtension): void {
  extensions.set(ext.key, ext);
  if (lastRead && lastRead[ext.key] !== undefined) {
    try { ext.load(lastRead[ext.key]); } catch { ext.load(undefined); }
  }
}
export function onProjectExtensionChange(fn: () => void): void { extListeners.add(fn); }
export function notifyProjectExtensionChange(): void { for (const fn of extListeners) fn(); }
/** Reset every extension to its empty state (new project). */
export function resetProjectExtensions(): void { lastRead = null; for (const ext of extensions.values()) ext.load(undefined); }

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

export function serializeProject(doc: DocumentState, name = tr('Proyecto sin título', 'Untitled project')): string {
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

const PRIMS = new Set(['box', 'cylinder', 'sphere', 'cone', 'torus', 'wedge', 'pyramid', 'tube', 'roof', 'halfsphere', 'paraboloid', 'polygon', 'star', 'heart', 'gear', 'text', 'capsule', 'nut', 'arrow', 'cross', 'sketch']);

function isVec3(v: unknown): v is [number, number, number] {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function validateObject(o: unknown, path: string): SceneObject {
  if (!o || typeof o !== 'object') throw new ProjectFormatError(tr(`${path}: objeto inválido`, `${path}: invalid object`));
  const x = o as Record<string, unknown>;
  if (typeof x.id !== 'string' || !x.id) throw new ProjectFormatError(tr(`${path}: falta id`, `${path}: missing id`));
  if (typeof x.name !== 'string') throw new ProjectFormatError(tr(`${path}: falta nombre`, `${path}: missing name`));
  if (typeof x.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(x.color)) throw new ProjectFormatError(tr(`${path}: color inválido`, `${path}: invalid color`));
  if (typeof x.hole !== 'boolean') throw new ProjectFormatError(tr(`${path}: campo hole inválido`, `${path}: invalid hole field`));
  const t = x.transform as Record<string, unknown> | undefined;
  if (!t || !isVec3(t.position) || !isVec3(t.rotation) || !isVec3(t.scale)) throw new ProjectFormatError(tr(`${path}: transformación inválida`, `${path}: invalid transform`));
  switch (x.kind) {
    case 'primitive':
      if (typeof x.primitive !== 'string' || !PRIMS.has(x.primitive)) throw new ProjectFormatError(tr(`${path}: forma desconocida`, `${path}: unknown shape`));
      if (!x.params || typeof x.params !== 'object') throw new ProjectFormatError(tr(`${path}: parámetros inválidos`, `${path}: invalid parameters`));
      if (x.primitive === 'sketch') {
        const pts = (x.params as Record<string, unknown>).points;
        if (!Array.isArray(pts) || pts.length < 4 || pts.length > 2 * 600 || !pts.every((n) => typeof n === 'number' && Number.isFinite(n))) throw new ProjectFormatError(tr(`${path}: dibujo inválido`, `${path}: invalid drawing`));
      }
      break;
    case 'mesh':
      if (typeof x.positions !== 'string') throw new ProjectFormatError(tr(`${path}: malla inválida`, `${path}: invalid mesh`));
      break;
    case 'group':
      if (!Array.isArray(x.children) || x.children.length === 0) throw new ProjectFormatError(tr(`${path}: grupo sin hijos`, `${path}: group without children`));
      if (x.mode !== undefined && !['union', 'bundle', 'intersect'].includes(x.mode as string)) throw new ProjectFormatError(tr(`${path}: tipo de grupo inválido`, `${path}: invalid group type`));
      x.children.forEach((c, i) => validateObject(c, `${path}.children[${i}]`));
      break;
    default:
      throw new ProjectFormatError(tr(`${path}: tipo desconocido`, `${path}: unknown type`));
  }
  return o as SceneObject;
}

export function parseProject(text: string): { doc: DocumentState; name: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ProjectFormatError(tr('El archivo no es JSON válido.', 'The file is not valid JSON.'));
  }
  const f = data as Partial<ProjectFile>;
  if (!f || f.format !== PROJECT_FORMAT) throw new ProjectFormatError(tr(`No es un proyecto de ${APP_NAME}.`, `Not an ${APP_NAME} project.`));
  if (typeof f.version !== 'number' || f.version > PROJECT_VERSION) {
    throw new ProjectFormatError(tr('Versión de proyecto no compatible.', 'Unsupported project version.'));
  }
  if (!Array.isArray(f.objects)) throw new ProjectFormatError(tr('El proyecto no tiene lista de objetos.', 'The project has no object list.'));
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
    if (!Array.isArray(f.notes)) throw new ProjectFormatError(tr('Notas inválidas.', 'Invalid notes.'));
    f.notes.forEach((n, i) => {
      const x = n as unknown as Record<string, unknown>;
      if (!x || typeof x.id !== 'string' || typeof x.text !== 'string' || !isVec3(x.position)) throw new ProjectFormatError(tr(`notes[${i}]: nota inválida`, `notes[${i}]: invalid note`));
      notes.push({ id: x.id, text: x.text.slice(0, 140), position: x.position });
    });
  }
  lastRead = f as Record<string, unknown>;
  for (const ext of extensions.values()) {
    try { ext.load(f[ext.key]); } catch (e) { throw new ProjectFormatError(`${ext.key}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  return { doc: { objects, settings, ...(notes.length ? { notes } : {}) }, name: typeof f.name === 'string' ? f.name : tr('Proyecto', 'Project') };
}
