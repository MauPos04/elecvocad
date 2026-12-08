/**
 * 1.10.0 advanced PCB (ADR 0020): vias, pours, keep-outs, teardrops, mounting holes, SMD and bottom-side parts,
 * autorouter, pick-and-place and IPC-D-356, 3D board, enclosure from the outline, and boards saved before 1.10.0.
 */
import { describe, expect, it } from 'vitest';
import { createParser } from '@tracespace/parser';
import { Box3, Mesh } from 'three';
import { CATALOG, pinsOf } from '../../src/circuits/catalog';
import { EXAMPLES } from '../../src/circuits/examples';
import type { CircuitDoc, CPart, PartType } from '../../src/circuits/model';
import { validateCircuit } from '../../src/circuits/model';
import { autoroute } from '../../src/circuits/pcb/autoroute';
import { buildBoard, clipRect, connectivity, drc, emptyPcb, footprints, teardrops, validatePcb, withPlacements, type PcbDoc } from '../../src/circuits/pcb/board';
import { buildBoard3d, PCB_THICK } from '../../src/circuits/pcb/board3d';
import { generatePcbBox, pcbBoxDims } from '../../src/circuits/pcb/enclosure';
import { withExamplePcb } from '../../src/circuits/pcb/example';
import { withAdvancedPcb } from '../../src/circuits/pcb/example110';
import { ipcD356, ipcRecord, pickPlaceCsv, pickPlaceRows } from '../../src/circuits/pcb/fab';
import { footprintOf, SOIC } from '../../src/circuits/pcb/footprints';
import { copperLayer, drillFile, fabricationFiles, pasteLayer, silkLayer } from '../../src/circuits/pcb/gerber';
import { BJT_PKG, mountOf, mountsOf, pkgOf } from '../../src/circuits/variants';

const part = (type: PartType, props: CPart['props'] = {}): CPart => ({ id: `p-${type}`, type, x: 0, y: 0, rot: 0, props: { ...CATALOG[type].defaults, ...props } });
const ex = (id: string) => EXAMPLES.find((e) => e.id === id)!.build();
const adv = () => ex('pcbsmd');
const board = (d: CircuitDoc) => buildBoard(d, d.pcb!);
type Node = { type: string; [k: string]: unknown };
const parse = (text: string) => { const p = createParser(); p.feed(text); return p.results() as unknown as { filetype: string; children: Node[] }; };
const kinds = (d: CircuitDoc) => drc(board(d)).map((i) => i.kind);

/** The LED example board (1.5.0) with one more field. */
const ledBoard = (patch: Partial<PcbDoc> = {}): CircuitDoc => { const d = withExamplePcb(ex('led')); return { ...d, pcb: { ...d.pcb!, ...patch } }; };

describe('F2-US-43 vias join the two layers', () => {
  it('a top track, a via and a bottom track connect two pads; the via is plated in the drill file and on both coppers', () => {
    const d = ledBoard();
    const b0 = board(d);
    // Replace the bottom track tk3 (R1.2 → BT1.2) with a top run, a via and a bottom run.
    const [a, , c] = d.pcb!.tracks[2].pts;
    const via = { id: 'v1', x: 27.94, y: 11.43, d: 0.9, drill: 0.45 };
    const d2: CircuitDoc = { ...d, pcb: { ...d.pcb!, tracks: [...d.pcb!.tracks.slice(0, 2), { id: 'tA', layer: 'F', w: 0.5, pts: [a, [27.94, 11.43]] }, { id: 'tB', layer: 'B', w: 0.5, pts: [[27.94, 11.43], [27.94, 15.24], c] }], vias: [via] } };
    const b = board(d2);
    const con = connectivity(b);
    expect(con.ratsnest).toHaveLength(0);
    expect(con.viaNet[0]).toBe(con.trackNet[2]);
    expect(con.viaNet[0]).toBeGreaterThanOrEqual(0);
    expect(drc(b, con)).toEqual([]);
    // Without the via the bottom run dangles and the connection comes back.
    expect(connectivity(board({ ...d2, pcb: { ...d2.pcb!, vias: [] } })).ratsnest.length).toBe(1);
    const drill = parse(drillFile(b));
    const hits = drill.children.filter((n) => n.type === 'graphic');
    expect(hits).toHaveLength(b0.pads.length + 1);
    for (const l of ['F', 'B'] as const) expect(copperLayer(b, l)).toContain('X27940000Y10570000D03*');
  });
  it('a lonely via dangles; a via touching another net is a short', () => {
    const lonely = ledBoard({ vias: [{ id: 'v1', x: 5, y: 3, d: 0.9, drill: 0.45 }] });
    expect(kinds(lonely)).toContain('dangling');
    const d = ledBoard();
    const t = d.pcb!.tracks[1]; // R1 to D1
    const short = { ...d, pcb: { ...d.pcb!, vias: [{ id: 'v2', x: t.pts[0][0] + 1.5, y: t.pts[0][1], d: 0.9, drill: 0.45 }], tracks: [...d.pcb!.tracks, { id: 'tx', layer: 'B' as const, w: 0.5, pts: [[t.pts[0][0] + 1.5, t.pts[0][1]], [27.94, 6.35]] as [number, number][] }] } };
    expect(kinds(short)).toContain('short');
  });
});

describe('F2-US-44 copper pours', () => {
  it('the ground pour of the example joins the ground pads, keeps 0.4 mm from other nets and leaves no island', () => {
    const d = adv();
    const b = board(d);
    expect(b.pours).toHaveLength(1);
    const con = connectivity(b);
    expect(b.pours[0].net).toBeGreaterThanOrEqual(0);
    expect(con.fills[0]!.components).toBe(1);
    expect(con.fills[0]!.islands).toBe(0);
    expect(con.ratsnest).toHaveLength(0);
    expect(drc(b, con)).toEqual([]);
    // The outline is clipped to the board less the edge clearance.
    expect(b.pours[0].outline).toHaveLength(4);
    expect(b.pours[0].outline).toEqual(expect.arrayContaining([[0.5, 0.5], [45.5, 0.5], [45.5, 31.5], [0.5, 31.5]]));
  });
  it('a pour connects the pads of its net that it touches, even with no track', () => {
    const d = ledBoard();
    const neg = footprints(d).find((f) => f.ref === 'BT1')!;
    // Remove the bottom track to the battery's negative pad and pour the bottom with that net instead.
    const noTrack: CircuitDoc = { ...d, pcb: { ...d.pcb!, tracks: d.pcb!.tracks.slice(0, 2) } };
    expect(connectivity(board(noTrack)).ratsnest).toHaveLength(1);
    const poured: CircuitDoc = { ...noTrack, pcb: { ...noTrack.pcb!, pours: [{ id: 'p1', layer: 'B', net: { key: neg.key, pin: 'neg' }, pts: [[0, 0], [34, 0], [34, 22], [0, 22]] }] } };
    const con = connectivity(board(poured));
    expect(con.ratsnest).toHaveLength(0);
    expect(drc(board(poured), con)).toEqual([]);
    // Gerber: the pour is a region, cut by clear-polarity knock-outs, then the copper is drawn again.
    const g = copperLayer(board(poured), 'B');
    expect(g).toContain('G36*');
    expect(g.indexOf('%LPC*%')).toBeGreaterThan(g.indexOf('G37*'));
    expect(g.indexOf('%LPD*%', g.indexOf('%LPC*%'))).toBeGreaterThan(0);
    const t = parse(g);
    expect(t.children.at(-1)!.type).toBe('done');
    expect(t.children.filter((n) => n.type === 'graphic' && n.graphic === 'shape').length).toBeGreaterThanOrEqual(board(poured).pads.length);
  });
  it('a pour that is cut in two reports an island; a pour whose net pad is gone reports it', () => {
    const d = ledBoard();
    const neg = footprints(d).find((f) => f.ref === 'BT1')!;
    // A full-height track of another net on the same layer splits a small pour.
    const split: CircuitDoc = { ...d, pcb: { ...d.pcb!, pours: [{ id: 'p1', layer: 'F', net: { key: neg.key, pin: 'neg' }, pts: [[1, 17], [33, 17], [33, 21], [1, 21]] }], tracks: [...d.pcb!.tracks, { id: 'cut', layer: 'F', w: 1, pts: [[31, 0.6], [31, 21.4]] }] } };
    expect(kinds(split)).toContain('island');
    const orphan: CircuitDoc = { ...d, pcb: { ...d.pcb!, pours: [{ id: 'p1', layer: 'B', net: { key: 'gone', pin: 'x' }, pts: [[0, 0], [10, 0], [10, 10]] }] } };
    expect(kinds(orphan)).toContain('pourNet');
  });
  it('clipRect cuts a polygon to a rectangle', () => {
    const c = clipRect([[-5, -5], [5, -5], [5, 5], [-5, 5]], 0, 0, 10, 10);
    expect(c).toHaveLength(4);
    expect(c).toEqual(expect.arrayContaining([[0, 0], [5, 0], [5, 5], [0, 5]]));
    expect(clipRect([[20, 20], [30, 20], [25, 30]], 0, 0, 10, 10)).toEqual([]);
  });
});

describe('F2-US-45 keep-out areas', () => {
  it('a track or via inside a keep-out is reported; the autorouter goes around it', () => {
    const d = ledBoard({ keepouts: [{ id: 'k1', pts: [[14, 4], [16.5, 4], [16.5, 9], [14, 9]], layers: ['F', 'B'], tracks: true, vias: true, pours: true }] });
    expect(kinds(d)).toEqual(['keepout']); // tk2 (D1 to R1) runs through it
    const noTracks: CircuitDoc = { ...d, pcb: { ...d.pcb!, tracks: [] } };
    const r = autoroute(board(noTracks), { width: 0.5 });
    expect(r.failed).toEqual([]);
    const routed: CircuitDoc = { ...noTracks, pcb: { ...noTracks.pcb!, tracks: r.tracks, vias: r.vias } };
    expect(kinds(routed)).toEqual([]);
    // A keep-out for tracks only on the top layer leaves the bottom free.
    const topOnly = ledBoard({ keepouts: [{ id: 'k1', pts: [[26, 3], [30, 3], [30, 18], [26, 18]], layers: ['F'], tracks: true, vias: false, pours: false }] });
    expect(kinds(topOnly)).toEqual([]);
  });
});

describe('F2-US-46 teardrops and mounting holes', () => {
  it('teardrops join tracks to round pads and vias, stay DRC clean and go to the copper Gerber as regions', () => {
    const d = ledBoard({ teardrops: true });
    const b = board(d);
    const con = connectivity(b);
    const tds = teardrops(b, con);
    expect(tds.length).toBeGreaterThanOrEqual(4);
    for (const t of tds) expect(t.pts).toHaveLength(4);
    expect(drc(b, con)).toEqual([]);
    const f = copperLayer(b, 'F');
    expect(f.split('G36*').length - 1).toBe(tds.filter((t) => t.layer === 'F').length);
    expect(teardrops(board(ledBoard()), con)).toEqual([]);
  });
  it('mounting holes: four non-plated M3 holes 4 mm in from the corners, in their own drill file; copper must keep clear', () => {
    const d = ledBoard({ mountHoles: true });
    const b = board(d);
    expect(b.holes).toEqual([[4, 4], [30, 4], [30, 18], [4, 18]]);
    const files = fabricationFiles(b, 'placa').map((f) => f.name);
    expect(files).toContain('placa-NPTH.drl');
    const npth = parse(drillFile(b, false));
    expect(npth.children.filter((n) => n.type === 'graphic')).toHaveLength(4);
    expect(drillFile(b, false)).toContain('T1C3.200');
    // A board too small for holes gets none.
    expect(board({ ...d, pcb: { ...d.pcb!, w: 12, h: 12 } }).holes).toEqual([]);
    // The battery block next to a hole is too close.
    const near: CircuitDoc = { ...d, pcb: { ...d.pcb!, tracks: [...d.pcb!.tracks, { id: 'th', layer: 'F', w: 0.5, pts: [[2, 6], [6, 6]] }] } };
    expect(kinds(near)).toContain('clearance');
  });
});

describe('F2-US-47 autorouter', () => {
  const cases = ['led', 'transistor', 'timer555', 'chaser4017', 'seg7', 'bcd'];
  it.each(cases)('the %s example on an 80 × 60 mm board: every connection routed, DRC clean', (id) => {
    const d = ex(id);
    const pcb = withPlacements(d, { ...emptyPcb(), w: 80, h: 60 });
    const b = buildBoard(d, pcb);
    const before = connectivity(b).ratsnest.length;
    const r = autoroute(b, { width: 0.4 });
    expect(r.routed).toBe(before);
    expect(r.failed).toEqual([]);
    const after = buildBoard(d, { ...pcb, tracks: r.tracks, vias: r.vias });
    expect(drc(after)).toEqual([]);
    expect(r.ms).toBeLessThan(2000);
  });
  it('a dense board may leave connections; they stay in the ratsnest and nothing routed breaks the rules', () => {
    const d = ex('shift595');
    const pcb = withPlacements(d, { ...emptyPcb(), w: 80, h: 60 });
    const r = autoroute(buildBoard(d, pcb), { width: 0.4 });
    const items = drc(buildBoard(d, { ...pcb, tracks: r.tracks, vias: r.vias }));
    expect(items.filter((i) => i.kind !== 'unrouted')).toEqual([]);
    expect(items.filter((i) => i.kind === 'unrouted')).toHaveLength(r.failed.length);
  });
  it('one layer only: no vias', () => {
    const d = ex('led');
    const pcb = withPlacements(d, { ...emptyPcb(), w: 40, h: 30 });
    const r = autoroute(buildBoard(d, pcb), { width: 0.5, layers: ['B'] });
    expect(r.vias).toEqual([]);
    expect(r.tracks.every((t) => t.layer === 'B')).toBe(true);
  });
});

describe('F2-US-48 SMD packages, TO-126, wide DIP and bottom-side parts', () => {
  it('mount choices per part type; electrolytic capacitors stay radial; unknown values fall back', () => {
    expect(mountsOf('resistor')).toEqual(['tht', '0805', '1206']);
    expect(mountsOf('diode')).toEqual(['tht', 'sod123']);
    expect(mountsOf('timer555')).toEqual(['dip', 'dip600', 'soic']);
    expect(mountsOf('capacitor', { farads: 100e-6 })).toBeNull();
    expect(mountsOf('capacitor', { farads: 100e-9 })).toEqual(['tht', '0805', '1206']);
    expect(mountsOf('battery9v')).toBeNull();
    expect(mountOf('resistor', { mount: 'bogus' })).toBe('tht');
    expect(mountOf('opamp', {})).toBe('dip');
    expect(pkgOf('npn', 'to126')).toBe('to126');
    expect(BJT_PKG.sot23.pmax).toBeLessThan(BJT_PKG.to92.pmax);
  });
  it('0805, 1206 and SOD-123: two SMD pads without holes; SOIC-8 1.27 mm pitch, rows 5.4 mm apart', () => {
    for (const [type, mount, pitch] of [['resistor', '0805', 1.9], ['resistor', '1206', 2.9], ['led', '0805', 1.9], ['diode', 'sod123', 3.3]] as const) {
      const f = footprintOf(part(type, { mount }))!;
      expect(f.smd, `${type} ${mount}`).toBe(true);
      expect(f.pads.map((p) => p.drill)).toEqual([0, 0]);
      expect(f.pads[1].x - f.pads[0].x).toBeCloseTo(pitch, 6);
    }
    const so = footprintOf(part('timer555', { mount: 'soic' }))!;
    expect(so.name).toBe('SOIC-8');
    expect(so.pads.every((p) => p.smd && p.drill === 0)).toBe(true);
    const bottom = so.pads.filter((p) => p.y === 0).map((p) => p.x).sort((a, b) => a - b);
    expect(bottom.map((x, i) => (i ? x - bottom[i - 1] : 0)).slice(1)).toEqual([SOIC.pitch, SOIC.pitch, SOIC.pitch].map((v) => expect.closeTo(v, 6)));
    expect(Math.min(...so.pads.map((p) => p.y))).toBeCloseTo(-SOIC.row, 6);
    expect(so.pads.map((p) => p.pin).sort()).toEqual(pinsOf(part('timer555')).map((p) => p.id).sort());
  });
  it('SOT-23 pins: 1 base/gate, 2 emitter/source, 3 collector/drain; TO-126 leads 2.29 mm apart; wide DIP rows 15.24 mm apart', () => {
    const sot = footprintOf(part('npn', { pkg: 'sot23' }))!;
    expect(sot.name).toBe('SOT-23');
    const num = (pin: string) => sot.pads.find((p) => p.pin === pin)!.num;
    expect([num('b'), num('e'), num('c')]).toEqual([1, 2, 3]);
    const mos = footprintOf(part('nmos', { pkg: 'sot23' }))!;
    expect(['g', 's', 'd'].map((pin) => mos.pads.find((p) => p.pin === pin)!.num)).toEqual([1, 2, 3]);
    const t126 = footprintOf(part('pnp', { pkg: 'to126' }))!;
    expect(t126.name).toMatch(/TO-126/);
    expect(t126.pads[1].x - t126.pads[0].x).toBeCloseTo(2.29, 6);
    const dip600 = footprintOf(part('shift595', { mount: 'dip600' }))!;
    expect(Math.max(...dip600.pads.map((p) => p.y)) - Math.min(...dip600.pads.map((p) => p.y))).toBeCloseTo(15.24, 6);
    expect(footprintOf(part('shift595'))!.pads.some((p) => p.y === -7.62)).toBe(true);
  });
  it('a part on the bottom side is mirrored, its SMD pads are on the bottom copper and paste, and its silkscreen on the bottom legend', () => {
    const d = adv();
    const b = board(d);
    const r3 = b.fps.find((f) => f.ref === 'R3')!;
    expect(r3.side).toBe('B');
    expect(r3.pads.every((p) => p.layers.join() === 'B')).toBe(true);
    // Mirrored: pad 2 is to the left of pad 1.
    expect(r3.pads[1].X).toBeLessThan(r3.pads[0].X);
    const names = fabricationFiles(b, 'placa').map((f) => f.name);
    expect(names).toEqual(expect.arrayContaining(['placa-F_Paste.gbr', 'placa-B_Paste.gbr', 'placa-B_Silkscreen.gbr', 'placa-NPTH.drl']));
    expect(parse(pasteLayer(b, 'B')).children.filter((n) => n.type === 'graphic')).toHaveLength(2);
    expect(parse(pasteLayer(b, 'F')).children.filter((n) => n.type === 'graphic')).toHaveLength(b.pads.filter((p) => p.smd && p.layers[0] === 'F').length);
    expect(silkLayer(b, 'B')).toContain('Legend,Bot');
    // Top and bottom overlapping is fine for an SMD part under a through-hole one; the same side is not.
    expect(kinds(d)).not.toContain('overlap');
  });
});

describe('F2-US-49 pick-and-place and IPC-D-356', () => {
  it('pick-and-place: one row per footprint, centre in mm from the bottom-left, side and mount', () => {
    const b = board(adv());
    const rows = pickPlaceRows(b);
    expect(rows).toHaveLength(b.fps.length);
    const u1 = rows.find((r) => r.ref === 'U1')!;
    expect(u1.pkg).toBe('SOIC-8');
    expect(u1.mount).toBe('SMD');
    const f = b.fps.find((x) => x.ref === 'U1')!;
    const xs = f.pads.map((p) => p.X), ys = f.pads.map((p) => p.Y);
    expect(u1.x).toBeCloseTo((Math.min(...xs) + Math.max(...xs)) / 2, 6);
    expect(u1.y).toBeCloseTo(b.pcb.h - (Math.min(...ys) + Math.max(...ys)) / 2, 6);
    expect(rows.find((r) => r.ref === 'R3')!.side).toBe('Bottom');
    expect(rows.find((r) => r.ref === 'C1')!.mount).toBe('THT');
    const csv = pickPlaceCsv(b).trim().split('\n');
    expect(csv[0]).toBe('Designator,Value,Package,Mid X (mm),Mid Y (mm),Rotation,Layer,Mount');
    expect(csv).toHaveLength(b.fps.length + 1);
    expect(csv.find((l) => l.startsWith('R1,'))).toMatch(/^R1,10 kΩ,0805 \(2 × 1\.25 mm\),\d+\.\d{3},\d+\.\d{3},0,Top,SMD$/);
    expect(pickPlaceCsv({ ...b, fps: [{ ...b.fps[0], ref: 'A,"B' }] })).toContain('"A,""B"');
  });
  it('IPC-D-356: fixed 80-column records, metric, one per pad and via, same net name on connected pads, ends with 999', () => {
    const b = board(adv());
    const text = ipcD356(b, 'placa');
    const lines = text.split('\n').slice(0, -1);
    expect(lines.every((l) => l.length === 80)).toBe(true);
    expect(lines).toContain('P  UNITS CUST 1'.padEnd(80, ' '));
    expect(lines.at(-1)!.trimEnd()).toBe('999');
    const recs = lines.filter((l) => /^3[12]7/.test(l));
    expect(recs).toHaveLength(b.pads.length + b.vias.length);
    const field = (l: string, a: number, z: number) => l.slice(a - 1, z).trim();
    for (const p of b.pads) {
      const l = recs.find((r) => field(r, 21, 26) === p.ref && field(r, 28, 31) === String(p.num))!;
      expect(l, `${p.ref}.${p.num}`).toBeDefined();
      expect(l.slice(0, 3)).toBe(p.smd ? '327' : '317');
      expect(Number(field(l, 43, 49)) / 1000 * (l[42 - 1 + 1] === '-' ? -1 : 1)).toBeCloseTo(p.X, 3);
      expect(Number(field(l, 51, 57)) / 1000).toBeCloseTo(b.pcb.h - p.Y, 3);
      if (!p.smd) expect(field(l, 33, 38)).toBe(`D${String(Math.round(p.drill * 1000)).padStart(4, '0')}P`);
    }
    // Pads on one net share its name, other nets differ.
    const netOf = (ref: string, num: number) => field(recs.find((r) => field(r, 21, 26) === ref && field(r, 28, 31) === String(num))!, 4, 17);
    const gnd = b.pads.filter((p) => p.net === b.pours[0].net);
    expect(new Set(gnd.map((p) => netOf(p.ref, p.num))).size).toBe(1);
    // Columns: 1–3 op, 4–17 net, 21–26 ref, 27 '-', 28–31 pin, 33–38 hole, 39–41 access, 42–57 X/Y, 58–67 size, 68–71 rotation, 73–74 mask.
    const rec = ipcRecord('317', 'GND', 'R1', '1', 0.9, 0, 1.5, 2.5, 1.7, 1.7, 0, 3);
    expect(rec).toBe(`317${'GND'.padEnd(14)}   ${'R1'.padEnd(6)}-${'1'.padEnd(4)} D0900PA00X+001500Y+002500X1700Y1700R000 S3`.padEnd(80));
    expect([rec.slice(0, 3), field(rec, 4, 17), field(rec, 21, 26), rec[26], field(rec, 28, 31), field(rec, 33, 38), field(rec, 39, 41), field(rec, 42, 49), field(rec, 50, 57), field(rec, 68, 71), field(rec, 73, 74)])
      .toEqual(['317', 'GND', 'R1', '-', '1', 'D0900P', 'A00', 'X+001500', 'Y+002500', 'R000', 'S3']);
  });
});

describe('F2-US-50 3D board and enclosure from the outline', () => {
  it('the 3D board has the substrate with every hole, both faces and one body per footprint, bottom parts below', () => {
    const b = board(adv());
    const g = buildBoard3d(b);
    expect(g.bodies).toBe(b.fps.length);
    expect(g.holes).toBe(b.pads.filter((p) => p.drill > 0).length + b.vias.length + 4);
    const sub = g.group.getObjectByName('pcb-substrate') as Mesh;
    const box = new Box3().setFromObject(sub);
    expect(box.min.y).toBeCloseTo(0, 6); expect(box.max.y).toBeCloseTo(PCB_THICK, 6);
    expect(box.max.x).toBeCloseTo(b.pcb.w, 6); expect(box.max.z).toBeCloseTo(b.pcb.h, 6);
    const r3 = new Box3().setFromObject(g.group.getObjectByName('body-R3')!);
    expect(r3.max.y).toBeLessThanOrEqual(1e-9);
    const u1 = new Box3().setFromObject(g.group.getObjectByName('body-U1')!);
    expect(u1.min.y).toBeGreaterThanOrEqual(PCB_THICK - 1e-6);
    // U1 sits over its pads.
    const f = b.fps.find((x) => x.ref === 'U1')!;
    expect((u1.min.x + u1.max.x) / 2).toBeCloseTo((Math.min(...f.pads.map((p) => p.X)) + Math.max(...f.pads.map((p) => p.X))) / 2, 1);
    g.dispose();
  });
  it('enclosure: outline plus clearance and walls, posts under the mounting holes, room for the tallest part, a slot for the header', () => {
    const b = board(adv());
    const d = pcbBoxDims(b);
    expect(d.outer[0]).toBeCloseTo(b.pcb.w + 2 * (2 + 1), 6);
    expect(d.outer[2]).toBeCloseTo(b.pcb.h + 2 * (2 + 1), 6);
    expect(d.posts).toHaveLength(4);
    expect(d.boardTop + d.topParts).toBeLessThan(d.outer[1]);
    expect(d.boardBottom - 2).toBeGreaterThan(d.bottomParts);
    const box = generatePcbBox(b);
    box.box.computeBoundingBox();
    const bb = box.box.boundingBox!;
    expect(bb.max.x - bb.min.x).toBeCloseTo(d.outer[0], 3);
    expect(bb.max.y - bb.min.y).toBeCloseTo(d.outer[1], 3);
    expect(box.lid).toBeDefined();
    // The LED board has an EV-1-less header? No header: no slot.
    expect(pcbBoxDims(board(ledBoard({ mountHoles: true }))).slot).toBeNull();
  });
});

describe('F2-US-48.5 boards saved before 1.10.0 open unchanged', () => {
  it('a 1.9.0 board (no vias, pours, keep-outs or sides) validates, builds and round-trips', () => {
    const d = withExamplePcb(ex('led'));
    const raw = JSON.parse(JSON.stringify(d));
    const back = validateCircuit(raw);
    expect(back.pcb!.vias).toBeUndefined();
    expect(board(back).fps.every((f) => f.side === 'F')).toBe(true);
    expect(drc(board(back))).toEqual([]);
    // The advanced example also survives JSON.
    const a = adv();
    expect(validateCircuit(JSON.parse(JSON.stringify(a))).pcb).toEqual(a.pcb);
  });
  it('malformed 1.10.0 fields are rejected', () => {
    const base = { ...emptyPcb() };
    expect(() => validatePcb({ ...base, vias: [{ id: 'v', x: 1, y: 1, d: 0.3, drill: 0.4 }] })).toThrow(/via/);
    expect(() => validatePcb({ ...base, pours: [{ id: 'p', layer: 'X', net: { key: 'a', pin: 'b' }, pts: [[0, 0], [1, 0], [1, 1]] }] })).toThrow(/pour/);
    expect(() => validatePcb({ ...base, keepouts: [{ id: 'k', pts: [[0, 0]], layers: ['F'], tracks: true, vias: true, pours: true }] })).toThrow(/keep-out/);
    expect(() => validatePcb({ ...base, place: { a: { x: 0, y: 0, rot: 0, side: 'C' } } })).toThrow(/placement/);
    expect(() => validatePcb({ ...base, teardrops: 'yes' })).toThrow(/teardrops/);
  });
});
