import { BoxGeometry, CylinderGeometry, Mesh, type BufferGeometry, type Material } from 'three';

/** Box from min/max corners (mm, local). */
export function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: Material | Material[]): Mesh {
  const g = new BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  const m = new Mesh(g, mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return m;
}
/** Vertical cylinder standing on y0. */
export function cyl(x: number, y0: number, z: number, r: number, h: number, mat: Material, seg = 16): Mesh {
  const m = new Mesh(new CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y0 + h / 2, z);
  return m;
}
export function disposeTree(obj: { traverse(fn: (o: unknown) => void): void }): void {
  obj.traverse((o) => { const g = (o as { geometry?: BufferGeometry }).geometry; g?.dispose(); });
}
