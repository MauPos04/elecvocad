/** Part catalogue: pins (local grid coordinates), body box, defaults and search tags. All original. */
import type { CPart, PartType, Pt, PropValue } from './model';
import { rotatePt } from './model';
import { capCan, capPolar, capVolts, dipSwitchN, headerN, stripN, pinoutOf, pkgOf, regPinout, resSize } from './variants';

export interface PinDef { id: string; name: string; at: Pt }
export interface PartDef {
  type: PartType;
  category: 'basic' | 'power' | 'input' | 'output' | 'board' | 'instrument' | 'breadboard' | 'ic';
  /** Body rectangle in local coordinates: [x0, y0, x1, y1]. */
  body: [number, number, number, number];
  pins: PinDef[];
  defaults: Record<string, PropValue>;
  tags: string;
}

const p = (id: string, x: number, y: number, name = id): PinDef => ({ id, name, at: [x, y] });
/** LCD module outlines (80 × 36 mm and 98 × 60 mm) with the header row on y = 0. */
export const LCD_BODY: Record<string, [number, number, number, number]> = { '16x2': [-3.2, -14.6, 28.3, -0.4], '20x4': [-3.2, -23.8, 35.4, -0.4] };
/**
 * Dual in-line package seen from above with the notch on the left: pins 1 … n/2 on the bottom row (y = 0) from
 * left to right, pins n/2 + 1 … n on the top row (y = −2) from right to left. Rows are 2 grid steps apart so the chip
 * straddles the centre gap of the simulator's breadboard. `names` lists pin names in pin-number order.
 */
const dip = (names: string[]): PinDef[] => {
  const h = names.length / 2;
  return names.map((n, i) => p(n.toLowerCase().replace(/[^a-z0-9]/g, '') || `p${i + 1}`, i < h ? i : names.length - 1 - i, i < h ? 0 : -2, n));
};
const dipBody = (n: number): [number, number, number, number] => [-0.55, -1.75, n / 2 - 0.45, -0.25];
/** DIP with explicit pin ids (`id:Name`), for pinouts whose names differ only in case or by an overbar. */
const dipIds = (list: string[]): PinDef[] => dip(list.map((x) => x.split(':')[1] ?? x)).map((q, i) => ({ ...q, id: list[i].includes(':') ? list[i].split(':')[0] : q.id }));
/** Addressable LED outlines: a single LED board, a stick of 8 and rings of 12 and 16 (pins on the bottom edge). */
const STRIP_BODY: Record<string, [number, number, number, number]> = { '1': [-0.6, -3, 3.6, -0.4], '8': [-2.5, -3.6, 5.5, -0.4], '12': [-2.2, -8, 5.2, -0.4], '16': [-3, -10, 6, -0.4] };
/** Pins in one row at 2.54 mm. */
const row = (list: [string, string][]): PinDef[] => list.map(([id, name], i) => p(id, i, 0, name));
const QUAD = ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC'];
const QUAD_NOR = ['1Y', '1A', '1B', '2Y', '2A', '2B', 'GND', '3A', '3B', '3Y', '4A', '4B', '4Y', 'VCC'];
const HEX_NOT = ['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VCC'];
export const GATE_PINOUT: Record<string, string[]> = { gate_and: QUAD, gate_or: QUAD, gate_nand: QUAD, gate_xor: QUAD, gate_nor: QUAD_NOR, gate_not: HEX_NOT };
const SR595 = ['QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH', 'GND', "QH'", 'SRCLR', 'SRCLK', 'RCLK', 'OE', 'SER', 'QA', 'VCC'];
const T555 = ['GND', 'TRIG', 'OUT', 'RESET', 'CTRL', 'THR', 'DIS', 'VCC'];
const OPAMP = ['NULL1', 'IN−', 'IN+', 'V−', 'NULL2', 'OUT', 'V+', 'NC'];
// 1.6.0 pinouts (pin-number order; standard family numbers are references only, see IC_REF).
const CMP2 = ['1OUT', '1IN−', '1IN+', 'GND', '2IN+', '2IN−', '2OUT', 'VCC'].map((n) => `${n.toLowerCase().replace('−', 'n').replace('+', 'p')}:${n}`);
const T556 = ['1DIS', '1THR', '1CTRL', '1RESET', '1OUT', '1TRIG', 'GND', '2TRIG', '2OUT', '2RESET', '2CTRL', '2THR', '2DIS', 'VCC'];
const HBRIDGE = ['en12:EN1,2', '1A', '1Y', 'gnd:GND', 'gnd2:GND', '2Y', '2A', 'vs:VS', 'en34:EN3,4', '3A', '3Y', 'gnd3:GND', 'gnd4:GND', '4Y', '4A', 'vcc:VCC'];
const DFF = ['1clr:1CLR', '1d:1D', '1clk:1CLK', '1pre:1PRE', '1q:1Q', '1qn:1Q̄', 'gnd:GND', '2qn:2Q̄', '2q:2Q', '2pre:2PRE', '2clk:2CLK', '2d:2D', '2clr:2CLR', 'vcc:VCC'];
const JKFF = ['1j:1J', '1qn:1Q̄', '1q:1Q', '1k:1K', '2q:2Q', '2qn:2Q̄', 'gnd:GND', '2j:2J', '2clk:2CLK', '2clr:2CLR', '2k:2K', '1clk:1CLK', '1clr:1CLR', 'vcc:VCC'];
const LATCH = ['OE', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'GND', 'LE', 'Q7', 'Q6', 'Q5', 'Q4', 'Q3', 'Q2', 'Q1', 'Q0', 'VCC'];
const CNT393 = ['1CLK', '1CLR', '1Q0', '1Q1', '1Q2', '1Q3', 'GND', '2Q3', '2Q2', '2Q1', '2Q0', '2CLR', '2CLK', 'VCC'];
const J4017 = ['Q5', 'Q1', 'Q0', 'Q2', 'Q6', 'Q7', 'Q3', 'VSS', 'Q8', 'Q4', 'Q9', 'CO', 'INH', 'CLK', 'RST', 'VDD'];
const ADD283 = ['S2', 'B2', 'A2', 'S1', 'A1', 'B1', 'C0', 'GND', 'C4', 'S4', 'B4', 'A4', 'S3', 'A3', 'B3', 'VCC'];
const BCD7 = ['ib:B', 'ic:C', 'lt:LT', 'bl:BL', 'le:LE', 'id:D', 'ia:A', 'vss:VSS', 'e:e', 'd:d', 'c:c', 'b:b', 'a:a', 'g:g', 'f:f', 'vdd:VDD'];
/** DIP switch: switch i joins pin i (bottom row) and the pin above it (top row). */
const DIPSW = Array.from({ length: 16 }, (_, i) => (i < 8 ? `s${i + 1}a:${i + 1}` : `s${16 - i}b:${i + 1}`));
/** Four-digit display, 12 pins (common cathode or anode): bottom row pins 1–6, top row 7–12 right to left, rows 15.24 mm apart. */
const SEG4: PinDef[] = [
  ...(['e', 'd', 'dp', 'c', 'g', 'd4'] as const).map((id, i) => p(id, i, 0, id === 'd4' ? 'D4' : id.toUpperCase())),
  ...(['b', 'd3', 'd2', 'f', 'a', 'd1'] as const).map((id, i) => p(id, 5 - i, -6, id.toUpperCase())),
];

export const LED_COLORS = ['red', 'yellow', 'green', 'blue', 'white'] as const;
export type LedColor = (typeof LED_COLORS)[number];
/** Forward voltage per LED colour (product default from the circuits spec). */
export const LED_VF: Record<LedColor, number> = { red: 2.0, yellow: 2.1, green: 2.2, blue: 3.0, white: 3.0 };

/** Breadboard geometry: rows a–e at y=3..7, f–j at y=9..13; rails at y=0,1 (top) and 15,16 (bottom). */
export const BB_ROWS = 'abcdefghij';
export const BB_ROW_Y = [3, 4, 5, 6, 7, 9, 10, 11, 12, 13];
export const BB_RAILS = [
  { id: 'tp', y: 0, sign: '+' }, { id: 'tn', y: 1, sign: '-' },
  { id: 'bp', y: 15, sign: '+' }, { id: 'bn', y: 16, sign: '-' },
] as const;
export function bbColumns(type: PartType) { return type === 'breadboard_full' ? 63 : 30; }
/** Rail hole x positions: groups of 5 separated by one gap (50 holes full, 25 half). */
export function bbRailXs(type: PartType): number[] {
  const groups = type === 'breadboard_full' ? 10 : 5;
  const off = type === 'breadboard_full' ? 3 : 2;
  const xs: number[] = [];
  for (let g = 0; g < groups; g++) for (let k = 0; k < 5; k++) xs.push(off + g * 6 + k);
  return xs;
}

function breadboardPins(type: PartType): PinDef[] {
  const pins: PinDef[] = [];
  const cols = bbColumns(type);
  for (let c = 1; c <= cols; c++) BB_ROWS.split('').forEach((r, i) => pins.push(p(`${c}${r}`, c, BB_ROW_Y[i])));
  for (const rail of BB_RAILS) bbRailXs(type).forEach((x, i) => pins.push(p(`${rail.id}${i + 1}`, x, rail.y, `${rail.sign}${i + 1}`)));
  return pins;
}

/** Strips of internally connected holes (pin ids). */
export function breadboardStrips(type: PartType): string[][] {
  const strips: string[][] = [];
  for (let c = 1; c <= bbColumns(type); c++) {
    strips.push(['a', 'b', 'c', 'd', 'e'].map((r) => `${c}${r}`));
    strips.push(['f', 'g', 'h', 'i', 'j'].map((r) => `${c}${r}`));
  }
  const n = bbRailXs(type).length;
  for (const rail of BB_RAILS) strips.push(Array.from({ length: n }, (_, i) => `${rail.id}${i + 1}`));
  return strips;
}

/** EV-1 board header layout (ATmega328P, pin-compatible with the common 328P development-board layout) (0.1 in pitch). */
const UNO_TOP: [string, number][] = [['SCL', 6], ['SDA', 7], ['AREF', 8], ['GND', 9], ['D13', 10], ['D12', 11], ['D11', 12], ['D10', 13], ['D9', 14], ['D8', 15],
  ['D7', 17], ['D6', 18], ['D5', 19], ['D4', 20], ['D3', 21], ['D2', 22], ['D1', 23], ['D0', 24]];
const UNO_BOTTOM: [string, number][] = [['IOREF', 8], ['RST', 9], ['3V3', 10], ['5V', 11], ['GND2', 12], ['GND3', 13], ['VIN', 14],
  ['A0', 17], ['A1', 18], ['A2', 19], ['A3', 20], ['A4', 21], ['A5', 22]];
export const UNO_W = 27;
export const UNO_H = 20;
/** Board pin number (0–19, D0–D13 then A0–A5) for a pin id, or -1. */
export function unoPinNumber(id: string): number {
  if (/^D\d+$/.test(id)) return Number(id.slice(1));
  if (/^A[0-5]$/.test(id)) return 14 + Number(id.slice(1));
  return -1;
}

const defs: PartDef[] = [
  { type: 'breadboard_full', category: 'breadboard', body: [-0.7, -0.8, 63.7, 16.8], pins: breadboardPins('breadboard_full'), defaults: {}, tags: 'protoboard breadboard 830' },
  { type: 'breadboard_half', category: 'breadboard', body: [-0.7, -0.8, 30.7, 16.8], pins: breadboardPins('breadboard_half'), defaults: {}, tags: 'protoboard breadboard 400 media half' },
  { type: 'resistor', category: 'basic', body: [0.6, -0.45, 3.4, 0.45], pins: [p('p1', 0, 0, '1'), p('p2', 4, 0, '2')], defaults: { ohms: 1000, watts: 0.25 }, tags: 'resistencia resistor ohm potencia vatio watt' },
  { type: 'led', category: 'output', body: [-0.5, -1.9, 1.5, -0.2], pins: [p('a', 0, 0, 'ánodo +'), p('k', 1, 0, 'cátodo −')], defaults: { color: 'red' }, tags: 'led luz light diodo' },
  { type: 'led_rgb', category: 'output', body: [-0.4, -2.2, 3.4, -0.2], pins: [p('r', 0, 0, 'R'), p('k', 1, 0, 'cátodo −'), p('g', 2, 0, 'G'), p('b', 3, 0, 'B')], defaults: {}, tags: 'led rgb color luz light' },
  { type: 'diode', category: 'basic', body: [0.6, -0.4, 2.4, 0.4], pins: [p('a', 0, 0, 'ánodo'), p('k', 3, 0, 'cátodo')], defaults: {}, tags: 'diodo diode rectificador' },
  { type: 'battery9v', category: 'power', body: [-1, -7, 3, -0.4], pins: [p('pos', 0, 0, '+'), p('neg', 2, 0, '−')], defaults: {}, tags: 'pila bateria battery 9v' },
  { type: 'battery_aa', category: 'power', body: [-1, -6, 4, -0.4], pins: [p('pos', 0, 0, '+'), p('neg', 3, 0, '−')], defaults: { count: 1 }, tags: 'pila aa portapilas battery 1.5v' },
  { type: 'coin3v', category: 'power', body: [-0.8, -3.6, 2.8, -0.4], pins: [p('pos', 0, 0, '+'), p('neg', 2, 0, '−')], defaults: {}, tags: 'pila boton coin cr2032 3v' },
  { type: 'button', category: 'input', body: [-0.4, -0.4, 2.4, 2.4], pins: [p('1a', 0, 0), p('2a', 2, 0), p('1b', 0, 2), p('2b', 2, 2)], defaults: {}, tags: 'pulsador boton button push' },
  { type: 'switch_slide', category: 'input', body: [-0.5, -1.6, 2.5, -0.2], pins: [p('l', 0, 0, '1'), p('c', 1, 0, 'común'), p('r', 2, 0, '2')], defaults: { pos: 'l' }, tags: 'interruptor deslizante switch slide' },
  { type: 'pot', category: 'input', body: [-0.6, -2.8, 2.6, -0.2], pins: [p('l', 0, 0, '1'), p('w', 1, 0, 'cursor'), p('r', 2, 0, '2')], defaults: { ohms: 10000, pos: 0.5 }, tags: 'potenciometro potentiometer knob' },
  { type: 'ldr', category: 'input', body: [-0.2, -1.6, 2.2, -0.2], pins: [p('p1', 0, 0, '1'), p('p2', 2, 0, '2')], defaults: { light: 50 }, tags: 'fotorresistencia ldr luz light sensor' },
  { type: 'tmp36', category: 'input', body: [-0.5, -1.8, 2.5, -0.2], pins: [p('vs', 0, 0, '+Vs'), p('vout', 1, 0, 'Vout'), p('gnd', 2, 0, 'GND')], defaults: { temp: 25 }, tags: 'sensor temperatura temperature tmp36' },
  { type: 'piezo', category: 'output', body: [-0.8, -3.4, 2.8, -0.2], pins: [p('pos', 0, 0, '+'), p('neg', 2, 0, '−')], defaults: {}, tags: 'zumbador piezo buzzer sonido' },
  { type: 'servo', category: 'output', body: [0.6, -2.2, 8, 2.2], pins: [p('gnd', 0, -1, 'GND'), p('v', 0, 0, '+5V'), p('sig', 0, 1, 'señal')], defaults: {}, tags: 'servo motor 180' },
  { type: 'motor', category: 'output', body: [-1, -5, 3, -0.4], pins: [p('p1', 0, 0, '1'), p('p2', 2, 0, '2')], defaults: {}, tags: 'motor dc' },
  { type: 'multimeter', category: 'instrument', body: [-1, -9, 6, -0.4], pins: [p('pos', 0, 0, 'V/A/Ω'), p('com', 5, 0, 'COM')], defaults: { mode: 'V' }, tags: 'multimetro multimeter voltimetro amperimetro' },
  { type: 'capacitor', category: 'basic', body: [-0.6, -2.9, 2.6, -0.2], pins: [p('p1', 0, 0, '+'), p('p2', 2, 0, '−')], defaults: { farads: 10e-6, vmax: 25 }, tags: 'condensador capacitor capacitancia electrolitico ceramico faradio' },
  { type: 'inductor', category: 'basic', body: [0.5, -0.6, 3.5, 0.6], pins: [p('p1', 0, 0, '1'), p('p2', 4, 0, '2')], defaults: { henries: 10e-3 }, tags: 'bobina inductor inductancia henrio choke' },
  { type: 'npn', category: 'basic', body: [-0.6, -1.9, 2.6, -0.2], pins: [p('e', 0, 0, 'E'), p('b', 1, 0, 'B'), p('c', 2, 0, 'C')], defaults: { beta: 100, pkg: 'to92', pinout: 'EBC' }, tags: 'transistor npn bjt bipolar interruptor switch' },
  { type: 'pnp', category: 'basic', body: [-0.6, -1.9, 2.6, -0.2], pins: [p('e', 0, 0, 'E'), p('b', 1, 0, 'B'), p('c', 2, 0, 'C')], defaults: { beta: 100, pkg: 'to92', pinout: 'EBC' }, tags: 'transistor pnp bjt bipolar interruptor switch' },
  { type: 'nmos', category: 'basic', body: [-0.9, -4.6, 2.9, -0.2], pins: [p('g', 0, 0, 'G'), p('d', 1, 0, 'D'), p('s', 2, 0, 'S')], defaults: { vth: 2, pkg: 'to220', pinout: 'GDS' }, tags: 'mosfet transistor canal n nmos potencia interruptor switch' },
  { type: 'funcgen', category: 'instrument', body: [-1, -7.4, 9, -0.4], pins: [p('neg', 0, 0, 'COM'), p('pos', 3, 0, '+')], defaults: { wave: 'sine', freq: 1000, amp: 2, offset: 0 }, tags: 'generador funciones señales signal generator seno cuadrada triangular onda' },
  { type: 'scope', category: 'instrument', body: [-1.4, -12.8, 16.4, -0.4], pins: [p('ch1', 0, 0, 'CH1'), p('ch2', 4, 0, 'CH2'), p('gnd', 8, 0, 'GND')], defaults: { tdiv: 1e-3 }, tags: 'osciloscopio oscilloscope scope forma onda canal' },
  ...(['gate_and', 'gate_or', 'gate_nand', 'gate_nor', 'gate_xor', 'gate_not'] as const).map((type): PartDef => ({
    type, category: 'ic', body: dipBody(14), pins: dip(GATE_PINOUT[type]), defaults: {}, tags: `puerta logica logic gate chip dip ${type.slice(5)} 74hc`,
  })),
  { type: 'timer555', category: 'ic', body: dipBody(8), pins: dip(T555), defaults: {}, tags: 'temporizador timer 555 astable monoestable chip dip' },
  { type: 'opamp', category: 'ic', body: dipBody(8), pins: dip(OPAMP).map((q) => ({ ...q, id: q.name === 'IN−' ? 'inn' : q.name === 'IN+' ? 'inp' : q.name === 'V−' ? 'vneg' : q.name === 'V+' ? 'vpos' : q.id })), defaults: {}, tags: 'amplificador operacional op-amp opamp comparador chip dip' },
  { type: 'shift595', category: 'ic', body: dipBody(16), pins: dip(SR595).map((q) => (q.name === "QH'" ? { ...q, id: 'qh2' } : q)), defaults: {}, tags: 'registro desplazamiento shift register 595 74hc595 salidas chip dip' },
  {
    type: 'seg7', category: 'output', body: [-0.6, -3.6, 4.6, -0.4],
    pins: [p('e', 0, 0, 'E'), p('d', 1, 0, 'D'), p('com1', 2, 0, 'COM'), p('c', 3, 0, 'C'), p('dp', 4, 0, 'DP'), p('b', 4, -4, 'B'), p('a', 3, -4, 'A'), p('com2', 2, -4, 'COM'), p('f', 1, -4, 'F'), p('g', 0, -4, 'G')],
    defaults: { common: 'cathode', color: 'red' }, tags: 'display siete segmentos 7 seven segment digito numero',
  },
  {
    type: 'relay', category: 'output', body: [-0.6, -4.4, 5.6, -0.3],
    pins: [p('c1', 0, 0, 'A1'), p('c2', 1, 0, 'A2'), p('com', 3, 0, 'COM'), p('nc', 4, 0, 'NC'), p('no', 5, 0, 'NO')],
    defaults: { coil: 5 }, tags: 'rele relay bobina contacto conmutado interruptor',
  },
  {
    // Character LCD module: 16-pin header at 2.54 mm on the top edge (VSS, VDD, V0, RS, R/W, E, D0–D7, backlight A and K).
    type: 'lcd', category: 'output', body: LCD_BODY['16x2'],
    pins: ['VSS', 'VDD', 'V0', 'RS', 'RW', 'E', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K'].map((n, i) => p(n === 'A' ? 'bla' : n === 'K' ? 'blk' : n.toLowerCase(), i, 0, n)),
    defaults: { size: '16x2', backlight: 'blue' }, tags: 'pantalla lcd display caracteres 16x2 20x4 texto liquidcrystal hd44780',
  },
  {
    // Ultrasonic distance sensor, four pins at 2.54 mm: VCC, TRIG, ECHO, GND (module about 45 × 20 mm).
    type: 'ultrasonic', category: 'input', body: [-6.9, -8.2, 9.9, -0.4],
    pins: [p('vcc', 0, 0, 'VCC'), p('trig', 1, 0, 'TRIG'), p('echo', 2, 0, 'ECHO'), p('gnd', 3, 0, 'GND')],
    defaults: { dist: 50, temp: 20 }, tags: 'sensor ultrasonico ultrasonic distancia distance sonar eco echo',
  },
  // ---------------------------------------------------------------- 1.6.0 sensors
  { type: 'photodiode', category: 'input', body: [-0.5, -1.9, 1.5, -0.2], pins: [p('a', 0, 0, 'ánodo'), p('k', 1, 0, 'cátodo')], defaults: { light: 50 }, tags: 'fotodiodo photodiode luz light sensor' },
  { type: 'light_sensor', category: 'input', body: [-1.5, -6, 3.5, -0.4], pins: row([['vcc', 'VCC'], ['out', 'OUT'], ['gnd', 'GND']]), defaults: { light: 50 }, tags: 'sensor luz ambiente ambient light fototransistor modulo' },
  { type: 'flex', category: 'input', body: [-0.4, -9.5, 1.4, -0.2], pins: [p('p1', 0, 0, '1'), p('p2', 1, 0, '2')], defaults: { bend: 0 }, tags: 'sensor flexion flex bend doblez' },
  { type: 'fsr', category: 'input', body: [-1.6, -5.6, 2.6, -0.2], pins: [p('p1', 0, 0, '1'), p('p2', 1, 0, '2')], defaults: { force: 0 }, tags: 'sensor fuerza force presion pressure fsr' },
  { type: 'pir', category: 'input', body: [-3, -9.6, 5, -0.4], pins: row([['vcc', 'VCC'], ['out', 'OUT'], ['gnd', 'GND']]), defaults: { motion: 0 }, tags: 'sensor movimiento motion pir presencia infrarrojo' },
  { type: 'soil', category: 'input', body: [-1, -14, 3, -0.4], pins: row([['vcc', 'VCC'], ['gnd', 'GND'], ['aout', 'AOUT']]), defaults: { moisture: 30 }, tags: 'sensor humedad suelo soil moisture riego planta' },
  { type: 'tilt', category: 'input', body: [-0.5, -3.2, 1.5, -0.2], pins: [p('p1', 0, 0, '1'), p('p2', 1, 0, '2')], defaults: { tilted: 0 }, tags: 'sensor inclinacion tilt bola interruptor' },
  { type: 'gas', category: 'input', body: [-1.5, -9, 4.5, -0.4], pins: row([['vcc', 'VCC'], ['gnd', 'GND'], ['dout', 'DOUT'], ['aout', 'AOUT']]), defaults: { gas: 10, threshold: 50 }, tags: 'sensor gas humo smoke aire modulo' },
  { type: 'ir_receiver', category: 'input', body: [-0.5, -2.8, 2.5, -0.2], pins: row([['out', 'OUT'], ['gnd', 'GND'], ['vcc', 'VCC']]), defaults: {}, tags: 'receptor infrarrojo ir remote control mando nec' },
  // ---------------------------------------------------------------- 1.6.0 passives and controls
  { type: 'zener', category: 'basic', body: [0.6, -0.4, 2.4, 0.4], pins: [p('a', 0, 0, 'ánodo'), p('k', 3, 0, 'cátodo')], defaults: { vz: 5.1 }, tags: 'zener diodo regulador referencia tension' },
  { type: 'dip_switch', category: 'input', body: dipBody(8), pins: dipIds(DIPSW), defaults: { n: 4, sw: 0 }, tags: 'interruptor dip switch selector configuracion' },
  { type: 'keypad', category: 'input', body: [-1.5, -17.5, 8.5, -0.6], pins: row([['r1', 'R1'], ['r2', 'R2'], ['r3', 'R3'], ['r4', 'R4'], ['c1', 'C1'], ['c2', 'C2'], ['c3', 'C3'], ['c4', 'C4']]), defaults: {}, tags: 'teclado matricial keypad 4x4 teclas membrana' },
  { type: 'header', category: 'basic', body: [-0.5, -0.5, 9.5, 0.5], pins: Array.from({ length: 10 }, (_, i) => p(`p${i + 1}`, i, 0, String(i + 1))), defaults: { n: 4 }, tags: 'tira pines header conector connector' },
  // ---------------------------------------------------------------- 1.6.0 semiconductors
  { type: 'pmos', category: 'basic', body: [-0.9, -4.6, 2.9, -0.2], pins: [p('g', 0, 0, 'G'), p('d', 1, 0, 'D'), p('s', 2, 0, 'S')], defaults: { vth: 2, pkg: 'to220', pinout: 'GDS' }, tags: 'mosfet transistor canal p pmos potencia interruptor high side' },
  { type: 'darlington', category: 'basic', body: [-0.9, -4.6, 2.9, -0.2], pins: [p('b', 0, 0, 'B'), p('c', 1, 0, 'C'), p('e', 2, 0, 'E')], defaults: {}, tags: 'darlington transistor potencia tip120 ganancia' },
  { type: 'comparator', category: 'ic', body: dipBody(8), pins: dipIds(CMP2), defaults: {}, tags: 'comparador comparator lm393 colector abierto chip dip' },
  { type: 'optocoupler', category: 'ic', body: dipBody(4), pins: dip(['A', 'K', 'E', 'C']), defaults: {}, tags: 'optoacoplador optocoupler aislamiento pc817 chip dip' },
  { type: 'hbridge', category: 'ic', body: dipBody(16), pins: dipIds(HBRIDGE), defaults: {}, tags: 'puente h h-bridge motor driver l293d chip dip' },
  { type: 'regulator', category: 'power', body: [-0.9, -4.6, 2.9, -0.2], pins: [p('in', 0, 0, 'IN'), p('gnd', 1, 0, 'GND'), p('out', 2, 0, 'OUT')], defaults: { vout: 5 }, tags: 'regulador tension voltage regulator 7805 1117 5v 3.3v fuente' },
  {
    type: 'relay_dpdt', category: 'output', body: dipBody(10),
    pins: [p('c1', 0, 0, 'A1'), p('com1', 2, 0, 'COM1'), p('nc1', 3, 0, 'NC1'), p('no1', 4, 0, 'NO1'), p('c2', 0, -2, 'A2'), p('com2', 2, -2, 'COM2'), p('nc2', 3, -2, 'NC2'), p('no2', 4, -2, 'NO2')],
    defaults: { coil: 5 }, tags: 'rele relay dpdt doble conmutado bobina',
  },
  { type: 'timer556', category: 'ic', body: dipBody(14), pins: dip(T556), defaults: {}, tags: 'temporizador doble dual timer 556 555 chip dip' },
  // ---------------------------------------------------------------- 1.6.0 logic
  { type: 'schmitt', category: 'ic', body: dipBody(14), pins: dip(HEX_NOT), defaults: {}, tags: 'schmitt trigger inversor histeresis 74hc14 chip dip logica' },
  { type: 'dff', category: 'ic', body: dipBody(14), pins: dipIds(DFF), defaults: {}, tags: 'biestable flip-flop d 74hc74 memoria chip dip logica' },
  { type: 'jkff', category: 'ic', body: dipBody(14), pins: dipIds(JKFF), defaults: {}, tags: 'biestable flip-flop jk 74hc107 chip dip logica' },
  { type: 'latch573', category: 'ic', body: dipBody(20), pins: dip(LATCH), defaults: {}, tags: 'cerrojo latch octal 74hc573 chip dip logica' },
  { type: 'counter393', category: 'ic', body: dipBody(14), pins: dip(CNT393), defaults: {}, tags: 'contador binario counter 74hc393 chip dip logica' },
  { type: 'johnson4017', category: 'ic', body: dipBody(16), pins: dip(J4017), defaults: {}, tags: 'contador decada johnson 4017 secuenciador chip dip logica' },
  { type: 'adder283', category: 'ic', body: dipBody(16), pins: dip(ADD283), defaults: {}, tags: 'sumador adder 4 bits 74hc283 chip dip logica' },
  { type: 'bcd7seg', category: 'ic', body: dipBody(16), pins: dipIds(BCD7), defaults: {}, tags: 'decodificador bcd 7 segmentos decoder 4511 chip dip logica' },
  // ---------------------------------------------------------------- 1.6.0 outputs and power
  { type: 'ledstrip', category: 'output', body: [-0.6, -3, 3.6, -0.4], pins: row([['din', 'DIN'], ['vcc', '5V'], ['gnd', 'GND'], ['dout', 'DOUT']]), defaults: { n: 8 }, tags: 'led direccionable addressable pixel ws2812 rgb tira anillo' },
  { type: 'bulb', category: 'output', body: [-1, -4.6, 3, -0.2], pins: [p('p1', 0, 0, '1'), p('p2', 2, 0, '2')], defaults: { volts: 6 }, tags: 'bombilla foco lampara bulb incandescente' },
  { type: 'vibration', category: 'output', body: [-0.8, -2.6, 1.8, -0.2], pins: [p('pos', 0, 0, '+'), p('neg', 1, 0, '−')], defaults: {}, tags: 'motor vibracion vibration haptico' },
  { type: 'gearmotor', category: 'output', body: [-1.5, -9, 3.5, -0.4], pins: [p('p1', 0, 0, '1'), p('p2', 2, 0, '2')], defaults: { ratio: 48 }, tags: 'motorreductor gear motor reductora rpm robot' },
  { type: 'seg7x4', category: 'output', body: [-7.5, -5.6, 12.5, -0.4], pins: SEG4, defaults: { common: 'cathode', color: 'red' }, tags: 'display 4 digitos siete segmentos reloj clock multiplexado' },
  { type: 'psu', category: 'power', body: [-2, -9.4, 6, -0.4], pins: [p('neg', 0, 0, '−'), p('pos', 4, 0, '+')], defaults: { volts: 5, ilim: 1 }, tags: 'fuente alimentacion laboratorio bench power supply regulable' },
  { type: 'solar', category: 'power', body: [-2, -8, 4, -0.4], pins: [p('pos', 0, 0, '+'), p('neg', 2, 0, '−')], defaults: { light: 80, kind: 'cell' }, tags: 'celda solar panel fotovoltaico solar cell' },
  { type: 'fruit', category: 'power', body: [-1.5, -6, 3.5, -0.4], pins: [p('pos', 0, 0, '+ Cu'), p('neg', 2, 0, '− Zn')], defaults: { fruit: 'lemon', cells: 1 }, tags: 'bateria limon papa patata fruta lemon potato battery' },
  // ---------------------------------------------------------------- 1.7.0 bus parts and instruments
  { type: 'i2c_expander', category: 'ic', body: [-0.7, -6.4, 12.7, -0.4], pins: row([['gnd', 'GND'], ['vcc', 'VCC'], ['sda', 'SDA'], ['scl', 'SCL'], ['int', 'INT'], ...Array.from({ length: 8 }, (_, i) => [`p${i}`, `P${i}`] as [string, string])]), defaults: { chip: '8574', a: 0 }, tags: 'expansor puertos i2c port expander pcf8574 8 bits entradas salidas' },
  { type: 'lcd_i2c', category: 'output', body: LCD_BODY['16x2'], pins: row([['gnd', 'GND'], ['vcc', 'VCC'], ['sda', 'SDA'], ['scl', 'SCL']]), defaults: { size: '16x2', addr: '0x27' }, tags: 'lcd i2c pantalla display caracteres 16x2 20x4 backpack' },
  { type: 'motor_encoder', category: 'output', body: [-1.5, -10, 6.5, -0.4], pins: row([['m1', 'M1'], ['gnd', 'GND'], ['a', 'A'], ['b', 'B'], ['vcc', 'VCC'], ['m2', 'M2']]), defaults: { ratio: 30, ppr: 11 }, tags: 'motor encoder codificador cuadratura rpm robot reductor hall' },
  { type: 'logic_analyzer', category: 'instrument', body: [-0.8, -8, 8.8, -0.4], pins: row([['gnd', 'GND'], ...Array.from({ length: 8 }, (_, i) => [`d${i}`, `D${i}`] as [string, string])]), defaults: { tdiv: 1e-3 }, tags: 'analizador logico logic analyzer canales digital señales' },
  { type: 'pattern_gen', category: 'instrument', body: [-0.8, -8, 8.8, -0.4], pins: row([['gnd', 'GND'], ...Array.from({ length: 8 }, (_, i) => [`d${i}`, `D${i}`] as [string, string])]), defaults: { pattern: '01 02 04 08 10 20 40 80', rate: 10, vhigh: 5 }, tags: 'generador patrones pattern generator digital secuencia bits' },
  { type: 'freq_counter', category: 'instrument', body: [-1, -6, 5, -0.4], pins: [p('in', 0, 0, 'IN'), p('gnd', 4, 0, 'GND')], defaults: { gate: 1 }, tags: 'frecuencimetro contador temporizador frequency counter periodo' },
  { type: 'i2c_analyzer', category: 'instrument', body: [-1, -6, 5, -0.4], pins: row([['sda', 'SDA'], ['scl', 'SCL'], ['gnd', 'GND']]), defaults: {}, tags: 'analizador i2c bus protocolo decodificador' },
  { type: 'spi_analyzer', category: 'instrument', body: [-1, -6, 6, -0.4], pins: row([['sck', 'SCK'], ['mosi', 'MOSI'], ['miso', 'MISO'], ['cs', 'CS'], ['gnd', 'GND']]), defaults: { mode: 0 }, tags: 'analizador spi bus protocolo decodificador' },
  { type: 'voltmeter', category: 'instrument', body: [-1, -5, 4, -0.4], pins: [p('pos', 0, 0, '+'), p('neg', 3, 0, '−')], defaults: {}, tags: 'voltimetro voltmeter tension medidor' },
  { type: 'ammeter', category: 'instrument', body: [-1, -5, 4, -0.4], pins: [p('pos', 0, 0, '+'), p('neg', 3, 0, '−')], defaults: {}, tags: 'amperimetro ammeter corriente medidor' },
  // 1.8.0: hierarchical sheets. A port connects a subcircuit sheet to the outside; a subckt part is one instance (pins from its definition).
  { type: 'port', category: 'basic', body: [-0.2, -0.7, 2.9, 0.7], pins: [p('p', 0, 0, 'P')], defaults: { name: 'IN' }, tags: 'puerto port subcircuito hoja jerarquica conexion etiqueta' },
  { type: 'subckt', category: 'ic', body: [-0.6, -3, 1.6, -0.4], pins: [], defaults: { def: '', name: 'SUB', ports: '' }, tags: 'subcircuito subcircuit bloque hoja jerarquica modulo' },
  {
    type: 'ev1', category: 'board', body: [0, 0, UNO_W, UNO_H],
    pins: [...UNO_TOP.map(([id, x]) => p(id, x, 0, id)), ...UNO_BOTTOM.map(([id, x]) => p(id, x, UNO_H, id.startsWith('GND') ? 'GND' : id))],
    defaults: { code: '', program: 'code' }, tags: 'ev-1 ev1 placa microcontrolador atmega328p board programable',
  },
];

export const CATALOG: Record<PartType, PartDef> = Object.fromEntries(defs.map((d) => [d.type, d])) as Record<PartType, PartDef>;
export const PALETTE_ORDER: PartType[] = ['breadboard_full', 'breadboard_half', 'resistor', 'led', 'led_rgb', 'diode', 'button', 'switch_slide', 'pot', 'ldr', 'tmp36',
  'piezo', 'servo', 'motor', 'battery9v', 'battery_aa', 'coin3v', 'ev1', 'multimeter', 'capacitor', 'inductor', 'npn', 'pnp', 'nmos', 'funcgen', 'scope',
  'gate_and', 'gate_or', 'gate_nand', 'gate_nor', 'gate_xor', 'gate_not', 'timer555', 'opamp', 'shift595', 'seg7', 'relay', 'lcd', 'ultrasonic',
  'photodiode', 'light_sensor', 'flex', 'fsr', 'pir', 'soil', 'tilt', 'gas', 'ir_receiver', 'zener', 'dip_switch', 'keypad', 'header',
  'pmos', 'darlington', 'comparator', 'optocoupler', 'hbridge', 'regulator', 'relay_dpdt', 'timer556',
  'schmitt', 'dff', 'jkff', 'latch573', 'counter393', 'johnson4017', 'adder283', 'bcd7seg',
  'ledstrip', 'bulb', 'vibration', 'gearmotor', 'seg7x4', 'psu', 'solar', 'fruit',
  'i2c_expander', 'lcd_i2c', 'motor_encoder', 'logic_analyzer', 'pattern_gen', 'freq_counter', 'i2c_analyzer', 'spi_analyzer', 'voltmeter', 'ammeter', 'port'];

/** Palette groups, circuits first (C3D-US-07.1). Order inside a group is the display order; every part appears once. */
export const PALETTE_GROUPS: { id: 'boards' | 'basic' | 'sensors' | 'semis' | 'ics' | 'logic' | 'actuators' | 'power' | 'instruments'; types: PartType[] }[] = [
  { id: 'boards', types: ['ev1', 'breadboard_full', 'breadboard_half'] },
  { id: 'basic', types: ['led', 'resistor', 'button', 'pot', 'diode', 'led_rgb', 'switch_slide', 'capacitor', 'inductor', 'zener', 'dip_switch', 'keypad', 'header', 'port'] },
  { id: 'sensors', types: ['ldr', 'tmp36', 'ultrasonic', 'photodiode', 'light_sensor', 'flex', 'fsr', 'pir', 'soil', 'tilt', 'gas', 'ir_receiver'] },
  { id: 'semis', types: ['npn', 'pnp', 'nmos', 'pmos', 'darlington', 'optocoupler', 'regulator'] },
  { id: 'ics', types: ['timer555', 'timer556', 'opamp', 'comparator', 'hbridge', 'shift595', 'i2c_expander'] },
  { id: 'logic', types: ['gate_and', 'gate_or', 'gate_nand', 'gate_nor', 'gate_xor', 'gate_not', 'schmitt', 'dff', 'jkff', 'latch573', 'counter393', 'johnson4017', 'adder283', 'bcd7seg'] },
  { id: 'actuators', types: ['servo', 'motor', 'gearmotor', 'motor_encoder', 'vibration', 'piezo', 'bulb', 'seg7', 'seg7x4', 'lcd', 'lcd_i2c', 'ledstrip', 'relay', 'relay_dpdt'] },
  { id: 'power', types: ['battery9v', 'battery_aa', 'coin3v', 'psu', 'solar', 'fruit'] },
  { id: 'instruments', types: ['multimeter', 'voltmeter', 'ammeter', 'scope', 'funcgen', 'logic_analyzer', 'pattern_gen', 'freq_counter', 'i2c_analyzer', 'spi_analyzer'] },
];

/** Port names of a subcircuit instance (its `ports` property, comma separated; at most 32). */
export const subcktPorts = (part: CPart): string[] => String(part.props.ports ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 32);

export function pinWorld(part: CPart, pin: PinDef): [number, number] {
  const r = rotatePt(pin.at, part.rot);
  return [part.x + r[0], part.y + r[1]];
}

/**
 * Pins of this part instance: the catalogue pins, moved by the variant (resistor lead span by rated power;
 * transistor pin order by pinout). Parts without variant properties get the catalogue pins unchanged.
 */
export function pinsOf(part: CPart): PinDef[] {
  const pins = CATALOG[part.type].pins;
  if (part.type === 'resistor') {
    const span = resSize(part.props.watts).span;
    return span === 4 ? pins : [pins[0], { ...pins[1], at: [span, 0] }];
  }
  if (part.type === 'npn' || part.type === 'pnp' || part.type === 'nmos' || part.type === 'pmos') {
    const order = pinoutOf(part.type, part.props.pinout).toLowerCase().split('');
    return pins.map((q) => ({ ...q, at: [order.indexOf(q.id), 0] as Pt }));
  }
  if (part.type === 'regulator') {
    // 78xx type: IN GND OUT; 1117 type: GND OUT IN (seen from the front, left to right).
    const order = regPinout(part.props.vout);
    return pins.map((q) => ({ ...q, at: [order.indexOf(q.id), 0] as Pt }));
  }
  if (part.type === 'dip_switch') { const n = dipSwitchN(part.props.n); return pins.filter((q) => Number(q.id.slice(1, -1)) <= n); }
  if (part.type === 'header') { const n = headerN(part.props.n); return pins.slice(0, n); }
  if (part.type === 'subckt') return subcktPorts(part).map((n, i) => p(n, 2 * i, 0, n));
  return pins;
}

/** Body box of this part instance (local grid units): bigger for higher ratings and power packages. */
export function bodyOf(part: CPart): [number, number, number, number] {
  const b = CATALOG[part.type].body;
  if (part.type === 'resistor') {
    const span = resSize(part.props.watts).span;
    return span === 4 ? b : [0.4, -0.6, span - 0.4, 0.6];
  }
  if (part.type === 'capacitor') {
    const f = Number(part.props.farads ?? 10e-6);
    if (!capPolar(part.props.kind, f)) return b;
    const can = capCan(f, capVolts(part.props.vmax)), w = 2.9 * (can.dia / 6.3), hgt = 2.3 * (can.h / 11);
    return [Math.min(-0.6, 1 - w / 2 - 0.15), -0.6 - hgt, Math.max(2.6, 1 + w / 2 + 0.15), -0.2];
  }
  if (part.type === 'lcd' || part.type === 'lcd_i2c') return LCD_BODY[String(part.props.size)] ?? LCD_BODY['16x2'];
  if (part.type === 'npn' || part.type === 'pnp' || part.type === 'nmos' || part.type === 'pmos') return pkgOf(part.type, part.props.pkg) === 'to220' ? [-0.9, -4.6, 2.9, -0.2] : [-0.6, -1.9, 2.6, -0.2];
  if (part.type === 'dip_switch') return dipBody(2 * dipSwitchN(part.props.n));
  if (part.type === 'header') return [-0.5, -0.5, headerN(part.props.n) - 0.5, 0.5];
  if (part.type === 'ledstrip') return STRIP_BODY[String(stripN(part.props.n))] ?? b;
  if (part.type === 'subckt') return [-0.8, -3, Math.max(1.6, 2 * (subcktPorts(part).length - 1) + 0.8), -0.4];
  return b;
}

export function partPins(part: CPart): { pin: PinDef; at: [number, number] }[] {
  return pinsOf(part).map((pin) => ({ pin, at: pinWorld(part, pin) }));
}

/** World-space bounding box of a part body. */
export function partBox(part: CPart): [number, number, number, number] {
  const [x0, y0, x1, y1] = bodyOf(part);
  const a = rotatePt([x0, y0], part.rot);
  const b = rotatePt([x1, y1], part.rot);
  return [part.x + Math.min(a[0], b[0]), part.y + Math.min(a[1], b[1]), part.x + Math.max(a[0], b[0]), part.y + Math.max(a[1], b[1])];
}

/** Parse a resistance typed by the user: "220", "4,7k", "4.7 kΩ", "1M". Returns ohms or null. */
export function parseOhms(text: string, unit: 'Ω' | 'kΩ' | 'MΩ' = 'Ω'): number | null {
  const m = text.trim().replace(',', '.').match(/^(\d+(?:\.\d+)?|\.\d+)\s*([kKmM]?)\s*(?:Ω|ohm|ohms)?$/);
  if (!m) return null;
  let v = Number(m[1]);
  const pre = m[2] ? m[2].toLowerCase() : (unit === 'kΩ' ? 'k' : unit === 'MΩ' ? 'm' : '');
  if (pre === 'k') v *= 1e3;
  if (pre === 'm') v *= 1e6;
  v = Math.round(v * 1000) / 1000;
  return v >= 1 && v <= 10e6 ? v : null;
}

/**
 * Parse a quantity with an optional SI prefix (p, n, u/µ, m, k, M — case-sensitive: m = milli, M = mega) and unit:
 * "10u", "4,7 µF", "100 nF", "10 mH", "1 kHz". `defPrefix` applies when the text has no prefix. Returns null if invalid
 * or outside [min, max].
 */
export function parseQty(text: string, unit: string, min: number, max: number, defPrefix = ''): number | null {
  const esc = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = text.trim().replace(',', '.').match(new RegExp(`^([+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+))\\s*([pnuµmkM]?)\\s*(${esc}|${esc.toLowerCase()})?$`));
  if (!m) return null;
  const mult: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, '': 1, k: 1e3, M: 1e6 };
  // A bare number takes the field's usual prefix ("100" in a µF field); an explicit unit without prefix means base units ("2 F").
  const pre = m[2] || (m[3] ? '' : defPrefix);
  const v = Number(m[1]) * (mult[pre] ?? 1);
  const r = Number(v.toPrecision(6));
  return r >= min && r <= max ? r : null;
}

/** Format a value with SI prefix and 3 significant digits ("13,5 mA"). */
export function formatSi(v: number, unit: string, lang: 'es' | 'en' = 'es'): string {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  const pref: [number, string][] = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
  let [div, sym] = pref.find(([d]) => a >= d * 0.9995) ?? [1e-12, 'p'];
  if (a === 0) { div = 1; sym = ''; }
  const x = v / div;
  const ax = Math.abs(x);
  const s = (ax >= 100 ? x.toFixed(0) : ax >= 10 ? x.toFixed(1) : x.toFixed(2));
  return `${lang === 'es' ? s.replace('.', ',') : s} ${sym}${unit}`;
}

/** Component value label without trailing zeros ("1 kΩ", "4,7 kΩ", "220 Ω"). */
export function formatValue(v: number, unit: string, lang: 'es' | 'en' = 'es'): string {
  return formatSi(v, unit, lang).replace(/([.,]\d*?)0+(?= )/, '$1').replace(/[.,](?= )/, '');
}

/** Resistor colour bands (4-band code: digit, digit, multiplier, ±5 % gold). */
export const BAND_NAMES = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'] as const;
export function resistorBands(ohms: number): string[] {
  if (ohms < 10) {
    const d = Math.round(ohms * 10);
    return [BAND_NAMES[Math.floor(d / 10) % 10], BAND_NAMES[d % 10], 'gold', 'gold'];
  }
  const exp = Math.floor(Math.log10(ohms)) - 1;
  const two = Math.round(ohms / 10 ** exp);
  const [d1, d2] = two >= 100 ? [9, 9] : [Math.floor(two / 10), two % 10];
  return [BAND_NAMES[d1], BAND_NAMES[d2], BAND_NAMES[Math.min(9, Math.max(0, exp))], 'gold'];
}
