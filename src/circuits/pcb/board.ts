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
import { HEADER_KEY, PCB_GRID, type Layer, type PcbDoc, type PcbPlace, type XY } from './doc';

export const snap = (v: number, g = PCB_GRID) => Math.round(Math.round(v / g) * g * 1000) / 1000;

export interface BoardPad extends FpPad { key: string; ref: string; net: number; X: number; Y: number; W: number; H: number }
export interface BoardFp { key: string; ref: string; label: string; fp: Footprint; place: PcbPlace; pads: BoardPad[]; box: [number, number, number, number]; part?: CPart }
export interface Board { pcb: PcbDoc; fps: BoardFp[]; pads: BoardPad[]; netNames: Map<number, string> }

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
  const a = rotXY(b[0], b[1], p.rot), c = rotXY(b[2], b[3], p.rot);
  return [r3(p.x + Math.min(a[0], c[0])), r3(p.y + Math.min(a[1], c[1])), r3(p.x + Math.max(a[0], c[0])), r3(p.y + Math.max(a[1], c[1]))];
}
const overlaps = (a: number[], b: number[], m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;

/** The board as drawn: footprints with world pads (placement must exist; see `withPlacements`). */
export function buildBoard(doc: CircuitDoc, pcb: PcbDoc): Board {
  const fps: BoardFp[] = [];
  const pads: BoardPad[] = [];
  const netNames = new Map<number, string>();
  for (const f of footprints(doc)) {
    const place = pcb.place[f.key];
    if (!place) continue;
    const bp: BoardPad[] = f.fp.pads.map((p) => {
      const [dx, dy] = rotXY(p.x, p.y, place.rot);
      const swap = place.rot === 90 || place.rot === 270;
      const net = f.pinNet(p.pin);
      if (net >= 0 && !netNames.has(net)) netNames.set(net, `${f.ref}.${p.num}`);
      return { ...p, key: f.key, ref: f.ref, net, X: r3(place.x + dx), Y: r3(place.y + dy), W: swap ? p.h : p.w, H: swap ? p.w : p.h };
    });
    fps.push({ key: f.key, ref: f.ref, label: f.label, fp: f.fp, place, pads: bp, box: worldBox(f.fp.box, place), part: f.part });
    pads.push(...bp);
  }
  return { pcb, fps, pads, netNames };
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
function inPoly(p: XY, pts: XY[]): boolean {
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
function extent(s: Shape): [number, number, number, number] {
  const pts = s.k === 'cap' ? [s.a, s.b] : s.pts, r = s.k === 'cap' ? s.r : 0;
  return [Math.min(...pts.map((q) => q[0])) - r, Math.min(...pts.map((q) => q[1])) - r, Math.max(...pts.map((q) => q[0])) + r, Math.max(...pts.map((q) => q[1])) + r];
}

// ------------------------------------------------------------------ connectivity
class DSU {
  p: number[];
  constructor(n: number) { this.p = Array.from({ length: n }, (_, i) => i); }
  find(i: number): number { while (this.p[i] !== i) { this.p[i] = this.p[this.p[i]]; i = this.p[i]; } return i; }
  union(a: number, b: number) { this.p[this.find(a)] = this.find(b); }
}

export interface Connectivity {
  /** Component of each pad and each track (index pads.length + i). */
  comp: (i: number) => number;
  /** Net of each track (−1: touches no pad; −2: joins pads of different nets). */
  trackNet: number[];
  /** Track ends that touch neither a pad nor another track. */
  dangling: { track: string; at: XY }[];
  /** Connections still to route: [pad a, pad b] pairs of the same net in different components (minimum spanning). */
  ratsnest: [BoardPad, BoardPad][];
}

export function connectivity(b: Board): Connectivity {
  const { pads } = b, tracks = b.pcb.tracks;
  const n = pads.length;
  const dsu = new DSU(n + tracks.length);
  const shapes = pads.map(padShape);
  const touching = new Set<string>();
  tracks.forEach((t, ti) => {
    for (const q of t.pts) shapes.forEach((s, pi) => { if (contains(s, q)) { dsu.union(pi, n + ti); touching.add(`${ti}:${q[0]},${q[1]}`); } });
  });
  // Tracks on the same layer join where an end or bend point lies on the other track's centre line.
  tracks.forEach((t, i) => tracks.forEach((u, j) => {
    if (i >= j || t.layer !== u.layer) return;
    const meets = t.pts.some((q) => u.pts.some((r, k) => k > 0 && ptSeg(q, u.pts[k - 1], r) < 1e-3)) || u.pts.some((q) => t.pts.some((r, k) => k > 0 && ptSeg(q, t.pts[k - 1], r) < 1e-3));
    if (meets) { dsu.union(n + i, n + j); for (const q of [t.pts[0], t.pts.at(-1)!]) if (u.pts.some((r, k) => k > 0 && ptSeg(q, u.pts[k - 1], r) < 1e-3)) touching.add(`${i}:${q[0]},${q[1]}`); for (const q of [u.pts[0], u.pts.at(-1)!]) if (t.pts.some((r, k) => k > 0 && ptSeg(q, t.pts[k - 1], r) < 1e-3)) touching.add(`${j}:${q[0]},${q[1]}`); }
  }));
  const compNets = new Map<number, Set<number>>();
  pads.forEach((p, i) => { const c = dsu.find(i); if (!compNets.has(c)) compNets.set(c, new Set()); if (p.net >= 0) compNets.get(c)!.add(p.net); });
  const trackNet = tracks.map((_, ti) => { const s = compNets.get(dsu.find(n + ti)); return !s || !s.size ? -1 : s.size > 1 ? -2 : [...s][0]; });
  const dangling: Connectivity['dangling'] = [];
  tracks.forEach((t, ti) => { for (const q of [t.pts[0], t.pts.at(-1)!]) if (!touching.has(`${ti}:${q[0]},${q[1]}`)) dangling.push({ track: t.id, at: q }); });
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
  return { comp: (i) => dsu.find(i), trackNet, dangling, ratsnest };
}

// ------------------------------------------------------------------ DRC
export type DrcKind = 'short' | 'clearance' | 'width' | 'edge' | 'outside' | 'overlap' | 'unrouted' | 'dangling';
export interface DrcItem { kind: DrcKind; at: XY; a: string; b?: string; value?: number }

export function drc(b: Board, con: Connectivity = connectivity(b)): DrcItem[] {
  const out: DrcItem[] = [];
  const { pcb, pads } = b, R = pcb.rules;
  const items: { s: Shape; net: number; layers: Layer[]; who: string; track?: number }[] = [];
  pads.forEach((p, i) => items.push({ s: padShape(p), net: p.net >= 0 ? p.net : -500000 - i, layers: ['F', 'B'], who: `${p.ref}.${p.num}` }));
  pcb.tracks.forEach((t, ti) => {
    const net = con.trackNet[ti] === -1 ? -1000 - ti : con.trackNet[ti];
    for (let k = 1; k < t.pts.length; k++) items.push({ s: { k: 'cap', a: t.pts[k - 1], b: t.pts[k], r: t.w / 2 }, net, layers: [t.layer], who: t.id, track: ti });
    if (t.w < R.minWidth - 1e-9) out.push({ kind: 'width', at: t.pts[0], a: t.id, value: t.w });
    if (con.trackNet[ti] === -2) out.push({ kind: 'short', at: t.pts[0], a: t.id });
  });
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
    const key = [A.who, B.who].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ kind: g <= 1e-9 ? 'short' : 'clearance', at: [(ea[0] + ea[2] + eb[0] + eb[2]) / 4, (ea[1] + ea[3] + eb[1] + eb[3]) / 4], a: A.who, b: B.who, value: Math.max(0, g) });
  }
  const edgeSeen = new Set<string>();
  for (const it of items) {
    const [x0, y0, x1, y1] = extent(it.s);
    const d = Math.min(x0, y0, pcb.w - x1, pcb.h - y1);
    if (d < R.edge - 1e-6 && d >= 0 && !edgeSeen.has(it.who)) { edgeSeen.add(it.who); out.push({ kind: 'edge', at: [(x0 + x1) / 2, (y0 + y1) / 2], a: it.who, value: d }); }
  }
  for (const f of b.fps) {
    const [x0, y0, x1, y1] = f.box;
    if (x0 < 0 || y0 < 0 || x1 > pcb.w || y1 > pcb.h) out.push({ kind: 'outside', at: [(x0 + x1) / 2, (y0 + y1) / 2], a: f.ref });
  }
  for (let i = 0; i < b.fps.length; i++) for (let j = i + 1; j < b.fps.length; j++) {
    if (overlaps(b.fps[i].box, b.fps[j].box)) out.push({ kind: 'overlap', at: [(b.fps[i].box[0] + b.fps[i].box[2]) / 2, (b.fps[i].box[1] + b.fps[i].box[3]) / 2], a: b.fps[i].ref, b: b.fps[j].ref });
  }
  for (const [p, q] of con.ratsnest) out.push({ kind: 'unrouted', at: [(p.X + q.X) / 2, (p.Y + q.Y) / 2], a: `${p.ref}.${p.num}`, b: `${q.ref}.${q.num}` });
  for (const d of con.dangling) out.push({ kind: 'dangling', at: d.at, a: d.track });
  return out;
}
