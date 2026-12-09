/**
 * PCB board model (1.5.0, ADR 0015): what is stored in the circuit document (`doc.pcb`) and what is derived from it.
 * Stored: board size, footprint placement by part id, tracks and rules. Derived every time: footprints, pad nets (from
 * the circuit's netlist), connectivity of tracks, ratsnest and design-rule check. Units are millimetres, y grows down
 * from the board's top-left corner.
 */
import { CATALOG } from '../catalog';
import type { CircuitDoc, CPart, Rot } from '../model';
import { rotatePt } from '../model';
import { buildNetlist } from '../sim/netlist';
import { flattenDoc } from '../subckt';
import { footprintOf, headerFootprint, type FpPad, type Footprint } from './footprints';

export * from './doc';
import { HEADER_KEY, MOUNT_HOLE, PCB_GRID, POUR_CLEARANCE, mountHoles, type Layer, type PcbDoc, type PcbPlace, type PcbPour, type PcbVia, type XY } from './doc';

export const snap = (v: number, g = PCB_GRID) => Math.round(Math.round(v / g) * g * 1000) / 1000;

/** A pad on the board: world centre and size, its net and the copper layers it is on (both for a through-hole pad). */
export interface BoardPad extends FpPad { key: string; ref: string; net: number; X: number; Y: number; W: number; H: number; layers: Layer[] }
export interface BoardFp { key: string; ref: string; label: string; fp: Footprint; place: PcbPlace; side: Layer; pads: BoardPad[]; box: [number, number, number, number]; part?: CPart }
/** A copper pour resolved to its net (−1 when its anchor pad is gone) and its outline clipped to the board. */
export interface BoardPour { pour: PcbPour; net: number; outline: XY[]; clearance: number }
export interface Board { pcb: PcbDoc; fps: BoardFp[]; pads: BoardPad[]; netNames: Map<number, string>; vias: PcbVia[]; pours: BoardPour[]; holes: XY[] }

/** Footprints present on the board for this circuit (stored placement or none yet), with world pads and nets. */
export function footprints(sheet: CircuitDoc): { key: string; ref: string; label: string; fp: Footprint; part?: CPart; pinNet: (pin: string) => number }[] {
  // Parts inside subcircuits get their own footprints (key `instance/part`, 1.8.0).
  const doc = flattenDoc(sheet);
  const net = buildNetlist(doc);
  const out: ReturnType<typeof footprints> = [];
  const counters = new Map<string, number>();
  const onBoardNets = new Set<number>();
  for (const part of doc.parts) {
    const fp = footprintOf(part);
    if (!fp) continue;
    const n = (counters.get(fp.prefix) ?? 0) + 1;
    counters.set(fp.prefix, n);
    out.push({ key: part.id, ref: `${fp.prefix}${n}`, label: fp.name, fp, part, pinNet: (pin) => net.pinNet(part.id, pin) });
    for (const p of fp.pads) onBoardNets.add(net.pinNet(part.id, p.pin));
  }
  // Off-board connections: the EV-1 pins whose nets reach a footprint become one header (one pad per net).
  const boards = doc.parts.filter((p) => p.type === 'ev1');
  const seen = new Map<number, string>();
  boards.forEach((b, bi) => {
    for (const pin of CATALOG.ev1.pins) {
      const n = net.pinNet(b.id, pin.id);
      if (n < 0 || !onBoardNets.has(n) || seen.has(n)) continue;
      seen.set(n, `${boards.length > 1 ? `#${bi + 1} ` : ''}${pin.name}`);
    }
  });
  if (seen.size) {
    const nets = [...seen.keys()];
    const fp = headerFootprint([...seen.values()]);
    out.push({ key: HEADER_KEY, ref: 'J1', label: 'EV-1', fp, pinNet: (pin) => nets[Number(pin.slice(1)) - 1] });
  }
  return out;
}

const rotXY = (x: number, y: number, rot: Rot): XY => rotatePt([x, y], rot) as XY;
/** Footprint-local point to board coordinates: a part on the bottom side is mirrored (x → −x) before it is rotated. */
export function fpWorld(place: PcbPlace, x: number, y: number): XY {
  const [dx, dy] = rotXY(place.side === 'B' ? -x : x, y, place.rot);
  return [r3(place.x + dx), r3(place.y + dy)];
}

/** Place the footprints that have no position yet in free rows inside the board (returns the same pcb if none). */
export function withPlacements(doc: CircuitDoc, pcb: PcbDoc): PcbDoc {
  const fps = footprints(doc);
  const missing = fps.filter((f) => !pcb.place[f.key]);
  const keys = new Set(fps.map((f) => f.key));
  const stale = Object.keys(pcb.place).filter((k) => !keys.has(k));
  if (!missing.length && !stale.length) return pcb;
  const place: Record<string, PcbPlace> = {};
  for (const [k, v] of Object.entries(pcb.place)) if (keys.has(k)) place[k] = v;
  const taken = fps.filter((f) => place[f.key]).map((f) => worldBox(f.fp.box, place[f.key]));
  let x = 3, y = 3, row = 0;
  for (const f of missing) {
    const [bx0, by0, bx1, by1] = f.fp.box;
    const w = bx1 - bx0, h = by1 - by0;
    for (let tries = 0; tries < 400; tries++) {
      if (x + w > pcb.w - 2 && x > 3) { x = 3; y += row + 2; row = 0; }
      const p: PcbPlace = { x: snap(x - bx0), y: snap(y - by0), rot: 0 };
      const box = worldBox(f.fp.box, p);
      if (!taken.some((t) => overlaps(t, box, 0.5))) { place[f.key] = p; taken.push(box); x += w + 2; row = Math.max(row, h); break; }
      x += PCB_GRID * 2;
    }
    if (!place[f.key]) place[f.key] = { x: snap(3 - bx0), y: snap(pcb.h + 5 - by0), rot: 0 };
  }
  return { ...pcb, place };
}

export function worldBox(b: [number, number, number, number], p: PcbPlace): [number, number, number, number] {
  const m = p.side === 'B' ? -1 : 1;
  const a = rotXY(m * b[0], b[1], p.rot), c = rotXY(m * b[2], b[3], p.rot);
  return [r3(p.x + Math.min(a[0], c[0])), r3(p.y + Math.min(a[1], c[1])), r3(p.x + Math.max(a[0], c[0])), r3(p.y + Math.max(a[1], c[1]))];
}
export const overlaps = (a: number[], b: number[], m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;

/** The board as drawn: footprints with world pads (placement must exist; see `withPlacements`). */
export function buildBoard(doc: CircuitDoc, pcb: PcbDoc): Board {
  const fps: BoardFp[] = [];
  const pads: BoardPad[] = [];
  const netNames = new Map<number, string>();
  for (const f of footprints(doc)) {
    const place = pcb.place[f.key];
    if (!place) continue;
    const side: Layer = place.side === 'B' ? 'B' : 'F';
    const bp: BoardPad[] = f.fp.pads.map((p) => {
      const [X, Y] = fpWorld(place, p.x, p.y);
      const swap = place.rot === 90 || place.rot === 270;
      const net = f.pinNet(p.pin);
      if (net >= 0 && !netNames.has(net)) netNames.set(net, `${f.ref}.${p.num}`);
      return { ...p, key: f.key, ref: f.ref, net, X, Y, W: swap ? p.h : p.w, H: swap ? p.w : p.h, layers: p.smd ? [side] : ['F', 'B'] };
    });
    fps.push({ key: f.key, ref: f.ref, label: f.label, fp: f.fp, place, side, pads: bp, box: worldBox(f.fp.box, place), part: f.part });
    pads.push(...bp);
  }
  // Header pads carry the EV-1 pin names (GND, 5V, D13…): the best names for their nets.
  for (const p of pads) if (p.key === HEADER_KEY && p.net >= 0) netNames.set(p.net, p.name);
  const pours: BoardPour[] = (pcb.pours ?? []).map((q) => {
    const anchor = pads.find((p) => p.key === q.net.key && p.pin === q.net.pin);
    const e = pcb.rules.edge;
    return { pour: q, net: anchor && anchor.net >= 0 ? anchor.net : -1, outline: clipRect(q.pts, e, e, pcb.w - e, pcb.h - e), clearance: q.clearance ?? Math.max(pcb.rules.clearance, POUR_CLEARANCE) };
  });
  return { pcb, fps, pads, netNames, vias: pcb.vias ?? [], pours, holes: mountHoles(pcb) };
}

/** Sutherland–Hodgman clip of a polygon to an axis-aligned rectangle. */
export function clipRect(pts: XY[], x0: number, y0: number, x1: number, y1: number): XY[] {
  let out = pts.slice();
  const edgesR: [(p: XY) => boolean, (a: XY, b: XY) => XY][] = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]],
  ];
  for (const [inside, cut] of edgesR) {
    const src = out;
    out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[(i + src.length - 1) % src.length], b = src[i];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) return [];
  }
  return out.map(([x, y]) => [r3(x), r3(y)] as XY);
}
const r3 = (v: number) => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------------ geometry
type Capsule = { k: 'cap'; a: XY; b: XY; r: number };
type Poly = { k: 'poly'; pts: XY[] };
export type Shape = Capsule | Poly;

export function padShape(p: BoardPad): Shape {
  if (p.shape === 'rect') return { k: 'poly', pts: [[p.X - p.W / 2, p.Y - p.H / 2], [p.X + p.W / 2, p.Y - p.H / 2], [p.X + p.W / 2, p.Y + p.H / 2], [p.X - p.W / 2, p.Y + p.H / 2]] };
  if (p.shape === 'oval' && p.W !== p.H) {
    const r = Math.min(p.W, p.H) / 2, d = Math.abs(p.W - p.H) / 2;
    return p.W > p.H ? { k: 'cap', a: [p.X - d, p.Y], b: [p.X + d, p.Y], r } : { k: 'cap', a: [p.X, p.Y - d], b: [p.X, p.Y + d], r };
  }
  return { k: 'cap', a: [p.X, p.Y], b: [p.X, p.Y], r: p.W / 2 };
}
const sub = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]];
const dot = (a: XY, b: XY) => a[0] * b[0] + a[1] * b[1];
const cross = (a: XY, b: XY) => a[0] * b[1] - a[1] * b[0];
export function ptSeg(p: XY, a: XY, b: XY): number {
  const ab = sub(b, a), l2 = dot(ab, ab);
  const t = l2 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * ab[0], p[1] - a[1] - t * ab[1]);
}
function segsCross(a: XY, b: XY, c: XY, d: XY): boolean {
  const d1 = cross(sub(b, a), sub(c, a)), d2 = cross(sub(b, a), sub(d, a)), d3 = cross(sub(d, c), sub(a, c)), d4 = cross(sub(d, c), sub(b, c));
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
export function segSeg(a: XY, b: XY, c: XY, d: XY): number {
  if (segsCross(a, b, c, d)) return 0;
  return Math.min(ptSeg(a, c, d), ptSeg(b, c, d), ptSeg(c, a, b), ptSeg(d, a, b));
}
export function inPoly(p: XY, pts: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const edges = (pts: XY[]) => pts.map((p, i) => [p, pts[(i + 1) % pts.length]] as [XY, XY]);
/** Gap between two copper shapes (≤ 0 when they touch or overlap). */
export function gap(s: Shape, t: Shape): number {
  if (s.k === 'cap' && t.k === 'cap') return segSeg(s.a, s.b, t.a, t.b) - s.r - t.r;
  if (s.k === 'poly' && t.k === 'cap') return gap(t, s);
  if (s.k === 'cap' && t.k === 'poly') {
    if (inPoly(s.a, t.pts) || inPoly(s.b, t.pts)) return -s.r;
    return Math.min(...edges(t.pts).map(([c, d]) => segSeg(s.a, s.b, c, d))) - s.r;
  }
  const P = s as Poly, Q = t as Poly;
  if (P.pts.some((p) => inPoly(p, Q.pts)) || Q.pts.some((p) => inPoly(p, P.pts))) return 0;
  let m = Infinity;
  for (const [a, b] of edges(P.pts)) for (const [c, d] of edges(Q.pts)) m = Math.min(m, segSeg(a, b, c, d));
  return m;
}
/** Does the shape contain the point? */
export function contains(s: Shape, p: XY): boolean {
  return s.k === 'cap' ? ptSeg(p, s.a, s.b) <= s.r + 1e-6 : inPoly(p, s.pts) || edges(s.pts).some(([a, b]) => ptSeg(p, a, b) < 1e-6);
}
export function extent(s: Shape): [number, number, number, number] {
  const pts = s.k === 'cap' ? [s.a, s.b] : s.pts, r = s.k === 'cap' ? s.r : 0;
  return [Math.min(...pts.map((q) => q[0])) - r, Math.min(...pts.map((q) => q[1])) - r, Math.max(...pts.map((q) => q[0])) + r, Math.max(...pts.map((q) => q[1])) + r];
}

// ------------------------------------------------------------------ connectivity
class DSU {
  p: number[];
  constructor(n: number) { this.p = Array.from({ length: n }, (_, i) => i); }
  find(i: number): number { while (this.p[i] !== i) { this.p[i] = this.p[this.p[i]]; i = this.p[i]; } return i; }
  union(a: number, b: number) { this.p[this.find(a)] = this.find(b); }
  add(): number { this.p.push(this.p.length); return this.p.length - 1; }
}

/** What a pour keeps clear of: the copper of other nets, holes and keep-outs, each grown by `grow`. */
export interface Knockout { s: Shape; grow: number }
/** The raster used to find which copper a pour touches (cells of `res` mm; 0 = empty, else component label). */
export interface PourFill { res: number; x0: number; y0: number; cols: number; rows: number; label: Int32Array; islands: number; components: number }

export interface Connectivity {
  /** Component of each pad, track (index pads.length + i) and via (index pads.length + tracks.length + i). */
  comp: (i: number) => number;
  /** Net of each track (−1: touches no pad; −2: joins pads of different nets). */
  trackNet: number[];
  /** Net of each via, the same way. */
  viaNet: number[];
  /** Track ends and vias that touch nothing. */
  dangling: { track: string; at: XY }[];
  /** Connections still to route: [pad a, pad b] pairs of the same net in different components (minimum spanning). */
  ratsnest: [BoardPad, BoardPad][];
  /** One raster per pour (same order as `board.pours`); null for a pour without a net or outline. */
  fills: (PourFill | null)[];
}

export const viaShape = (v: PcbVia): Shape => ({ k: 'cap', a: [v.x, v.y], b: [v.x, v.y], r: v.d / 2 });
const trackSegs = (pts: XY[], w: number): Shape[] => pts.slice(1).map((q, k) => ({ k: 'cap', a: pts[k], b: q, r: w / 2 }));

/** Knock-outs of a pour: other-net pads, tracks and vias on its layer, mounting holes and keep-outs that exclude pours. */
export function pourKnockouts(b: Board, bp: BoardPour, netOfTrack: (i: number) => number, netOfVia: (i: number) => number, extra: { layer: Layer; net: number; pts: XY[] }[] = []): Knockout[] {
  const out: Knockout[] = [];
  const L = bp.pour.layer, c = bp.clearance;
  for (const p of b.pads) if (p.layers.includes(L) && (p.net !== bp.net || p.net < 0)) out.push({ s: padShape(p), grow: c });
  b.pcb.tracks.forEach((t, i) => { if (t.layer === L && netOfTrack(i) !== bp.net) for (const sg of trackSegs(t.pts, t.w)) out.push({ s: sg, grow: c }); });
  b.vias.forEach((v, i) => { if (netOfVia(i) !== bp.net) out.push({ s: viaShape(v), grow: c }); });
  for (const e of extra) if (e.layer === L && e.net !== bp.net) out.push({ s: { k: 'poly', pts: e.pts }, grow: c });
  for (const [x, y] of b.holes) out.push({ s: { k: 'cap', a: [x, y], b: [x, y], r: MOUNT_HOLE.drill / 2 }, grow: c });
  for (const k of b.pcb.keepouts ?? []) if (k.pours && k.layers.includes(L)) out.push({ s: { k: 'poly', pts: k.pts }, grow: 0 });
  return out;
}

/** Rasterise a pour: cells inside its outline and clear of every knock-out, labelled by connected component. */
export function rasterPour(bp: BoardPour, kos: Knockout[]): PourFill | null {
  if (bp.outline.length < 3) return null;
  const xs = bp.outline.map((q) => q[0]), ys = bp.outline.map((q) => q[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, hh = Math.max(...ys) - y0;
  const res = Math.max(0.1, Math.sqrt((w * hh) / 200000));
  const cols = Math.max(1, Math.ceil(w / res)), rows = Math.max(1, Math.ceil(hh / res));
  const fill = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (inPoly([x0 + (i + 0.5) * res, y0 + (j + 0.5) * res], bp.outline)) fill[j * cols + i] = 1;
  for (const k of kos) {
    const [ex0, ey0, ex1, ey1] = extent(k.s);
    const i0 = Math.max(0, Math.floor((ex0 - k.grow - x0) / res)), i1 = Math.min(cols - 1, Math.ceil((ex1 + k.grow - x0) / res));
    const j0 = Math.max(0, Math.floor((ey0 - k.grow - y0) / res)), j1 = Math.min(rows - 1, Math.ceil((ey1 + k.grow - y0) / res));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const idx = j * cols + i;
      if (!fill[idx]) continue;
      const c: XY = [x0 + (i + 0.5) * res, y0 + (j + 0.5) * res];
      // Half a cell of margin: a cell is kept only when all of it clears the knock-out.
      if (gap({ k: 'cap', a: c, b: c, r: res * 0.71 }, k.s) < k.grow) fill[idx] = 0;
    }
  }
  const label = new Int32Array(cols * rows);
  let comps = 0;
  const stack: number[] = [];
  for (let s0 = 0; s0 < fill.length; s0++) {
    if (!fill[s0] || label[s0]) continue;
    label[s0] = ++comps;
    stack.push(s0);
    while (stack.length) {
      const q = stack.pop()!, qi = q % cols, qj = (q - qi) / cols;
      const nb = [qi > 0 ? q - 1 : -1, qi < cols - 1 ? q + 1 : -1, qj > 0 ? q - cols : -1, qj < rows - 1 ? q + cols : -1];
      for (const n of nb) if (n >= 0 && fill[n] && !label[n]) { label[n] = comps; stack.push(n); }
    }
  }
  return { res, x0, y0, cols, rows, label, islands: 0, components: comps };
}
/** Component labels of the filled cells a shape covers. */
function fillTouches(f: PourFill, sh: Shape): Set<number> {
  const out = new Set<number>();
  const [ex0, ey0, ex1, ey1] = extent(sh);
  const i0 = Math.max(0, Math.floor((ex0 - f.x0) / f.res)), i1 = Math.min(f.cols - 1, Math.floor((ex1 - f.x0) / f.res));
  const j0 = Math.max(0, Math.floor((ey0 - f.y0) / f.res)), j1 = Math.min(f.rows - 1, Math.floor((ey1 - f.y0) / f.res));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const l = f.label[j * f.cols + i];
    if (!l) continue;
    const c: XY = [f.x0 + (i + 0.5) * f.res, f.y0 + (j + 0.5) * f.res];
    if (gap({ k: 'cap', a: c, b: c, r: f.res * 0.5 }, sh) <= 0) out.add(l);
  }
  return out;
}

export function connectivity(b: Board): Connectivity {
  const { pads, vias } = b, tracks = b.pcb.tracks;
  const n = pads.length, nt = tracks.length, nv = vias.length;
  const dsu = new DSU(n + nt + nv);
  const shapes = pads.map(padShape);
  const touching = new Set<string>();
  const viaUsed = new Set<number>();
  tracks.forEach((t, ti) => {
    for (const q of t.pts) shapes.forEach((s, pi) => { if (pads[pi].layers.includes(t.layer) && contains(s, q)) { dsu.union(pi, n + ti); touching.add(`${ti}:${q[0]},${q[1]}`); } });
    vias.forEach((v, vi) => {
      const ends = t.pts.filter((q) => Math.hypot(q[0] - v.x, q[1] - v.y) <= v.d / 2 + 1e-6);
      const through = t.pts.some((q, k) => k > 0 && ptSeg([v.x, v.y], t.pts[k - 1], q) < 1e-3);
      if (ends.length || through) { dsu.union(n + ti, n + nt + vi); viaUsed.add(vi); for (const q of ends) touching.add(`${ti}:${q[0]},${q[1]}`); }
    });
  });
  vias.forEach((v, vi) => shapes.forEach((s, pi) => { if (contains(s, [v.x, v.y])) { dsu.union(pi, n + nt + vi); viaUsed.add(vi); } }));
  // Tracks on the same layer join where an end or bend point lies on the other track's centre line.
  tracks.forEach((t, i) => tracks.forEach((u, j) => {
    if (i >= j || t.layer !== u.layer) return;
    const meets = t.pts.some((q) => u.pts.some((r, k) => k > 0 && ptSeg(q, u.pts[k - 1], r) < 1e-3)) || u.pts.some((q) => t.pts.some((r, k) => k > 0 && ptSeg(q, t.pts[k - 1], r) < 1e-3));
    if (meets) { dsu.union(n + i, n + j); for (const q of [t.pts[0], t.pts.at(-1)!]) if (u.pts.some((r, k) => k > 0 && ptSeg(q, u.pts[k - 1], r) < 1e-3)) touching.add(`${i}:${q[0]},${q[1]}`); for (const q of [u.pts[0], u.pts.at(-1)!]) if (t.pts.some((r, k) => k > 0 && ptSeg(q, t.pts[k - 1], r) < 1e-3)) touching.add(`${j}:${q[0]},${q[1]}`); }
  }));
  const netsOf = () => {
    const compNets = new Map<number, Set<number>>();
    pads.forEach((p, i) => { const c = dsu.find(i); if (!compNets.has(c)) compNets.set(c, new Set()); if (p.net >= 0) compNets.get(c)!.add(p.net); });
    const netOf = (i: number) => { const s = compNets.get(dsu.find(i)); return !s || !s.size ? -1 : s.size > 1 ? -2 : [...s][0]; };
    return { track: tracks.map((_, ti) => netOf(n + ti)), via: vias.map((_, vi) => netOf(n + nt + vi)) };
  };
  // Pours: the copper of the pour's net that a filled area touches is joined through it.
  let nets = netsOf();
  const fills: (PourFill | null)[] = [];
  if (b.pours.length) {
    for (const bp of b.pours) {
      if (bp.net < 0) { fills.push(null); continue; }
      const f = rasterPour(bp, pourKnockouts(b, bp, (i) => nets.track[i], (i) => nets.via[i]));
      fills.push(f);
      if (!f) continue;
      const nodeOf = new Map<number, number>();
      const join = (item: number, sh: Shape) => { for (const l of fillTouches(f, sh)) { if (!nodeOf.has(l)) nodeOf.set(l, dsu.add()); dsu.union(item, nodeOf.get(l)!); } };
      pads.forEach((p, i) => { if (p.net === bp.net && p.layers.includes(bp.pour.layer)) join(i, shapes[i]); });
      tracks.forEach((t, ti) => {
        if (t.layer !== bp.pour.layer || nets.track[ti] === -2 || (nets.track[ti] >= 0 && nets.track[ti] !== bp.net)) return;
        const before = nodeOf.size;
        for (const sg of trackSegs(t.pts, t.w)) join(n + ti, sg);
        if (nodeOf.size !== before || [...nodeOf.values()].some((nd) => dsu.find(nd) === dsu.find(n + ti))) for (const q of [t.pts[0], t.pts.at(-1)!]) if (fillTouches(f, { k: 'cap', a: q, b: q, r: t.w / 2 }).size) touching.add(`${ti}:${q[0]},${q[1]}`);
      });
      vias.forEach((v, vi) => { if (nets.via[vi] === bp.net || nets.via[vi] === -1) { const before = fillTouches(f, viaShape(v)); if (before.size) { join(n + nt + vi, viaShape(v)); viaUsed.add(vi); } } });
      f.islands = f.components - nodeOf.size;
    }
    nets = netsOf();
  }
  const dangling: Connectivity['dangling'] = [];
  tracks.forEach((t, ti) => { for (const q of [t.pts[0], t.pts.at(-1)!]) if (!touching.has(`${ti}:${q[0]},${q[1]}`)) dangling.push({ track: t.id, at: q }); });
  vias.forEach((v, vi) => { if (!viaUsed.has(vi)) dangling.push({ track: v.id, at: [v.x, v.y] }); });
  // Ratsnest: per net, join components with the shortest pad-to-pad links (Kruskal).
  const byNet = new Map<number, number[]>();
  pads.forEach((p, i) => { if (p.net >= 0) byNet.set(p.net, [...(byNet.get(p.net) ?? []), i]); });
  const ratsnest: [BoardPad, BoardPad][] = [];
  const rd = new DSU(n);
  // Pads already joined by copper share a component in `dsu`; mirror that into `rd`.
  const firstOf = new Map<number, number>();
  pads.forEach((_, i) => { const c = dsu.find(i); if (firstOf.has(c)) rd.union(i, firstOf.get(c)!); else firstOf.set(c, i); });
  for (const idx of byNet.values()) {
    if (idx.length < 2) continue;
    const edgesN: [number, number, number][] = [];
    for (let a = 0; a < idx.length; a++) for (let c = a + 1; c < idx.length; c++) edgesN.push([Math.hypot(pads[idx[a]].X - pads[idx[c]].X, pads[idx[a]].Y - pads[idx[c]].Y), idx[a], idx[c]]);
    edgesN.sort((x, y) => x[0] - y[0]);
    for (const [, a, c] of edgesN) if (rd.find(a) !== rd.find(c)) { rd.union(a, c); ratsnest.push([pads[a], pads[c]]); }
  }
  return { comp: (i) => dsu.find(i), trackNet: nets.track, viaNet: nets.via, dangling, ratsnest, fills };
}

// ------------------------------------------------------------------ teardrops
export interface Teardrop { layer: Layer; net: number; pts: XY[] }
/** Straight teardrops where a track ends in a pad or via wider than itself (generated when `pcb.teardrops` is on). */
export function teardrops(b: Board, con: Connectivity): Teardrop[] {
  if (!b.pcb.teardrops) return [];
  const out: Teardrop[] = [];
  b.pcb.tracks.forEach((t, ti) => {
    for (const [e, nx] of [[t.pts[0], t.pts[1]], [t.pts.at(-1)!, t.pts.at(-2)!]] as [XY, XY][]) {
      let R = 0, net = con.trackNet[ti], C: XY | null = null;
      for (const p of b.pads) if (p.layers.includes(t.layer) && contains(padShape(p), e)) { R = Math.min(p.W, p.H) / 2; C = [p.X, p.Y]; net = p.net; break; }
      if (!C) b.vias.forEach((v, vi) => { if (!C && Math.hypot(e[0] - v.x, e[1] - v.y) <= v.d / 2 + 1e-6) { R = v.d / 2; C = [v.x, v.y]; net = con.viaNet[vi]; } });
      if (!C || t.w >= 1.8 * R) continue;
      const dx = nx[0] - C[0], dy = nx[1] - C[1], len = Math.hypot(dx, dy);
      const L = Math.min(len * 0.6, R * 2.2);
      if (L <= R * 1.1) continue;
      const u: XY = [dx / len, dy / len], nn: XY = [-u[1], u[0]];
      const P: XY = [C[0] + u[0] * L, C[1] + u[1] * L], a = R * 0.85, hw = t.w / 2;
      out.push({ layer: t.layer, net, pts: [[C[0] + nn[0] * a, C[1] + nn[1] * a], [P[0] + nn[0] * hw, P[1] + nn[1] * hw], [P[0] - nn[0] * hw, P[1] - nn[1] * hw], [C[0] - nn[0] * a, C[1] - nn[1] * a]].map(([x, y]) => [r3(x), r3(y)] as XY) });
    }
  });
  return out;
}

// ------------------------------------------------------------------ DRC
export type DrcKind = 'short' | 'clearance' | 'width' | 'edge' | 'outside' | 'overlap' | 'unrouted' | 'dangling' | 'keepout' | 'pourNet' | 'island';
export interface DrcItem { kind: DrcKind; at: XY; a: string; b?: string; value?: number }

export function drc(b: Board, con: Connectivity = connectivity(b)): DrcItem[] {
  const out: DrcItem[] = [];
  const { pcb, pads } = b, R = pcb.rules;
  const items: { s: Shape; net: number; layers: Layer[]; who: string; track?: number }[] = [];
  pads.forEach((p, i) => items.push({ s: padShape(p), net: p.net >= 0 ? p.net : -500000 - i, layers: p.layers, who: `${p.ref}.${p.num}` }));
  pcb.tracks.forEach((t, ti) => {
    const net = con.trackNet[ti] === -1 ? -1000 - ti : con.trackNet[ti];
    for (let k = 1; k < t.pts.length; k++) items.push({ s: { k: 'cap', a: t.pts[k - 1], b: t.pts[k], r: t.w / 2 }, net, layers: [t.layer], who: t.id, track: ti });
    if (t.w < R.minWidth - 1e-9) out.push({ kind: 'width', at: t.pts[0], a: t.id, value: t.w });
    if (con.trackNet[ti] === -2) out.push({ kind: 'short', at: t.pts[0], a: t.id });
  });
  b.vias.forEach((v, vi) => {
    const net = con.viaNet[vi] === -1 ? -200000 - vi : con.viaNet[vi];
    items.push({ s: viaShape(v), net, layers: ['F', 'B'], who: v.id });
    if (con.viaNet[vi] === -2) out.push({ kind: 'short', at: [v.x, v.y], a: v.id });
  });
  for (const td of teardrops(b, con)) items.push({ s: { k: 'poly', pts: td.pts }, net: td.net, layers: [td.layer], who: `td:${td.pts[0].join(',')}` });
  b.holes.forEach(([x, y], i) => items.push({ s: { k: 'cap', a: [x, y], b: [x, y], r: MOUNT_HOLE.drill / 2 }, net: -300000 - i, layers: ['F', 'B'], who: `H${i + 1}` }));
  const seen = new Set<string>();
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const A = items[i], B = items[j];
    if (A.net === B.net && A.net !== -2) continue;
    if (A.track !== undefined && A.track === B.track) continue;
    if (!A.layers.some((l) => B.layers.includes(l))) continue;
    const ea = extent(A.s), eb = extent(B.s);
    if (!overlaps(ea, eb, R.clearance)) continue;
    const g = gap(A.s, B.s);
    if (g >= R.clearance - 1e-6) continue;
    // A teardrop that touches another net is reported on its track, not twice.
    const wa = A.who.startsWith('td:') ? 'teardrop' : A.who, wb = B.who.startsWith('td:') ? 'teardrop' : B.who;
    const key = [wa, wb].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ kind: g <= 1e-9 ? 'short' : 'clearance', at: [(ea[0] + ea[2] + eb[0] + eb[2]) / 4, (ea[1] + ea[3] + eb[1] + eb[3]) / 4], a: wa, b: wb, value: Math.max(0, g) });
  }
  const edgeSeen = new Set<string>();
  for (const it of items) {
    if (/^H\d+$/.test(it.who)) continue;
    const [x0, y0, x1, y1] = extent(it.s);
    const d = Math.min(x0, y0, pcb.w - x1, pcb.h - y1);
    const who = it.who.startsWith('td:') ? 'teardrop' : it.who;
    if (d < R.edge - 1e-6 && d >= 0 && !edgeSeen.has(who)) { edgeSeen.add(who); out.push({ kind: 'edge', at: [(x0 + x1) / 2, (y0 + y1) / 2], a: who, value: d }); }
  }
  for (const f of b.fps) {
    const [x0, y0, x1, y1] = f.box;
    if (x0 < 0 || y0 < 0 || x1 > pcb.w || y1 > pcb.h) out.push({ kind: 'outside', at: [(x0 + x1) / 2, (y0 + y1) / 2], a: f.ref });
  }
  // Parts overlap only when they are on the same side (an SMD part may sit under a through-hole one on the other side).
  for (let i = 0; i < b.fps.length; i++) for (let j = i + 1; j < b.fps.length; j++) {
    const A = b.fps[i], B = b.fps[j];
    if (A.side !== B.side && (A.fp.smd || B.fp.smd)) continue;
    if (overlaps(A.box, B.box)) out.push({ kind: 'overlap', at: [(A.box[0] + A.box[2]) / 2, (A.box[1] + A.box[3]) / 2], a: A.ref, b: B.ref });
  }
  for (const k of pcb.keepouts ?? []) {
    const poly: Shape = { k: 'poly', pts: k.pts };
    if (k.tracks) for (const t of pcb.tracks) {
      if (!k.layers.includes(t.layer)) continue;
      const hit = trackSegs(t.pts, t.w).find((sg) => gap(sg, poly) <= 1e-9);
      if (hit && hit.k === 'cap') out.push({ kind: 'keepout', at: [(hit.a[0] + hit.b[0]) / 2, (hit.a[1] + hit.b[1]) / 2], a: t.id, b: k.id });
    }
    if (k.vias) for (const v of b.vias) if (gap(viaShape(v), poly) <= 1e-9) out.push({ kind: 'keepout', at: [v.x, v.y], a: v.id, b: k.id });
  }
  b.pours.forEach((bp, i) => {
    const c = bp.pour.pts[0];
    if (bp.net < 0) out.push({ kind: 'pourNet', at: c, a: bp.pour.id });
    else if (con.fills[i] && con.fills[i]!.islands > 0) out.push({ kind: 'island', at: c, a: bp.pour.id, value: con.fills[i]!.islands });
  });
  for (const [p, q] of con.ratsnest) out.push({ kind: 'unrouted', at: [(p.X + q.X) / 2, (p.Y + q.Y) / 2], a: `${p.ref}.${p.num}`, b: `${q.ref}.${q.num}` });
  for (const d of con.dangling) out.push({ kind: 'dangling', at: d.at, a: d.track });
  return out;
}
