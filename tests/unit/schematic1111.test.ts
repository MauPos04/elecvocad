import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../../src/circuits/examples';
import { TUTORIALS } from '../../src/circuits/tutorials';
import type { CircuitDoc, Pt } from '../../src/circuits/model';
import { GRID, layoutSchematic, type SchLayout, type SchSegment } from '../../src/circuits/ui/schematic';

// 1.11.1: the schematic view routes its wires around symbols and pins (F2-US-20.3).
const E = 1e-6;
type Box = [number, number, number, number];
const horiz = (s: SchSegment) => Math.abs(s.a[1] - s.b[1]) < E;
const span = (s: SchSegment): Box => [Math.min(s.a[0], s.b[0]), Math.min(s.a[1], s.b[1]), Math.max(s.a[0], s.b[0]), Math.max(s.a[1], s.b[1])];
/** Does an axis-aligned segment enter the open box (shrunk by `m`)? */
const enters = (s: SchSegment, b: Box, m = 0.05) => { const r = span(s); return r[0] < b[2] - m && r[2] > b[0] + m && r[1] < b[3] - m && r[3] > b[1] + m; };
const distTo = (p: Pt, s: SchSegment) => { const r = span(s); const x = Math.max(r[0], Math.min(r[2], p[0])), y = Math.max(r[1], Math.min(r[3], p[1])); return Math.hypot(p[0] - x, p[1] - y); };
const onSeg = (p: Pt, s: SchSegment) => distTo(p, s) < E;
const inBox = (p: Pt, b: Box, m = 0) => p[0] > b[0] - m && p[0] < b[2] + m && p[1] > b[1] - m && p[1] < b[3] + m;
const overlap = (b: Box, c: Box, m = 0.05) => b[0] < c[2] - m && b[2] > c[0] + m && b[1] < c[3] - m && b[3] > c[1] + m;

/** Every geometric rule the drawing must keep; returns the broken ones (empty when the layout is clean). */
export function problems(L: SchLayout): string[] {
  const out: string[] = [];
  const name = (part: string) => L.symbols.find((s) => s.part === part)?.type ?? part;
  for (const s of L.segments) {
    if (!horiz(s) && Math.abs(s.a[0] - s.b[0]) > E) out.push(`net ${s.net}: diagonal segment`);
    for (const sy of L.symbols) if (enters(s, sy.box)) out.push(`net ${s.net} crosses the body of ${sy.type} (${sy.part})`);
    for (const q of L.pins) if (q.net !== s.net && distTo(q.at, s) < 0.2) out.push(`net ${s.net} touches pin ${name(q.part)}.${q.pin} of net ${q.net}`);
    for (const g of L.glyphs) if (enters(s, g.box, 0)) out.push(`net ${s.net} crosses a ${g.kind} mark`);
    for (const t of L.segments) {
      if (t.net === s.net || t === s) continue;
      if (horiz(s) === horiz(t)) { const a = span(s), b = span(t); if (horiz(s) ? Math.abs(a[1] - b[1]) < E && Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > E : Math.abs(a[0] - b[0]) < E && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > E) out.push(`nets ${s.net} and ${t.net} run on top of each other`); }
      for (const p of [s.a, s.b]) if (onSeg(p, t)) out.push(`net ${s.net} ends on a wire of net ${t.net}`);
    }
  }
  for (const g of L.glyphs) {
    for (const q of L.pins) if (q.at !== g.at && inBox(q.at, g.box, 0.1) && !(q.at[0] === g.at[0] && q.at[1] === g.at[1])) out.push(`${g.kind} mark covers pin ${name(q.part)}.${q.pin}`);
    for (const sy of L.symbols) if (overlap(g.box, sy.box)) out.push(`${g.kind} mark overlaps ${sy.type} (${sy.part})`);
  }
  // Each routed net is one connected drawing that reaches all its pins.
  const nets = new Map<number, Pt[]>();
  for (const s of L.segments) nets.set(s.net, []);
  for (const [n] of nets) {
    const segs = L.segments.filter((s) => s.net === n), parent = segs.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    segs.forEach((s, i) => segs.forEach((t, j) => { if (i < j && (onSeg(s.a, t) || onSeg(s.b, t) || onSeg(t.a, s) || onSeg(t.b, s))) parent[find(i)] = find(j); }));
    const roots = new Set(segs.map((_, i) => find(i)));
    if (roots.size !== 1) out.push(`net ${n} is drawn in ${roots.size} pieces`);
    for (const q of L.pins.filter((p) => p.net === n)) if (!segs.some((s) => onSeg(q.at, s))) out.push(`pin ${name(q.part)}.${q.pin} of net ${n} is not reached`);
  }
  if (L.unrouted) out.push(`${L.unrouted} connections not routed`);
  return [...new Set(out)];
}

const docs: [string, () => CircuitDoc][] = [...EXAMPLES.map((e) => [`example ${e.id}`, e.build] as [string, () => CircuitDoc]), ...TUTORIALS.map((t) => [`tutorial ${t.id}`, () => t.build()] as [string, () => CircuitDoc])];

describe('F2-US-20.3 (1.11.1): schematic wires avoid symbols, pins and other nets', () => {
  it.each(docs)('%s', (_, build) => {
    const L = layoutSchematic(build());
    expect(problems(L)).toEqual([]);
    // Pins leave their symbol outwards: the wire that starts at a pin heads away from the body.
    for (const q of L.pins) {
      const s = L.segments.find((x) => (x.a[0] === q.at[0] && x.a[1] === q.at[1]) || (x.b[0] === q.at[0] && x.b[1] === q.at[1]));
      if (!s) continue;
      const other = s.a[0] === q.at[0] && s.a[1] === q.at[1] ? s.b : s.a;
      const d = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] }[q.dir];
      expect((other[0] - q.at[0]) * d[0] + (other[1] - q.at[1]) * d[1]).toBeGreaterThan(0);
    }
  });

  it('Blink: D13 is on the side of the EV-1 that faces the LED, only used board pins are shown, ground marks point away from the board', () => {
    const L = layoutSchematic(EXAMPLES.find((e) => e.id === 'blink')!.build());
    const ev1 = L.symbols.find((s) => s.type === 'ev1')!, led = L.symbols.find((s) => s.type === 'led')!;
    const d13 = L.pins.find((q) => q.part === ev1.part && q.pin === 'D13')!;
    expect(d13.dir).toBe((led.box[0] + led.box[2]) / 2 > (ev1.box[0] + ev1.box[2]) / 2 ? 'r' : 'l');
    // SDA/SCL are A4/A5 inside the board: with nothing on them they are not drawn (no loop around the box).
    for (const q of L.pins.filter((x) => x.part === ev1.part && x.pin !== 'D13')) expect(L.glyphs.some((g) => g.kind === 'gnd' && g.at === q.at)).toBe(true);
    expect(L.pins.some((q) => q.part === ev1.part && /^(SDA|SCL|A4|A5)$/.test(q.pin))).toBe(false);
    expect(L.segments.some((s) => s.net === d13.net && onSeg(d13.at, s))).toBe(true);
    for (const g of L.glyphs.filter((x) => x.kind === 'gnd')) expect(g.box[2] <= ev1.box[0] + E || g.box[0] >= ev1.box[2] - E || g.box[3] <= ev1.box[1] + E || g.box[1] >= ev1.box[3] - E).toBe(true);
    // Symbols sit on the routing grid.
    for (const s of L.symbols) { expect(Math.abs(s.ox / GRID - Math.round(s.ox / GRID))).toBeLessThan(E); expect(Math.abs(s.oy / GRID - Math.round(s.oy / GRID))).toBeLessThan(E); }
  });

  it('routing the largest example stays fast', () => {
    const t0 = performance.now();
    for (const e of EXAMPLES) layoutSchematic(e.build());
    expect(performance.now() - t0).toBeLessThan(5000);
  });
});
