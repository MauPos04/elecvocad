import { Box3, BufferGeometry, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { exportSTLBinary, parseSTL } from '../../src/core/stl';
import { DEFAULT_ENCLOSURE, JACK, USB, boxFileName, enclosureDims, generateEnclosure, lidFileName, slugify, toStlFrame } from '../../src/circuit3d/enclosure/ev1-box';
import { EV1_HOLES_MM, EV1_PCB } from '../../src/circuit3d/layout';

/** Weld positions, then check: every edge is shared by exactly two triangles, once in each direction (closed, consistently oriented 2-manifold) and the volume is positive. */
function topology(pos: ArrayLike<number>) {
  const ids = new Map<string, number>();
  const id = (i: number) => { const k = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`; let v = ids.get(k); if (v === undefined) { v = ids.size; ids.set(k, v); } return v; };
  const edges = new Map<string, number>();
  let vol = 0, degenerate = 0;
  const n = pos.length / 9;
  for (let t = 0; t < n; t++) {
    const v = [id(t * 3), id(t * 3 + 1), id(t * 3 + 2)];
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) { degenerate++; continue; }
    for (let e = 0; e < 3; e++) { const k = `${v[e]}>${v[(e + 1) % 3]}`; edges.set(k, (edges.get(k) ?? 0) + 1); }
    const a = new Vector3().fromArray(pos as number[], t * 9), b = new Vector3().fromArray(pos as number[], t * 9 + 3), c = new Vector3().fromArray(pos as number[], t * 9 + 6);
    vol += a.dot(b.clone().cross(c)) / 6;
  }
  let open = 0, nonManifold = 0;
  for (const [k, cnt] of edges) {
    const [a, b] = k.split('>');
    if (cnt !== 1) nonManifold++;
    if ((edges.get(`${b}>${a}`) ?? 0) !== 1) open++;
  }
  return { open, nonManifold, volume: vol, degenerate, triangles: n, vertices: ids.size };
}
const posOf = (g: BufferGeometry) => (g.getAttribute('position') as unknown as { array: Float32Array }).array;
const bbox = (g: BufferGeometry) => new Box3().setFromBufferAttribute(g.getAttribute('position') as never);

describe('EV-1 enclosure (C3D-US-05)', () => {
  let e: ReturnType<typeof generateEnclosure>;
  let d: ReturnType<typeof enclosureDims>;
  beforeAll(() => { e = generateEnclosure(); d = e.dims; }); // after the CSG engine is initialised (tests/unit/setup.ts)

  it('defaults: wall 2.0, clearance 0.5, posts Ø3.2 × 6.0, lid unchecked', () => {
    expect(DEFAULT_ENCLOSURE).toMatchObject({ wall: 2.0, clearance: 0.5, postDiameter: 3.2, postHeight: 6.0, lid: false });
    expect(e.lid).toBeUndefined();
    expect(EV1_HOLES_MM).toEqual([[13.97, 2.54], [15.24, 50.8], [66.04, 7.62], [66.04, 35.56]]);
  });

  it('outer size = PCB 68.58 × 53.34 + 2 × (clearance + wall)', () => {
    const b = bbox(e.box).getSize(new Vector3());
    expect(b.x).toBeCloseTo(68.58 + 2 * 2.5, 2);
    expect(b.z).toBeCloseTo(53.34 + 2 * 2.5, 2);
    expect(b.y).toBeCloseTo(d.wallHeight, 3);
    expect(b.y).toBeGreaterThan(2 + 6 + 1.6 + 11); // the DC jack fits under the rim
    expect(bbox(e.box).min.y).toBeCloseTo(0, 6);
  });

  it('is a closed, consistently oriented manifold with positive volume', () => {
    const t = topology(posOf(e.box));
    expect(t.open).toBe(0);
    expect(t.nonManifold).toBe(0);
    expect(t.volume).toBeGreaterThan(5000);
    expect(t.triangles).toBeGreaterThan(100);
  });

  it('has four Ø3.2 mm posts, 6.0 mm tall, at the mounting holes', () => {
    expect(d.posts).toHaveLength(4);
    const pos = posOf(e.box);
    for (const [x, z] of d.posts) {
      let top = -Infinity, rmax = 0, count = 0;
      for (let i = 0; i < pos.length; i += 3) {
        const r = Math.hypot(pos[i] - x, pos[i + 2] - z);
        if (r < 1.6 + 1e-3 && pos[i + 1] > 2.05) { top = Math.max(top, pos[i + 1]); rmax = Math.max(rmax, r); count++; }
      }
      expect(count).toBeGreaterThan(8);
      expect(top).toBeCloseTo(2 + 6, 3);
      expect(rmax).toBeCloseTo(1.6, 3);
    }
    // position check against the board origin: connector side, top edge corner
    const ox = 2.0 + 0.5;
    expect(d.posts[0][0]).toBeCloseTo(ox + 13.97, 6);
    expect(d.posts[0][1]).toBeCloseTo(ox + 2.54, 6);
    expect(EV1_PCB.z1 - EV1_PCB.z0).toBeCloseTo(53.34, 2);
  });

  it('openings for USB-C and the DC jack go through the connector wall at their height and position; the opposite wall is solid', () => {
    const pos = posOf(e.box);
    const ox = 2.5;
    // Ray along +X through the left wall (x from -1 to 3): count triangle crossings at a point, via an inside/outside test on the mesh.
    const inside = (x: number, y: number, z: number) => {
      // ray cast along +X, count crossings
      let hits = 0;
      for (let i = 0; i < pos.length; i += 9) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = [pos[i], pos[i + 1], pos[i + 2], pos[i + 3], pos[i + 4], pos[i + 5], pos[i + 6], pos[i + 7], pos[i + 8]];
        // Möller–Trumbore with dir = (1,0,0)
        const e1 = [bx - ax, by - ay, bz - az], e2 = [cx - ax, cy - ay, cz - az];
        const h = [0, -e2[2], e2[1]]; // dir × e2 for dir=(1,0,0)
        const a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
        if (Math.abs(a) < 1e-12) continue;
        const f = 1 / a, s = [x - ax, y - ay, z - az];
        const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
        if (u < 0 || u > 1) continue;
        const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
        const v = f * q[0];
        if (v < 0 || u + v > 1) continue;
        const tt = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
        if (tt > 1e-9) hits++;
      }
      return hits % 2 === 1;
    };
    const wallX = 1.0;
    const yb = d.boardTop;
    expect(inside(wallX, yb + 1.6, ox + USB.y)).toBe(false); // USB-C opening
    expect(inside(wallX, yb + 1.6, ox + USB.y + 6)).toBe(true); // wall beside it
    expect(inside(wallX, yb + 3.6 + 0.9, ox + USB.y)).toBe(false); // roof apex region is open
    expect(inside(wallX, yb + 10, ox + USB.y)).toBe(true); // solid above the USB-C roof (apex at +8.9 mm)
    expect(inside(wallX, yb + 5, ox + JACK.y)).toBe(false); // jack opening
    expect(inside(wallX, d.wallHeight - 0.2, ox + JACK.y)).toBe(false); // open to the rim
    expect(inside(wallX, yb + 5, ox + JACK.y + 8)).toBe(true);
    expect(inside(wallX, 1, ox + JACK.y)).toBe(true); // floor intact
    expect(inside(68.58 + 2.5 + 1.0, yb + 1.6, ox + USB.y)).toBe(true); // opposite wall has no opening (x = outer width − 1)
  });

  it('prints without supports: no downward-facing surface above the bed except 45° roofs', () => {
    const pos = posOf(e.box);
    let worst = 0;
    for (let i = 0; i < pos.length; i += 9) {
      const a = new Vector3().fromArray(pos as unknown as number[], i), b = new Vector3().fromArray(pos as unknown as number[], i + 3), c = new Vector3().fromArray(pos as unknown as number[], i + 6);
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      const y = (a.y + b.y + c.y) / 3;
      if (n.y < -0.001 && y > 0.01) worst = Math.min(worst, n.y);
    }
    expect(worst).toBeGreaterThanOrEqual(-Math.SQRT1_2 - 1e-3); // ≤ 45° from vertical
  });

  it('lid (optional): flat plate on the bed with a lip, header windows and a RESET hole; manifold', () => {
    const l = generateEnclosure({ lid: true }).lid!;
    expect(l).toBeDefined();
    const b = bbox(l);
    expect(b.min.y).toBeCloseTo(0, 6);
    expect(b.getSize(new Vector3()).x).toBeCloseTo(68.58 + 5, 2);
    expect(b.getSize(new Vector3()).y).toBeCloseTo(4, 2); // 2 mm plate + 2 mm lip
    const t = topology(posOf(l));
    expect(t.open).toBe(0);
    expect(t.nonManifold).toBe(0);
    expect(t.volume).toBeGreaterThan(1000);
  });

  it('parameters change the geometry: thicker wall → bigger box', () => {
    const w3 = generateEnclosure({ wall: 3 });
    expect(bbox(w3.box).getSize(new Vector3()).x).toBeCloseTo(68.58 + 2 * 3.5, 2);
    const t = topology(posOf(w3.box));
    expect(t.open + t.nonManifold).toBe(0);
    expect(enclosureDims({ ...DEFAULT_ENCLOSURE, clearance: 1 }).outer[0]).toBeCloseTo(68.58 + 2 * 3, 2);
  });

  it('STL: binary, mm, Z up, manifold after a round trip, no brand text in the header', () => {
    const buf = exportSTLBinary(toStlFrame(e.box));
    const tris = new DataView(buf).getUint32(80, true);
    expect(buf.byteLength).toBe(84 + tris * 50);
    expect(new TextDecoder().decode(new Uint8Array(buf, 0, 80)).toLowerCase()).not.toContain('arduino');
    const p = parseSTL(buf);
    expect(p.length / 9).toBe(tris);
    const t = topology(p);
    expect(t.open).toBe(0);
    expect(t.nonManifold).toBe(0);
    expect(t.volume).toBeGreaterThan(5000);
    const bb = new Box3().setFromBufferAttribute({ count: p.length / 3, getX: (i: number) => p[i * 3], getY: (i: number) => p[i * 3 + 1], getZ: (i: number) => p[i * 3 + 2], isBufferAttribute: true } as never);
    const s = bb.getSize(new Vector3());
    expect(s.x).toBeCloseTo(73.58, 2);
    expect(s.y).toBeCloseTo(58.34, 2);
    expect(s.z).toBeCloseTo(d.wallHeight, 3);
    expect(bb.min.toArray()).toEqual([0, 0, 0]);
  });

  it('file names: elecvocad-<slug>-ev1-caja.stl / -tapa.stl with an ASCII slug', () => {
    expect(slugify('Mi Proyecto Ñandú!')).toBe('mi-proyecto-nandu');
    expect(slugify('  ')).toBe('proyecto');
    expect(boxFileName('Luces de Navidad')).toBe('elecvocad-luces-de-navidad-ev1-caja.stl');
    expect(lidFileName('Luces de Navidad')).toBe('elecvocad-luces-de-navidad-ev1-tapa.stl');
    expect(boxFileName('Arduino x')).toContain('ev1-caja'); // slug is the user's own name; the generator adds no brand
  });

  it('generation is fast (≤ 300 ms, C3D-US-05.4)', () => {
    const t0 = performance.now();
    generateEnclosure({ lid: true });
    expect(performance.now() - t0).toBeLessThan(300);
  });
});
