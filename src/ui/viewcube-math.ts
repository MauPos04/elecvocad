/**
 * View cube geometry (design v2, P1). Pure functions, no DOM / three.js:
 * Z is up, "front" looks along +Y (the camera sits on −Y), "right" is +X.
 * Each face is split 3×3: the centre tile is the face, border tiles are the
 * 12 edges and the corner tiles the 8 corners → 26 regions.
 */
export type V3 = [number, number, number];
/** A region is a vector with components in {−1, 0, 1} (not all zero). */
export type Region = V3;
export type RegionKind = 'face' | 'edge' | 'corner';

export const FACE_LABELS_ES: Record<string, string> = {
  '0,0,1': 'ARRIBA', '0,0,-1': 'ABAJO', '0,-1,0': 'FRENTE', '0,1,0': 'ATRÁS', '1,0,0': 'DERECHA', '-1,0,0': 'IZQUIERDA',
};
export const FACE_LABELS_EN: Record<string, string> = {
  '0,0,1': 'TOP', '0,0,-1': 'BOTTOM', '0,-1,0': 'FRONT', '0,1,0': 'BACK', '1,0,0': 'RIGHT', '-1,0,0': 'LEFT',
};

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export const regionKey = (r: Region) => r.map((v) => (v === 0 ? 0 : v)).join(',');

export function regionKind(r: Region): RegionKind {
  const n = r.filter((v) => v !== 0).length;
  return n === 1 ? 'face' : n === 2 ? 'edge' : 'corner';
}

/** All 26 regions. */
export function allRegions(): Region[] {
  const out: Region[] = [];
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) out.push([x, y, z]);
  return out;
}

/**
 * Unit direction from the target towards the camera for a region. Straight
 * up/down views get a tiny −Y tilt so "front" stays at the bottom of the screen
 * (and the camera's up vector never becomes parallel to the view).
 */
export function directionForRegion(r: Region): V3 {
  if (r[0] === 0 && r[1] === 0) return normalize([0, -1e-4, r[2]]);
  return normalize(r);
}

/** Camera basis (right, up, back) looking from direction `dir` with world up +Z. */
export function cameraBasis(dir: V3): { right: V3; up: V3; back: V3 } {
  const back = normalize(dir);
  let right = cross([0, 0, 1], back);
  if (len(right) < 1e-6) right = [1, 0, 0];
  right = normalize(right);
  const up = normalize(cross(back, right));
  return { right, up, back };
}

export interface CubeTile {
  region: Region;
  /** Face normal this tile lies on. */
  face: V3;
  /** Projected polygon in cube units (x right, y down), centre at 0,0. */
  points: [number, number][];
  /** Larger = closer to the viewer. */
  depth: number;
  /** Lambert-ish shade 0..1 (how much the face looks at the camera). */
  facing: number;
}

/** Where the centre tile ends (fraction of the half-size). */
export const CENTER_SPAN = 0.7;

const FACES: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/** Visible tiles for the current camera direction, sorted back to front. */
export function cubeTiles(dir: V3, span = CENTER_SPAN): CubeTile[] {
  const { right, up, back } = cameraBasis(dir);
  const tiles: CubeTile[] = [];
  const cuts = [-1, -span, span, 1];
  for (const n of FACES) {
    const facing = dot(n, back);
    if (facing <= 1e-3) continue;
    const a = n.findIndex((v) => v !== 0);
    const [u, v] = [0, 1, 2].filter((i) => i !== a) as [number, number];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const region: Region = [0, 0, 0];
        region[a] = n[a];
        region[u] = i - 1;
        region[v] = j - 1;
        const corner = (cu: number, cv: number): V3 => { const p: V3 = [0, 0, 0]; p[a] = n[a]; p[u] = cu; p[v] = cv; return p; };
        const quad = [corner(cuts[i], cuts[j]), corner(cuts[i + 1], cuts[j]), corner(cuts[i + 1], cuts[j + 1]), corner(cuts[i], cuts[j + 1])];
        const points = quad.map((p) => [dot(p, right), -dot(p, up)] as [number, number]);
        const c: V3 = [0, 0, 0]; c[a] = n[a]; c[u] = (cuts[i] + cuts[i + 1]) / 2; c[v] = (cuts[j] + cuts[j + 1]) / 2;
        tiles.push({ region: [...region] as Region, face: n, points, depth: dot(c, back), facing });
      }
    }
  }
  return tiles.sort((x, y) => x.depth - y.depth);
}

/** Region whose direction is closest to `dir` (used to highlight the active view). */
export function nearestRegion(dir: V3): Region {
  const d = normalize(dir);
  let best: Region = [0, 0, 1];
  let bestDot = -Infinity;
  for (const r of allRegions()) {
    const s = dot(normalize(r), d);
    if (s > bestDot) { bestDot = s; best = r; }
  }
  return best;
}

/** Screen position (cube units, y down) of a world point on the compass ring plane. */
export function projectPoint(dir: V3, p: V3): [number, number] {
  const { right, up } = cameraBasis(dir);
  return [dot(p, right), -dot(p, up)];
}

/** Human label for a region (faces by name; edges/corners by combining). */
export function regionLabel(r: Region, labels: Record<string, string> = FACE_LABELS_ES): string {
  const parts: string[] = [];
  if (r[2]) parts.push(labels[`0,0,${r[2]}`]);
  if (r[1]) parts.push(labels[`0,${r[1]},0`]);
  if (r[0]) parts.push(labels[`${r[0]},0,0`]);
  return parts.join(' · ');
}
