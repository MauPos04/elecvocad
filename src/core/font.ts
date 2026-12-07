/**
 * 5×7 bitmap font built for this project and used by the text shape. Glyphs are drawn
 * on a pixel grid, traced into outline polygons (with holes) and extruded. The glyph
 * shapes follow the common 5×7 bitmap-font convention (not copyrightable as typeface
 * design in most jurisdictions); this implementation and the outlines derived from it
 * were written for Elecvocad.
 */
import { ExtrudeGeometry, Path, Shape, Vector2 } from 'three';

const W = 5;
const H = 7;

// Each glyph: 7 rows of 5 columns, '#' = filled.
const G: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  Ñ: ['.###.', '.....', '#...#', '##..#', '#.#.#', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '..#..', '.#...'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '@': ['.###.', '#...#', '#.###', '#.#.#', '#.###', '#....', '.####'],
  "'": ['..#..', '..#..', '.....', '.....', '.....', '.....', '.....'],
  '*': ['.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'],
};

export const SUPPORTED_CHARS = Object.keys(G).join('');

export function normalizeText(text: string): string {
  return Array.from(text.toUpperCase())
    .map((ch) => {
      if (G[ch]) return ch;
      const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return G[base] ? base : '?';
    })
    .join('');
}

type Pt = [number, number];
interface Edge { a: Pt; b: Pt; used: boolean }

/** Trace filled cells of a bitmap into closed loops (outer CCW, holes CW). */
export function traceBitmap(filled: boolean[][]): Pt[][] {
  const rows = filled.length;
  const cols = rows ? filled[0].length : 0;
  const at = (r: number, c: number) => r >= 0 && r < rows && c >= 0 && c < cols && filled[r][c];
  const edges: Edge[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!filled[r][c]) continue;
      const x = c;
      const y = rows - 1 - r;
      if (!at(r + 1, c)) edges.push({ a: [x, y], b: [x + 1, y], used: false });
      if (!at(r, c + 1)) edges.push({ a: [x + 1, y], b: [x + 1, y + 1], used: false });
      if (!at(r - 1, c)) edges.push({ a: [x + 1, y + 1], b: [x, y + 1], used: false });
      if (!at(r, c - 1)) edges.push({ a: [x, y + 1], b: [x, y], used: false });
    }
  }
  const byStart = new Map<string, Edge[]>();
  const key = (p: Pt) => `${p[0]},${p[1]}`;
  for (const e of edges) {
    const k = key(e.a);
    const list = byStart.get(k);
    if (list) list.push(e);
    else byStart.set(k, [e]);
  }
  const loops: Pt[][] = [];
  for (const start of edges) {
    if (start.used) continue;
    const loop: Pt[] = [];
    let e: Edge | undefined = start;
    while (e && !e.used) {
      e.used = true;
      loop.push(e.a);
      const dir: Pt = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
      const candidates: Edge[] = (byStart.get(key(e.b)) ?? []).filter((n) => !n.used);
      if (candidates.length > 1) {
        // Prefer the left turn: keeps diagonally-touching pixels as separate loops.
        candidates.sort((p, q) => turn(dir, q) - turn(dir, p));
      }
      e = candidates[0];
    }
    loops.push(simplify(loop));
  }
  return loops;
}

function turn(dir: Pt, e: Edge): number {
  const d: Pt = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
  return dir[0] * d[1] - dir[1] * d[0]; // >0 = left turn
}

function simplify(loop: Pt[]): Pt[] {
  const out: Pt[] = [];
  const n = loop.length;
  for (let i = 0; i < n; i++) {
    const p = loop[(i - 1 + n) % n];
    const c = loop[i];
    const q = loop[(i + 1) % n];
    const cross = (c[0] - p[0]) * (q[1] - c[1]) - (c[1] - p[1]) * (q[0] - c[0]);
    if (cross !== 0) out.push(c);
  }
  return out;
}

export function signedArea(loop: Pt[]): number {
  let a = 0;
  for (let i = 0; i < loop.length; i++) {
    const [x1, y1] = loop[i];
    const [x2, y2] = loop[(i + 1) % loop.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

function pointInPolygon(pt: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function upscale(bm: boolean[][], k: number): boolean[][] {
  const out: boolean[][] = [];
  for (const row of bm) {
    const r = row.flatMap((v) => new Array(k).fill(v) as boolean[]);
    for (let i = 0; i < k; i++) out.push([...r]);
  }
  return out;
}

/**
 * Pixels touching only at a corner would make the extruded solid non-manifold (two walls
 * sharing one vertical edge). Fill one cell at each such contact to join them with a tiny chamfer.
 */
export function bridgeDiagonals(bm: boolean[][]): boolean[][] {
  const g = bm.map((r) => [...r]);
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 100) {
    changed = false;
    for (let r = 0; r + 1 < g.length; r++) {
      for (let c = 0; c + 1 < g[r].length; c++) {
        const a = g[r][c], b = g[r][c + 1], d = g[r + 1][c], e = g[r + 1][c + 1];
        if (a && e && !b && !d) { g[r][c + 1] = true; changed = true; }
        else if (b && d && !a && !e) { g[r][c] = true; changed = true; }
      }
    }
  }
  return g;
}

/** Build shapes for a whole string. Units: one sub-pixel = 1 (glyph pixels are 2x2); glyph cell 5x7 with 1px spacing. */
export function textShapes(text: string): Shape[] {
  const chars = Array.from(normalizeText(text));
  const cols = Math.max(1, chars.length * (W + 1) - 1);
  const bitmap: boolean[][] = [];
  for (let r = 0; r < H; r++) {
    const row: boolean[] = new Array(cols).fill(false);
    chars.forEach((ch, i) => {
      const glyph = G[ch];
      for (let c = 0; c < W; c++) row[i * (W + 1) + c] = glyph[r][c] === '#';
    });
    bitmap.push(row);
  }
  const loops = traceBitmap(bridgeDiagonals(upscale(bitmap, 2)));
  const outers = loops.filter((l) => signedArea(l) > 0);
  const holes = loops.filter((l) => signedArea(l) < 0);
  const shapes = outers.map((o) => ({ loop: o, shape: new Shape(o.map(([x, y]) => new Vector2(x, y))) }));
  for (const h of holes) {
    // Sample point on the empty (right-hand) side of the first hole edge.
    const [a, b] = [h[0], h[1]];
    const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const probe: Pt = [mid[0] + (dy / len) * 0.25, mid[1] - (dx / len) * 0.25];
    const owner = shapes.find((s) => pointInPolygon(probe, s.loop));
    if (owner) owner.shape.holes.push(new Path(h.map(([x, y]) => new Vector2(x, y))));
  }
  return shapes.map((s) => s.shape);
}

/** Extruded text geometry: letter height 1, depth 1, centred in XY, base on z=0. */
export function textGeometry(text: string): ExtrudeGeometry {
  const t = text.trim().length ? text : '?';
  const shapes = textShapes(t);
  const geo = new ExtrudeGeometry(shapes, { depth: H * 2, bevelEnabled: false, curveSegments: 1 });
  geo.scale(1 / (H * 2), 1 / (H * 2), 1 / (H * 2));
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, 0);
  return geo;
}
