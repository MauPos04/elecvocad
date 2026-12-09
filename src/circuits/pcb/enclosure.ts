/**
 * Enclosure from the board outline (1.10.0, ADR 0020): an open box sized from the PCB (outline, tallest part on each
 * side) with posts under the mounting holes, a slot for the off-board header J1 on the nearest wall, and an optional
 * flat lid with a lip. Same frame and printing rules as the EV-1 box (C3D-US-05): Y up, floor on the bed, no supports.
 */
import { BoxGeometry, CylinderGeometry, type BufferGeometry } from 'three';
import { subtract, unionAll } from '../../core/csg';
import { HEADER_KEY, type Board } from './board';
import { PCB_THICK } from './board3d';

export interface PcbBoxParams { wall: number; clearance: number; postDiameter: number; pilotDiameter: number; headroom: number; tolerance: number; lid: boolean }
export const DEFAULT_PCB_BOX: PcbBoxParams = { wall: 2, clearance: 1, postDiameter: 6, pilotDiameter: 2.5, headroom: 2, tolerance: 0.4, lid: true };
export interface PcbBoxDims { outer: [number, number, number]; boardBottom: number; boardTop: number; posts: [number, number][]; slot: { wall: 'x0' | 'x1' | 'z0' | 'z1'; from: number; to: number } | null; topParts: number; bottomParts: number }
export interface PcbBox { box: BufferGeometry; lid?: BufferGeometry; dims: PcbBoxDims }

const cube = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => { const g = new BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g; };
const post = (x: number, z: number, y0: number, y1: number, d: number) => { const g = new CylinderGeometry(d / 2, d / 2, y1 - y0, 32); g.translate(x, (y0 + y1) / 2, z); return g; };

/** Heights of the tallest body above and below the board (mm). */
export function partHeights(b: Board): { top: number; bottom: number } {
  let top = 0, bottom = 0;
  for (const f of b.fps) {
    const bd = f.fp.body;
    if (!bd) continue;
    const hgt = bd.kind === 'axial' ? (bd.z ?? 0) + bd.d / 2 : (bd.z ?? 0) + bd.h;
    if (f.side === 'B') bottom = Math.max(bottom, hgt); else top = Math.max(top, hgt);
  }
  return { top, bottom };
}

export function pcbBoxDims(b: Board, p: PcbBoxParams = DEFAULT_PCB_BOX): PcbBoxDims {
  const { w, h } = b.pcb, { top, bottom } = partHeights(b);
  const ox = p.wall + p.clearance;
  // Posts lift the board above the floor and above anything on its bottom side; 3 mm at least for the screw.
  const boardBottom = p.wall + Math.max(3, bottom + 1);
  const boardTop = boardBottom + PCB_THICK;
  const H = boardTop + top + p.headroom;
  const posts = b.holes.map(([x, y]) => [ox + x, ox + y] as [number, number]);
  let slot: PcbBoxDims['slot'] = null;
  const j = b.fps.find((f) => f.key === HEADER_KEY);
  if (j) {
    const [x0, y0, x1, y1] = j.box;
    const d = [['x0', x0], ['x1', w - x1], ['z0', y0], ['z1', h - y1]] as const;
    const near = [...d].sort((a, c) => a[1] - c[1])[0][0];
    slot = near === 'x0' || near === 'x1' ? { wall: near, from: ox + y0 - 1, to: ox + y1 + 1 } : { wall: near, from: ox + x0 - 1, to: ox + x1 + 1 };
  }
  return { outer: [w + 2 * ox, H, h + 2 * ox], boardBottom, boardTop, posts, slot, topParts: top, bottomParts: bottom };
}

export function generatePcbBox(b: Board, params: Partial<PcbBoxParams> = {}): PcbBox {
  const p = { ...DEFAULT_PCB_BOX, ...params };
  const d = pcbBoxDims(b, p);
  const [W, H, D] = d.outer;
  const shell = subtract(cube(0, 0, 0, W, H, D), cube(p.wall, p.wall, p.wall, W - p.wall, H + 1, D - p.wall));
  const posts = d.posts.map(([x, z]) => post(x, z, p.wall - 0.01, d.boardBottom, p.postDiameter));
  const pilots = d.posts.map(([x, z]) => post(x, z, p.wall, d.boardBottom + 1, p.pilotDiameter));
  const cuts: BufferGeometry[] = [...pilots];
  if (d.slot) {
    // Cable slot from just below the board top up to the rim (open at the top: nothing to bridge).
    const y0 = d.boardTop - p.tolerance, s = d.slot;
    if (s.wall === 'x0') cuts.push(cube(-1, y0, s.from - p.tolerance, p.wall + 1, H + 1, s.to + p.tolerance));
    if (s.wall === 'x1') cuts.push(cube(W - p.wall - 1, y0, s.from - p.tolerance, W + 1, H + 1, s.to + p.tolerance));
    if (s.wall === 'z0') cuts.push(cube(s.from - p.tolerance, y0, -1, s.to + p.tolerance, H + 1, p.wall + 1));
    if (s.wall === 'z1') cuts.push(cube(s.from - p.tolerance, y0, D - p.wall - 1, s.to + p.tolerance, H + 1, D + 1));
  }
  const solid = posts.length ? unionAll([shell, ...posts]) : shell;
  const box = cuts.length ? subtract(solid, unionAll(cuts)) : solid;
  const out: PcbBox = { box, dims: d };
  if (p.lid) {
    const T = 2, lipH = 2, lipW = 1.2, fit = 0.25;
    const plate = cube(0, 0, 0, W, T, D);
    const lipO = cube(p.wall + fit, T - 0.01, p.wall + fit, W - p.wall - fit, T + lipH, D - p.wall - fit);
    const lipI = cube(p.wall + fit + lipW, T - 0.5, p.wall + fit + lipW, W - p.wall - fit - lipW, T + lipH + 1, D - p.wall - fit - lipW);
    out.lid = unionAll([plate, subtract(lipO, lipI)]);
  }
  return out;
}

