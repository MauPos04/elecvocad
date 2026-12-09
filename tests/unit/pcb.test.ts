import { describe, expect, it } from 'vitest';
import { createParser } from '@tracespace/parser';
import { EXAMPLES } from '../../src/circuits/examples';
import type { CircuitDoc, CPart, PartType } from '../../src/circuits/model';
import { validateCircuit } from '../../src/circuits/model';
import { buildBoard, connectivity, drc, emptyPcb, footprints, validatePcb, withPlacements, type PcbDoc } from '../../src/circuits/pcb/board';
import { withExamplePcb } from '../../src/circuits/pcb/example';
import { footprintOf, OFF_BOARD } from '../../src/circuits/pcb/footprints';
import { copperLayer, crc32, drillFile, fabricationFiles, maskLayer, outlineLayer, silkLayer, zipStore } from '../../src/circuits/pcb/gerber';
import { CATALOG, pinsOf } from '../../src/circuits/catalog';

const part = (type: PartType, props: CPart['props'] = {}): CPart => ({ id: `p-${type}`, type, x: 0, y: 0, rot: 0, props: { ...CATALOG[type].defaults, ...props } });
const example = (): CircuitDoc => withExamplePcb(EXAMPLES.find((e) => e.id === 'led')!.build());
const board = (d: CircuitDoc, pcb: PcbDoc = d.pcb!) => buildBoard(d, pcb);
type Node = { type: string; [k: string]: unknown };
const parse = (text: string) => { const p = createParser(); p.feed(text); return p.results() as unknown as { filetype: string; children: Node[] }; };

describe('F2-US-32.2 footprints follow the variants', () => {
  it('every on-board part has a footprint with one pad per pin, pin 1 square, drills 0.8–1.3 mm; off-board parts have none', () => {
    for (const t of Object.keys(CATALOG) as PartType[]) {
      const fp = footprintOf(part(t));
      if (OFF_BOARD.has(t)) { expect(fp, t).toBeNull(); continue; }
      expect(fp, t).not.toBeNull();
      // One pad per pin of this instance (DIP switch and pin header have a variable pin count since 1.6.0).
      expect(fp!.pads.map((p) => p.pin).sort(), t).toEqual(pinsOf(part(t)).map((p) => p.id).sort());
      expect(fp!.pads[0].shape, t).toBe('rect');
      for (const p of fp!.pads) { expect(p.drill, t).toBeGreaterThanOrEqual(0.8); expect(p.drill, t).toBeLessThanOrEqual(1.3); expect(Math.min(p.w, p.h) - p.drill, `${t} annular ring`).toBeGreaterThanOrEqual(0.6); }
      // Pads of one footprint never overlap each other.
      for (let i = 0; i < fp!.pads.length; i++) for (let j = i + 1; j < fp!.pads.length; j++) {
        const a = fp!.pads[i], b = fp!.pads[j];
        expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2, `${t} ${a.pin}/${b.pin}`).toBe(true);
      }
    }
  });
  it('resistor pitch by power rating: ⅛ W 7.62 mm … 2 W 20.32 mm', () => {
    const pitch = (w: number) => { const f = footprintOf(part('resistor', { watts: w }))!; return f.pads[1].x - f.pads[0].x; };
    expect([0.125, 0.25, 0.5, 1, 2].map(pitch)).toEqual([7.62, 10.16, 12.7, 15.24, 20.32]);
  });
  it('transistor pads follow the pinout; TO-220 pads are larger ovals', () => {
    const order = (pinout: string, pkg = 'to92') => footprintOf(part('npn', { pinout, pkg }))!.pads.slice().sort((a, b) => a.x - b.x).map((p) => p.pin).join('');
    expect(order('EBC')).toBe('ebc');
    expect(order('CBE')).toBe('cbe');
    expect(order('BCE')).toBe('bce');
    const big = footprintOf(part('nmos', { pkg: 'to220' }))!;
    expect(big.name).toBe('TO-220');
    expect(big.pads[0].drill).toBe(1.2);
  });
  it('capacitor pitch by can size; DIP rows 7.62 mm apart; push button 6.5 × 4.5 mm', () => {
    expect(footprintOf(part('capacitor', { farads: 10e-6, vmax: 25 }))!.pads[1].x).toBe(2.54); // Ø 6.3
    expect(footprintOf(part('capacitor', { farads: 1000e-6, vmax: 25 }))!.pads[1].x).toBe(5.08); // Ø 12.5
    const dip = footprintOf(part('shift595'))!;
    expect(dip.name).toBe('DIP-16');
    expect(new Set(dip.pads.map((p) => p.y))).toEqual(new Set([0, -7.62]));
    expect(dip.pads.find((p) => p.num === 9)!.x).toBe(17.78); // pin 9 sits above pin 8
    const sw = footprintOf(part('button'))!;
    expect(sw.pads.map((p) => [p.x, p.y])).toEqual([[0, 0], [6.5, 0], [0, 4.5], [6.5, 4.5]]);
  });
});

describe('F2-US-32.1 / 32.3 board from the circuit', () => {
  it('one footprint per part with a footprint, pads carry their nets; EV-1 nets become header J1', () => {
    const doc = EXAMPLES.find((e) => e.id === 'blink')!.build();
    const fps = footprints(doc);
    expect(fps.map((f) => f.ref).sort()).toEqual(['D1', 'J1', 'R1']);
    const j1 = fps.find((f) => f.ref === 'J1')!;
    expect(j1.fp.pads.map((p) => p.name).sort()).toEqual(['D13', 'GND']);
    const b = buildBoard(doc, withPlacements(doc, emptyPcb()));
    const nets = new Set(b.pads.map((p) => p.net));
    expect(nets.size).toBe(3); // D13–R, R–LED, LED–GND
    expect(connectivity(b).ratsnest).toHaveLength(3);
  });
  it('automatic placement puts every footprint inside the board without overlaps; removed parts drop out', () => {
    const doc = EXAMPLES.find((e) => e.id === 'shift595')!.build();
    const pcb = withPlacements(doc, { ...emptyPcb(), w: 120, h: 80 });
    const b = buildBoard(doc, pcb);
    expect(b.fps.length).toBe(footprints(doc).length);
    expect(drc(b).filter((d) => d.kind === 'outside' || d.kind === 'overlap')).toEqual([]);
    expect(pcb.place[b.fps[0].key].x % 1.27).toBeCloseTo(0, 6);
    const fewer = { ...doc, parts: doc.parts.filter((p) => p.id !== b.fps[0].key) };
    expect(Object.keys(withPlacements(fewer, pcb).place)).not.toContain(b.fps[0].key);
  });
  it('the pcb field is optional, validated, and survives a JSON round trip', () => {
    const plain = EXAMPLES.find((e) => e.id === 'led')!.build();
    expect(validateCircuit(JSON.parse(JSON.stringify(plain))).pcb).toBeUndefined();
    const d = example();
    expect(validateCircuit(JSON.parse(JSON.stringify(d))).pcb).toEqual(d.pcb);
    expect(() => validatePcb({ ...d.pcb, w: 5 })).toThrow(/size/);
    expect(() => validatePcb({ ...d.pcb, tracks: [{ id: 'x', layer: 'Z', w: 1, pts: [[0, 0], [1, 1]] }] })).toThrow(/track/);
    expect(() => validatePcb({ ...d.pcb, place: { a: { x: 0, y: 0, rot: 45 } } })).toThrow(/placement/);
  });
});

describe('F2-US-32.4 / 32.5 connectivity and DRC', () => {
  it('the example is routed and DRC clean', () => {
    const b = board(example());
    const c = connectivity(b);
    expect(c.ratsnest).toEqual([]);
    expect(c.dangling).toEqual([]);
    expect(drc(b, c)).toEqual([]);
  });
  it('removing a track brings its ratsnest line back as «unrouted»', () => {
    const d = example();
    const b = board(d, { ...d.pcb!, tracks: d.pcb!.tracks.slice(1) });
    const items = drc(b);
    expect(items.map((i) => i.kind)).toEqual(['unrouted']);
    expect([items[0].a, items[0].b].sort()).toEqual(['BT1.1', 'D1.1']);
  });
  it('a track that touches a pad of another net is a short; one that ends nowhere dangles', () => {
    const d = example();
    // From the LED anode straight through the cathode pad.
    const bad = { ...d.pcb!, tracks: [...d.pcb!.tracks, { id: 'x', layer: 'F' as const, w: 0.5, pts: [[10.16, 6.35], [12.7, 6.35]] as [number, number][] }] };
    expect(drc(board(d, bad)).some((i) => i.kind === 'short')).toBe(true);
    const loose = { ...d.pcb!, tracks: [...d.pcb!.tracks, { id: 'y', layer: 'B' as const, w: 0.5, pts: [[3, 3], [3, 8]] as [number, number][] }] };
    const it = drc(board(d, loose));
    expect(it.filter((i) => i.kind === 'dangling').map((i) => i.a)).toEqual(['y', 'y']);
  });
  it('clearance, width, edge, outside and overlap rules', () => {
    const d = example();
    const p = d.pcb!;
    // A track 0.2 mm from the cathode pad (gap below 0.25 mm), on the same layer.
    const near = { ...p, tracks: [...p.tracks, { id: 'n', layer: 'F' as const, w: 0.3, pts: [[12.7, 7.2 + 0.15 + 0.2], [12.7, 12]] as [number, number][] }] };
    const cl = drc(board(d, near)).find((i) => i.kind === 'clearance');
    expect(cl?.value).toBeCloseTo(0.2, 3);
    expect(drc(board(d, { ...p, tracks: p.tracks.map((t) => ({ ...t, w: 0.2 })) })).filter((i) => i.kind === 'width')).toHaveLength(3);
    const keyR = Object.keys(p.place)[1];
    const moved = { ...p, place: { ...p.place, [keyR]: { ...p.place[keyR], y: 1.27 } } };
    expect(drc(board(d, moved)).some((i) => i.kind === 'edge' || i.kind === 'outside')).toBe(true);
    const onTop = { ...p, place: { ...p.place, [keyR]: { ...p.place[Object.keys(p.place)[0]] } } };
    expect(drc(board(d, onTop)).some((i) => i.kind === 'overlap')).toBe(true);
    expect(drc(board(d, { ...p, w: 20 })).some((i) => i.kind === 'outside')).toBe(true);
  });
});

describe('F2-US-32.6 Gerber and Excellon read back by an independent parser (@tracespace/parser, dev only)', () => {
  const b = board(example());
  const tools = (t: { children: Node[] }) => new Map(t.children.filter((n) => n.type === 'toolDefinition').map((n) => [n.code as string, n.shape as Record<string, number | string>]));
  const graphics = (t: { children: Node[] }) => {
    const out: { tool: string; kind: string; x: number; y: number }[] = [];
    let tool = '';
    for (const n of t.children) {
      if (n.type === 'toolChange') tool = n.code as string;
      if (n.type === 'graphic') { const c = n.coordinates as Record<string, string>; out.push({ tool, kind: n.graphic as string, x: Number(c.x) / 1e6, y: Number(c.y) / 1e6 }); }
    }
    return out;
  };
  it('copper: metric 4.6, one flash per pad with its shape and size, one draw per track segment with the track width', () => {
    for (const layer of ['F', 'B'] as const) {
      const t = parse(copperLayer(b, layer));
      expect(t.filetype).toBe('gerber');
      expect(t.children.find((n) => n.type === 'units')?.units).toBe('mm');
      expect(t.children.find((n) => n.type === 'coordinateFormat')?.format).toEqual([4, 6]);
      expect(t.children.at(-1)!.type).toBe('done');
      const ap = tools(t), g = graphics(t);
      const flashes = g.filter((x) => x.kind === 'shape');
      expect(flashes).toHaveLength(b.pads.length);
      for (const p of b.pads) {
        const f = flashes.find((x) => Math.abs(x.x - p.X) < 1e-6 && Math.abs(x.y - (b.pcb.h - p.Y)) < 1e-6);
        expect(f, `${p.ref}.${p.num}`).toBeDefined();
        const s = ap.get(f!.tool)!;
        expect(s.type).toBe(p.shape === 'rect' ? 'rectangle' : p.shape === 'oval' && p.W !== p.H ? 'obround' : 'circle');
        expect(s.type === 'circle' ? s.diameter : s.xSize).toBeCloseTo(p.W, 6);
      }
      const segs = g.filter((x) => x.kind === 'segment');
      const tracks = b.pcb.tracks.filter((tr) => tr.layer === layer);
      expect(segs).toHaveLength(tracks.reduce((s, tr) => s + tr.pts.length - 1, 0));
      for (const s of segs) expect(tracks.map((tr) => tr.w)).toContain(ap.get(s.tool)!.diameter);
    }
  });
  it('mask pads are 0.1 mm larger on each side; silkscreen draws; outline is the closed board rectangle', () => {
    const m = parse(maskLayer(b, 'F'));
    const sizes = [...tools(m).values()].map((s) => (s.type === 'circle' ? s.diameter : s.xSize) as number);
    expect(Math.min(...sizes)).toBeCloseTo(Math.min(...b.pads.map((p) => p.W)) + 0.2, 6);
    expect(graphics(m).filter((x) => x.kind === 'shape')).toHaveLength(b.pads.length);
    expect(graphics(parse(silkLayer(b))).filter((x) => x.kind === 'segment').length).toBeGreaterThan(20);
    const o = graphics(parse(outlineLayer(b)));
    // Gerber y grows up: the editor's top edge (y = 0) is at y = h in the file.
    expect(o.map((x) => [x.x, x.y])).toEqual([[0, 22], [34, 22], [34, 0], [0, 0], [0, 22]]);
    expect(o[0].kind).toBe('move');
  });
  it('drill: one hit per pad with the pad drill as tool diameter', () => {
    const t = parse(drillFile(b));
    expect(t.filetype).toBe('drill');
    expect(t.children.find((n) => n.type === 'units')?.units).toBe('mm');
    const ap = tools(t);
    let tool = '';
    const hits: { d: number; x: number; y: number }[] = [];
    for (const n of t.children) {
      if (n.type === 'toolChange') tool = n.code as string;
      if (n.type === 'graphic') { const c = n.coordinates as Record<string, string>; hits.push({ d: ap.get(tool)!.diameter as number, x: Number(c.x), y: Number(c.y) }); }
    }
    expect(hits).toHaveLength(b.pads.length);
    for (const p of b.pads) expect(hits.some((h) => h.d === p.drill && Math.abs(h.x - p.X) < 1e-3 && Math.abs(h.y - (b.pcb.h - p.Y)) < 1e-3), `${p.ref}.${p.num}`).toBe(true);
    expect(t.children.at(-1)!.type).toBe('done');
  });
  it('ZIP: seven stored files whose CRC-32 matches their contents', () => {
    const files = fabricationFiles(b, 'placa');
    const zip = zipStore(files);
    const dv = new DataView(zip.buffer);
    const end = zip.length - 22;
    expect(dv.getUint32(end, true)).toBe(0x06054b50);
    expect(dv.getUint16(end + 10, true)).toBe(7);
    let off = 0;
    const enc = new TextEncoder();
    for (const f of files) {
      expect(dv.getUint32(off, true)).toBe(0x04034b50);
      const n = dv.getUint16(off + 26, true), size = dv.getUint32(off + 18, true);
      expect(new TextDecoder().decode(zip.slice(off + 30, off + 30 + n))).toBe(f.name);
      const data = zip.slice(off + 30 + n, off + 30 + n + size);
      expect(dv.getUint32(off + 14, true)).toBe(crc32(enc.encode(f.text)));
      expect(crc32(data)).toBe(crc32(enc.encode(f.text)));
      off += 30 + n + size;
    }
    expect(crc32(enc.encode('123456789'))).toBe(0xcbf43926); // standard check value
  });
});
