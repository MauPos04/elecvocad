/**
 * EV-1 enclosure generator (C3D-US-05). Pure geometry: parameters → watertight BufferGeometry (manifold-3d through src/core/csg).
 * Frame (scene frame, mm): X along the long edge from the connector side, Y up, Z = board y into the board (down on the 2D canvas).
 * The box has its floor on the bed and its opening up; the lid is a flat plate printed on the bed (its lip points up). No supports needed:
 * every downward-facing surface is flat on the bed or at 45° (the USB-C opening has a pointed roof; the DC jack opening runs up to the rim).
 */
import { BoxGeometry, BufferGeometry, CylinderGeometry, Matrix4 } from 'three';
import { subtract, unionAll } from '../../core/csg';
import { ev1HeaderGroups } from '../models/ev1';
import { EV1_HOLES_MM, EV1_PCB, PITCH } from '../layout';

export interface EnclosureParams {
  /** Wall and floor thickness (mm). */
  wall: number;
  /** Gap between the PCB edge and the inner wall, per side (mm). */
  clearance: number;
  /** Post diameter / height (mm): the board rests on the posts, so they must be wider than its mounting holes (EV1_HOLE_D). */
  postDiameter: number;
  postHeight: number;
  /** Blind pilot hole in each post for a self-tapping M3 screw (mm). */
  pilotDiameter: number;
  /** Extra room added to each opening (FDM tolerance, per side, mm). */
  tolerance: number;
  /** Also generate the flat lid (unchecked by default). */
  lid: boolean;
}
export const DEFAULT_ENCLOSURE: EnclosureParams = { wall: 2.0, clearance: 0.5, postDiameter: 5.6, postHeight: 6.0, pilotDiameter: 2.5, tolerance: 0.4, lid: false };

/** Clearance is editable between these limits (mm, per side; C3D-US-05). */
export const CLEARANCE_MIN = 0.2;
export const CLEARANCE_MAX = 1.0;

/** Validates a clearance typed in the dialog: empty or non-numeric → default 0.5; otherwise clamped to [0.2, 1.0]. */
export function clampClearance(value: string | number): number {
  const n = typeof value === 'number' ? value : parseFloat(value.replace(',', '.'));
  if (!Number.isFinite(n)) return DEFAULT_ENCLOSURE.clearance;
  return Math.min(CLEARANCE_MAX, Math.max(CLEARANCE_MIN, n));
}

/** Board facts (mm), shared with the 3D model. */
export const PCB_T = 1.6;
export const PCB_W = EV1_PCB.x1 - EV1_PCB.x0; // 68.58 along X
export const PCB_D = EV1_PCB.z1 - EV1_PCB.z0; // 53.34 along Z
export const USB = { w: 9.0, h: 3.2, y: 5.2 * PITCH - EV1_PCB.z0 };   // opening on the connector (X = 0) wall
export const JACK = { w: 9.0, h: 11.0, y: 15.2 * PITCH - EV1_PCB.z0 };
export const RESET = { x: 4 * PITCH, y: 2.4 * PITCH - EV1_PCB.z0, d: 4.0 };
const HEADROOM = 1.0;
/** Lid plate thickness and lip height (mm). */
export const LID_T = 2.0;
export const LID_LIP = 2.0;

export interface EnclosureDims { outer: [number, number, number]; inner: [number, number, number]; wallHeight: number; boardTop: number; posts: [number, number][] }
export function enclosureDims(p: EnclosureParams = DEFAULT_ENCLOSURE): EnclosureDims {
  const boardTop = p.wall + p.postHeight + PCB_T;
  const wallHeight = boardTop + JACK.h + p.tolerance + HEADROOM;
  const ox = p.wall + p.clearance;
  return {
    outer: [PCB_W + 2 * (p.clearance + p.wall), wallHeight, PCB_D + 2 * (p.clearance + p.wall)],
    inner: [PCB_W + 2 * p.clearance, wallHeight - p.wall, PCB_D + 2 * p.clearance],
    wallHeight, boardTop,
    posts: EV1_HOLES_MM.map(([x, y]) => [ox + x, ox + y] as [number, number]),
  };
}

/** Axis-aligned box from min/max corners. */
function cube(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): BufferGeometry {
  const g = new BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}
function post(x: number, z: number, y0: number, y1: number, d: number): BufferGeometry {
  const g = new CylinderGeometry(d / 2, d / 2, y1 - y0, 32);
  g.translate(x, (y0 + y1) / 2, z);
  return g;
}
/** 45° roof over a rectangular opening: upper half of a square-section prism along X (the lower half would cut below the opening). */
function roof(x0: number, x1: number, yTop: number, zc: number, halfW: number): BufferGeometry {
  const g = new CylinderGeometry(halfW, halfW, x1 - x0, 4);
  g.rotateZ(Math.PI / 2);
  g.translate((x0 + x1) / 2, yTop, zc);
  return subtract(g, cube(x0 - 1, yTop - halfW - 1, zc - halfW - 1, x1 + 1, yTop - 0.01, zc + halfW + 1));
}

export interface Enclosure { box: BufferGeometry; lid?: BufferGeometry; dims: EnclosureDims; params: EnclosureParams }

export function generateEnclosure(params: Partial<EnclosureParams> = {}): Enclosure {
  const p = { ...DEFAULT_ENCLOSURE, ...params };
  p.clearance = clampClearance(p.clearance);
  const d = enclosureDims(p);
  const [W, H, D] = d.outer;
  const ox = p.wall + p.clearance;
  const t = p.tolerance;
  // Shell: outer block minus the open-top cavity.
  const shell = subtract(cube(0, 0, 0, W, H, D), cube(p.wall, p.wall, p.wall, W - p.wall, H + 1, D - p.wall));
  const posts = d.posts.map(([x, z]) => post(x, z, p.wall - 0.01, p.wall + p.postHeight, p.postDiameter));
  const joined = unionAll([shell, ...posts]);
  const pilots = d.posts.map(([x, z]) => post(x, z, p.wall, p.wall + p.postHeight + 1, p.pilotDiameter)); // the floor stays closed
  // Openings on the connector wall (X = 0). Heights are measured from the board top (connectors sit on the PCB), with the tolerance below too.
  const yb = d.boardTop;
  const usbW = USB.w + 2 * t, usbH = USB.h + t;
  const usbCut = unionAll([cube(-1, yb - t, ox + USB.y - usbW / 2, p.wall + 1, yb + usbH, ox + USB.y + usbW / 2), roof(-1, p.wall + 1, yb + usbH, ox + USB.y, usbW / 2)]);
  const jackW = JACK.w + 2 * t;
  const jackCut = cube(-1, yb - t, ox + JACK.y - jackW / 2, p.wall + 1, H + 1, ox + JACK.y + jackW / 2); // open to the rim: nothing to bridge
  const box = subtract(joined, unionAll([usbCut, jackCut, ...pilots]));
  const out: Enclosure = { box, dims: d, params: p };
  if (p.lid) out.lid = generateLid(p, d);
  return out;
}

/**
 * Flat lid: plate on the bed, a lip (pointing up while printing) that sits inside the walls, windows over the header rows and a RESET hole.
 * To close the box the lid is turned over about its long edge, so everything that must match the board is mirrored here (z → D − z).
 */
export function generateLid(p: EnclosureParams, d: EnclosureDims): BufferGeometry {
  const [W, , D] = d.outer;
  const T = LID_T, lipH = LID_LIP, lipW = 1.2, fit = 0.25;
  const ox = p.wall + p.clearance;
  const plate = cube(0, 0, 0, W, T, D);
  const outer = cube(p.wall + fit, T - 0.01, p.wall + fit, W - p.wall - fit, T + lipH, D - p.wall - fit);
  const inner = cube(p.wall + fit + lipW, T - 0.5, p.wall + fit + lipW, W - p.wall - fit - lipW, T + lipH + 1, D - p.wall - fit - lipW);
  // The DC jack is taller than the lip's lower edge: leave a gap in the lip there.
  const jackZ = D - (ox + JACK.y), jackHalf = JACK.w / 2 + p.tolerance;
  const jackGap = cube(-1, T - 0.5, jackZ - jackHalf, p.wall + fit + lipW + 1, T + lipH + 1, jackZ + jackHalf);
  const lip = subtract(outer, unionAll([inner, jackGap]));
  const windows: BufferGeometry[] = [];
  for (const g of ev1HeaderGroups()) {
    const zc = D - (ox + (g.z * PITCH - EV1_PCB.z0)); // header row centre, mirrored
    windows.push(cube(ox + (g.x0 - 0.5) * PITCH - 1, -1, zc - PITCH / 2 - 1, ox + (g.x1 + 0.5) * PITCH + 1, T + lipH + 1, zc + PITCH / 2 + 1));
  }
  const reset = new CylinderGeometry(RESET.d / 2, RESET.d / 2, T + lipH + 2, 24);
  reset.translate(ox + RESET.x, (T + lipH) / 2, D - (ox + RESET.y));
  return subtract(unionAll([plate, lip]), unionAll([...windows, reset]));
}

/** Rotate a Y-up scene-frame mesh into the STL convention (Z up, right-handed) and move it to the positive octant. */
export function toStlFrame(geo: BufferGeometry): BufferGeometry {
  const g = geo.clone();
  g.applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2)); // (x, y, z) → (x, −z, y)
  g.computeBoundingBox();
  const b = g.boundingBox!;
  g.translate(-b.min.x, -b.min.y, -b.min.z);
  g.computeVertexNormals();
  return g;
}

/** ASCII, lower-case, hyphenated project slug for file names. */
export function slugify(name: string): string {
  const s = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s || 'proyecto';
}
export const boxFileName = (project: string) => `elecvocad-${slugify(project)}-ev1-caja.stl`;
export const lidFileName = (project: string) => `elecvocad-${slugify(project)}-ev1-tapa.stl`;
