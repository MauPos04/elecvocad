/**
 * Circuit evaluation: turns the document + interactive state + microcontroller pin drives into
 * solver elements, solves the DC operating point (averaging over PWM phases) and derives what each
 * part shows (LED brightness, meter reading, servo angle…) plus educational alerts.
 */
import type { LcdView } from './hd44780';
import { CATALOG, LED_VF, partPins, unoPinNumber, type LedColor } from '../catalog';
import { BJT_PKG, capVolts, MOS_PKG, pkgOf, resWatts } from '../variants';
import type { CircuitDoc, CPart } from '../model';
import { ptKey } from '../model';
import { buildNetlist, isBreadboard, type Netlist } from './netlist';
import { solveDC, type Elem } from './mna';
import { AnalogSolver, type AElem } from './analog';
import { gateChip, relay, shiftRegister, timer555, type Device, type GateKind } from './devices';
import { relayCoil, seg7Common } from '../variants';

export const LED_RS = 2;
export const LED_I_NOMINAL = 0.02;
export const LED_I_WARN = 0.02;
export const LED_I_DAMAGE = 0.1;
export const PIN_I_WARN = 0.04;
export const SHORT_I = 10;
const R_SRC = 1e-3;
const R_AMMETER = 1e-3;
const R_PULLUP = 35e3;

export type PinMode = 'in' | 'pullup' | 'out';
export interface PinDrive { mode: PinMode; level: number; duty?: number; freq?: number; pulseUs?: number }
/** Drives per board (part id) indexed by board pin number 0–19. */
export type McuDrives = Map<string, PinDrive[]>;

export interface CircuitInputs {
  pressed?: ReadonlySet<string>;
  damaged?: ReadonlySet<string>;
  drives?: McuDrives;
  /** Live overrides of part properties during simulation (pot position, light, temperature…). */
  live?: ReadonlyMap<string, Record<string, number | string>>;
}

export type AlertKind = 'short' | 'unconnected' | 'wireOpen' | 'ledOver' | 'ledDamaged' | 'polarity' | 'pinOver' | 'floating' | 'ohmPowered' | 'noSupply' | 'capReverse' | 'overCurrent' | 'overPower' | 'overVoltage';
export interface Alert { kind: AlertKind; partId: string; pins?: string[]; value?: number; wires?: string[]; /** Rated value the alert compares against (W, V, A). */ limit?: number }

export interface PartState {
  brightness?: number; current?: number; damaged?: boolean; over?: boolean;
  rgb?: [number, number, number];
  reading?: { value: number; unit: 'V' | 'A' | 'Ω'; ol?: boolean };
  angle?: number; speed?: number; freq?: number; pressed?: boolean; volts?: number; tx?: boolean;
  /** Mean dissipated power (W): resistors and transistors. */
  power?: number;
  /** Oscilloscope screen (only while the time-domain simulation runs). */
  scope?: ScopeView;
  /** Relay contact closed, 555 output latch set. */
  on?: boolean;
  /** Seven-segment display: brightness 0–1 of segments a…g and the decimal point. */
  segs?: number[];
  /** Shift register: the eight output latches (bit 0 = QA). */
  bits?: number;
  /** Logic chip: level of each gate output (true = high), empty when unpowered. */
  logic?: boolean[];
  /** Character LCD: what the controller shows plus contrast 0–1 from the V0 pin (the engine fills `view`). */
  lcd?: { contrast: number; powered: boolean; view?: LcdView };
  /** Ultrasonic sensor: echo output high, distance in cm. */
  echo?: boolean; dist?: number;
  /** Signal generator settings in effect (they can change during the simulation). */
  gen?: { wave: Wave; freq: number; amp: number; offset: number };
}

/** What an oscilloscope shows: up to SCOPE_POINTS samples spread over 10 horizontal divisions. */
export interface ScopeView {
  /** Seconds per division. */
  tdiv: number;
  /** Samples per channel (null = channel not connected); `n` of them are valid, from the left edge. */
  ch: [Float32Array | null, Float32Array | null];
  n: number;
  /** Volts per division of each channel (auto scale, 1-2-5 steps, ground on the centre line). */
  vdiv: [number, number];
  /** True when the sweep is aligned on a rising edge of the trigger channel. */
  triggered: boolean;
}
export const SCOPE_POINTS = 500;

/** Part types that need the time-domain (analog) solver; circuits without them keep the 1.0 DC path. */
export const ANALOG_TYPES: ReadonlySet<string> = new Set(['capacitor', 'inductor', 'npn', 'pnp', 'nmos', 'funcgen', 'scope',
  'gate_and', 'gate_or', 'gate_nand', 'gate_nor', 'gate_xor', 'gate_not', 'timer555', 'opamp', 'shift595', 'relay']);
/** Generic op-amp: open-loop gain and output resistance (a general-purpose bipolar part). */
export const OPAMP_GAIN = 1e5;
export const OPAMP_ROUT = 75;
/** Seven-segment segments in display order (a … g, decimal point). */
export const SEG7_SEGS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'] as const;
/**
 * Pins a chip needs to work: only these raise the "unconnected" alert (unused gates, NC and offset pins may stay free).
 * Seven-segment: one of the two common pins is enough (checked apart).
 */
const REQUIRED_PINS: Partial<Record<string, string[]>> = {
  gate_and: ['vcc', 'gnd'], gate_or: ['vcc', 'gnd'], gate_nand: ['vcc', 'gnd'], gate_nor: ['vcc', 'gnd'], gate_xor: ['vcc', 'gnd'], gate_not: ['vcc', 'gnd'],
  timer555: ['vcc', 'gnd', 'reset', 'trig', 'thr'], opamp: ['vpos', 'vneg', 'inp', 'inn', 'out'],
  shift595: ['vcc', 'gnd', 'ser', 'srclk', 'rclk', 'srclr', 'oe'], relay: ['c1', 'c2', 'com'], seg7: [],
  lcd: ['vss', 'vdd', 'rs', 'e', 'd4', 'd5', 'd6', 'd7'], ultrasonic: ['vcc', 'gnd', 'trig', 'echo'],
};
/** Logic supply below which the LCD controller is reset and the sensor stays silent. */
export const LCD_MIN_V = 4;
export const SONAR_MIN_V = 4;
export function lcdBacklight(v: unknown): { vf: number; rs: number } { return String(v ?? 'blue') === 'green' ? { vf: 2.1, rs: 100 } : { vf: 3.0, rs: 100 }; }
export const needsAnalog = (doc: CircuitDoc) => doc.parts.some((p) => ANALOG_TYPES.has(p.type));
/** Transistor limits and the MOSFET k depend on the package: see `BJT_PKG` / `MOS_PKG` in variants.ts. */
export const MOS_LAMBDA = 0.01;
export const FUNCGEN_R = 50;

export type Wave = 'sine' | 'square' | 'triangle';
/** Signal generator output at time t (s). */
export function waveAt(wave: Wave, freq: number, amp: number, offset: number, t: number): number {
  const ph = t * freq - Math.floor(t * freq);
  if (wave === 'square') return offset + (ph < 0.5 ? amp : -amp);
  if (wave === 'triangle') return offset + amp * (ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph);
  return offset + amp * Math.sin(2 * Math.PI * ph);
}

export interface CircuitResult {
  netlist: Netlist;
  /** Average voltage of each net. */
  v: Float64Array;
  parts: Map<string, PartState>;
  alerts: Alert[];
  /** LEDs that reached the damage current in this evaluation. */
  newlyDamaged: string[];
  pinVoltage(partId: string, pinId: string): number;
}

const prop = (p: CPart, live: CircuitInputs['live'], k: string): number | string | boolean | undefined => live?.get(p.id)?.[k] ?? p.props[k] ?? CATALOG[p.type].defaults[k];
const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);

export function ldrOhms(light: number): number {
  const l = Math.min(100, Math.max(0, light));
  return 200e3 * Math.exp((-l * Math.log(200)) / 100); // 200 kΩ (dark) … 1 kΩ (bright)
}
export const tmp36Volts = (t: number) => 0.5 + 0.01 * t;
export const batteryVolts = (p: CPart) => (p.type === 'battery9v' ? 9 : p.type === 'coin3v' ? 3 : 1.5 * Math.min(4, Math.max(1, Math.round(num(p.props.count, 1)))));

export interface Tagged { part: string; role: string; e: AElem }
/** A mixed-signal device (logic chip, 555, shift register, relay) and the part it belongs to. */
export interface DevEntry { part: string; d: Device }
/** One EV-1 pin driven by the program. */
export interface PinEl { part: string; pin: number; pinId: string; node: number; gnd: number; drive: PinDrive }

/** Elements of a circuit that do not depend on time or on the program (pins are listed separately). */
export interface BuiltCircuit {
  net: Netlist;
  N: number;
  ground: number;
  base: Tagged[];
  tmpParts: CPart[];
  pinEls: PinEl[];
  shorted: Set<string>;
  /** Alerts found while building (shorted sources). */
  alerts: Alert[];
  /** Mixed-signal devices; their elements are in `base` (roles `dev0`, `dev1`…). */
  devices: DevEntry[];
}

/** Per-element results accumulated by a solve (DC: over PWM phases; time domain: over the frame). */
export interface Accum {
  vAvg: Float64Array;
  curAvg: Map<Tagged, number>;
  curMax: Map<Tagged, number>;
  pinCurAvg: Map<PinEl, number>;
  pinCurMax: Map<PinEl, number>;
  scopes?: Map<string, ScopeView>;
  /** Mean power (W) dissipated by resistors and transistors over the frame. */
  powAvg?: Map<Tagged, number>;
}

/** Instantaneous power (W) of an element that dissipates heat (R, Q, M); 0 for the others. `ib` is the base current of a Q. */
export function elemPower(e: AElem, v: ArrayLike<number>, i: number, ib = 0): number {
  switch (e.kind) {
    case 'R': return i * i * e.ohms;
    case 'Q': return Math.abs((v[e.c] - v[e.e]) * i + (v[e.b] - v[e.e]) * ib);
    case 'M': return Math.abs((v[e.d] - v[e.s]) * i);
    default: return 0;
  }
}

export function buildCircuit(doc: CircuitDoc, inputs: CircuitInputs = {}): BuiltCircuit {
  const net = buildNetlist(doc, { pressed: inputs.pressed });
  // Nodes beyond the netlist are internal to a part (relay coil between its resistance and inductance).
  let N = net.netCount;
  const alerts: Alert[] = [];
  const pn = (p: CPart, pin: string) => net.pinNet(p.id, pin);

  // Ground reference: board GND, else first battery negative, else net 0.
  let ground = 0;
  const board = doc.parts.find((p) => p.type === 'ev1');
  const bat = doc.parts.find((p) => p.type.startsWith('battery') || p.type === 'coin3v');
  if (board) ground = pn(board, 'GND'); else if (bat) ground = pn(bat, 'neg');
  if (ground < 0) ground = 0;

  // Static elements (do not depend on PWM phase).
  const base: Tagged[] = [];
  const shorted = new Set<string>();
  const addSource = (p: CPart, role: string, pos: number, neg: number, volts: number, r = R_SRC) => {
    if (pos === neg) { shorted.add(p.id); alerts.push({ kind: 'short', partId: p.id, wires: net.wiresOfNet.get(pos) ?? [] }); return; }
    base.push({ part: p.id, role, e: { kind: 'V', p: pos, n: neg, volts, r } });
  };
  const tmpParts: CPart[] = [];
  const devices: DevEntry[] = [];
  const addDevice = (p: CPart, d: Device, extra: AElem[] = []) => {
    d.elems.forEach((e, i) => base.push({ part: p.id, role: `dev${i}`, e }));
    extra.forEach((e, i) => base.push({ part: p.id, role: `x${i}`, e }));
    devices.push({ part: p.id, d });
  };
  for (const p of doc.parts) {
    const live = inputs.live;
    switch (p.type) {
      case 'resistor': base.push({ part: p.id, role: 'r', e: { kind: 'R', a: pn(p, 'p1'), b: pn(p, 'p2'), ohms: num(prop(p, live, 'ohms'), 1000) } }); break;
      case 'led': if (!inputs.damaged?.has(p.id)) base.push({ part: p.id, role: 'd', e: { kind: 'D', a: pn(p, 'a'), k: pn(p, 'k'), vf: LED_VF[(prop(p, live, 'color') as LedColor) ?? 'red'] ?? 2, rs: LED_RS } }); break;
      case 'led_rgb': if (!inputs.damaged?.has(p.id)) (['r', 'g', 'b'] as const).forEach((c) => base.push({ part: p.id, role: c, e: { kind: 'D', a: pn(p, c), k: pn(p, 'k'), vf: c === 'r' ? 2.0 : 3.0, rs: LED_RS } })); break;
      case 'diode': base.push({ part: p.id, role: 'd', e: { kind: 'D', a: pn(p, 'a'), k: pn(p, 'k'), vf: 0.7, rs: 0.5 } }); break;
      case 'battery9v': case 'battery_aa': case 'coin3v': addSource(p, 'src', pn(p, 'pos'), pn(p, 'neg'), batteryVolts(p)); break;
      case 'pot': {
        const R = num(prop(p, live, 'ohms'), 10000), pos = Math.min(1, Math.max(0, num(prop(p, live, 'pos'), 0.5)));
        base.push({ part: p.id, role: 'rl', e: { kind: 'R', a: pn(p, 'l'), b: pn(p, 'w'), ohms: Math.max(R * pos, 1e-3) } });
        base.push({ part: p.id, role: 'rr', e: { kind: 'R', a: pn(p, 'w'), b: pn(p, 'r'), ohms: Math.max(R * (1 - pos), 1e-3) } });
        break;
      }
      case 'ldr': base.push({ part: p.id, role: 'r', e: { kind: 'R', a: pn(p, 'p1'), b: pn(p, 'p2'), ohms: ldrOhms(num(prop(p, live, 'light'), 50)) } }); break;
      case 'tmp36': tmpParts.push(p); base.push({ part: p.id, role: 'load', e: { kind: 'R', a: pn(p, 'vs'), b: pn(p, 'gnd'), ohms: 100e3 } }); break;
      case 'piezo': base.push({ part: p.id, role: 'r', e: { kind: 'R', a: pn(p, 'pos'), b: pn(p, 'neg'), ohms: 10e3 } }); break;
      case 'servo': base.push({ part: p.id, role: 'load', e: { kind: 'R', a: pn(p, 'v'), b: pn(p, 'gnd'), ohms: 1e3 } }); break;
      case 'motor': base.push({ part: p.id, role: 'r', e: { kind: 'R', a: pn(p, 'p1'), b: pn(p, 'p2'), ohms: 25 } }); break;
      case 'multimeter': if (prop(p, live, 'mode') === 'A') base.push({ part: p.id, role: 'amm', e: { kind: 'R', a: pn(p, 'pos'), b: pn(p, 'com'), ohms: R_AMMETER } }); break;
      case 'ev1': {
        const g = pn(p, 'GND');
        addSource(p, '5v', pn(p, '5V'), g, 5);
        if (!shorted.has(p.id)) addSource(p, '3v3', pn(p, '3V3'), g, 3.3);
        break;
      }
      case 'capacitor': base.push({ part: p.id, role: 'c', e: { kind: 'C', a: pn(p, 'p1'), b: pn(p, 'p2'), farads: Math.max(num(prop(p, live, 'farads'), 10e-6), 1e-12) } }); break;
      case 'inductor': base.push({ part: p.id, role: 'l', e: { kind: 'L', a: pn(p, 'p1'), b: pn(p, 'p2'), henries: Math.max(num(prop(p, live, 'henries'), 10e-3), 1e-9) } }); break;
      case 'npn': case 'pnp':
        base.push({ part: p.id, role: 'q', e: { kind: 'Q', c: pn(p, 'c'), b: pn(p, 'b'), e: pn(p, 'e'), pnp: p.type === 'pnp', beta: Math.min(1000, Math.max(10, num(prop(p, live, 'beta'), 100))) } });
        break;
      case 'nmos': base.push({ part: p.id, role: 'm', e: { kind: 'M', d: pn(p, 'd'), g: pn(p, 'g'), s: pn(p, 's'), vth: Math.min(10, Math.max(0.3, num(prop(p, live, 'vth'), 2))), k: MOS_PKG[pkgOf('nmos', p.props.pkg)].k, lambda: MOS_LAMBDA } }); break;
      case 'funcgen': {
        const pos = pn(p, 'pos'), neg = pn(p, 'neg');
        if (pos === neg) break;
        const wave = String(prop(p, live, 'wave') ?? 'sine') as Wave;
        const f = Math.min(1e6, Math.max(0.01, num(prop(p, live, 'freq'), 1000)));
        const amp = Math.min(20, Math.max(0, num(prop(p, live, 'amp'), 2))), off = Math.min(20, Math.max(-20, num(prop(p, live, 'offset'), 0)));
        base.push({ part: p.id, role: 'src', e: { kind: 'V', p: pos, n: neg, volts: off, r: FUNCGEN_R, at: (t) => waveAt(wave, f, amp, off, t) } });
        break;
      }
      case 'gate_and': case 'gate_or': case 'gate_nand': case 'gate_nor': case 'gate_xor': case 'gate_not': {
        const kind = p.type.slice(5) as GateKind, vcc = pn(p, 'vcc'), gnd = pn(p, 'gnd');
        const n = kind === 'not' ? 6 : 4;
        const gates = Array.from({ length: n }, (_, i) => ({ a: pn(p, `${i + 1}a`), b: pn(p, kind === 'not' ? `${i + 1}a` : `${i + 1}b`), y: pn(p, `${i + 1}y`) }));
        // 1 MΩ between the supply pins stands for the quiescent current (and keeps both nets in the solve).
        addDevice(p, gateChip(kind, vcc, gnd, gates), [{ kind: 'R', a: vcc, b: gnd, ohms: 1e6 }]);
        break;
      }
      case 'timer555': {
        const q = (id: string) => pn(p, id);
        addDevice(p, timer555({ gnd: q('gnd'), trig: q('trig'), out: q('out'), reset: q('reset'), ctrl: q('ctrl'), thr: q('thr'), dis: q('dis'), vcc: q('vcc') }));
        break;
      }
      case 'shift595': {
        const q = (id: string) => pn(p, id);
        addDevice(p, shiftRegister({ vcc: q('vcc'), gnd: q('gnd'), ser: q('ser'), srclk: q('srclk'), rclk: q('rclk'), srclr: q('srclr'), oe: q('oe'), q: ['qa', 'qb', 'qc', 'qd', 'qe', 'qf', 'qg', 'qh'].map(q), qh2: q('qh2') }),
          [{ kind: 'R', a: q('vcc'), b: q('gnd'), ohms: 1e6 }]);
        break;
      }
      case 'opamp': {
        const vp = pn(p, 'vpos'), vn = pn(p, 'vneg');
        base.push({ part: p.id, role: 'o', e: { kind: 'O', p: pn(p, 'inp'), n: pn(p, 'inn'), o: pn(p, 'out'), vp, vn, gain: OPAMP_GAIN, rout: OPAMP_ROUT } });
        base.push({ part: p.id, role: 'iq', e: { kind: 'R', a: vp, b: vn, ohms: 1e5 } });
        break;
      }
      case 'relay': {
        const coil = relayCoil(p.props.coil), mid = N++;
        const L: AElem = { kind: 'L', a: mid, b: pn(p, 'c2'), henries: coil.henries };
        base.push({ part: p.id, role: 'coilr', e: { kind: 'R', a: pn(p, 'c1'), b: mid, ohms: coil.ohms } }, { part: p.id, role: 'coil', e: L });
        addDevice(p, relay({ com: pn(p, 'com'), no: pn(p, 'no'), nc: pn(p, 'nc') }, L, coil.volts / coil.ohms));
        break;
      }
      case 'seg7': {
        if (inputs.damaged?.has(p.id)) break;
        const com = pn(p, 'com1'), anode = seg7Common(p.props.common) === 'anode', vf = LED_VF[(prop(p, live, 'color') as LedColor) ?? 'red'] ?? 2;
        base.push({ part: p.id, role: 'com', e: { kind: 'R', a: com, b: pn(p, 'com2'), ohms: 1e-3 } });
        for (const sg of SEG7_SEGS) base.push({ part: p.id, role: sg, e: { kind: 'D', a: anode ? com : pn(p, sg), k: anode ? pn(p, sg) : com, vf, rs: LED_RS } });
        break;
      }
      case 'lcd': {
        const vss = pn(p, 'vss'), vdd = pn(p, 'vdd'), bl = lcdBacklight(p.props.backlight);
        // Logic supply (about 1.5 mA at 5 V), a weak pull of V0 to VSS (an open V0 reads as full contrast) and the backlight LED with its on-board resistor.
        base.push({ part: p.id, role: 'logic', e: { kind: 'R', a: vdd, b: vss, ohms: 3300 } });
        base.push({ part: p.id, role: 'v0', e: { kind: 'R', a: pn(p, 'v0'), b: vss, ohms: 1e6 } });
        base.push({ part: p.id, role: 'bl', e: { kind: 'D', a: pn(p, 'bla'), k: pn(p, 'blk'), vf: bl.vf, rs: bl.rs } });
        break;
      }
      case 'ultrasonic': {
        const vcc = pn(p, 'vcc'), gnd = pn(p, 'gnd'), echo = Number(inputs.live?.get(p.id)?.echo ?? 0) === 1;
        // About 15 mA while powered; the echo pin is a push-pull logic output.
        base.push({ part: p.id, role: 'load', e: { kind: 'R', a: vcc, b: gnd, ohms: 330 } });
        const out = pn(p, 'echo'), ref = echo ? vcc : gnd;
        if (out !== ref) base.push({ part: p.id, role: 'echo', e: { kind: 'V', p: out, n: ref, volts: 0, r: 50 } });
        break;
      }
      default: break;
    }
  }

  // Board pins (depend on PWM phase).
  const pinEls: PinEl[] = [];
  for (const p of doc.parts) {
    if (p.type !== 'ev1') continue;
    const drives = inputs.drives?.get(p.id);
    if (!drives) continue;
    for (const { pin } of partPins(p)) {
      const n = unoPinNumber(pin.id);
      if (n < 0 || !drives[n]) continue;
      pinEls.push({ part: p.id, pin: n, pinId: pin.id, node: pn(p, pin.id), gnd: pn(p, 'GND'), drive: drives[n] });
    }
  }
  return { net, N, ground, base, tmpParts, pinEls, shorted, alerts, devices };
}

/** TMP36 output source for a powered sensor. */
export function tmpElement(p: CPart, net: Netlist, live: CircuitInputs['live']): Tagged {
  return { part: p.id, role: 'out', e: { kind: 'V', p: net.pinNet(p.id, 'vout'), n: net.pinNet(p.id, 'gnd'), volts: tmp36Volts(num(prop(p, live, 'temp'), 25)), r: 1 } };
}
export const PIN_R_OUT = R_SRC;
export const PIN_R_PULLUP = R_PULLUP;

/** Solve an operating point with the 1.0 DC solver when it can (bit-identical results), else with the analog solver. */
export function solveOperatingPoint(N: number, elems: AElem[], ground: number): { v: Float64Array; current: (e: AElem) => number } {
  const legacy = elems.every((e) => (e.kind === 'R' || e.kind === 'V' || e.kind === 'I' || e.kind === 'D') && !(e.kind === 'V' && e.at));
  if (legacy) { const s = solveDC(N, elems as Elem[], ground); return { v: s.v, current: (e) => s.current(e as Elem) }; }
  const a = new AnalogSolver(N, elems, ground);
  a.solveDC(0);
  const index = new Map(elems.map((e, i) => [e, i]));
  return { v: a.v, current: (e) => a.cur[index.get(e) ?? -1] ?? 0 };
}

export function evaluateCircuit(doc: CircuitDoc, inputs: CircuitInputs = {}): CircuitResult {
  const b = buildCircuit(doc, inputs);
  const { net, N, ground, base, tmpParts, pinEls } = b;
  const pn = (p: CPart, pin: string) => net.pinNet(p.id, pin);
  const duties = [...new Set(pinEls.filter((x) => x.drive.mode === 'out' && x.drive.duty !== undefined && x.drive.duty > 0 && x.drive.duty < 1).map((x) => x.drive.duty!))].sort((a, b) => a - b);
  const bounds = [0, ...duties, 1];

  const acc: Accum = { vAvg: new Float64Array(N), curAvg: new Map(), curMax: new Map(), pinCurAvg: new Map(), pinCurMax: new Map(), powAvg: new Map() };
  const { vAvg, curAvg, curMax, pinCurAvg, pinCurMax } = acc;
  const powAvg = acc.powAvg!;
  const tmpPowered = new Map<string, boolean>(tmpParts.map((p) => [p.id, true]));

  for (let s = 0; s < bounds.length - 1; s++) {
    const w = bounds[s + 1] - bounds[s];
    if (w <= 0) continue;
    const mid = (bounds[s] + bounds[s + 1]) / 2;
    const pinTagged: [PinEl, AElem][] = [];
    for (const pe of pinEls) {
      const d = pe.drive;
      if (d.mode === 'out') {
        const high = d.duty !== undefined && d.duty > 0 && d.duty < 1 ? d.duty > mid : (d.duty ?? d.level) >= 0.5;
        if (pe.node !== pe.gnd) pinTagged.push([pe, { kind: 'V', p: pe.node, n: pe.gnd, volts: high ? 5 : 0, r: R_SRC }]);
      } else if (d.mode === 'pullup' && pe.node !== pe.gnd) pinTagged.push([pe, { kind: 'V', p: pe.node, n: pe.gnd, volts: 5, r: R_PULLUP }]);
    }
    // TMP36 output depends on whether it is powered: iterate (at most 3 passes).
    let sol;
    let tmpEls: Tagged[] = [];
    for (let pass = 0; pass < 3; pass++) {
      tmpEls = tmpParts.filter((p) => tmpPowered.get(p.id) && pn(p, 'vout') !== pn(p, 'gnd')).map((p) => tmpElement(p, net, inputs.live));
      sol = solveOperatingPoint(N, [...base.map((t) => t.e), ...tmpEls.map((t) => t.e), ...pinTagged.map((x) => x[1])], ground);
      let changed = false;
      for (const p of tmpParts) {
        const on = sol.v[pn(p, 'vs')] - sol.v[pn(p, 'gnd')] >= 2.7;
        if (on !== tmpPowered.get(p.id)) { tmpPowered.set(p.id, on); changed = true; }
      }
      if (!changed) break;
    }
    if (!sol) continue;
    for (let i = 0; i < N; i++) vAvg[i] += w * sol.v[i];
    for (const t of [...base, ...tmpEls]) {
      const c = sol.current(t.e);
      curAvg.set(t, (curAvg.get(t) ?? 0) + w * c);
      if (Math.abs(c) > Math.abs(curMax.get(t) ?? 0)) curMax.set(t, c);
      if (t.e.kind === 'R') powAvg.set(t, (powAvg.get(t) ?? 0) + w * elemPower(t.e, sol.v, c));
    }
    for (const [pe, e] of pinTagged) {
      const c = sol.current(e);
      pinCurAvg.set(pe, (pinCurAvg.get(pe) ?? 0) + w * c);
      if (Math.abs(c) > Math.abs(pinCurMax.get(pe) ?? 0)) pinCurMax.set(pe, c);
    }
  }
  return deriveResult(doc, inputs, b, acc);
}

/** From accumulated voltages and currents to what each part shows, plus the educational alerts. */
export function deriveResult(doc: CircuitDoc, inputs: CircuitInputs, b: BuiltCircuit, acc: Accum, pinVoltage?: (partId: string, pinId: string) => number): CircuitResult {
  const { net, base, pinEls, shorted } = b;
  const { vAvg, curAvg, curMax, pinCurAvg, pinCurMax } = acc;
  const alerts: Alert[] = [...b.alerts];
  const pn = (p: CPart, pin: string) => net.pinNet(p.id, pin);
  const parts = new Map<string, PartState>();
  const st = (id: string) => { let s = parts.get(id); if (!s) { s = {}; parts.set(id, s); } return s; };
  const newlyDamaged: string[] = [];
  const byPart = new Map<string, Tagged[]>();
  for (const t of base) byPart.set(t.part, [...(byPart.get(t.part) ?? []), t]);
  const curOf = (id: string, role: string) => { const t = byPart.get(id)?.find((x) => x.role === role); return t ? curAvg.get(t) ?? 0 : 0; };
  const maxOf = (id: string, role: string) => { const t = byPart.get(id)?.find((x) => x.role === role); return t ? curMax.get(t) ?? 0 : 0; };
  const vd = (p: CPart, a: string, b: string) => vAvg[pn(p, a)] - vAvg[pn(p, b)];
  const devOf = new Map((b.devices ?? []).map((x) => [x.part, x.d] as const));
  const powOf = (id: string, role: string) => { const t = byPart.get(id)?.find((x) => x.role === role); return t ? acc.powAvg?.get(t) ?? 0 : 0; };

  for (const p of doc.parts) {
    const live = inputs.live;
    switch (p.type) {
      case 'led': {
        const s = st(p.id);
        if (inputs.damaged?.has(p.id)) { s.damaged = true; s.brightness = 0; s.current = 0; break; }
        const i = curOf(p.id, 'd'), imax = maxOf(p.id, 'd');
        s.current = i;
        s.brightness = Math.max(0, Math.min(1, i / LED_I_NOMINAL));
        if (imax >= LED_I_DAMAGE) { newlyDamaged.push(p.id); s.damaged = true; s.brightness = 0; alerts.push({ kind: 'ledDamaged', partId: p.id, value: imax }); }
        else if (i > LED_I_WARN) { s.over = true; alerts.push({ kind: 'ledOver', partId: p.id, value: i }); }
        if (vd(p, 'a', 'k') < -0.5) alerts.push({ kind: 'polarity', partId: p.id });
        break;
      }
      case 'led_rgb': {
        const s = st(p.id);
        if (inputs.damaged?.has(p.id)) { s.damaged = true; s.rgb = [0, 0, 0]; break; }
        const ch = (['r', 'g', 'b'] as const).map((c) => curOf(p.id, c));
        s.rgb = ch.map((i) => Math.max(0, Math.min(1, i / LED_I_NOMINAL))) as [number, number, number];
        const imax = Math.max(...(['r', 'g', 'b'] as const).map((c) => maxOf(p.id, c)));
        if (imax >= LED_I_DAMAGE) { newlyDamaged.push(p.id); s.damaged = true; s.rgb = [0, 0, 0]; alerts.push({ kind: 'ledDamaged', partId: p.id, value: imax }); }
        else if (Math.max(...ch) > LED_I_WARN) alerts.push({ kind: 'ledOver', partId: p.id, value: Math.max(...ch) });
        break;
      }
      case 'diode': st(p.id).current = curOf(p.id, 'd'); break;
      case 'resistor': {
        const s = st(p.id), w = powOf(p.id, 'r'), rated = resWatts(p.props.watts);
        s.current = curOf(p.id, 'r'); s.power = w;
        if (w > rated) { s.over = true; alerts.push({ kind: 'overPower', partId: p.id, value: w, limit: rated }); }
        break;
      }
      case 'battery9v': case 'battery_aa': case 'coin3v': {
        const i = curOf(p.id, 'src');
        st(p.id).current = i;
        if (!shorted.has(p.id) && Math.abs(maxOf(p.id, 'src')) > SHORT_I) alerts.push({ kind: 'short', partId: p.id });
        break;
      }
      case 'ev1': {
        if (!shorted.has(p.id) && (Math.abs(maxOf(p.id, '5v')) > SHORT_I || Math.abs(maxOf(p.id, '3v3')) > SHORT_I)) alerts.push({ kind: 'short', partId: p.id });
        break;
      }
      case 'lcd': {
        const s = st(p.id), supply = vd(p, 'vdd', 'vss');
        s.volts = supply;
        s.brightness = Math.max(0, Math.min(1, curOf(p.id, 'bl') / 0.015));
        // Text is readable once VDD − V0 passes about 3 V; full contrast from 4 V.
        s.lcd = { powered: supply >= LCD_MIN_V, contrast: Math.max(0, Math.min(1, (vd(p, 'vdd', 'v0') - 2.8) / 1.2)) };
        break;
      }
      case 'ultrasonic': {
        const s = st(p.id);
        s.volts = vd(p, 'vcc', 'gnd');
        s.echo = Number(live?.get(p.id)?.echo ?? 0) === 1;
        s.dist = num(prop(p, live, 'dist'), 50);
        break;
      }
      case 'motor': { const v = vd(p, 'p1', 'p2'); st(p.id).speed = Math.abs(v) < 0.2 ? 0 : v / 9; st(p.id).volts = v; break; }
      case 'piezo': {
        let f = 0;
        for (const pe of pinEls) if (pe.drive.freq && (pe.node === pn(p, 'pos') || pe.node === pn(p, 'neg'))) f = pe.drive.freq;
        st(p.id).freq = f && Math.abs(vd(p, 'pos', 'neg')) > 0.5 ? f : 0;
        break;
      }
      case 'servo': {
        const powered = vd(p, 'v', 'gnd') >= 4;
        let us = 0;
        for (const pe of pinEls) if (pe.drive.pulseUs && pe.node === pn(p, 'sig')) us = pe.drive.pulseUs;
        const s = st(p.id);
        s.angle = (prop(p, live, 'angle') as number | undefined) ?? 90;
        if (powered && us > 0) s.angle = Math.max(0, Math.min(180, ((us - 544) / (2400 - 544)) * 180));
        break;
      }
      case 'multimeter': {
        const mode = prop(p, live, 'mode');
        const s = st(p.id);
        if (mode === 'A') {
          const i = curOf(p.id, 'amm');
          s.reading = { value: i, unit: 'A' };
          if (Math.abs(maxOf(p.id, 'amm')) > SHORT_I) alerts.push({ kind: 'short', partId: p.id });
        } else if (mode === 'R') {
          const vdiff = vd(p, 'pos', 'com');
          if (Math.abs(vdiff) > 1e-3) { s.reading = { value: NaN, unit: 'Ω' }; alerts.push({ kind: 'ohmPowered', partId: p.id }); }
          else { const r = measureOhms(doc, net, p, inputs); s.reading = { value: r, unit: 'Ω', ol: !(r < 1e8) }; }
        } else s.reading = { value: vd(p, 'pos', 'com'), unit: 'V' };
        break;
      }
      case 'button': st(p.id).pressed = !!inputs.pressed?.has(p.id); break;
      case 'capacitor': {
        const s = st(p.id);
        s.current = curOf(p.id, 'c');
        s.volts = vd(p, 'p1', 'p2');
        if (num(prop(p, live, 'farads'), 10e-6) >= 1e-6 && s.volts < -0.5) { s.over = true; alerts.push({ kind: 'capReverse', partId: p.id, value: s.volts }); }
        const vr = capVolts(p.props.vmax);
        if (Math.abs(s.volts) > vr) { s.over = true; alerts.push({ kind: 'overVoltage', partId: p.id, value: Math.abs(s.volts), limit: vr }); }
        break;
      }
      case 'inductor': st(p.id).current = curOf(p.id, 'l'); break;
      case 'npn': case 'pnp': case 'nmos': {
        const role = p.type === 'nmos' ? 'm' : 'q';
        const s = st(p.id);
        s.current = curOf(p.id, role);
        const pkg = pkgOf(p.type, p.props.pkg), lim = p.type === 'nmos' ? MOS_PKG[pkg] : BJT_PKG[pkg];
        const imax = Math.abs(maxOf(p.id, role)), w = powOf(p.id, role);
        s.power = w;
        if (imax > lim.imax) { s.over = true; alerts.push({ kind: 'overCurrent', partId: p.id, value: imax, limit: lim.imax }); }
        else if (w > lim.pmax) { s.over = true; alerts.push({ kind: 'overPower', partId: p.id, value: w, limit: lim.pmax }); }
        break;
      }
      case 'funcgen': {
        const s = st(p.id);
        s.freq = num(prop(p, live, 'freq'), 1000);
        s.gen = { wave: String(prop(p, live, 'wave') ?? 'sine') as Wave, freq: s.freq, amp: num(prop(p, live, 'amp'), 2), offset: num(prop(p, live, 'offset'), 0) };
        s.current = curOf(p.id, 'src');
        break;
      }
      case 'scope': { const v = acc.scopes?.get(p.id); if (v) st(p.id).scope = v; else st(p.id); break; }
      case 'gate_and': case 'gate_or': case 'gate_nand': case 'gate_nor': case 'gate_xor': case 'gate_not': {
        const d = devOf.get(p.id), s = st(p.id);
        s.logic = d && vd(p, 'vcc', 'gnd') >= 2 ? Object.values(d.state()).map(Boolean) : [];
        break;
      }
      case 'timer555': st(p.id).on = !!devOf.get(p.id)?.state().q; break;
      case 'shift595': st(p.id).bits = Number(devOf.get(p.id)?.state().latch ?? 0); break;
      case 'relay': { const s = st(p.id); s.on = !!devOf.get(p.id)?.state().on; s.current = curOf(p.id, 'coil'); break; }
      case 'opamp': st(p.id).volts = vAvg[pn(p, 'out')] - vAvg[b.ground]; break;
      case 'seg7': {
        const s = st(p.id);
        if (inputs.damaged?.has(p.id)) { s.damaged = true; s.segs = SEG7_SEGS.map(() => 0); break; }
        const cur = SEG7_SEGS.map((sg) => curOf(p.id, sg));
        s.segs = cur.map((i) => Math.max(0, Math.min(1, i / LED_I_NOMINAL)));
        const imax = Math.max(...SEG7_SEGS.map((sg) => maxOf(p.id, sg)));
        if (imax >= LED_I_DAMAGE) { newlyDamaged.push(p.id); s.damaged = true; s.segs = SEG7_SEGS.map(() => 0); alerts.push({ kind: 'ledDamaged', partId: p.id, value: imax }); }
        else if (Math.max(...cur) > LED_I_WARN) { s.over = true; alerts.push({ kind: 'ledOver', partId: p.id, value: Math.max(...cur) }); }
        break;
      }
      default: break;
    }
  }
  for (const [pe, c] of pinCurMax) if (Math.abs(c) > PIN_I_WARN) alerts.push({ kind: 'pinOver', partId: pe.part, pins: [pe.pinId], value: Math.abs(pinCurAvg.get(pe) ?? c) });

  // Unconnected pins (components only; an oscilloscope channel may stay free) and wire ends that touch nothing.
  const pinPoints = new Set<string>();
  for (const p of doc.parts) for (const { at } of partPins(p)) pinPoints.add(ptKey(at));
  for (const p of doc.parts) {
    if (isBreadboard(p) || p.type === 'ev1' || p.type === 'scope') continue;
    const req = REQUIRED_PINS[p.type];
    let loose = partPins(p).filter(({ pin }) => net.componentPins[pn(p, pin.id)] < 2 && (!req || req.includes(pin.id))).map(({ pin }) => pin.id);
    if (p.type === 'seg7' && net.componentPins[pn(p, 'com1')] < 2 && net.componentPins[pn(p, 'com2')] < 2) loose = ['com1', 'com2'];
    if (loose.length) alerts.push({ kind: 'unconnected', partId: p.id, pins: loose });
  }
  for (const w of doc.wires) if (!pinPoints.has(ptKey(w.a)) || !pinPoints.has(ptKey(w.b))) alerts.push({ kind: 'wireOpen', partId: w.id });

  return {
    netlist: net, v: vAvg, parts, alerts, newlyDamaged,
    pinVoltage: pinVoltage ?? ((partId, pinId) => { const n = net.pinNet(partId, pinId); return n >= 0 ? vAvg[n] : 0; }),
  };
}

/** Ohmmeter: inject 1 mA between the probes into the passive part of the network (sources removed). */
function measureOhms(doc: CircuitDoc, net: Netlist, meter: CPart, inputs: CircuitInputs): number {
  const a = net.pinNet(meter.id, 'pos'), b = net.pinNet(meter.id, 'com');
  if (a === b) return 0;
  const els: Elem[] = [];
  const pn = (p: CPart, pin: string) => net.pinNet(p.id, pin);
  for (const p of doc.parts) {
    if (p.id === meter.id) continue;
    if (p.type === 'resistor') els.push({ kind: 'R', a: pn(p, 'p1'), b: pn(p, 'p2'), ohms: num(p.props.ohms, 1000) });
    else if (p.type === 'pot') {
      const R = num(p.props.ohms, 10000), pos = num(inputs.live?.get(p.id)?.pos ?? p.props.pos, 0.5);
      els.push({ kind: 'R', a: pn(p, 'l'), b: pn(p, 'w'), ohms: Math.max(R * pos, 1e-3) }, { kind: 'R', a: pn(p, 'w'), b: pn(p, 'r'), ohms: Math.max(R * (1 - pos), 1e-3) });
    } else if (p.type === 'ldr') els.push({ kind: 'R', a: pn(p, 'p1'), b: pn(p, 'p2'), ohms: ldrOhms(num(inputs.live?.get(p.id)?.light ?? p.props.light, 50)) });
    else if (p.type === 'motor') els.push({ kind: 'R', a: pn(p, 'p1'), b: pn(p, 'p2'), ohms: 25 });
    else if (p.type === 'piezo') els.push({ kind: 'R', a: pn(p, 'pos'), b: pn(p, 'neg'), ohms: 10e3 });
    else if (p.type === 'inductor') els.push({ kind: 'R', a: pn(p, 'p1'), b: pn(p, 'p2'), ohms: 1e-3 });
    else if (p.type === 'multimeter' && p.props.mode === 'A') els.push({ kind: 'R', a: pn(p, 'pos'), b: pn(p, 'com'), ohms: R_AMMETER });
  }
  els.push({ kind: 'I', p: a, n: b, amps: 1e-3 });
  const sol = solveDC(net.netCount, els, b);
  return (sol.v[a] - sol.v[b]) / 1e-3;
}
