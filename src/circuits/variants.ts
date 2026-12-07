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

export type Pkg = 'to92' | 'to220';
export const PKGS: Pkg[] = ['to92', 'to220'];
export interface PkgLimits { imax: number; pmax: number }
/** Generic limits: TO-92 small signal, TO-220 power in free air (no heat sink). */
export const BJT_PKG: Record<Pkg, PkgLimits> = { to92: { imax: 0.6, pmax: 0.625 }, to220: { imax: 4, pmax: 2 } };
export const MOS_PKG: Record<Pkg, PkgLimits & { k: number }> = { to92: { imax: 0.2, pmax: 0.4, k: 0.1 }, to220: { imax: 5, pmax: 2, k: 0.5 } };
export const pkgOf = (type: string, v: unknown): Pkg => (v === 'to92' || v === 'to220' ? v : type === 'nmos' ? 'to220' : 'to92');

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
  const list: readonly string[] = type === 'nmos' ? MOS_PINOUTS : BJT_PINOUTS;
  return typeof v === 'string' && list.includes(v) ? v : list[0];
};

/** Standard numbers of the logic and IC families, shown only as a reference in the inspector (generic names in the UI). */
export const IC_REF: Partial<Record<string, string>> = {
  gate_and: '74HC08', gate_or: '74HC32', gate_nand: '74HC00', gate_nor: '74HC02', gate_xor: '74HC86', gate_not: '74HC04', timer555: '555', shift595: '74HC595', lcd: 'HD44780',
};
