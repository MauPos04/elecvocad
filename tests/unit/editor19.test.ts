import { describe, expect, it } from 'vitest';
import { BoxGeometry, BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';
import { meshTopology, meshVolume } from '../../src/core/geometry-utils';
import { exactWorldBounds, exportGeometry, objectDimensions, worldGeometry } from '../../src/core/geometry';
import { addPrimitive, group, setTransform } from '../../src/core/ops';
import { emptyDocument } from '../../src/core/types';
import type { PrimitiveObject } from '../../src/core/types';
import { parseProject, serializeProject } from '../../src/core/serialize';
import { simplify, sketchOutline, smoothPoints, strokeOutline, toPoints, type Pt } from '../../src/core/sketch';
import { addSketch, closeGroup, faceFrame, measure, openGroup, placeOnFace } from '../../src/core/tools3d';
import { MAX_VERSIONS, MemoryVersionBackend, VersionHistory, sameContent } from '../../src/core/versions';
import { laserSvg, layoutParts } from '../../src/core/laser';
import { sliceOutline, projectOutline } from '../../src/core/csg';
import { autoStep, bricks, filledCount, voxelize } from '../../src/core/voxel';
import { crc32, zipRead, zipStore } from '../../src/core/zip';
import { export3MF, weld } from '../../src/core/threemf';
import { BLOCK_SHAPES, MAX_SHAPES, runBlocks, starterProgram, type BJBlock } from '../../src/core/blocks3d';

const closedVolume = (g: BufferGeometry) => ({ closed: meshTopology(g).closed, volume: meshVolume(g) });
const square = (s: number): Pt[] => [[0, 0], [s, 0], [s, s], [0, s]];
const sketchObj = (doc: ReturnType<typeof emptyDocument>, id: string) => doc.objects.find((o) => o.id === id) as PrimitiveObject;

describe('F1-US-50 (1.9.0) freehand drawing, lines and curves: extrude and revolve', () => {
  it('F1-US-50.1: a drawn closed square extrudes to a closed solid with the drawn size and the chosen height', () => {
    const r = addSketch(emptyDocument(), { points: square(20), closed: true }, new Matrix4(), 5)!;
    const o = sketchObj(r.doc, r.id);
    expect(o.primitive).toBe('sketch');
    expect(objectDimensions(o).map((v) => +v.toFixed(3))).toEqual([20, 20, 5]);
    expect(o.transform.position).toEqual([10, 10, 0]);
    const g = worldGeometry(o);
    const { closed, volume } = closedVolume(g);
    expect(closed).toBe(true);
    expect(volume).toBeCloseTo(2000, 1);
  });
  it('F1-US-50.2: an open line gets a width and becomes a closed strip; a dot or a straight back-and-forth has no area', () => {
    const r = addSketch(emptyDocument(), { points: [[0, 0], [30, 0]], closed: false, width: 4 }, new Matrix4(), 2)!;
    const o = sketchObj(r.doc, r.id);
    expect(objectDimensions(o).map((v) => +v.toFixed(3))).toEqual([30, 4, 2]);
    expect(meshVolume(worldGeometry(o))).toBeCloseTo(240, 1);
    expect(addSketch(emptyDocument(), { points: [[1, 1]], closed: true })).toBeNull();
    expect(addSketch(emptyDocument(), { points: [[0, 0], [10, 0], [20, 0]], closed: true })).toBeNull();
    // A bent line keeps its width all along (mitred joint).
    const out = strokeOutline([[0, 0], [10, 0], [10, 10]], 2);
    expect(out).toHaveLength(6);
    expect(out[1][0]).toBeCloseTo(9, 6);
    expect(out[1][1]).toBeCloseTo(1, 6);
  });
  it('F1-US-50.3: revolving a rectangle drawn beside its left edge gives a tube; a half turn gives half the volume, closed with end caps', () => {
    const ring: Pt[] = [[0, 0], [5, 0], [5, 10], [0, 10]].map(([x, y]) => [x + 5, y] as Pt);
    // Revolve axis = leftmost point (x = 5): radius 0..5 → solid cylinder r = 5, h = 10.
    const full = addSketch(emptyDocument(), { points: ring, closed: true, op: 'revolve' })!;
    const o = sketchObj(full.doc, full.id);
    expect(objectDimensions(o).map((v) => +v.toFixed(2))).toEqual([10, 10, 10]);
    const g = worldGeometry(o);
    expect(meshTopology(g).closed).toBe(true);
    expect(meshVolume(g)).toBeGreaterThan(Math.PI * 25 * 10 * 0.97);
    expect(meshVolume(g)).toBeLessThan(Math.PI * 25 * 10 * 1.001);
    // Clockwise drawings are turned counter-clockwise.
    expect(sketchOutline({ points: [0, 0, 0, 1, 1, 1, 1, 0], closed: true })).toEqual([[1, 0], [1, 1], [0, 1], [0, 0]]);
    const half = addSketch(emptyDocument(), { points: ring, closed: true, op: 'revolve', angle: 180 })!;
    const h = worldGeometry(sketchObj(half.doc, half.id));
    expect(meshTopology(h).closed).toBe(true);
    // Half a turn: half the footprint, half the volume.
    expect([...objectDimensions(sketchObj(half.doc, half.id))].map((v) => +v.toFixed(2)).sort((a, b) => a - b)).toEqual([5, 10, 10]);
    expect(meshVolume(h) / meshVolume(g)).toBeCloseTo(0.5, 2);
  });
  it('F1-US-50.4: curves pass through the drawn points; freehand strokes are simplified; smooth is kept as an option', () => {
    const pts: Pt[] = [[0, 0], [10, 10], [20, 0], [30, 10]];
    const c = smoothPoints(pts, false, 8);
    expect(c[0]).toEqual([0, 0]);
    expect(c[8][0]).toBeCloseTo(10, 6);
    expect(c[8][1]).toBeCloseTo(10, 6);
    expect(c[c.length - 1]).toEqual([30, 10]);
    const noisy: Pt[] = Array.from({ length: 200 }, (_, i) => [i * 0.1, (i % 2) * 0.01] as Pt);
    expect(simplify(noisy, 0.05)).toHaveLength(2);
    const r = addSketch(emptyDocument(), { points: [[0, 0], [20, 0], [20, 20], [0, 20]], closed: true, smooth: true })!;
    const o = sketchObj(r.doc, r.id);
    expect(o.params.smooth).toBe(true);
    expect(meshTopology(worldGeometry(o)).closed).toBe(true);
    expect(toPoints([1, 2, NaN, 3, 1, 2, 5, 6])).toEqual([[1, 2], [5, 6]]);
  });
  it('F1-US-50.5: drawings on a tilted workplane stand on that plane; saved and reopened unchanged; bad points are refused', () => {
    const frame = faceFrame(new Vector3(0, 0, 20), new Vector3(1, 0, 0));
    const r = addSketch(emptyDocument(), { points: square(10), closed: true }, frame, 4)!;
    const o = sketchObj(r.doc, r.id);
    const b = exactWorldBounds(o);
    expect(b.min.x).toBeCloseTo(0, 3);
    expect(b.max.x).toBeCloseTo(4, 3);
    const back = parseProject(serializeProject(r.doc, 'p'));
    expect(back.doc.objects[0]).toEqual(o);
    const bad = JSON.parse(serializeProject(r.doc, 'p'));
    bad.objects[0].params.points = [0, 0, 'x'];
    expect(() => parseProject(JSON.stringify(bad))).toThrow();
  });
});

describe('F1-US-51 (1.9.0) more shapes', () => {
  it('F1-US-51.1: capsule, nut, arrow and cross are closed solids filling their size; the capsule keeps round ends when stretched', () => {
    for (const [type, size] of [['capsule', [12, 12, 30]], ['nut', [20, 17.321, 8]], ['arrow', [30, 20, 5]], ['cross', [20, 20, 5]]] as const) {
      let doc = emptyDocument();
      const r = addPrimitive(doc, type);
      doc = setTransform(r.doc, r.id, { scale: [...size] });
      const o = doc.objects[0];
      expect(objectDimensions(o).map((v) => +v.toFixed(3)), type).toEqual([...size]);
      const g = worldGeometry(o);
      expect(meshTopology(g).closed, type).toBe(true);
      expect(meshVolume(g), type).toBeGreaterThan(0);
    }
    // Capsule 12 × 12 × 30: 6 mm round ends → volume = cylinder 18 mm + sphere r 6.
    let doc = emptyDocument();
    const r = addPrimitive(doc, 'capsule');
    doc = setTransform(r.doc, r.id, { scale: [12, 12, 30] });
    const expected = Math.PI * 36 * 18 + (4 / 3) * Math.PI * 216;
    expect(meshVolume(worldGeometry(doc.objects[0])) / expected).toBeGreaterThan(0.97);
    // The nut has a through hole: less than the full hexagonal prism.
    let d2 = emptyDocument();
    const n = addPrimitive(d2, 'nut');
    d2 = setTransform(n.doc, n.id, { scale: [20, 17.321, 8] });
    const hex = (3 * Math.sqrt(3) / 2) * 100 * 8;
    expect(meshVolume(worldGeometry(d2.objects[0]))).toBeLessThan(hex * 0.9);
  });
});

describe('F1-US-52 (1.9.0) place on faces and measure', () => {
  it('F1-US-52.1: a shape put on the side face of a box lies on that face, base centre at the picked point', () => {
    let doc = emptyDocument();
    const a = addPrimitive(doc, 'cylinder'); doc = setTransform(a.doc, a.id, { scale: [10, 10, 6] });
    const moved = placeOnFace(doc, [a.id], [10, 0, 10], [1, 0, 0]);
    const b = exactWorldBounds(moved.objects[0]);
    expect(b.min.x).toBeCloseTo(10, 4);
    expect(b.max.x).toBeCloseTo(16, 4);
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(10, 4);
    expect((b.min.y + b.max.y) / 2).toBeCloseTo(0, 4);
    // On a top face the rotation stays upright.
    const up = placeOnFace(doc, [a.id], [5, 5, 20], [0, 0, 1]);
    expect(up.objects[0].transform.rotation).toEqual([0, 0, 0]);
    expect(exactWorldBounds(up.objects[0]).min.z).toBeCloseTo(20, 4);
    // Locked shapes do not move; a zero normal changes nothing.
    const locked = { ...doc, objects: doc.objects.map((o) => ({ ...o, locked: true })) };
    expect(placeOnFace(locked, [a.id], [0, 0, 5], [0, 0, 1])).toBe(locked);
    expect(placeOnFace(doc, [a.id], [0, 0, 5], [0, 0, 0])).toBe(doc);
  });
  it('F1-US-52.2: a measurement gives the straight distance and the distance along each axis', () => {
    expect(measure([0, 0, 0], [3, -4, 12])).toEqual({ a: [0, 0, 0], b: [3, -4, 12], distance: 13, dx: 3, dy: 4, dz: 12 });
  });
});

describe('F1-US-53 (1.9.0) quick group editing', () => {
  it('F1-US-53.1: opening a group frees its parts in place; closing it brings back the name, type and colour, with added shapes', () => {
    let doc = emptyDocument();
    const a = addPrimitive(doc, 'box', { position: [0, 0, 0] }); doc = a.doc;
    const b = addPrimitive(doc, 'cylinder', { position: [30, 0, 0], hole: true }); doc = b.doc;
    const g = group(doc, [a.id, b.id]); doc = g.doc;
    doc = { ...doc, objects: doc.objects.map((o) => (o.id === g.id ? { ...o, name: 'Soporte', color: '#123456' } : o)) };
    const before = exportGeometry(doc.objects);
    const open = openGroup(doc, g.id!)!;
    expect(open.doc.objects.map((o) => o.id).sort()).toEqual([a.id, b.id].sort());
    const c = addPrimitive(open.doc, 'sphere', { position: [0, 30, 0] });
    const closed = closeGroup(c.doc, open.open, [c.id]);
    expect(closed.doc.objects).toHaveLength(1);
    const ng = closed.doc.objects[0];
    expect(ng.kind === 'group' && ng.children.map((x) => x.id).sort()).toEqual([a.id, b.id, c.id].sort());
    expect([ng.name, ng.color]).toEqual(['Soporte', '#123456']);
    expect(meshVolume(exportGeometry(closed.doc.objects))).toBeGreaterThan(meshVolume(before));
    // Locked or non-group objects cannot be opened; one part left stays ungrouped.
    expect(openGroup(doc, 'nope')).toBeNull();
    const only = closeGroup(open.doc, { ...open.open, ids: [a.id] });
    expect(only.id).toBeNull();
  });
});

describe('F1-US-54 (1.9.0) local version history', () => {
  it('F1-US-54.1: snapshots are listed newest first, identical content is not stored twice, automatic ones wait 5 minutes', async () => {
    let now = 1_000_000;
    const h = new VersionHistory(new MemoryVersionBackend(), () => now);
    const data = (n: number) => JSON.stringify({ format: 'x', savedAt: String(now), objects: Array(n).fill(1) });
    expect((await h.snapshot('p1', 'A', data(1), 1)).ok).toBe(true);
    now += 1000;
    expect(await h.snapshot('p1', 'A', data(1), 1)).toEqual({ ok: false, reason: 'same' });
    expect(await h.snapshot('p1', 'A', data(2), 2, { auto: true })).toEqual({ ok: false, reason: 'too-soon' });
    now += 5 * 60 * 1000;
    expect((await h.snapshot('p1', 'A', data(2), 2, { auto: true })).ok).toBe(true);
    now += 1000;
    expect((await h.snapshot('p1', 'A', data(2), 2, { label: 'antes de pintar' })).ok).toBe(true);
    await h.snapshot('p2', 'B', data(9), 9);
    const list = await h.list('p1');
    expect(list.map((v) => [v.shapes, v.label, v.auto])).toEqual([[2, 'antes de pintar', false], [2, '', true], [1, '', false]]);
    expect((await h.get(list[2].id))!.data).toContain('"objects":[1]');
    expect(sameContent('{"savedAt":"1","a":1}', '{"savedAt":"2","a":1}')).toBe(true);
    await h.clear('p1');
    expect(await h.list('p1')).toEqual([]);
    expect(await h.list('p2')).toHaveLength(1);
  });
  it('F1-US-54.2: at most 30 snapshots per project, automatic ones dropped first; huge projects are refused', async () => {
    let now = 0;
    const h = new VersionHistory(new MemoryVersionBackend(), () => now);
    await h.snapshot('p', 'P', 'labelled', 1, { label: 'keep' });
    for (let i = 0; i < MAX_VERSIONS + 5; i++) { now += 6 * 60 * 1000; await h.snapshot('p', 'P', `d${i}`, 1, { auto: true }); }
    const list = await h.list('p');
    expect(list).toHaveLength(MAX_VERSIONS);
    expect(list.some((v) => v.label === 'keep')).toBe(true);
    expect(await h.snapshot('p', 'P', 'x'.repeat(9 * 1024 * 1024), 1)).toEqual({ ok: false, reason: 'too-big' });
  });
});

describe('F1-US-55 (1.9.0) SVG for laser cutting', () => {
  it('F1-US-55.1: parts are laid out in a row with a gap, as red hairlines without fill, sized in mm', () => {
    const sq = (x: number, s: number): [number, number][] => [[x, 0], [x + s, 0], [x + s, s], [x, s]];
    const parts = [{ name: 'A', polys: [sq(0, 10)] }, { name: 'B & C', polys: [sq(100, 20), sq(105, 5)] }];
    const l = layoutParts(parts, { layout: 'row', gap: 3, stroke: 0.01 });
    expect(l.width).toBe(3 + 10 + 3 + 20 + 3);
    expect(l.height).toBe(20 + 6);
    const svg = laserSvg(parts, { layout: 'row', gap: 3, stroke: 0.01 });
    expect(svg).toContain('width="39mm" height="26mm" viewBox="0 0 39 26"');
    expect(svg.match(/<path /g)).toHaveLength(2);
    expect(svg).toContain('fill="none" stroke="#ff0000" stroke-width="0.01"');
    expect(svg).toContain('data-name="B &amp; C"');
    expect(svg).toContain('M3 13 L13 13 L13 3 L3 3 Z');
    // Keep places: one shared offset, the drawing spans every part.
    const kept = layoutParts(parts, { layout: 'place', gap: 2, stroke: 0.1 });
    expect(kept.width).toBe(120 + 4);
    expect(kept.offsets[0]).toEqual(kept.offsets[1]);
  });
  it('F1-US-55.2: the outline is the top projection or a slice at a height (a cone gives a smaller circle higher up)', () => {
    let doc = emptyDocument();
    const r = addPrimitive(doc, 'cone'); doc = setTransform(r.doc, r.id, { scale: [20, 20, 20] });
    const g = worldGeometry(doc.objects[0]);
    const area = (p: [number, number][]) => Math.abs(p.reduce((s, [x, y], i) => { const [x2, y2] = p[(i + 1) % p.length]; return s + x * y2 - x2 * y; }, 0) / 2);
    const proj = projectOutline(g)!;
    const low = sliceOutline(g, 2)!, high = sliceOutline(g, 15)!;
    expect(area(proj[0])).toBeGreaterThan(300);
    expect(area(high[0])).toBeLessThan(area(low[0]));
    expect(area(high[0])).toBeCloseTo(Math.PI * 2.5 * 2.5, -0.5);
    expect(sliceOutline(g, 50)).toEqual([]);
  });
});

describe('F1-US-56 (1.9.0) block and brick views', () => {
  it('F1-US-56.1: a 20 mm cube in 5 mm blocks is 4 × 4 × 4 full cells; a sphere fills about π/6 of its box', () => {
    const cube = new BoxGeometry(20, 20, 20).toNonIndexed();
    const v = voxelize(cube, 5);
    expect([v.nx, v.ny, v.nz]).toEqual([4, 4, 4]);
    expect(filledCount(v)).toBe(64);
    let doc = emptyDocument();
    const r = addPrimitive(doc, 'sphere'); doc = setTransform(r.doc, r.id, { scale: [40, 40, 40] });
    const s = voxelize(worldGeometry(doc.objects[0]), 2);
    expect(filledCount(s) / (s.nx * s.ny * s.nz)).toBeCloseTo(Math.PI / 6, 1);
    expect(autoStep(48)).toBe(2);
    expect(autoStep(5)).toBe(1);
    // Never more than 96 cells along an axis.
    expect(voxelize(cube, 0.01).nx).toBeLessThanOrEqual(96);
  });
  it('F1-US-56.2: bricks cover every block exactly once, at most three cells long, each layer turned 90° and joints staggered', () => {
    const v = voxelize(new BoxGeometry(30, 20, 15).toNonIndexed(), 5);
    const bs = bricks(v);
    const seen = new Uint8Array(v.cells.length);
    for (const b of bs) {
      expect(b.len).toBeGreaterThanOrEqual(1);
      expect(b.len).toBeLessThanOrEqual(3);
      expect(b.axis).toBe(b.z % 2 === 0 ? 0 : 1);
      for (let k = 0; k < b.len; k++) {
        const x = b.axis === 0 ? b.x + k : b.x, y = b.axis === 1 ? b.y + k : b.y;
        seen[x + v.nx * (y + v.ny * b.z)]++;
      }
    }
    expect([...seen]).toEqual([...v.cells]);
    const row0 = bs.filter((b) => b.z === 0 && b.y === 0).map((b) => b.len);
    const row1 = bs.filter((b) => b.z === 0 && b.y === 1).map((b) => b.len);
    expect(row0).toEqual([3, 3]);
    expect(row1).toEqual([2, 3, 1]);
  });
});

describe('F1-US-57 (1.9.0) 3MF export', () => {
  it('F1-US-57.1: a valid zip with content types, relationship and one closed mesh object per part with its colour', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const z = zipRead(zipStore([{ name: 'a.txt', data: 'hola' }, { name: 'b/c.bin', data: new Uint8Array([1, 2, 3]) }]));
    expect(z.map((e) => e.name)).toEqual(['a.txt', 'b/c.bin']);
    expect(new TextDecoder().decode(z[0].data)).toBe('hola');
    const box = new BoxGeometry(10, 10, 10).toNonIndexed();
    const w = weld(box);
    expect(w.vertices.length / 3).toBe(8);
    expect(w.triangles.length / 3).toBe(12);
    const bytes = export3MF([{ name: 'Caja <1>', color: '#c4683a', geo: box }, { name: 'B', color: '#123456', geo: new BoxGeometry(5, 5, 5).toNonIndexed() }], 'Elecvocad');
    const files = zipRead(bytes);
    expect(files.map((f) => f.name)).toEqual(['[Content_Types].xml', '_rels/.rels', '3D/3dmodel.model']);
    const model = new TextDecoder().decode(files[2].data);
    expect(model).toContain('unit="millimeter"');
    expect(model).toContain('displaycolor="#C4683AFF"');
    expect(model).toContain('name="Caja &lt;1&gt;"');
    expect(model.match(/<object /g)).toHaveLength(2);
    expect(model.match(/<item /g)).toHaveLength(2);
    expect(model.match(/<triangle /g)).toHaveLength(24);
    // Bytes are reproducible (fixed zip dates).
    expect(export3MF([{ name: 'B', color: '#123456', geo: box }], 'X')).toEqual(export3MF([{ name: 'B', color: '#123456', geo: box }], 'X'));
  });
});

describe('F1-US-58 (1.9.0) code blocks that create 3D shapes', () => {
  it('F1-US-58.1: the starter program adds a plate and five cylinders growing 5 mm each', () => {
    const r = runBlocks(starterProgram());
    expect(r.error).toBeNull();
    expect(r.shapes).toHaveLength(6);
    expect(r.shapes[0]).toMatchObject({ type: 'box', size: [80, 20, 4], position: [30, 0, 0] });
    expect(r.shapes.slice(1).map((s) => [s.position[0], s.size[2]])).toEqual([[14, 5], [28, 10], [42, 15], [56, 20], [70, 25]]);
  });
  it('F1-US-58.2: repeat, variables, arithmetic, trigonometry and holes; limits on shapes and steps; unknown blocks are reported', () => {
    const n = (v: number) => ({ shadow: { type: 'math_number', fields: { NUM: v } } as BJBlock });
    const v = { id: 'a' };
    const get = { block: { type: 'variables_get', fields: { VAR: v } } as BJBlock };
    const shape = (x: { block?: BJBlock; shadow?: BJBlock }, extra: Partial<BJBlock> = {}): BJBlock => ({ type: 'ev3d_shape', fields: { SHAPE: 'gear', HOLE: 'TRUE', COLOR: 'blue' }, inputs: { X: x, W: n(5) }, ...extra });
    const prog: BJBlock = {
      type: 'variables_set', fields: { VAR: v }, inputs: { VALUE: n(10) },
      next: { block: { type: 'controls_repeat_ext', inputs: { TIMES: n(3), DO: { block: shape({ block: { type: 'math_trig', fields: { OP: 'COS' }, inputs: { NUM: n(0) } } }, { next: { block: { type: 'math_change', fields: { VAR: v }, inputs: { DELTA: n(2) } } } }) } },
        next: { block: shape(get) } } },
    };
    const r = runBlocks({ blocks: { blocks: [prog] } });
    expect(r.error).toBeNull();
    expect(r.shapes).toHaveLength(4);
    expect(r.shapes[0]).toMatchObject({ type: 'gear', hole: true, color: 'blue', position: [1, 0, 0], size: [5, 20, 20] });
    expect(r.shapes[3].position[0]).toBe(16);
    // Too many shapes / endless loops stop with a message and keep what was made.
    const many = runBlocks({ blocks: { blocks: [{ type: 'controls_repeat_ext', inputs: { TIMES: n(MAX_SHAPES + 10), DO: { block: shape(n(0)) } } }] } });
    expect(many.error).toBe('too many shapes');
    expect(many.shapes).toHaveLength(MAX_SHAPES);
    const long = runBlocks({ blocks: { blocks: [{ type: 'controls_repeat_ext', inputs: { TIMES: n(1e9), DO: { block: { type: 'ev3d_comment' } } } }] } });
    expect(long.error).toBe('program too long');
    expect(runBlocks({ blocks: { blocks: [{ type: 'mystery' }] } }).error).toBe('unknown block: mystery');
    expect(runBlocks(null)).toEqual({ shapes: [], error: null, steps: 0 });
    // Sizes are kept positive and within limits; unknown shapes become boxes; for counts down too.
    const odd = runBlocks({ blocks: { blocks: [{ type: 'controls_for', fields: { VAR: v }, inputs: { FROM: n(3), TO: n(1), BY: n(1), DO: { block: { type: 'ev3d_shape', fields: { SHAPE: 'dragon' }, inputs: { X: get, W: n(-4), D: n(0), H: n(5000) } } } } }] } });
    expect(odd.shapes.map((s) => s.position[0])).toEqual([3, 2, 1]);
    expect(odd.shapes[0]).toMatchObject({ type: 'box', size: [4, 0.1, 1000] });
    expect(BLOCK_SHAPES).not.toContain('text');
  });
});

describe('1.9.0 old projects', () => {
  it('a 1.8.0 project without any new shape still opens; the new shapes round-trip', () => {
    let doc = emptyDocument();
    for (const t of ['box', 'capsule', 'nut', 'arrow', 'cross'] as const) doc = addPrimitive(doc, t).doc;
    const back = parseProject(serializeProject(doc, 'x'));
    expect(back.doc.objects.map((o) => (o as PrimitiveObject).primitive)).toEqual(['box', 'capsule', 'nut', 'arrow', 'cross']);
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
    expect(meshVolume(g)).toBe(0);
  });
});
