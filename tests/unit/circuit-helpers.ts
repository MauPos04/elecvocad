import type { CircuitDoc, CPart, CWire, PartType, Pt, Rot } from '../../src/circuits/model';
let n = 0;
export function part(type: PartType, x: number, y: number, props: CPart['props'] = {}, rot: Rot = 0): CPart { return { id: `${type}${++n}`, type, x, y, rot, props }; }
export function wire(a: Pt, b: Pt, color = 0): CWire { return { id: `w${++n}`, a, b, bends: [], color }; }
export function doc(parts: CPart[], wires: CWire[] = []): CircuitDoc { return { v: 1, parts, wires }; }
/** World position of a pin. */
import { CATALOG, pinWorld } from '../../src/circuits/catalog';
export function pin(p: CPart, id: string): Pt { const d = CATALOG[p.type].pins.find((x) => x.id === id); if (!d) throw new Error(id); return pinWorld(p, d); }
