/**
 * Block and brick views (1.9.0): solids turned into a grid of cubes (voxels) and the cubes grouped into bricks.
 * Own design: plain cubes for blocks; bricks are runs of up to three cells laid like masonry (each layer turns
 * 90°), with no studs or other features of any toy brand. View only: the document is not changed.
 */
import type { BufferGeometry } from 'three';

export interface VoxelGrid { origin: [number, number, number]; step: number; nx: number; ny: number; nz: number; cells: Uint8Array }
export interface Brick { x: number; y: number; z: number; len: number; axis: 0 | 1 }

/** Most cells along one axis; a finer request is coarsened to keep the view fast. */
export const VOXEL_MAX_AXIS = 96;

/** Cell size for a shape `size` mm across: about 24 cells along the longest side, at least 1 mm, in 0.5 mm steps. */
export function autoStep(size: number): number {
  return Math.max(1, Math.round((size / 24) * 2) / 2);
}

/** Fill a grid with the cells whose centres are inside the closed mesh (vertical ray parity per column). */
export function voxelize(geo: BufferGeometry, step: number): VoxelGrid {
  const pos = geo.getAttribute('position');
  const empty: VoxelGrid = { origin: [0, 0, 0], step, nx: 0, ny: 0, nz: 0, cells: new Uint8Array(0) };
  if (!pos || pos.count < 3) return empty;
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  const longest = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
  if (!(longest > 0)) return empty;
  step = Math.max(step, longest / VOXEL_MAX_AXIS);
  const nx = Math.max(1, Math.ceil((b.max.x - b.min.x) / step - 1e-9));
  const ny = Math.max(1, Math.ceil((b.max.y - b.min.y) / step - 1e-9));
  const nz = Math.max(1, Math.ceil((b.max.z - b.min.z) / step - 1e-9));
  const ox = b.min.x, oy = b.min.y, oz = b.min.z;
  // Bin triangles by the columns their XY bounds cover.
  const bins: number[][] = Array.from({ length: nx * ny }, () => []);
  const tri = pos.count / 3;
  const col = (v: number, o: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor((v - o) / step - 0.5)));
  for (let t = 0; t < tri; t++) {
    const xs = [pos.getX(3 * t), pos.getX(3 * t + 1), pos.getX(3 * t + 2)], ys = [pos.getY(3 * t), pos.getY(3 * t + 1), pos.getY(3 * t + 2)];
    const i0 = col(Math.min(...xs), ox, nx), i1 = Math.min(nx - 1, col(Math.max(...xs), ox, nx) + 1);
    const j0 = col(Math.min(...ys), oy, ny), j1 = Math.min(ny - 1, col(Math.max(...ys), oy, ny) + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) bins[i + nx * j].push(t);
  }
  const cells = new Uint8Array(nx * ny * nz);
  // A tiny offset keeps column rays off shared edges and vertices (which would count twice).
  const ex = step * 1.37e-4, ey = step * 2.91e-4;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const px = ox + (i + 0.5) * step + ex, py = oy + (j + 0.5) * step + ey;
    const zs: number[] = [];
    for (const t of bins[i + nx * j]) {
      const ax = pos.getX(3 * t), ay = pos.getY(3 * t), az = pos.getZ(3 * t);
      const bx = pos.getX(3 * t + 1), by = pos.getY(3 * t + 1), bz = pos.getZ(3 * t + 1);
      const cx = pos.getX(3 * t + 2), cy = pos.getY(3 * t + 2), cz = pos.getZ(3 * t + 2);
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-14) continue;
      const u = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / d;
      const v = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / d;
      if (u < 0 || v < 0 || u + v > 1) continue;
      zs.push(u * az + v * bz + (1 - u - v) * cz);
    }
    zs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < zs.length; k += 2) {
      const k0 = Math.max(0, Math.ceil((zs[k] - oz) / step - 0.5)), k1 = Math.min(nz - 1, Math.floor((zs[k + 1] - oz) / step - 0.5));
      for (let z = k0; z <= k1; z++) cells[i + nx * (j + ny * z)] = 1;
    }
  }
  return { origin: [ox, oy, oz], step, nx, ny, nz, cells };
}

export const filledCount = (g: VoxelGrid) => g.cells.reduce((n, c) => n + c, 0);

/** Group filled cells into bricks of up to `maxLen` cells: along X on even layers, along Y on odd ones. */
export function bricks(g: VoxelGrid, maxLen = 3): Brick[] {
  const out: Brick[] = [];
  const at = (x: number, y: number, z: number) => g.cells[x + g.nx * (y + g.ny * z)] === 1;
  for (let z = 0; z < g.nz; z++) {
    const axis: 0 | 1 = z % 2 === 0 ? 0 : 1;
    const [na, nb] = axis === 0 ? [g.nx, g.ny] : [g.ny, g.nx];
    for (let b = 0; b < nb; b++) {
      // Odd rows start with a shorter brick so joints are staggered (running bond).
      let a = 0;
      let first = true;
      while (a < na) {
        const filled = (k: number) => (axis === 0 ? at(k, b, z) : at(b, k, z));
        if (!filled(a)) { a++; first = true; continue; }
        const limit = first && b % 2 === 1 ? Math.max(1, maxLen - 1) : maxLen;
        let len = 1;
        while (len < limit && a + len < na && filled(a + len)) len++;
        out.push(axis === 0 ? { x: a, y: b, z, len, axis } : { x: b, y: a, z, len, axis });
        a += len;
        first = false;
      }
    }
  }
  return out;
}
