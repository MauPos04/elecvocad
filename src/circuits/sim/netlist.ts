/**
 * Netlist by geometry: every pin, breadboard hole and wire end lives on an integer grid point.
 * Points at the same coordinates are connected; breadboard strips, wires, button contacts,
 * the slide switch, the H-bridge's GND pins and the board's GND pins merge points into nets (union–find).
 */
import { breadboardStrips, CATALOG, partPins } from '../catalog';
import type { CircuitDoc, CPart } from '../model';
import { ptKey } from '../model';

/** `live`: values changed during the simulation (the slide switch position). */
export interface NetInputs { pressed?: ReadonlySet<string>; live?: ReadonlyMap<string, Record<string, number | string>> }

export interface Netlist {
  /** Net index of a part pin. */
  pinNet(partId: string, pinId: string): number;
  /** Net index at a grid point (or -1 if nothing is there). */
  pointNet(x: number, y: number): number;
  netCount: number;
  /** Number of component pins (not breadboard holes) in each net. */
  componentPins: number[];
  /** Wires per net (by id) to highlight shorts. */
  wiresOfNet: Map<number, string[]>;
}

class DSU {
  parent: number[] = [];
  add(): number { this.parent.push(this.parent.length); return this.parent.length - 1; }
  find(i: number): number { while (this.parent[i] !== i) { this.parent[i] = this.parent[this.parent[i]]; i = this.parent[i]; } return i; }
  union(a: number, b: number) { const ra = this.find(a), rb = this.find(b); if (ra !== rb) this.parent[ra] = rb; }
}

const isBreadboard = (p: CPart) => p.type === 'breadboard_full' || p.type === 'breadboard_half';

export function buildNetlist(doc: CircuitDoc, inputs: NetInputs = {}): Netlist {
  const dsu = new DSU();
  const points = new Map<string, number>();
  const at = (x: number, y: number) => {
    const k = ptKey([x, y]);
    let i = points.get(k);
    if (i === undefined) { i = dsu.add(); points.set(k, i); }
    return i;
  };
  const pinPoint = new Map<string, number>();
  const compPinPoints: number[] = [];
  for (const part of doc.parts) {
    const local = new Map<string, number>();
    for (const { pin, at: w } of partPins(part)) {
      const i = at(w[0], w[1]);
      local.set(pin.id, i);
      pinPoint.set(`${part.id}:${pin.id}`, i);
      if (!isBreadboard(part)) compPinPoints.push(i);
    }
    const join = (a: string, b: string) => { const x = local.get(a), y = local.get(b); if (x !== undefined && y !== undefined) dsu.union(x, y); };
    if (isBreadboard(part)) {
      for (const strip of breadboardStrips(part.type)) for (let s = 1; s < strip.length; s++) join(strip[0], strip[s]);
    } else if (part.type === 'button') {
      join('1a', '1b'); join('2a', '2b');
      if (inputs.pressed?.has(part.id)) join('1a', '2a');
    } else if (part.type === 'switch_slide') {
      join('c', (inputs.live?.get(part.id)?.pos ?? part.props.pos) === 'r' ? 'r' : 'l');
    } else if (part.type === 'ev1') {
      join('GND', 'GND2'); join('GND', 'GND3'); join('SDA', 'A4'); join('SCL', 'A5');
    } else if (part.type === 'hbridge') {
      // The four centre GND pins are one heat-sink frame inside the package.
      join('gnd', 'gnd2'); join('gnd', 'gnd3'); join('gnd', 'gnd4');
    }
  }
  const wireEnds: [string, number][] = [];
  for (const w of doc.wires) {
    const a = at(w.a[0], w.a[1]), b = at(w.b[0], w.b[1]);
    dsu.union(a, b);
    wireEnds.push([w.id, a]);
  }
  // Compact net ids.
  const netId = new Map<number, number>();
  const net = (i: number) => {
    const r = dsu.find(i);
    let n = netId.get(r);
    if (n === undefined) { n = netId.size; netId.set(r, n); }
    return n;
  };
  for (const i of points.values()) net(i);
  const componentPins = new Array(netId.size).fill(0);
  for (const i of compPinPoints) componentPins[net(i)]++;
  const wiresOfNet = new Map<number, string[]>();
  for (const [id, i] of wireEnds) { const n = net(i); wiresOfNet.set(n, [...(wiresOfNet.get(n) ?? []), id]); }
  return {
    pinNet: (partId, pinId) => { const i = pinPoint.get(`${partId}:${pinId}`); return i === undefined ? -1 : net(i); },
    pointNet: (x, y) => { const i = points.get(ptKey([x, y])); return i === undefined ? -1 : net(i); },
    netCount: netId.size,
    componentPins,
    wiresOfNet,
  };
}

/** Holes of the same strip as a given breadboard pin (for hover highlight). */
export function stripOf(part: CPart, pinId: string): string[] {
  if (!isBreadboard(part)) return [pinId];
  return breadboardStrips(part.type).find((s) => s.includes(pinId)) ?? [pinId];
}

export { isBreadboard, CATALOG };
