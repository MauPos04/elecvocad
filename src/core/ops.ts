/**
 * Pure editor commands: (document, args) -> new document. Objects are treated as immutable,
 * so untouched objects are shared between history snapshots.
 */
import { tr } from './lang';
import { Box3, Matrix4, Vector3 } from 'three';
import { exactWorldBounds, localBounds } from './geometry';
import { assertValidPositions, encodeFloat32 } from './geometry-utils';
import { clean, cleanVec, matrixToTransform, transformToMatrix } from './math';
import type {
  DocumentState,
  GroupMode,
  GroupObject,
  MeshObject,
  PrimitiveObject,
  PrimitiveParams,
  PrimitiveType,
  SceneObject,
  Transform,
  Vec3,
} from './types';
import { currentTheme } from '../theme';
import { NOTE_MAX_CHARS, NOTE_MAX_LINES } from './types';

export const SHAPE_DEFAULTS: Record<PrimitiveType, { name: string; color: string; scale: Vec3; params: PrimitiveParams }> = {
  box: shapeDefault('box', 'Caja', [20, 20, 20]),
  cylinder: shapeDefault('cylinder', 'Cilindro', [20, 20, 20], { segments: 32 }),
  sphere: shapeDefault('sphere', 'Esfera', [20, 20, 20], { segments: 32 }),
  cone: shapeDefault('cone', 'Cono', [20, 20, 20], { segments: 32 }),
  torus: shapeDefault('torus', 'Toroide', [20, 20, 20], { segments: 32, ratio: 0.3 }),
  wedge: shapeDefault('wedge', 'Cuña', [20, 20, 20]),
  pyramid: shapeDefault('pyramid', 'Pirámide', [20, 20, 20]),
  tube: shapeDefault('tube', 'Tubo', [20, 20, 20], { segments: 48, ratio: 0.6 }),
  roof: shapeDefault('roof', 'Techo', [20, 20, 20]),
  halfsphere: shapeDefault('halfsphere', 'Media esfera', [20, 20, 10], { segments: 32 }),
  paraboloid: shapeDefault('paraboloid', 'Paraboloide', [20, 20, 20], { segments: 32 }),
  polygon: shapeDefault('polygon', 'Polígono', [20, 20, 20], { segments: 6 }),
  star: shapeDefault('star', 'Estrella', [20, 20, 5], { sides: 5, ratio: 0.45 }),
  heart: shapeDefault('heart', 'Corazón', [20, 20, 5]),
  gear: shapeDefault('gear', 'Engranaje', [28, 28, 5], { sides: 12 }),
  text: shapeDefault('text', 'Texto', [10, 10, 3], { text: 'Hola' }),
  capsule: shapeDefault('capsule', 'Cápsula', [12, 12, 30], { segments: 32 }),
  nut: shapeDefault('nut', 'Tuerca', [20, 17.321, 8], { segments: 32, ratio: 0.5 }),
  arrow: shapeDefault('arrow', 'Flecha', [30, 20, 5], { ratio: 0.4 }),
  cross: shapeDefault('cross', 'Cruz', [20, 20, 5], { ratio: 0.34 }),
  sketch: shapeDefault('sketch', 'Dibujo', [20, 20, 10], { points: [-10, -10, 10, -10, 10, 10, -10, 10], closed: true, op: 'extrude' }),
};

function shapeDefault(type: PrimitiveType, name: string, scale: Vec3, params: PrimitiveParams = {}): { name: string; color: string; scale: Vec3; params: PrimitiveParams } {
  return { name, scale, params, get color() { return currentTheme().shapes[type]; } };
}

/** Fill used when a group has no solid children. */
export function holeColor(): string { return currentTheme().scene.hole; }

let counter = 0;
export function newId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID().slice(0, 8) + (counter++).toString(36);
  return Math.random().toString(36).slice(2, 10) + (counter++).toString(36);
}

export function findObject(objects: SceneObject[], id: string): SceneObject | undefined {
  return objects.find((o) => o.id === id);
}

function mapIds(doc: DocumentState, ids: string[], fn: (o: SceneObject) => SceneObject): DocumentState {
  const set = new Set(ids);
  let changed = false;
  const objects = doc.objects.map((o) => {
    if (!set.has(o.id)) return o;
    const n = fn(o);
    if (n !== o) changed = true;
    return n;
  });
  return changed ? { ...doc, objects } : doc;
}

export interface AddOptions { position?: Vec3; id?: string; params?: PrimitiveParams; hole?: boolean; name?: string }

export function addPrimitive(doc: DocumentState, type: PrimitiveType, opts: AddOptions = {}): { doc: DocumentState; id: string } {
  const d = SHAPE_DEFAULTS[type];
  const id = opts.id ?? newId();
  const obj: PrimitiveObject = {
    id,
    kind: 'primitive',
    primitive: type,
    name: opts.name ?? d.name,
    color: d.color,
    hole: opts.hole ?? false,
    params: { ...d.params, ...opts.params },
    transform: { position: cleanVec(opts.position ?? [0, 0, 0]), rotation: [0, 0, 0], scale: [...d.scale] as Vec3 },
  };
  return { doc: { ...doc, objects: [...doc.objects, obj] }, id };
}

export function setTransform(doc: DocumentState, id: string, t: Partial<Transform>): DocumentState {
  return mapIds(doc, [id], (o) => ({
    ...o,
    transform: {
      position: cleanVec(t.position ?? o.transform.position),
      rotation: cleanVec(t.rotation ?? o.transform.rotation),
      scale: cleanVec(t.scale ?? o.transform.scale),
    },
  }));
}

export function setTransforms(doc: DocumentState, updates: Record<string, Transform>): DocumentState {
  return mapIds(doc, Object.keys(updates), (o) => ({
    ...o,
    transform: {
      position: cleanVec(updates[o.id].position),
      rotation: cleanVec(updates[o.id].rotation),
      scale: cleanVec(updates[o.id].scale),
    },
  }));
}

export function translate(doc: DocumentState, ids: string[], delta: Vec3): DocumentState {
  return mapIds(doc, ids, (o) => ({
    ...o,
    transform: {
      ...o.transform,
      position: cleanVec([
        o.transform.position[0] + delta[0],
        o.transform.position[1] + delta[1],
        o.transform.position[2] + delta[2],
      ]),
    },
  }));
}

/** Set visible dimensions (mm). Zero/negative/NaN values are ignored for that axis. */
export function setDimensions(doc: DocumentState, id: string, dims: Partial<Record<0 | 1 | 2, number>>): DocumentState {
  return mapIds(doc, [id], (o) => {
    const size = localBounds(o).getSize(new Vector3());
    const local = [size.x, size.y, size.z];
    const scale = [...o.transform.scale] as Vec3;
    for (const k of [0, 1, 2] as const) {
      const v = dims[k];
      if (v === undefined || !Number.isFinite(v) || v <= 0 || local[k] <= 0) continue;
      scale[k] = clean((v / local[k]) * Math.sign(scale[k] || 1));
    }
    if (scale.every((v, i) => v === o.transform.scale[i])) return o;
    return { ...o, transform: { ...o.transform, scale } };
  });
}

export function setHole(doc: DocumentState, ids: string[], hole: boolean): DocumentState {
  return mapIds(doc, ids, (o) => (o.hole === hole ? o : { ...o, hole }));
}

export function setColor(doc: DocumentState, ids: string[], color: string): DocumentState {
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return doc;
  return mapIds(doc, ids, (o) => (o.color === color ? o : { ...o, color }));
}

export function rename(doc: DocumentState, id: string, name: string): DocumentState {
  const n = name.trim().slice(0, 80);
  if (!n) return doc;
  return mapIds(doc, [id], (o) => ({ ...o, name: n }));
}

export function setParams(doc: DocumentState, id: string, params: PrimitiveParams): DocumentState {
  return mapIds(doc, [id], (o) => (o.kind === 'primitive' ? { ...o, params: { ...o.params, ...params } } : o));
}

export function remove(doc: DocumentState, ids: string[]): DocumentState {
  const set = new Set(ids);
  const objects = doc.objects.filter((o) => !set.has(o.id));
  return objects.length === doc.objects.length ? doc : { ...doc, objects };
}

function cloneWithNewIds(o: SceneObject): SceneObject {
  if (o.kind === 'group') return { ...o, id: newId(), children: o.children.map(cloneWithNewIds) };
  return { ...o, id: newId() };
}

export function duplicate(doc: DocumentState, ids: string[], offset: Vec3 = [0, 0, 0]): { doc: DocumentState; ids: string[] } {
  const copies: SceneObject[] = [];
  for (const id of ids) {
    const o = findObject(doc.objects, id);
    if (!o) continue;
    const c = cloneWithNewIds(o);
    const p = o.transform.position;
    c.transform = { ...o.transform, position: cleanVec([p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]]) };
    copies.push(c);
  }
  return { doc: { ...doc, objects: [...doc.objects, ...copies] }, ids: copies.map((c) => c.id) };
}

export function selectionBounds(objects: SceneObject[], ids: string[]): Box3 {
  const box = new Box3();
  for (const id of ids) {
    const o = findObject(objects, id);
    if (o) box.union(exactWorldBounds(o));
  }
  return box;
}

export function group(doc: DocumentState, ids: string[], mode: GroupMode = 'union'): { doc: DocumentState; id: string | null } {
  const members = doc.objects.filter((o) => ids.includes(o.id));
  if (members.length < 2) return { doc, id: null };
  // Anchor the group on its solid parts (what the user sees); fall back to all members.
  const solidIds = members.filter((m) => !m.hole).map((m) => m.id);
  const box = selectionBounds(doc.objects, solidIds.length ? solidIds : members.map((m) => m.id));
  const origin: Vec3 = cleanVec([(box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.min.z]);
  const children = members.map((m) => ({
    ...m,
    transform: {
      ...m.transform,
      position: cleanVec([
        m.transform.position[0] - origin[0],
        m.transform.position[1] - origin[1],
        m.transform.position[2] - origin[2],
      ]),
    },
  }));
  const allHoles = children.every((c) => c.hole);
  const firstSolid = children.find((c) => !c.hole);
  const g: GroupObject = {
    id: newId(),
    kind: 'group',
    name: mode === 'bundle' ? tr('Haz', 'Bundle') : tr('Grupo', 'Group'),
    mode,
    color: firstSolid ? firstSolid.color : holeColor(),
    hole: allHoles,
    children,
    transform: { position: origin, rotation: [0, 0, 0], scale: [1, 1, 1] },
  };
  const firstIndex = doc.objects.findIndex((o) => ids.includes(o.id));
  const rest = doc.objects.filter((o) => !ids.includes(o.id));
  const insertAt = Math.min(firstIndex, rest.length);
  const objects = [...rest.slice(0, insertAt), g, ...rest.slice(insertAt)];
  return { doc: { ...doc, objects }, id: g.id };
}

export function ungroup(doc: DocumentState, id: string): { doc: DocumentState; ids: string[] } {
  const idx = doc.objects.findIndex((o) => o.id === id);
  const g = doc.objects[idx];
  if (!g || g.kind !== 'group') return { doc, ids: [] };
  const gm = transformToMatrix(g.transform);
  const children = g.children.map((c) => {
    const m = gm.clone().multiply(transformToMatrix(c.transform));
    return { ...c, hole: g.hole ? true : c.hole, transform: matrixToTransform(m) };
  });
  const objects = [...doc.objects.slice(0, idx), ...children, ...doc.objects.slice(idx + 1)];
  return { doc: { ...doc, objects }, ids: children.map((c) => c.id) };
}

export type AlignMode = 'min' | 'center' | 'max';

/** Align `ids` on one axis. With `pinId`, the pinned shape is the reference and does not move. */
export function align(doc: DocumentState, ids: string[], axis: 0 | 1 | 2, mode: AlignMode, pinId?: string): DocumentState {
  const pin = pinId ? findObject(doc.objects, pinId) : undefined;
  if (pin) ids = ids.filter((id) => id !== pinId);
  if (ids.length < (pin ? 1 : 2)) return doc;
  const sel = pin ? exactWorldBounds(pin) : selectionBounds(doc.objects, ids);
  const key = (['x', 'y', 'z'] as const)[axis];
  const target = mode === 'min' ? sel.min[key] : mode === 'max' ? sel.max[key] : (sel.min[key] + sel.max[key]) / 2;
  return mapIds(doc, ids, (o) => {
    const b = exactWorldBounds(o);
    const cur = mode === 'min' ? b.min[key] : mode === 'max' ? b.max[key] : (b.min[key] + b.max[key]) / 2;
    const d = target - cur;
    if (Math.abs(d) < 1e-9) return o;
    const p = [...o.transform.position] as Vec3;
    p[axis] = clean(p[axis] + d);
    return { ...o, transform: { ...o.transform, position: p } };
  });
}

export function dropToPlane(doc: DocumentState, ids: string[], planeZ = 0): DocumentState {
  return mapIds(doc, ids, (o) => {
    const minZ = exactWorldBounds(o).min.z;
    if (Math.abs(minZ - planeZ) < 1e-9) return o;
    const p = [...o.transform.position] as Vec3;
    p[2] = clean(p[2] - minZ + planeZ);
    return { ...o, transform: { ...o.transform, position: p } };
  });
}

/** Mirror the selection across the mid-plane of its bounding box along a world axis. */
export function mirror(doc: DocumentState, ids: string[], axis: 0 | 1 | 2): DocumentState {
  if (ids.length === 0) return doc;
  const c = selectionBounds(doc.objects, ids).getCenter(new Vector3());
  return mapIds(doc, ids, (o) => {
    const s = new Vector3(1, 1, 1).setComponent(axis, -1);
    const m = new Matrix4()
      .makeTranslation(c.x, c.y, c.z)
      .multiply(new Matrix4().makeScale(s.x, s.y, s.z))
      .multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z))
      .multiply(transformToMatrix(o.transform));
    return { ...o, transform: matrixToTransform(m) };
  });
}

/** Import a triangle soup; it is centred in XY and rested on the workplane. */
export function importMesh(doc: DocumentState, positions: Float32Array, name = 'Malla importada'): { doc: DocumentState; id: string } {
  assertValidPositions(positions, 'mesh');
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    minX = Math.min(minX, positions[i]); maxX = Math.max(maxX, positions[i]);
    minY = Math.min(minY, positions[i + 1]); maxY = Math.max(maxY, positions[i + 1]);
    minZ = Math.min(minZ, positions[i + 2]);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    out[i] = positions[i] - cx;
    out[i + 1] = positions[i + 1] - cy;
    out[i + 2] = positions[i + 2] - minZ;
  }
  const obj: MeshObject = {
    id: newId(),
    kind: 'mesh',
    name: name.slice(0, 80),
    color: currentTheme().shapes.imported,
    hole: false,
    positions: encodeFloat32(out),
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
  };
  return { doc: { ...doc, objects: [...doc.objects, obj] }, id: obj.id };
}

export function setSnap(doc: DocumentState, snap: number): DocumentState {
  if (!Number.isFinite(snap) || snap < 0) return doc;
  return { ...doc, settings: { ...doc.settings, snap } };
}

const isLocked = (o: SceneObject) => !!o.locked;

/** Ids from `ids` that are not locked (locked objects ignore edits). */
export function editableIds(doc: DocumentState, ids: string[]): string[] {
  return ids.filter((id) => {
    const o = findObject(doc.objects, id);
    return o && !isLocked(o);
  });
}

export function setFlag(doc: DocumentState, ids: string[], flag: 'locked' | 'hidden' | 'transparent', value: boolean): DocumentState {
  return mapIds(doc, ids, (o) => (!!o[flag] === value ? o : { ...o, [flag]: value }));
}

export function showAll(doc: DocumentState): DocumentState {
  const ids = doc.objects.filter((o) => o.hidden).map((o) => o.id);
  return setFlag(doc, ids, 'hidden', false);
}

export function setGroupMode(doc: DocumentState, id: string, mode: GroupMode): DocumentState {
  return mapIds(doc, [id], (o) => (o.kind === 'group' && (o.mode ?? 'union') !== mode ? { ...o, mode } : o));
}

export function setSettings(doc: DocumentState, patch: Partial<DocumentState['settings']>): DocumentState {
  const s = { ...doc.settings, ...patch };
  if (!Number.isFinite(s.snap) || s.snap < 0) return doc;
  if (!Number.isFinite(s.planeSize) || s.planeSize < 10 || s.planeSize > 1000) return doc;
  return { ...doc, settings: s };
}

/**
 * Duplicate-and-repeat: given copies made from originals and since transformed by the user,
 * create new copies applying the same relative transform again (linear / circular patterns).
 */
export function repeatTransform(doc: DocumentState, pairs: { from: Transform; id: string }[]): { doc: DocumentState; ids: string[] } {
  const copies: SceneObject[] = [];
  for (const p of pairs) {
    const o = findObject(doc.objects, p.id);
    if (!o) continue;
    const now = transformToMatrix(o.transform);
    const delta = now.clone().multiply(transformToMatrix(p.from).invert());
    const c = cloneWithNewIds(o);
    c.transform = matrixToTransform(delta.multiply(now));
    copies.push(c);
  }
  return { doc: { ...doc, objects: [...doc.objects, ...copies] }, ids: copies.map((c) => c.id) };
}

/** Insert clipboard objects (fresh ids). */
export function paste(doc: DocumentState, objects: SceneObject[]): { doc: DocumentState; ids: string[] } {
  const copies = objects.map(cloneWithNewIds);
  return { doc: { ...doc, objects: [...doc.objects, ...copies] }, ids: copies.map((c) => c.id) };
}

// ---------------- notes ----------------
export function isValidNoteText(text: string): boolean {
  return text.length <= NOTE_MAX_CHARS && text.split('\n').length <= NOTE_MAX_LINES;
}

export function addNote(doc: DocumentState, position: Vec3, text = ''): { doc: DocumentState; id: string } {
  const id = `n-${Math.random().toString(36).slice(2, 10)}`;
  return { doc: { ...doc, notes: [...(doc.notes ?? []), { id, position: [...position] as Vec3, text: isValidNoteText(text) ? text : '' }] }, id };
}

/** Rejects (returns the same doc) texts over 140 characters or 5 lines. */
export function setNoteText(doc: DocumentState, id: string, text: string): DocumentState {
  if (!isValidNoteText(text)) return doc;
  const notes = doc.notes ?? [];
  const n = notes.find((x) => x.id === id);
  if (!n || n.text === text) return doc;
  return { ...doc, notes: notes.map((x) => (x.id === id ? { ...x, text } : x)) };
}

export function removeNote(doc: DocumentState, id: string): DocumentState {
  const notes = doc.notes ?? [];
  if (!notes.some((n) => n.id === id)) return doc;
  return { ...doc, notes: notes.filter((n) => n.id !== id) };
}
