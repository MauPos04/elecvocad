/**
 * Pure mapping from the circuit document (2D grid, 1 step = 0.1 in) to 3D millimetres.
 * Axes: Y up (the table is y = 0); document x → X, document y (down on screen) → Z, so the top view matches the 2D canvas.
 * No three.js renderer here: everything is testable in Node.
 */
import { CATALOG, pinWorld, type PinDef } from '../circuits/catalog';
import type { CircuitDoc, CPart, CWire, Pt, Rot } from '../circuits/model';
import { ptKey } from '../circuits/model';

/** One grid step in millimetres (0.1 in). */
export const PITCH = 2.54;
/** Breadboard body height (top face, where parts plug in). */
export const BB_HEIGHT = 8.5;
/** EV-1 stack: feet, PCB, female headers. */
export const EV1_FOOT = 3;
export const EV1_PCB_T = 1.6;
export const EV1_HEADER_H = 8.5;
export const EV1_PCB_TOP = EV1_FOOT + EV1_PCB_T;
export const EV1_PIN_TOP = EV1_PCB_TOP + EV1_HEADER_H;
/** EV-1 PCB outline in local mm (x from the connector side; z = document y). 68.58 × 53.34 mm (C3D-US-02.1). */
export const EV1_PCB = { x0: 0, x1: 27 * PITCH, z0: -0.5 * PITCH, z1: 20.5 * PITCH } as const;
/** Mounting hole diameter (mm). */
export const EV1_HOLE_D = 3.2;
/** Mounting holes (C3D-US-05.1), mm from the PCB corner on the connector side (x along the long edge, y into the board). An M3 screw head fits on each one. */
export const EV1_HOLES_MM: [number, number][] = [[5.08, 2.54], [15.24, 50.8], [66.04, 7.62], [66.04, 35.56]];
export const ev1HoleLocal = ([x, y]: [number, number]): [number, number] => [EV1_PCB.x0 + x, EV1_PCB.z0 + y];

export const toMm = (p: Pt): [number, number] => [p[0] * PITCH, p[1] * PITCH];
/** Rotation about Y for a document rotation (clockwise on screen with y down). */
export const rotY = (rot: Rot): number => (-rot * Math.PI) / 180;

/** Rotate a local mm offset (x, z) the same way the group rotation does. */
export function rotateLocal([x, z]: [number, number], rot: Rot): [number, number] {
  const a = rotY(rot);
  const c = Math.cos(a), s = Math.sin(a);
  return [x * c + z * s, -x * s + z * c];
}

const isBB = (p: CPart) => p.type === 'breadboard_full' || p.type === 'breadboard_half';

/** Height of every socket (breadboard holes, EV-1 headers) keyed by grid point. */
export type MountMap = Map<string, number>;
export function mountMap(doc: CircuitDoc): MountMap {
  const m: MountMap = new Map();
  for (const p of doc.parts) {
    const h = isBB(p) ? BB_HEIGHT : p.type === 'ev1' ? EV1_PIN_TOP : -1;
    if (h < 0) continue;
    for (const pin of CATALOG[p.type].pins) {
      const k = ptKey(pinWorld(p, pin));
      m.set(k, Math.max(m.get(k) ?? 0, h));
    }
  }
  return m;
}

/** Base height of a part: breadboards and boards sit on the table; other parts on the highest socket their pins plug into. */
export function partBase(part: CPart, map: MountMap): number {
  if (isBB(part) || part.type === 'ev1') return 0;
  let h = 0;
  for (const pin of CATALOG[part.type].pins) h = Math.max(h, map.get(ptKey(pinWorld(part, pin))) ?? 0);
  return h;
}

/** Height of a pin's contact point. */
export function pinHeight(part: CPart, pin: PinDef, map: MountMap): number {
  if (isBB(part)) return BB_HEIGHT;
  if (part.type === 'ev1') return EV1_PIN_TOP;
  return map.get(ptKey(pinWorld(part, pin))) ?? partBase(part, map) + 1;
}

export interface Placement { position: [number, number, number]; rotationY: number }
export function partPlacement(part: CPart, map: MountMap): Placement {
  const [x, z] = toMm([part.x, part.y]);
  return { position: [x, partBase(part, map), z], rotationY: rotY(part.rot) };
}

/** World position (mm) of a part pin. */
export function pin3D(part: CPart, pinId: string, map: MountMap): [number, number, number] {
  const pin = CATALOG[part.type].pins.find((q) => q.id === pinId);
  if (!pin) throw new Error(`pin ${pinId} not on ${part.type}`);
  const [x, z] = toMm(pinWorld(part, pin));
  return [x, pinHeight(part, pin, map), z];
}

/** Height of a wire end: the socket it plugs into, else a part pin there, else the table. */
export function pointHeight(doc: CircuitDoc, p: Pt, map: MountMap): number {
  const k = ptKey(p);
  const m = map.get(k);
  if (m !== undefined) return m;
  for (const part of doc.parts) for (const pin of CATALOG[part.type].pins) if (ptKey(pinWorld(part, pin)) === k) return pinHeight(part, pin, map);
  return 0;
}

/** Wire depth below the socket surface (the end plugs into the hole). */
export const WIRE_PLUG = 2;
/** Control points (mm) of a wire: plugged ends, vertical rise, then the 2D route (bends) lifted above the board. */
export function wirePoints(doc: CircuitDoc, w: CWire, map: MountMap): [number, number, number][] {
  const route = [w.a, ...w.bends, w.b];
  const ha = pointHeight(doc, w.a, map), hb = pointHeight(doc, w.b, map);
  let len = 0;
  for (let i = 1; i < route.length; i++) len += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]) * PITCH;
  const lift = Math.min(18, Math.max(4, 4 + 0.08 * len));
  const top = Math.max(ha, hb) + lift;
  const [ax, az] = toMm(w.a), [bx, bz] = toMm(w.b);
  const pts: [number, number, number][] = [[ax, ha - WIRE_PLUG, az], [ax, ha + lift * 0.55, az]];
  if (w.bends.length) for (const q of w.bends) { const [x, z] = toMm(q); pts.push([x, top, z]); }
  else pts.push([(ax + bx) / 2, top, (az + bz) / 2]);
  pts.push([bx, hb + lift * 0.55, bz], [bx, hb - WIRE_PLUG, bz]);
  return pts;
}

/** Stable key of everything that changes a part's geometry. */
export function partKey(part: CPart, map: MountMap): string {
  return JSON.stringify([part.type, part.x, part.y, part.rot, part.props, partBase(part, map)]);
}
