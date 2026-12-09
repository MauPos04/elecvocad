/**
 * Real parts come in several ratings and packages. This module holds generic, typical values for the through-hole
 * variants the simulator offers (own approximations of common sizes; no manufacturer table is copied):
 * - resistors by rated power: body size and lead span;
 * - capacitors by rated voltage: electrolytic can size from C·V (pins stay at 5.08 mm, a common radial pitch);
 * - transistors by package (TO-92 small signal, TO-220 power): current and power limits, and the pin order,
 *   which differs between manufacturers (always check the datasheet of the part you buy).
 * Old projects without these properties keep the 1.0/1.1 defaults (¼ W, 25 V, TO-92 EBC bipolar, TO-220 GDS MOSFET).
 */

export const RES_WATTS = [0.125, 0.25, 0.5, 1, 2] as const;
export const RES_WATTS_DEFAULT = 0.25;
/** Body length and diameter (mm) and lead span in grid steps (2.54 mm). */
export interface ResSize { len: number; dia: number; span: number }
const RES_SIZE: Record<string, ResSize> = {
  '0.125': { len: 3.3, dia: 1.8, span: 3 },
  '0.25': { len: 6.3, dia: 2.4, span: 4 },
  '0.5': { len: 9, dia: 3.2, span: 5 },
  '1': { len: 11, dia: 4.5, span: 6 },
  '2': { len: 15, dia: 5.5, span: 8 },
};
export const resWatts = (w: unknown): number => {
  const x = Number(w);
  return (RES_WATTS as readonly number[]).includes(x) ? x : RES_WATTS_DEFAULT;
};
export const resSize = (w: unknown): ResSize => RES_SIZE[String(resWatts(w))];
/** "¼ W" style label. */
export const wattsLabel = (w: number): string => ({ 0.125: '⅛ W', 0.25: '¼ W', 0.5: '½ W', 1: '1 W', 2: '2 W' } as Record<number, string>)[w] ?? `${w} W`;

export const CAP_VOLTS = [6.3, 10, 16, 25, 35, 50, 63, 100, 250, 400] as const;
export const CAP_VOLTS_DEFAULT = 25;
export const capVolts = (v: unknown): number => {
  const x = Number(v);
  return (CAP_VOLTS as readonly number[]).includes(x) ? x : CAP_VOLTS_DEFAULT;
};
/** Electrolytic can (diameter × height, mm) grows with C·V; typical radial sizes. */
const CAN: [number, number, number][] = [ // [max µF·V, dia, height]
  [100, 5, 11], [330, 6.3, 11], [1000, 8, 11.5], [2200, 10, 16], [4700, 10, 20], [10000, 12.5, 20], [22000, 16, 25], [Infinity, 18, 35],
];
export function capCan(farads: number, volts: number): { dia: number; h: number } {
  const cv = farads * 1e6 * volts;
  const row = CAN.find(([m]) => cv <= m)!;
  return { dia: row[1], h: row[2] };
}

export type Pkg = 'to92' | 'to220' | 'to126' | 'sot23';
export const PKGS: Pkg[] = ['to92', 'to126', 'to220', 'sot23'];
export interface PkgLimits { imax: number; pmax: number }
/** Generic limits in free air (no heat sink): TO-92 and SOT-23 small signal, TO-126 medium power (1.10.0), TO-220 power. */
export const BJT_PKG: Record<Pkg, PkgLimits> = { to92: { imax: 0.6, pmax: 0.625 }, to126: { imax: 1.5, pmax: 1.25 }, to220: { imax: 4, pmax: 2 }, sot23: { imax: 0.5, pmax: 0.25 } };
export const MOS_PKG: Record<Pkg, PkgLimits & { k: number }> = { to92: { imax: 0.2, pmax: 0.4, k: 0.1 }, to126: { imax: 2, pmax: 1.25, k: 0.3 }, to220: { imax: 5, pmax: 2, k: 0.5 }, sot23: { imax: 0.3, pmax: 0.35, k: 0.1 } };
export const pkgOf = (type: string, v: unknown): Pkg => ((PKGS as unknown[]).includes(v) ? v as Pkg : type === 'nmos' || type === 'pmos' ? 'to220' : 'to92');

/** LED body diameter (mm): 3, 5 (default, also for projects saved before 1.6.0) or 10. Same electrical model. */
export const LED_SIZES = ['3', '5', '10'] as const;
export const ledSize = (v: unknown): number => (String(v) === '3' ? 3 : String(v) === '10' ? 10 : 5);

/** Seven-segment display: common cathode or common anode (same pinout, opposite polarity). */
export const SEG7_COMMON = ['cathode', 'anode'] as const;
export const seg7Common = (v: unknown): 'cathode' | 'anode' => (v === 'anode' ? 'anode' : 'cathode');

/** Relay coil ratings: resistance and inductance of a typical small signal relay (generic values). */
export const RELAY_COILS: Record<string, { volts: number; ohms: number; henries: number }> = {
  '5': { volts: 5, ohms: 70, henries: 0.1 },
  '12': { volts: 12, ohms: 400, henries: 0.6 },
};
export const relayCoil = (v: unknown) => RELAY_COILS[String(v)] ?? RELAY_COILS['5'];

/** Pin orders seen on the front (flat or printed) face, left to right. */
export const BJT_PINOUTS = ['EBC', 'CBE', 'BCE'] as const;
export const MOS_PINOUTS = ['GDS', 'SGD'] as const;
export const pinoutOf = (type: string, v: unknown): string => {
  const list: readonly string[] = type === 'nmos' || type === 'pmos' ? MOS_PINOUTS : BJT_PINOUTS;
  return typeof v === 'string' && list.includes(v) ? v : list[0];
};

/** Standard numbers of the logic and IC families, shown only as a reference in the inspector (generic names in the UI). */
export const IC_REF: Partial<Record<string, string>> = {
  gate_and: '74HC08', gate_or: '74HC32', gate_nand: '74HC00', gate_nor: '74HC02', gate_xor: '74HC86', gate_not: '74HC04', timer555: '555', shift595: '74HC595', lcd: 'HD44780',
  timer556: '556', comparator: 'LM393', optocoupler: 'PC817', hbridge: 'L293D', darlington: 'TIP120', schmitt: '74HC14', dff: '74HC74', jkff: '74HC107',
  latch573: '74HC573', counter393: '74HC393', johnson4017: 'CD4017', adder283: '74HC283', bcd7seg: 'CD4511', ledstrip: 'WS2812', ir_receiver: '38 kHz, NEC',
};

// ---------------------------------------------------------------- 1.6.0 variants (generic typical values)
/** Zener voltages (E24 values common in through-hole zeners). */
export const ZENER_VOLTS = [2.7, 3.3, 3.9, 4.7, 5.1, 5.6, 6.2, 9.1, 12] as const;
export const zenerVolts = (v: unknown): number => { const x = Number(v); return (ZENER_VOLTS as readonly number[]).includes(x) ? x : 5.1; };
/** Linear regulators: output, dropout, quiescent current and the pin order seen from the front. */
export const REGULATORS: Record<string, { vout: number; drop: number; iq: number; pinout: string; ref: string; pmax: number }> = {
  '5': { vout: 5, drop: 2, iq: 5e-3, pinout: 'in,gnd,out', ref: '7805', pmax: 1.5 },
  '3.3': { vout: 3.3, drop: 1.1, iq: 5e-3, pinout: 'gnd,out,in', ref: 'LM1117-3.3', pmax: 1.5 },
};
export const regulatorOf = (v: unknown) => REGULATORS[String(v)] ?? REGULATORS['5'];
export const regPinout = (v: unknown): string[] => regulatorOf(v).pinout.split(',');
export const DIP_SWITCH_N = [4, 8] as const;
export const dipSwitchN = (v: unknown): number => (Number(v) === 8 ? 8 : 4);
export const HEADER_N = [2, 3, 4, 5, 6, 8, 10] as const;
export const headerN = (v: unknown): number => { const x = Number(v); return (HEADER_N as readonly number[]).includes(x) ? x : 4; };
export const STRIP_N = [1, 8, 12, 16] as const;
export const stripN = (v: unknown): number => { const x = Number(v); return (STRIP_N as readonly number[]).includes(x) ? x : 8; };
/** Incandescent bulbs: rated voltage and current (hot filament). */
export const BULBS: Record<string, { volts: number; amps: number }> = { '6': { volts: 6, amps: 0.15 }, '12': { volts: 12, amps: 0.1 } };
export const bulbOf = (v: unknown) => BULBS[String(v)] ?? BULBS['6'];
export const GEAR_RATIOS = [48, 120] as const;
export const gearRatio = (v: unknown): number => (Number(v) === 120 ? 120 : 48);
/** Solar: a single 0.5 V cell or a 6 V panel of 12 cells (short-circuit current at full light). */
export const SOLAR: Record<string, { cells: number; isc: number }> = { cell: { cells: 1, isc: 0.4 }, panel: { cells: 12, isc: 0.17 } };
export const solarOf = (v: unknown) => SOLAR[String(v)] ?? SOLAR.cell;
/** Fruit cells (copper and zinc electrodes): open-circuit voltage and internal resistance per cell. */
export const FRUITS: Record<string, { volts: number; ohms: number }> = { lemon: { volts: 0.95, ohms: 800 }, potato: { volts: 0.85, ohms: 2000 } };
export const fruitOf = (v: unknown) => FRUITS[String(v)] ?? FRUITS.lemon;
/** Capacitor dielectric: automatic (electrolytic from 1 µF, the 1.0–1.5 behaviour), ceramic or electrolytic. */
export const CAP_KINDS = ['auto', 'ceramic', 'electrolytic'] as const;
/** EIA three-character code printed on small ceramic capacitors: two digits and a power of ten in pF (104 = 100 nF), «4R7» below 10 pF. */
export function capCode(farads: number): string {
  const pf = farads * 1e12;
  if (!(pf > 0)) return '';
  if (pf < 10) return pf.toFixed(1).replace('.', 'R');
  let e = Math.floor(Math.log10(pf)) - 1, m = Math.round(pf / 10 ** e);
  if (m >= 100) { m = Math.round(m / 10); e++; }
  return `${m}${e}`;
}
export const capPolar = (kind: unknown, farads: number): boolean => (kind === 'ceramic' ? false : kind === 'electrolytic' ? true : farads >= 1e-6);

// ---------------------------------------------------------------- 1.7.0
/** I2C port expander (PCF8574 type): base address of the plain and the "A" variant, plus the three address pins. */
export const EXPANDER_CHIPS = ['8574', '8574A'] as const;
export const expanderAddr = (chip: unknown, a: unknown): number => (chip === '8574A' ? 0x38 : 0x20) + (Math.max(0, Math.min(7, Math.round(Number(a) || 0))));
/** I2C character LCD backpack addresses (expander with A2–A0 open on the plain and the "A" chip). */
export const LCD_I2C_ADDRS = ['0x27', '0x3F'] as const;
export const lcdI2cAddr = (v: unknown): number => (String(v).toUpperCase() === '0X3F' ? 0x3f : 0x27);
/** Gear motor with encoder: gearbox ratios and encoder pulses per motor revolution (per channel). */
export const ENC_RATIOS = [20, 30, 48, 100] as const;
export const encRatio = (v: unknown): number => { const x = Number(v); return (ENC_RATIOS as readonly number[]).includes(x) ? x : 30; };
export const ENC_PPR = [7, 11, 20] as const;
export const encPpr = (v: unknown): number => { const x = Number(v); return (ENC_PPR as readonly number[]).includes(x) ? x : 11; };
/** Encoder motor: 6 V type, about 8 000 rpm at the motor shaft before the gearbox, 30 Ω winding. */
export const ENC_VOLTS = 6, ENC_MOTOR_RPM = 8000, ENC_OHMS = 30;
/** Pattern generator: bytes (hex) and steps per second. */
export const PATTERN_RATES = [1, 2, 5, 10, 50, 100, 500, 1000, 5000] as const;
export const patternRate = (v: unknown): number => { const x = Number(v); return Number.isFinite(x) ? Math.max(0.1, Math.min(10_000, x)) : 10; };
export function parsePattern(v: unknown): number[] {
  const out = String(v ?? '').split(/[\s,;]+/).filter(Boolean).slice(0, 64).map((t) => parseInt(t.replace(/^0x/i, ''), 16)).filter((x) => Number.isFinite(x)).map((x) => x & 0xff);
  return out.length ? out : [0];
}
/** Logic analyser window (s per division, ten divisions) and frequency counter gate times (s). */
export const LOGIC_TDIVS = [1e-5, 1e-4, 1e-3, 1e-2, 1e-1] as const;
export const logicTdiv = (v: unknown): number => { const x = Number(v); return (LOGIC_TDIVS as readonly number[]).includes(x) ? x : 1e-3; };
export const COUNTER_GATES = [0.1, 1, 10] as const;
export const counterGate = (v: unknown): number => { const x = Number(v); return (COUNTER_GATES as readonly number[]).includes(x) ? x : 1; };
/** Threshold of the digital instruments (logic analyser, counter, SPI analyser), in volts. */
export const LOGIC_THRESHOLD = 2;
/** Voltmeter input resistance (like a handheld meter) and ammeter shunt. */
export const VOLTMETER_OHMS = 10e6, AMMETER_OHMS = 0.05;

/**
 * How a part is mounted on the PCB (1.10.0, ADR 0020): through-hole (default, also for projects saved before 1.10.0)
 * or a surface-mount package. Only the footprint changes, never the electrical model. DIP ICs also come in the wide
 * 15.24 mm (600 mil) body and in SOIC; polarised (electrolytic) capacitors stay radial.
 */
export type Mount = 'tht' | '0805' | '1206' | 'sod123' | 'dip' | 'dip600' | 'soic';
const CHIP_MOUNTS: Mount[] = ['tht', '0805', '1206'];
export const DIP_ICS = new Set(['gate_and', 'gate_or', 'gate_nand', 'gate_nor', 'gate_xor', 'gate_not', 'timer555', 'opamp', 'shift595',
  'comparator', 'optocoupler', 'hbridge', 'timer556', 'schmitt', 'dff', 'jkff', 'latch573', 'counter393', 'johnson4017', 'adder283', 'bcd7seg']);
/** Mount choices of a part type, or null when it has one way of going on the board. */
export function mountsOf(type: string, props: Record<string, unknown> = {}): Mount[] | null {
  if (type === 'resistor' || type === 'led') return CHIP_MOUNTS;
  if (type === 'capacitor') return capPolar(props.kind, Number(props.farads) || 10e-6) ? null : CHIP_MOUNTS;
  if (type === 'diode' || type === 'zener') return ['tht', 'sod123'];
  if (DIP_ICS.has(type)) return ['dip', 'dip600', 'soic'];
  return null;
}
export function mountOf(type: string, props: Record<string, unknown> = {}): Mount {
  const opts = mountsOf(type, props);
  if (!opts) return DIP_ICS.has(type) ? 'dip' : 'tht';
  return opts.includes(props.mount as Mount) ? props.mount as Mount : opts[0];
}
