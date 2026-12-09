/** Circuit document model (immutable updates, undo/redo by snapshots). Units: one grid step = 0.1 in (2.54 mm). */
import { validatePcb, type PcbDoc } from './pcb/doc';
export type Pt = [number, number];
export type Rot = 0 | 90 | 180 | 270;
export type PropValue = number | string | boolean;

export type PartType =
  | 'breadboard_full' | 'breadboard_half'
  | 'resistor' | 'led' | 'led_rgb' | 'diode'
  | 'battery9v' | 'battery_aa' | 'coin3v'
  | 'button' | 'switch_slide' | 'pot' | 'ldr' | 'tmp36'
  | 'piezo' | 'servo' | 'motor' | 'multimeter' | 'ev1'
  | 'capacitor' | 'inductor' | 'npn' | 'pnp' | 'nmos' | 'funcgen' | 'scope'
  | 'gate_and' | 'gate_or' | 'gate_nand' | 'gate_nor' | 'gate_xor' | 'gate_not' | 'timer555' | 'opamp' | 'shift595' | 'seg7' | 'relay'
  | 'lcd' | 'ultrasonic'
  // 1.6.0
  | 'photodiode' | 'light_sensor' | 'flex' | 'fsr' | 'pir' | 'soil' | 'tilt' | 'gas' | 'ir_receiver'
  | 'zener' | 'dip_switch' | 'keypad' | 'header'
  | 'pmos' | 'darlington' | 'comparator' | 'optocoupler' | 'hbridge' | 'regulator' | 'relay_dpdt' | 'timer556'
  | 'schmitt' | 'dff' | 'jkff' | 'latch573' | 'counter393' | 'johnson4017' | 'adder283' | 'bcd7seg'
  | 'ledstrip' | 'bulb' | 'vibration' | 'gearmotor' | 'seg7x4' | 'psu' | 'solar' | 'fruit'
  // 1.7.0
  | 'i2c_expander' | 'lcd_i2c' | 'motor_encoder'
  | 'logic_analyzer' | 'pattern_gen' | 'freq_counter' | 'i2c_analyzer' | 'spi_analyzer' | 'voltmeter' | 'ammeter'
  // 1.8.0
  | 'subckt' | 'port';

export interface CPart { id: string; type: PartType; x: number; y: number; rot: Rot; props: Record<string, PropValue> }
export interface CWire { id: string; a: Pt; b: Pt; bends: Pt[]; color: number }
export interface CNote { id: string; x: number; y: number; text: string }
/** A subcircuit definition (1.8.0): its own sheet; `port` parts are its connections to the outside. */
export interface SubcktDef { id: string; name: string; parts: CPart[]; wires: CWire[] }
/** `pcb` (1.5.0) and `subckts` (1.8.0) are optional: circuits saved before them have none. */
export interface CircuitDoc { v: 1; parts: CPart[]; wires: CWire[]; notes?: CNote[]; pcb?: PcbDoc; subckts?: SubcktDef[] }

export const CIRCUIT_VERSION = 1;
export function emptyCircuit(): CircuitDoc { return { v: 1, parts: [], wires: [] }; }

let seq = 0;
export function newId(prefix: string): string {
  seq = (seq + 1) % 1e6;
  return `${prefix}${Date.now().toString(36)}${seq.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export const ptKey = (p: Pt) => `${p[0]},${p[1]}`;
export const samePt = (a: Pt, b: Pt) => a[0] === b[0] && a[1] === b[1];

/** Rotate a local offset by a multiple of 90° (clockwise on screen, y down). */
export function rotatePt(p: Pt, rot: Rot): Pt {
  const [x, y] = p;
  switch (rot) {
    case 90: return [-y, x];
    case 180: return [-x, -y];
    case 270: return [y, -x];
    default: return [x, y];
  }
}

/** Validate an unknown value as a circuit document (used when opening project files). */
export function validateCircuit(raw: unknown): CircuitDoc {
  const fail = (m: string): never => { throw new Error(`circuit: ${m}`); };
  if (!raw || typeof raw !== 'object') fail('not an object');
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) fail('unsupported version');
  if (!Array.isArray(r.parts) || !Array.isArray(r.wires)) fail('missing parts/wires');
  const isPt = (p: unknown): p is Pt => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n));
  for (const p of r.parts as unknown[]) {
    const q = p as Record<string, unknown>;
    if (!q || typeof q.id !== 'string' || typeof q.type !== 'string' || typeof q.x !== 'number' || typeof q.y !== 'number') fail('bad part');
    if (![0, 90, 180, 270].includes(q.rot as number)) fail('bad rotation');
    if (!q.props || typeof q.props !== 'object') fail('bad props');
  }
  for (const w of r.wires as unknown[]) {
    const q = w as Record<string, unknown>;
    if (!q || typeof q.id !== 'string' || !isPt(q.a) || !isPt(q.b) || !Array.isArray(q.bends) || !q.bends.every(isPt) || typeof q.color !== 'number') fail('bad wire');
  }
  if (r.notes !== undefined && !Array.isArray(r.notes)) fail('bad notes');
  if (r.subckts !== undefined) {
    if (!Array.isArray(r.subckts)) fail('bad subcircuits');
    for (const d of r.subckts as unknown[]) {
      const q = d as Record<string, unknown>;
      if (!q || typeof q.id !== 'string' || typeof q.name !== 'string' || !Array.isArray(q.parts) || !Array.isArray(q.wires)) fail('bad subcircuit');
      validateCircuit({ v: 1, parts: q.parts, wires: q.wires });
    }
  }
  if (r.pcb !== undefined) return { ...(raw as CircuitDoc), pcb: validatePcb(r.pcb) };
  return raw as CircuitDoc;
}
