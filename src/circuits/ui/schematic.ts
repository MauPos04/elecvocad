/**
 * Schematic view generated from the netlist (F2-US-20.3). Read-only; editing stays in the 2D breadboard view.
 * Layout (`layoutSchematic`, DOM-free): every part except breadboards becomes a symbol of our own design, placed at its
 * breadboard position multiplied by SPREAD so symbols do not overlap. Ground nets get a ground mark and supply nets a
 * named bar at each pin, pointing away from the symbol; the other nets are routed on a grid around symbols and pins.
 */
import { CATALOG, formatValue, pinsOf } from '../catalog';
import { capPolar, IC_REF } from '../variants';
import { C } from '../colors';
import type { CircuitDoc, CPart, Pt } from '../model';
import { buildNetlist } from '../sim/netlist';
import { getLang } from '../../ui/i18n';
import { s } from './svg';

export const SPREAD = 2.2;
const W = 0.09;


const ln = (x1: number, y1: number, x2: number, y2: number, w = W) => s('line', { x1, y1, x2, y2, stroke: C.text, 'stroke-width': w, 'stroke-linecap': 'round' });
const pa = (d: string, fill = 'none', w = W) => s('path', { d, fill, stroke: C.text, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
const tx = (x: number, y: number, t: string, size = 0.6, anchor = 'middle', fill: string = C.text) => s('text', { x, y, 'font-size': size, fill, 'text-anchor': anchor, 'font-family': 'Inter, system-ui, sans-serif' }, t);

type Body = (g: SVGGElement, p: CPart) => void;
/** `box`: the symbol's body and labels in local units [x0, y0, x1, y1]; pins sit outside it and wires never enter it. */
interface Sym { pins: Record<string, Pt>; body: Body; box: Box }
type Box = [number, number, number, number];

/** Two-terminal symbol: pin a at (0,0), pin b at (4,0); body between x = 1 and 3. */
const two = (a: string, b: string, body: Body): Sym => ({ pins: { [a]: [0, 0], [b]: [4, 0] }, box: [0.9, -1.6, 3.1, 1.4], body: (g, p) => { g.append(ln(0, 0, 1, 0), ln(3, 0, 4, 0)); body(g, p); } });
const value = (p: CPart) => {
  const lang = getLang();
  if (p.type === 'resistor') return formatValue(Number(p.props.ohms ?? 1000), 'Ω', lang);
  if (p.type === 'capacitor') return formatValue(Number(p.props.farads ?? 10e-6), 'F', lang);
  if (p.type === 'inductor') return formatValue(Number(p.props.henries ?? 10e-3), 'H', lang);
  if (p.type === 'pot') return formatValue(Number(p.props.ohms ?? 10000), 'Ω', lang);
  return '';
};
const diodeBody = (led: boolean): Body => (g) => {
  g.append(pa('M1,-0.7 L1,0.7 L2.6,0 Z'), ln(2.6, -0.7, 2.6, 0.7), ln(1, 0, 2.6, 0));
  g.append(ln(1, 0, 3, 0));
  if (led) g.append(pa('M2,-0.9 L2.6,-1.5 M2.35,-1.5 L2.6,-1.5 L2.6,-1.25'), pa('M2.6,-0.8 L3.2,-1.4 M2.95,-1.4 L3.2,-1.4 L3.2,-1.15'));
};

/**
 * Box symbol of a catalogue part with fixed pins: the ids in `left` on the left edge, every other pin on the right,
 * `tag` printed above the box (generic function name; chip numbers only as a small marking).
 */
function catalogBox(type: CPart['type'], tag: (p: CPart) => string, left: string[]): Sym {
  const all = CATALOG[type].pins;
  const l = left.map((id) => all.find((q) => q.id === id)!), r = all.filter((q) => !left.includes(q.id));
  const rows = Math.max(l.length, r.length), w = 6, h = rows + 1;
  const at: Record<string, Pt> = {};
  l.forEach((q, i) => { at[q.id] = [0, i + 1]; });
  r.forEach((q, i) => { at[q.id] = [w + 2, i + 1]; });
  return {
    pins: at,
    box: [1, -1, w + 1, h],
    body: (g, p) => {
      g.append(s('rect', { x: 1, y: 0, width: w, height: h, rx: 0.15, fill: C.surface, stroke: C.text, 'stroke-width': W }));
      l.forEach((q, i) => g.append(ln(0, i + 1, 1, i + 1), tx(1.2, i + 1.2, q.name, 0.45, 'start')));
      r.forEach((q, i) => g.append(ln(w + 1, i + 1, w + 2, i + 1), tx(w + 0.8, i + 1.2, q.name, 0.45, 'end')));
      g.append(tx(4, -0.4, tag(p), 0.55, 'middle', C.textMuted));
    },
  };
}
/** Meter: circle with the quantity letter, + terminal on the left. */
const meterSym = (letter: string): Sym => two('pos', 'neg', (g) => { g.append(s('circle', { cx: 2, cy: 0, r: 1, fill: 'none', stroke: C.text, 'stroke-width': W }), tx(2, 0.28, letter, 0.9), tx(1.1, -1.2, '+', 0.6)); });
/** Motor with a quadrature encoder: winding terminals on the left, encoder box (supply on top and bottom, channels A and B on the right) joined to the shaft by a dashed line. */
const motorEncoderSym: Sym = {
  pins: { m1: [0, -1], m2: [0, 1], vcc: [5.5, -3], gnd: [5.5, 3], a: [10, -0.75], b: [10, 0.75] },
  box: [1.3, -2.1, 9, 2.4],
  body: (g) => {
    g.append(s('circle', { cx: 2.4, cy: 0, r: 1, fill: 'none', stroke: C.text, 'stroke-width': W }), tx(2.4, 0.28, 'M', 0.8));
    g.append(ln(0, -1, 2.4, -1), ln(0, 1, 2.4, 1));
    g.append(s('line', { x1: 3.4, y1: 0, x2: 4.5, y2: 0, stroke: C.text, 'stroke-width': W, 'stroke-dasharray': '0.25 0.2' }));
    g.append(s('rect', { x: 4.5, y: -1.5, width: 4.5, height: 3, rx: 0.15, fill: C.surface, stroke: C.text, 'stroke-width': W }));
    g.append(ln(5.5, -3, 5.5, -1.5), ln(5.5, 1.5, 5.5, 3), ln(9, -0.75, 10, -0.75), ln(9, 0.75, 10, 0.75));
    g.append(tx(5.5, -1.7, 'VCC', 0.4, 'middle'), tx(5.5, 2.2, 'GND', 0.4, 'middle'), tx(8.8, -0.55, 'A', 0.45, 'end'), tx(8.8, 1.0, 'B', 0.45, 'end'), tx(6.7, 0.2, 'ENC', 0.5, 'middle', C.textMuted));
  },
};

/** Hierarchical port (1.8.0): a flag with its name; the connection is at the tip. */
const portSym: Sym = {
  pins: { p: [0, 0] },
  box: [0.6, -0.7, 3.5, 0.7],
  body: (g, p) => { g.append(s('path', { d: 'M0,0 L0.7,-0.6 L3.4,-0.6 L3.4,0.6 L0.7,0.6 Z', fill: C.surface, stroke: C.text, 'stroke-width': W }), tx(2.1, 0.22, String(p.props.name ?? 'P').slice(0, 12), 0.5)); },
};

const SYMBOLS: Partial<Record<CPart['type'], Sym>> = {
  port: portSym,
  voltmeter: meterSym('V'),
  ammeter: meterSym('A'),
  motor_encoder: motorEncoderSym,
  i2c_expander: catalogBox('i2c_expander', (p) => `${String(p.props.chip ?? '8574')} · I2C`, ['gnd', 'vcc', 'sda', 'scl', 'int']),
  lcd_i2c: catalogBox('lcd_i2c', (p) => `LCD ${String(p.props.size ?? '16x2')} · I2C`, ['gnd', 'vcc', 'sda', 'scl']),
  logic_analyzer: catalogBox('logic_analyzer', () => 'LA 8', ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7']),
  pattern_gen: catalogBox('pattern_gen', () => 'PG 8', ['gnd']),
  freq_counter: catalogBox('freq_counter', () => 'f', ['in']),
  i2c_analyzer: catalogBox('i2c_analyzer', () => 'I2C', ['sda', 'scl']),
  spi_analyzer: catalogBox('spi_analyzer', () => 'SPI', ['sck', 'mosi', 'miso', 'cs']),
  resistor: two('p1', 'p2', (g, p) => { g.append(pa('M1,0 L1.25,-0.5 L1.58,0.5 L1.92,-0.5 L2.25,0.5 L2.58,-0.5 L2.85,0.3 L3,0')); g.append(tx(2, -0.9, value(p))); }),
  inductor: two('p1', 'p2', (g, p) => { g.append(pa('M1,0 a0.25,0.35 0 0 1 0.5,0 a0.25,0.35 0 0 1 0.5,0 a0.25,0.35 0 0 1 0.5,0 a0.25,0.35 0 0 1 0.5,0')); g.append(tx(2, -0.8, value(p))); }),
  capacitor: two('p1', 'p2', (g, p) => {
    const electro = capPolar(p.props.kind, Number(p.props.farads ?? 10e-6));
    g.append(ln(1, 0, 1.8, 0), ln(2.2, 0, 3, 0), ln(1.8, -0.8, 1.8, 0.8));
    g.append(electro ? pa('M2.4,-0.8 Q2.1,0 2.4,0.8') : ln(2.2, -0.8, 2.2, 0.8));
    if (electro) g.append(tx(1.35, -0.55, '+', 0.6));
    g.append(tx(2, -1.1, value(p)));
  }),
  diode: two('a', 'k', diodeBody(false)),
  led: two('a', 'k', diodeBody(true)),
  ldr: two('p1', 'p2', (g) => { g.append(s('rect', { x: 1.2, y: -0.4, width: 1.6, height: 0.8, fill: 'none', stroke: C.text, 'stroke-width': W }), ln(1, 0, 1.2, 0), ln(2.8, 0, 3, 0), pa('M1.4,-1.4 L1.9,-0.7 M1.65,-0.75 L1.9,-0.7 L1.85,-0.95')); }),
  piezo: two('pos', 'neg', (g) => { g.append(ln(1, 0, 1.7, 0), ln(2.3, 0, 3, 0), s('rect', { x: 1.7, y: -0.7, width: 0.6, height: 1.4, fill: 'none', stroke: C.text, 'stroke-width': W }), tx(1.3, -0.5, '+', 0.55)); }),
  motor: two('p1', 'p2', (g) => { g.append(s('circle', { cx: 2, cy: 0, r: 0.8, fill: 'none', stroke: C.text, 'stroke-width': W }), tx(2, 0.22, 'M', 0.65)); }),
  battery9v: two('pos', 'neg', (g) => { g.append(ln(1, 0, 1.8, 0), ln(2.2, 0, 3, 0), ln(1.8, -0.9, 1.8, 0.9), ln(2.2, -0.45, 2.2, 0.45, 0.18), tx(1.35, -0.6, '+', 0.6), tx(2, -1.2, '9 V', 0.55)); }),
  coin3v: two('pos', 'neg', (g) => { g.append(ln(1, 0, 1.8, 0), ln(2.2, 0, 3, 0), ln(1.8, -0.9, 1.8, 0.9), ln(2.2, -0.45, 2.2, 0.45, 0.18), tx(1.35, -0.6, '+', 0.6), tx(2, -1.2, '3 V', 0.55)); }),
  battery_aa: two('pos', 'neg', (g, p) => { g.append(ln(1, 0, 1.8, 0), ln(2.2, 0, 3, 0), ln(1.8, -0.9, 1.8, 0.9), ln(2.2, -0.45, 2.2, 0.45, 0.18), tx(1.35, -0.6, '+', 0.6), tx(2, -1.2, `${(1.5 * Number(p.props.count ?? 1)).toString().replace('.', getLang() === 'es' ? ',' : '.')} V`, 0.55)); }),
  pot: { pins: { l: [0, 0], r: [4, 0], w: [2, -1.6] }, box: [0.9, -0.9, 3.1, 1.5], body: (g, p) => { g.append(ln(0, 0, 1, 0), ln(3, 0, 4, 0), pa('M1,0 L1.25,-0.5 L1.58,0.5 L1.92,-0.5 L2.25,0.5 L2.58,-0.5 L2.85,0.3 L3,0'), pa('M2,-1.6 L2,-0.55 M1.8,-0.85 L2,-0.55 L2.2,-0.85'), tx(2, 1.2, value(p))); } },
  switch_slide: { pins: { c: [0, 0], l: [4, -1], r: [4, 1] }, box: [1.3, -1.3, 3.5, 1.3], body: (g) => { g.append(ln(0, 0, 1.5, 0), pa('M1.5,0 L3.2,-0.9'), ln(3.3, -1, 4, -1), ln(3.3, 1, 4, 1), s('circle', { cx: 1.5, cy: 0, r: 0.12, fill: C.text })); } },
  funcgen: two('pos', 'neg', (g) => { g.append(s('circle', { cx: 2, cy: 0, r: 1, fill: 'none', stroke: C.text, 'stroke-width': W }), pa('M1.4,0 C1.6,-0.6 1.8,-0.6 2,0 S2.4,0.6 2.6,0'), tx(1.2, -0.9, '+', 0.6)); }),
  opamp: {
    pins: { inn: [0, -1], inp: [0, 1], out: [5, 0], vpos: [2, -2.4], vneg: [2, 2.4] },
    box: [1, -2, 4.2, 2],
    body: (g) => {
      g.append(pa('M1,-2 L1,2 L4.2,0 Z'), ln(0, -1, 1, -1), ln(0, 1, 1, 1), ln(4.2, 0, 5, 0), ln(2, -2.4, 2, -1.4), ln(2, 2.4, 2, 1.4));
      g.append(tx(1.45, -0.8, '−', 0.7), tx(1.45, 1.25, '+', 0.7));
    },
  },
  zener: two('a', 'k', (g, p) => { g.append(pa('M1,-0.7 L1,0.7 L2.6,0 Z'), pa('M2.3,-0.9 L2.6,-0.7 L2.6,0.7 L2.9,0.9'), ln(1, 0, 3, 0), tx(2, -1.1, `${String(p.props.vz ?? 5.1).replace('.', getLang() === 'es' ? ',' : '.')} V`, 0.55)); }),
  photodiode: two('a', 'k', (g, p) => { diodeBody(false)(g, p); g.append(pa('M2.4,-1.6 L1.9,-0.9 M1.9,-1.15 L1.9,-0.9 L2.15,-0.9'), pa('M3.1,-1.6 L2.6,-0.9 M2.6,-1.15 L2.6,-0.9 L2.85,-0.9')); }),
  flex: two('p1', 'p2', (g) => { g.append(s('rect', { x: 1, y: -0.4, width: 2, height: 0.8, fill: 'none', stroke: C.text, 'stroke-width': W }), pa('M1.2,0.9 L2.8,-0.9 L2.8,-0.6')); }),
  fsr: two('p1', 'p2', (g) => { g.append(s('rect', { x: 1, y: -0.4, width: 2, height: 0.8, fill: 'none', stroke: C.text, 'stroke-width': W }), pa('M2,-1.6 L2,-0.5 M1.8,-0.8 L2,-0.5 L2.2,-0.8'), tx(2, 1.2, 'F', 0.55)); }),
  tilt: two('p1', 'p2', (g) => { g.append(ln(1, 0, 1.5, 0), pa('M1.5,0 L2.7,-0.6'), ln(2.7, 0, 3, 0), s('circle', { cx: 1.5, cy: 0, r: 0.12, fill: C.text }), s('circle', { cx: 2.7, cy: 0, r: 0.12, fill: C.text })); }),
  bulb: two('p1', 'p2', (g) => { g.append(s('circle', { cx: 2, cy: 0, r: 0.8, fill: 'none', stroke: C.text, 'stroke-width': W }), pa('M1.45,-0.55 L2.55,0.55 M1.45,0.55 L2.55,-0.55')); }),
  vibration: two('pos', 'neg', (g) => { g.append(s('circle', { cx: 2, cy: 0, r: 0.8, fill: 'none', stroke: C.text, 'stroke-width': W }), tx(2, 0.22, 'M', 0.65), pa('M1.2,-1.2 q0.2,-0.2 0.4,0 t0.4,0 t0.4,0 t0.4,0')); }),
  gearmotor: two('p1', 'p2', (g) => { g.append(s('circle', { cx: 2, cy: 0, r: 0.8, fill: 'none', stroke: C.text, 'stroke-width': W }), tx(2, 0.22, 'M', 0.65), s('rect', { x: 1.6, y: -1.7, width: 0.8, height: 0.9, fill: 'none', stroke: C.text, 'stroke-width': W })); }),
  solar: two('pos', 'neg', (g) => { g.append(ln(1, 0, 1.8, 0), ln(2.2, 0, 3, 0), ln(1.8, -0.9, 1.8, 0.9), ln(2.2, -0.45, 2.2, 0.45, 0.18), tx(1.35, -0.6, '+', 0.6), pa('M2.6,-1.8 L2.1,-1.1 M2.1,-1.35 L2.1,-1.1 L2.35,-1.1'), pa('M3.2,-1.8 L2.7,-1.1 M2.7,-1.35 L2.7,-1.1 L2.95,-1.1')); }),
  fruit: two('pos', 'neg', (g, p) => { g.append(ln(1, 0, 1.8, 0), ln(2.2, 0, 3, 0), ln(1.8, -0.9, 1.8, 0.9), ln(2.2, -0.45, 2.2, 0.45, 0.18), tx(1.35, -0.6, '+', 0.6), tx(2, -1.2, `${Number(p.props.cells ?? 1)} ×`, 0.55)); }),
  psu: two('pos', 'neg', (g, p) => { g.append(s('circle', { cx: 2, cy: 0, r: 1, fill: 'none', stroke: C.text, 'stroke-width': W }), tx(1.55, 0.2, '+', 0.6), tx(2.45, 0.2, '−', 0.6), tx(2, -1.3, `${String(p.props.volts ?? 5).replace('.', getLang() === 'es' ? ',' : '.')} V`, 0.55)); }),
  button: { pins: { '1a': [0, 0], '2a': [4, 0] }, box: [1.1, -1.4, 2.9, 0.3], body: (g) => { g.append(ln(0, 0, 1.2, 0), ln(2.8, 0, 4, 0), ln(1.2, -0.6, 2.8, -0.6), ln(2, -0.6, 2, -1.2), ln(1.5, -1.2, 2.5, -1.2), s('circle', { cx: 1.2, cy: 0, r: 0.12, fill: C.text }), s('circle', { cx: 2.8, cy: 0, r: 0.12, fill: C.text })); } },
};

/** Transistors: base/gate on the left, collector/drain up, emitter/source down. */
function transistorSym(t: CPart['type']): Sym {
  const mos = t === 'nmos' || t === 'pmos';
  const [l, u, d] = mos ? ['g', 'd', 's'] : ['b', 'c', 'e'];
  return {
    pins: { [l]: [0, 0], [u]: [2.4, -2], [d]: [2.4, 2] },
    box: [0.7, -1.2, 3.1, 1.2],
    body: (g) => {
      g.append(s('circle', { cx: 1.9, cy: 0, r: 1.15, fill: 'none', stroke: C.text, 'stroke-width': W }));
      if (mos) {
        g.append(ln(0, 0, 1.2, 0), ln(1.2, -0.7, 1.2, 0.7), ln(1.5, -0.8, 1.5, -0.3), ln(1.5, -0.2, 1.5, 0.2), ln(1.5, 0.3, 1.5, 0.8));
        g.append(ln(1.5, -0.55, 2.4, -0.55), ln(2.4, -0.55, 2.4, -2), ln(1.5, 0.55, 2.4, 0.55), ln(2.4, 0.55, 2.4, 2), t === 'pmos' ? pa('M1.55,0 L2.4,0 L2.4,0.55 M2.3,0 L2.0,-0.15 L2.0,0.15 Z') : pa('M1.55,0 L2.4,0 L2.4,0.55 M1.55,0 L1.85,-0.15 L1.85,0.15 Z'));
      } else {
        g.append(ln(0, 0, 1.4, 0), ln(1.4, -0.7, 1.4, 0.7), ln(1.4, -0.35, 2.4, -1.1), ln(2.4, -1.1, 2.4, -2), ln(1.4, 0.35, 2.4, 1.1), ln(2.4, 1.1, 2.4, 2));
        g.append(t === 'npn' ? pa('M2.4,1.1 L2.0,1.05 L2.2,0.75 Z', C.text) : pa('M1.4,0.35 L1.8,0.4 L1.6,0.7 Z', C.text));
      }
    },
  };
}

/** Any other part: a box with its connected pins, names inside. */
function boxSym(p: CPart, connected: (pin: string) => boolean, place?: (pin: string) => { left: boolean; key: number }): Sym {
  const pins = pinsOf(p).filter((q) => connected(q.id));
  // A board's or module's pins go on the side of the parts they connect to, in top-to-bottom order; a chip keeps its pin order.
  const [left, right] = place
    ? [true, false].map((l) => pins.filter((q) => place(q.id).left === l).sort((a, b) => place(a.id).key - place(b.id).key))
    : [pins.slice(0, Math.ceil(pins.length / 2)), pins.slice(Math.ceil(pins.length / 2))];
  const rows = Math.max(left.length, right.length, 1), w = 6, h = rows + 1;
  const at: Record<string, Pt> = {};
  left.forEach((q, i) => { at[q.id] = [0, i + 1]; });
  right.forEach((q, i) => { at[q.id] = [w + 2, i + 1]; });
  return {
    pins: at,
    box: [1, -1, w + 1, h],
    body: (g) => {
      g.append(s('rect', { x: 1, y: 0, width: w, height: h, rx: 0.15, fill: C.surface, stroke: C.text, 'stroke-width': W }));
      left.forEach((q, i) => g.append(ln(0, i + 1, 1, i + 1), tx(1.2, i + 1.2, q.name, 0.45, 'start')));
      right.forEach((q, i) => g.append(ln(w + 1, i + 1, w + 2, i + 1), tx(w + 0.8, i + 1.2, q.name, 0.45, 'end')));
    },
  };
}

const rotate = ([x, y]: Pt, rot: number): Pt => (rot === 90 ? [-y, x] : rot === 180 ? [-x, -y] : rot === 270 ? [y, -x] : [x, y]);

/** Routing grid of the schematic; symbol origins snap to it. */
export const GRID = 0.5;
/** The way a pin leaves its symbol. */
export type Dir = 'l' | 'r' | 'u' | 'd';
const DV: Record<Dir, Pt> = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };

export interface SchSymbol { part: string; type: CPart['type']; ox: number; oy: number; rot: number; box: Box; sym: Sym }
export interface SchPin { part: string; pin: string; at: Pt; net: number; dir: Dir }
export interface SchSegment { net: number; a: Pt; b: Pt }
export interface SchGlyph { kind: 'gnd' | 'supply'; net: number; at: Pt; dir: Dir; label?: string; box: Box }
export interface SchLayout {
  symbols: SchSymbol[]; pins: SchPin[]; segments: SchSegment[]; dots: Pt[]; glyphs: SchGlyph[];
  /** Nets drawn (ground and supply nets count once). */
  nets: number;
  /** Connections the router could not lay without crossing a symbol or another net (drawn straight as a last resort). */
  unrouted: number;
  bounds: Box;
}
export interface Schematic { svg: SVGGElement; pins: SchPin[]; bounds: Box; nets: number; symbols: number; layout: SchLayout }

const isTransistor = (t: CPart['type']) => t === 'npn' || t === 'pnp' || t === 'nmos' || t === 'pmos';
const snap = (v: number) => Math.round(v / GRID) * GRID;
const rotBox = (b: Box, rot: number): Box => {
  const p = rotate([b[0], b[1]], rot), q = rotate([b[2], b[3]], rot);
  return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
};
/** The side of the body box a pin lies beyond (the largest outward distance). */
function sideOf([x, y]: Pt, b: Box): Dir {
  const out: Record<Dir, number> = { l: b[0] - x, r: x - b[2], u: b[1] - y, d: y - b[3] };
  let best: Dir = 'l';
  for (const k of ['r', 'u', 'd'] as Dir[]) if (out[k] > out[best]) best = k;
  return best;
}
/** A point `u` along `d` and `v` across it (to the left of travel for right/down… any consistent perpendicular). */
const along = (at: Pt, d: Dir, u: number, v: number): Pt => { const [dx, dy] = DV[d]; return [at[0] + dx * u - dy * v, at[1] + dy * u + dx * v]; };
const boxOf = (pts: Pt[]): Box => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];

/** Min-heap of [priority, value] for the router. */
class Heap {
  private k: number[] = []; private v: number[] = [];
  get size() { return this.k.length; }
  push(k: number, v: number) {
    const a = this.k, b = this.v; let i = a.length; a.push(k); b.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (a[p] <= a[i]) break; [a[p], a[i]] = [a[i], a[p]]; [b[p], b[i]] = [b[i], b[p]]; i = p; }
  }
  pop(): number {
    const a = this.k, b = this.v, top = b[0], lk = a.pop()!, lv = b.pop()!;
    if (a.length) {
      a[0] = lk; b[0] = lv; let i = 0;
      for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l] < a[m]) m = l; if (r < a.length && a[r] < a[m]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; [b[m], b[i]] = [b[i], b[m]]; i = m; }
    }
    return top;
  }
}

const FREE = -1, HARD = -2;
/** Node kinds: a straight horizontal or vertical run of one net can be crossed at right angles; anything else cannot. */
const K_NONE = 0, K_H = 1, K_V = 2, K_FIXED = 3;
const BEND = 2, CROSS = 3;

/**
 * Geometry of the schematic without the DOM (unit-tested): symbols at their breadboard position × SPREAD on a 0.5 grid,
 * pins with the side they leave from, ground and supply glyphs pointing away from their pin, and every other net
 * routed on the grid with A* (bend and crossing penalties) as a tree that never enters a symbol body, never touches a
 * pin, glyph or wire end of another net and only crosses other nets at right angles.
 */
export function layoutSchematic(doc: CircuitDoc): SchLayout {
  const net = buildNetlist(doc);
  const parts = doc.parts.filter((p) => p.type !== 'breadboard_full' && p.type !== 'breadboard_half');
  // Where the other parts on each net sit (breadboard units), to show only the board pins another part uses and to
  // put each of them on the side that faces its partners.
  const onNet = new Map<number, { part: string; x: number; y: number }[]>();
  for (const p of parts) for (const q of pinsOf(p)) { const n = net.pinNet(p.id, q.id); if (n >= 0) onNet.set(n, [...(onNet.get(n) ?? []), { part: p.id, x: p.x, y: p.y }]); }
  const partners = (p: CPart, pin: string) => { const n = net.pinNet(p.id, pin); return n < 0 ? [] : (onNet.get(n) ?? []).filter((o) => o.part !== p.id); };
  const used = (p: CPart, pin: string) => partners(p, pin).length > 0;
  const boardPlace = (p: CPart) => (pin: string) => {
    const o = partners(p, pin);
    if (!o.length) return { left: false, key: Infinity };
    const cx = o.reduce((a, b) => a + b.x, 0) / o.length, cy = o.reduce((a, b) => a + b.y, 0) / o.length;
    const left = cx < p.x + 4 / SPREAD;
    // Top to bottom; at the same height the farthest partner gets the outer (upper) pin so the wires do not cross.
    return { left, key: Math.round(cy * 10) * 1e4 + (left ? cx : -cx) };
  };
  // Place symbols near their breadboard position; a symbol whose body or pins would land on another one moves to
  // the nearest free spot (parts in one breadboard column, such as an LED and its resistor, overlap otherwise).
  const placed: { p: CPart; sym: Sym; rot: number; lb: Box; foot: Box; ox: number; oy: number }[] = parts.map((p) => {
    const sym = SYMBOLS[p.type] ?? (isTransistor(p.type) ? transistorSym(p.type) : boxSym(p, (pin) => used(p, pin) || p.type !== 'ev1', p.type === 'ev1' || !IC_REF[p.type] ? boardPlace(p) : undefined));
    const rot = SYMBOLS[p.type] && Object.keys(sym.pins).length === 2 ? p.rot : 0;
    const lb = rotBox(sym.box, rot), foot = boxOf([[lb[0], lb[1]], [lb[2], lb[3]], ...Object.values(sym.pins).map((q) => rotate(q, rot))]);
    return { p, sym, rot, lb, foot, ox: snap(p.x * SPREAD), oy: snap(p.y * SPREAD) };
  });
  const taken: Box[] = [];
  const area = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);
  const PAD = 1, offsets: Pt[] = [];
  for (let dx = -30; dx <= 30; dx++) for (let dy = -30; dy <= 30; dy++) offsets.push([dx, dy]);
  offsets.sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]) || Math.abs(a[1]) - Math.abs(b[1]));
  for (const pl of [...placed].sort((a, b) => area(b.foot) - area(a.foot))) {
    const at = (o: Pt): Box => [pl.foot[0] + pl.ox + o[0] - PAD, pl.foot[1] + pl.oy + o[1] - PAD, pl.foot[2] + pl.ox + o[0] + PAD, pl.foot[3] + pl.oy + o[1] + PAD];
    const free = (b: Box) => taken.every((t) => b[0] >= t[2] || b[2] <= t[0] || b[1] >= t[3] || b[3] <= t[1]);
    const o = offsets.find((q) => free(at(q))) ?? [0, 0];
    pl.ox += o[0]; pl.oy += o[1];
    taken.push(at([0, 0]));
  }
  const symbols: SchSymbol[] = [], pins: SchPin[] = [];
  for (const { p, sym, rot, lb, ox, oy } of placed) {
    const box: Box = [lb[0] + ox, lb[1] + oy, lb[2] + ox, lb[3] + oy];
    symbols.push({ part: p.id, type: p.type, ox, oy, rot, box, sym });
    for (const [pin, local] of Object.entries(sym.pins)) {
      const r = rotate(local, rot), at: Pt = [ox + r[0], oy + r[1]];
      pins.push({ part: p.id, pin, at, net: net.pinNet(p.id, pin), dir: sideOf(at, box) });
    }
  }
  // Ground nets (board GND, battery −) and named supplies.
  const gnd = new Set<number>(), supply = new Map<number, string>();
  for (const p of parts) {
    const nn = (pin: string) => net.pinNet(p.id, pin);
    if (p.type === 'ev1') { for (const q of CATALOG.ev1.pins) if (q.name === 'GND') gnd.add(nn(q.id)); supply.set(nn('5V'), '+5V'); supply.set(nn('3V3'), '+3V3'); supply.set(nn('VIN'), 'VIN'); }
    if (p.type === 'battery9v' || p.type === 'battery_aa' || p.type === 'coin3v') { gnd.add(nn('neg')); if (!supply.has(nn('pos'))) supply.set(nn('pos'), `+${p.type === 'battery9v' ? 9 : p.type === 'coin3v' ? 3 : 1.5 * Number(p.props.count ?? 1)}V`.replace('.', getLang() === 'es' ? ',' : '.')); }
  }
  const byNet = new Map<number, SchPin[]>();
  for (const q of pins) if (q.net >= 0) byNet.set(q.net, [...(byNet.get(q.net) ?? []), q]);

  // Glyphs first: a ground or supply mark leaves its pin outwards, so it never covers the neighbouring pins.
  const glyphs: SchGlyph[] = [];
  let nets = 0;
  const signal: [number, SchPin[]][] = [];
  for (const [n, list] of byNet) {
    if (gnd.has(n)) {
      nets++;
      for (const q of list) glyphs.push({ kind: 'gnd', net: n, at: q.at, dir: q.dir, box: boxOf([along(q.at, q.dir, 0, -0.6), along(q.at, q.dir, 1.3, 0.6)]) });
    } else if (supply.has(n) && list.length > 1) {
      nets++;
      const label = supply.get(n)!, w = 0.3 * label.length;
      for (const q of list) {
        const far = q.dir === 'u' || q.dir === 'd' ? [along(q.at, q.dir, 1.6, -w / 2), along(q.at, q.dir, 1.6, w / 2)] : [along(q.at, q.dir, 1.0 + w, -0.4), along(q.at, q.dir, 1.0 + w, 0.4)];
        glyphs.push({ kind: 'supply', net: n, at: q.at, dir: q.dir, label, box: boxOf([along(q.at, q.dir, 0, -0.4), along(q.at, q.dir, 0, 0.4), ...far]) });
      }
    } else if (list.length >= 2) { nets++; signal.push([n, list]); }
  }

  // Grid over everything with a margin for detours.
  const ext = boxOf([...symbols.flatMap((s) => [[s.box[0], s.box[1]], [s.box[2], s.box[3]]] as Pt[]), ...pins.map((q) => q.at), ...glyphs.flatMap((g) => [[g.box[0], g.box[1]], [g.box[2], g.box[3]]] as Pt[])].concat(pins.length ? [] : [[0, 0]]));
  const M = 8, X0 = Math.floor((ext[0] - M) / GRID) * GRID, Y0 = Math.floor((ext[1] - M) / GRID) * GRID;
  const nx = Math.ceil((ext[2] + M - X0) / GRID) + 1, ny = Math.ceil((ext[3] + M - Y0) / GRID) + 1, N = nx * ny;
  const owner = new Int32Array(N).fill(FREE), kind = new Uint8Array(N);
  const ix = (x: number) => Math.round((x - X0) / GRID), iy = (y: number) => Math.round((y - Y0) / GRID);
  const id = (x: number, y: number) => iy(y) * nx + ix(x);
  const xy = (i: number): Pt => [X0 + (i % nx) * GRID, Y0 + Math.floor(i / nx) * GRID];
  const fill = (b: Box, pad: number, who: number) => {
    for (let j = Math.ceil((b[1] - pad - Y0) / GRID - 1e-9); j <= Math.floor((b[3] + pad - Y0) / GRID + 1e-9); j++)
      for (let i = Math.ceil((b[0] - pad - X0) / GRID - 1e-9); i <= Math.floor((b[2] + pad - X0) / GRID + 1e-9); i++) { owner[j * nx + i] = who; kind[j * nx + i] = K_FIXED; }
  };
  for (const s of symbols) fill(s.box, 0.25, HARD);
  for (const g of glyphs) fill(g.box, 0.1, HARD);
  /** Grid nodes closer than 0.3 to a point. */
  const near = (p: Pt) => { const out: number[] = []; for (const x of [Math.floor((p[0] - X0) / GRID), Math.ceil((p[0] - X0) / GRID)]) for (const y of [Math.floor((p[1] - Y0) / GRID), Math.ceil((p[1] - Y0) / GRID)]) { const [gx, gy] = [X0 + x * GRID, Y0 + y * GRID]; if (Math.hypot(gx - p[0], gy - p[1]) < 0.3) out.push(y * nx + x); } return [...new Set(out)]; };
  // A pin and its lead belong to its net (or to nobody, for an unconnected pin).
  for (const q of pins) {
    const own = q.net >= 0 && (byNet.get(q.net)?.length ?? 0) >= 2 && !gnd.has(q.net) && !(supply.has(q.net)) ? q.net : HARD;
    for (const i of near(q.at)) if (owner[i] !== HARD || own === HARD) { owner[i] = own; kind[i] = K_FIXED; }
    const [dx, dy] = DV[q.dir];
    for (let t = GRID; t <= 1.5; t += GRID) for (const i of near([q.at[0] - dx * t, q.at[1] - dy * t])) { owner[i] = HARD; kind[i] = K_FIXED; }
  }

  // Escape of every signal pin: straight out of the pin to the first free grid node at least half a step away.
  const segments: SchSegment[] = [];
  const esc = new Map<SchPin, number>();
  for (const [n, list] of signal) for (const q of list) {
    const [dx, dy] = DV[q.dir];
    for (let k = 1; k <= 8; k++) {
      const e: Pt = dx ? [dx > 0 ? Math.ceil((q.at[0] + GRID * k - X0) / GRID - 1e-9) * GRID + X0 : Math.floor((q.at[0] - GRID * k - X0) / GRID + 1e-9) * GRID + X0, snap(q.at[1] - Y0) + Y0]
        : [snap(q.at[0] - X0) + X0, dy > 0 ? Math.ceil((q.at[1] + GRID * k - Y0) / GRID - 1e-9) * GRID + Y0 : Math.floor((q.at[1] - GRID * k - Y0) / GRID + 1e-9) * GRID + Y0];
      const mid: Pt = dx ? [e[0], q.at[1]] : [q.at[0], e[1]];
      const lane: number[] = [];
      const len = Math.abs(dx ? mid[0] - q.at[0] : mid[1] - q.at[1]);
      for (let t = GRID; t < len + 1e-9; t += GRID) lane.push(...near([q.at[0] + dx * t, q.at[1] + dy * t]));
      lane.push(id(e[0], e[1]));
      if (!lane.every((i) => owner[i] === FREE || owner[i] === n)) continue;
      for (const i of lane) { owner[i] = n; kind[i] = K_FIXED; }
      esc.set(q, id(e[0], e[1]));
      if (mid[0] !== q.at[0] || mid[1] !== q.at[1]) segments.push({ net: n, a: q.at, b: mid });
      if (mid[0] !== e[0] || mid[1] !== e[1]) segments.push({ net: n, a: mid, b: e });
      break;
    }
  }

  // A* over (node, heading) from a pin's escape to any node of the net's tree.
  const gScore = new Float64Array(N * 4), stamp = new Int32Array(N * 4), prev = new Int32Array(N * 4);
  let gen = 0;
  const STEP = [-1, 1, -nx, nx]; // l r u d
  const route = (start: number, tree: Set<number>, hint: Pt, n: number): number[] | null => {
    gen++;
    const heap = new Heap(), hx = ix(hint[0]), hy = iy(hint[1]);
    const h = (i: number) => Math.abs((i % nx) - hx) + Math.abs(Math.floor(i / nx) - hy);
    for (let d = 0; d < 4; d++) { const s = start * 4 + d; stamp[s] = gen; gScore[s] = 0; prev[s] = -1; heap.push(h(start), s); }
    let budget = N * 8;
    while (heap.size && budget-- > 0) {
      const s = heap.pop(), u = s >> 2, d = s & 3, gu = gScore[s];
      if (u !== start && tree.has(u)) { const path: number[] = []; for (let t = s; t >= 0; t = prev[t]) path.push(t >> 2); return path.reverse(); }
      const crossing = owner[u] !== FREE && owner[u] !== n;
      for (let nd = 0; nd < 4; nd++) {
        if (crossing && nd !== d) continue;
        if ((nd ^ 1) === d && u !== start) continue;
        const x = u % nx;
        if ((nd === 0 && x === 0) || (nd === 1 && x === nx - 1)) continue;
        const v = u + STEP[nd];
        if (v < 0 || v >= N) continue;
        let cost = 1 + (nd !== d && u !== start ? BEND : 0);
        if (!tree.has(v) && owner[v] !== FREE) {
          if (owner[v] < 0 || owner[v] === n) continue;
          const vert = nd >= 2;
          if (!((kind[v] === K_H && vert) || (kind[v] === K_V && !vert))) continue;
          cost += CROSS;
        }
        const t = v * 4 + nd, gv = gu + cost;
        if (stamp[t] === gen && gScore[t] <= gv) continue;
        stamp[t] = gen; gScore[t] = gv; prev[t] = s;
        heap.push(gv + h(v), t);
      }
    }
    return null;
  };

  const dots: Pt[] = [];
  let unrouted = 0;
  signal.sort((a, b) => { const span = (l: SchPin[]) => { const bb = boxOf(l.map((q) => q.at)); return bb[2] - bb[0] + bb[3] - bb[1]; }; return span(a[1]) - span(b[1]); });
  for (const [n, list] of signal) {
    const deg = new Map<number, number>();
    const bump = (i: number) => deg.set(i, (deg.get(i) ?? 0) + 1);
    const ready = list.filter((q) => esc.has(q));
    for (const q of list) if (!esc.has(q)) unrouted++;
    if (!ready.length) continue;
    const tree = new Set<number>([esc.get(ready[0])!]);
    bump(esc.get(ready[0])!);
    const rest = ready.slice(1);
    for (const q of rest) bump(esc.get(q)!);
    while (rest.length) {
      // Prim: the pin closest to the tree goes next.
      let bi = 0, bt = -1, bd = Infinity;
      rest.forEach((q, i) => { const [qx, qy] = xy(esc.get(q)!); for (const t of tree) { const [tx_, ty_] = xy(t); const dd = Math.abs(qx - tx_) + Math.abs(qy - ty_); if (dd < bd) { bd = dd; bi = i; bt = t; } } });
      const q = rest.splice(bi, 1)[0], start = esc.get(q)!;
      const path = route(start, tree, xy(bt), n);
      if (!path) {
        unrouted++;
        const [a, b] = [xy(start), xy(bt)];
        segments.push({ net: n, a, b: [b[0], a[1]] }, { net: n, a: [b[0], a[1]], b });
        tree.add(start);
        continue;
      }
      for (let i = 0; i < path.length; i++) {
        const v = path[i];
        if (i > 0) { bump(path[i - 1]); bump(v); }
        if (owner[v] !== FREE && owner[v] !== n) continue; // a right-angle crossing stays the other net's
        const a = path[i - 1], b = path[i + 1];
        const straightH = a !== undefined && b !== undefined && Math.abs(a - v) === 1 && Math.abs(b - v) === 1;
        const straightV = a !== undefined && b !== undefined && Math.abs(a - v) === nx && Math.abs(b - v) === nx;
        const k = straightH ? K_H : straightV ? K_V : K_FIXED;
        kind[v] = owner[v] === n && kind[v] !== K_NONE && kind[v] !== k ? K_FIXED : k;
        owner[v] = n;
        tree.add(v);
      }
      // Straight runs become one segment each.
      let from = path[0];
      for (let i = 1; i < path.length; i++) {
        const last = i === path.length - 1;
        if (last || path[i + 1] - path[i] !== path[i] - path[i - 1]) { segments.push({ net: n, a: xy(from), b: xy(path[i]) }); from = path[i]; }
      }
    }
    for (const [i, c] of deg) if (c >= 3) dots.push(xy(i));
  }

  const all: Pt[] = [...symbols.flatMap((s) => [[s.box[0], s.box[1]], [s.box[2], s.box[3]]] as Pt[]), ...glyphs.flatMap((g) => [[g.box[0], g.box[1]], [g.box[2], g.box[3]]] as Pt[]), ...segments.flatMap((s) => [s.a, s.b]), ...pins.map((q) => q.at)];
  const bb = all.length ? boxOf(all) : [0, 0, 10, 10];
  return { symbols, pins, segments, dots, glyphs, nets, unrouted, bounds: [bb[0] - 2, bb[1] - 2, bb[2] + 2, bb[3] + 2] };
}

export function buildSchematic(doc: CircuitDoc, partName: (t: CPart['type']) => string): Schematic {
  const L = layoutSchematic(doc);
  const root = s('g', { class: 'cx-sch' }) as SVGGElement;
  const byId = new Map(doc.parts.map((p) => [p.id, p]));
  for (const sy of L.symbols) {
    const p = byId.get(sy.part)!;
    const g = s('g', { class: 'cx-sym', 'data-part': p.id, 'data-type': p.type, transform: `translate(${sy.ox},${sy.oy}) rotate(${sy.rot})` }) as SVGGElement;
    sy.sym.body(g, p);
    const isBox = !SYMBOLS[p.type] && !isTransistor(p.type);
    const title = p.type === 'ev1' ? 'EV-1' : p.type === 'subckt' ? String(p.props.name ?? 'SUB') : isBox ? IC_REF[p.type] ?? partName(p.type) : p.type === 'opamp' ? IC_REF.opamp ?? '' : '';
    g.append(tx(isBox ? 4 : 2, isBox ? -0.4 : p.type === 'opamp' ? -2.9 : 1.4, title, 0.55, 'middle', C.textMuted));
    root.append(g);
  }
  const wires = s('g', { class: 'cx-sch-nets' });
  const seg = (a: Pt, b: Pt, net: number | string) => { const e = ln(a[0], a[1], b[0], b[1]); e.setAttribute('data-net', String(net)); return e; };
  for (const g of L.glyphs) {
    const P = (u: number, v: number) => along(g.at, g.dir, u, v);
    if (g.kind === 'gnd') {
      wires.append(seg(P(0, 0), P(0.8, 0), 'gnd'), seg(P(0.8, -0.6), P(0.8, 0.6), 'gnd'), seg(P(1.05, -0.38), P(1.05, 0.38), 'gnd'), seg(P(1.3, -0.16), P(1.3, 0.16), 'gnd'));
    } else {
      wires.append(seg(P(0, 0), P(0.8, 0), g.net), seg(P(0.8, -0.4), P(0.8, 0.4), g.net));
      const [x, y] = g.at;
      const t = g.dir === 'u' ? tx(x, y - 1.05, g.label!, 0.5) : g.dir === 'd' ? tx(x, y + 1.45, g.label!, 0.5) : g.dir === 'l' ? tx(x - 1.0, y + 0.18, g.label!, 0.5, 'end') : tx(x + 1.0, y + 0.18, g.label!, 0.5, 'start');
      wires.append(t);
    }
  }
  for (const sg of L.segments) wires.append(seg(sg.a, sg.b, sg.net));
  for (const [x, y] of L.dots) wires.append(s('circle', { cx: x, cy: y, r: 0.16, fill: C.text }));
  root.prepend(wires);
  return { svg: root, pins: L.pins, bounds: L.bounds, nets: L.nets, symbols: L.symbols.length, layout: L };
}
