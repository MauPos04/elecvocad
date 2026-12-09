/**
 * Built-in 3D examples (1.4.0): small scenes that use the shapes the catalogue offers again. Each one is built
 * with the ordinary document operations, so the result is plain editable shapes (some already grouped with
 * holes) and one undo step removes it. Sizes in millimetres; every shape sits on or above Z = 0.
 */
import { addPrimitive, group, setTransform } from './ops';
import type { DocumentState, PrimitiveParams, PrimitiveType, Vec3 } from './types';

export interface Example3D {
  id: string;
  /** Names in the two UI languages. */
  name: { es: string; en: string };
  /** Shape types used (each catalogue shape appears in at least one example). */
  uses: PrimitiveType[];
  /** `nameOf` gives each shape its display name in the current language. */
  build(doc: DocumentState, nameOf?: (t: PrimitiveType) => string): { doc: DocumentState; ids: string[] };
}

/** Half profile of a vase (radius, height) in mm, revolved around its left edge. */
const VASE = [0, 0, 8, 0, 9, 4, 10, 9, 7, 14, 5, 17, 6, 20, 0, 20];

interface Spec { type: PrimitiveType; at: Vec3; size: Vec3; rot?: Vec3; hole?: boolean; params?: PrimitiveParams }

/** Add shapes; `groups` lists index sets to fuse (holes subtract). Returns the top-level ids. */
function scene(doc: DocumentState, nameOf: ((t: PrimitiveType) => string) | undefined, specs: Spec[], groups: number[][] = []): { doc: DocumentState; ids: string[] } {
  const ids: string[] = [];
  for (const s of specs) {
    const r = addPrimitive(doc, s.type, { position: s.at, params: s.params, hole: s.hole, name: nameOf?.(s.type) });
    doc = setTransform(r.doc, r.id, { scale: s.size, rotation: s.rot ?? [0, 0, 0] });
    ids.push(r.id);
  }
  let top = [...ids];
  for (const g of groups) {
    const members = g.map((i) => ids[i]);
    const r = group(doc, members);
    if (!r.id) continue;
    doc = r.doc;
    top = [...top.filter((id) => !members.includes(id)), r.id];
  }
  return { doc, ids: top };
}

export const EXAMPLES_3D: Example3D[] = [
  {
    id: 'house', name: { es: 'Casa', en: 'House' }, uses: ['box', 'roof', 'cylinder', 'polygon'],
    build: (d, n) => scene(d, n, [
      { type: 'box', at: [0, 0, 0], size: [40, 30, 24] },
      { type: 'roof', at: [0, 0, 24], size: [44, 34, 16] },
      { type: 'box', at: [0, -15, 0], size: [10, 6, 16], hole: true },
      { type: 'polygon', at: [12, -15, 10], size: [8, 8, 6], rot: [90, 0, 0], hole: true, params: { segments: 6 } },
      { type: 'cylinder', at: [12, 8, 30], size: [6, 6, 14] },
    ], [[0, 2, 3]]),
  },
  {
    id: 'rocket', name: { es: 'Cohete', en: 'Rocket' }, uses: ['cylinder', 'cone', 'wedge', 'paraboloid', 'tube'],
    build: (d, n) => scene(d, n, [
      { type: 'cylinder', at: [0, 0, 8], size: [16, 16, 40] },
      { type: 'cone', at: [0, 0, 48], size: [16, 16, 18] },
      // Fins: the wedge's upright edge (local −X) touches the body, rotated to the four sides.
      { type: 'wedge', at: [14, 0, 0], size: [12, 2, 20] },
      { type: 'wedge', at: [0, 14, 0], size: [12, 2, 20], rot: [0, 0, 90] },
      { type: 'wedge', at: [-14, 0, 0], size: [12, 2, 20], rot: [0, 0, 180] },
      { type: 'wedge', at: [0, -14, 0], size: [12, 2, 20], rot: [0, 0, 270] },
      { type: 'paraboloid', at: [0, 0, 8], size: [12, 12, 8], rot: [180, 0, 0] },
      { type: 'tube', at: [0, 0, 30], size: [18, 18, 3] },
    ]),
  },
  {
    id: 'keychain', name: { es: 'Llavero', en: 'Key ring' }, uses: ['star', 'heart', 'cylinder', 'text', 'torus'],
    build: (d, n) => scene(d, n, [
      { type: 'star', at: [-18, 0, 0], size: [30, 30, 4] },
      { type: 'cylinder', at: [-18, 5, 0], size: [4, 4, 5], hole: true },
      { type: 'heart', at: [18, 0, 0], size: [26, 24, 4] },
      { type: 'cylinder', at: [12, 4, 0], size: [4, 4, 5], hole: true },
      { type: 'torus', at: [0, 24, 0], size: [16, 16, 3], params: { ratio: 0.2 } },
      { type: 'text', at: [0, -24, 0], size: [10, 10, 3], params: { text: 'EV-1' } },
    ], [[0, 1], [2, 3]]),
  },
  {
    id: 'gears', name: { es: 'Par de engranajes', en: 'Pair of gears' }, uses: ['gear', 'cylinder', 'box', 'halfsphere'],
    build: (d, n) => scene(d, n, [
      { type: 'box', at: [0, 0, 0], size: [70, 36, 4] },
      { type: 'gear', at: [-14, 0, 4], size: [32, 32, 5], params: { sides: 16 } },
      { type: 'cylinder', at: [-14, 0, 4], size: [5, 5, 5], hole: true },
      { type: 'gear', at: [16, 0, 4], size: [24, 24, 5], params: { sides: 12 } },
      { type: 'cylinder', at: [16, 0, 4], size: [5, 5, 5], hole: true },
      { type: 'halfsphere', at: [-30, 12, 4], size: [6, 6, 3] },
    ], [[1, 2], [3, 4]]),
  },
  {
    id: 'snowman', name: { es: 'Muñeco de nieve', en: 'Snowman' }, uses: ['sphere', 'cone', 'cylinder', 'pyramid'],
    build: (d, n) => scene(d, n, [
      { type: 'sphere', at: [0, 0, 0], size: [30, 30, 30] },
      { type: 'sphere', at: [0, 0, 26], size: [22, 22, 22] },
      { type: 'sphere', at: [0, 0, 45], size: [15, 15, 15] },
      { type: 'cone', at: [0, -8, 52], size: [3, 3, 8], rot: [90, 0, 0] },
      { type: 'cylinder', at: [0, 0, 59], size: [16, 16, 1.5] },
      { type: 'cylinder', at: [0, 0, 60], size: [10, 10, 9] },
      { type: 'pyramid', at: [0, 0, 69], size: [4, 4, 4] },
    ]),
  },
  {
    // 1.9.0: the four new catalogue shapes and a revolved drawing (a vase drawn as a half profile).
    id: 'workbench', name: { es: 'Mesa de taller', en: 'Workbench' }, uses: ['box', 'nut', 'capsule', 'arrow', 'cross', 'sketch'],
    build: (d, n) => scene(d, n, [
      { type: 'box', at: [0, 0, 0], size: [80, 44, 4] },
      { type: 'nut', at: [-26, -8, 4], size: [16, 13.856, 7], params: { segments: 32, ratio: 0.5 } },
      { type: 'capsule', at: [-6, -8, 4], size: [8, 8, 24], params: { segments: 32 } },
      { type: 'arrow', at: [20, -10, 4], size: [24, 14, 3], params: { ratio: 0.4 } },
      { type: 'cross', at: [22, 10, 4], size: [14, 14, 3], params: { ratio: 0.34 } },
      { type: 'sketch', at: [-14, 12, 4], size: [16, 16, 18], params: { points: VASE, closed: true, smooth: false, op: 'revolve', angle: 360 } },
    ]),
  },
];
