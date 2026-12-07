import { describe, expect, it } from 'vitest';
import {
  allRegions, cameraBasis, cubeTiles, directionForRegion, nearestRegion, regionKey, regionKind, regionLabel,
} from '../../src/ui/viewcube-math';

describe('view cube', () => {
  it('has 26 regions: 6 faces, 12 edges, 8 corners', () => {
    const rs = allRegions();
    expect(rs).toHaveLength(26);
    const kinds = rs.map(regionKind);
    expect(kinds.filter((k) => k === 'face')).toHaveLength(6);
    expect(kinds.filter((k) => k === 'edge')).toHaveLength(12);
    expect(kinds.filter((k) => k === 'corner')).toHaveLength(8);
  });

  it('maps faces, edges and corners to camera directions', () => {
    expect(directionForRegion([0, -1, 0])).toEqual([0, -1, 0]); // FRENTE: camera on −Y
    const top = directionForRegion([0, 0, 1]);
    expect(top[2]).toBeCloseTo(1, 6);
    expect(top[1]).toBeLessThan(0); // tiny tilt keeps front at the bottom
    const edge = directionForRegion([1, -1, 0]);
    expect(edge[0]).toBeCloseTo(Math.SQRT1_2); expect(edge[1]).toBeCloseTo(-Math.SQRT1_2);
    const corner = directionForRegion([1, -1, 1]);
    for (const v of corner) expect(Math.abs(v)).toBeCloseTo(1 / Math.sqrt(3));
  });

  it('builds an orthonormal camera basis with world Z up', () => {
    const { right, up, back } = cameraBasis([0, -1, 0]);
    expect(right.map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([1, 0, 0]);
    expect(up.map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([0, 0, 1]);
    expect(back).toEqual([0, -1, 0]);
  });

  it('only shows tiles of faces turned towards the camera, back to front', () => {
    const front = cubeTiles([0, -1, 0]);
    expect(front).toHaveLength(9); // one face
    expect(new Set(front.map((t) => regionKey(t.face)))).toEqual(new Set(['0,-1,0']));
    const iso = cubeTiles([1, -1, 1]);
    expect(iso).toHaveLength(27); // three faces
    for (let i = 1; i < iso.length; i++) expect(iso[i].depth).toBeGreaterThanOrEqual(iso[i - 1].depth);
    // centre tile of FRENTE is centred on screen when looking from the front
    const c = front.find((t) => regionKey(t.region) === '0,-1,0')!;
    const cx = c.points.reduce((a, p) => a + p[0], 0) / 4;
    const cy = c.points.reduce((a, p) => a + p[1], 0) / 4;
    expect(Math.abs(cx)).toBeLessThan(1e-9); expect(Math.abs(cy)).toBeLessThan(1e-9);
    // ARRIBA is drawn above FRENTE (screen y grows downwards)
    const isoTop = iso.find((t) => regionKey(t.region) === '0,0,1')!;
    const isoFront = iso.find((t) => regionKey(t.region) === '0,-1,0')!;
    const y = (t: typeof isoTop) => t.points.reduce((a, p) => a + p[1], 0) / 4;
    expect(y(isoTop)).toBeLessThan(y(isoFront));
  });

  it('finds the region nearest to the current view and labels it', () => {
    expect(nearestRegion([0.55, -1, 0.85])).toEqual([1, -1, 1]);
    expect(nearestRegion([0, -0.0001, 1])).toEqual([0, 0, 1]);
    expect(regionLabel([0, -1, 0])).toBe('FRENTE');
    expect(regionLabel([1, -1, 1])).toBe('ARRIBA · FRENTE · DERECHA');
  });
});
