/**
 * Schematic view generated from the netlist (F2-US-20.3). Read-only; editing stays in the 2D breadboard view.
 * Layout: every part except breadboards becomes a symbol of our own design, placed at its breadboard position
 * multiplied by SPREAD so symbols do not overlap. Ground nets get a ground symbol at each pin and supply nets a
 * named arrow; the other nets join their pins with orthogonal lines along a minimum spanning tree.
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

export interface SchPin { part: string; pin: string; at: Pt; net: number }
export interface Schematic { svg: SVGGElement; pins: SchPin[]; bounds: [number, number, number, number]; nets: number; symbols: number }

const ln = (x1: number, y1: number, x2: number, y2: number, w = W) => s('line', { x1, y1, x2, y2, stroke: C.text, 'stroke-width': w, 'stroke-linecap': 'round' });
const pa = (d: string, fill = 'none', w = W) => s('path', { d, fill, stroke: C.text, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
const tx = (x: number, y: number, t: string, size = 0.6, anchor = 'middle', fill: string = C.text) => s('text', { x, y, 'font-size': size, fill, 'text-anchor': anchor, 'font-family': 'Inter, system-ui, sans-serif' }, t);

type Body = (g: SVGGElement, p: CPart) => void;
interface Sym { pins: Record<string, Pt>; body: Body }

/** Two-terminal symbol: pin a at (0,0), pin b at (4,0); body between x = 1 and 3. */
const two = (a: string, b: string, body: Body): Sym => ({ pins: { [a]: [0, 0], [b]: [4, 0] }, body: (g, p) => { g.append(ln(0, 0, 1, 0), ln(3, 0, 4, 0)); body(g, p); } });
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
  pot: { pins: { l: [0, 0], r: [4, 0], w: [2, -1.6] }, body: (g, p) => { g.append(ln(0, 0, 1, 0), ln(3, 0, 4, 0), pa('M1,0 L1.25,-0.5 L1.58,0.5 L1.92,-0.5 L2.25,0.5 L2.58,-0.5 L2.85,0.3 L3,0'), pa('M2,-1.6 L2,-0.55 M1.8,-0.85 L2,-0.55 L2.2,-0.85'), tx(2, 1.2, value(p))); } },
  switch_slide: { pins: { c: [0, 0], l: [4, -1], r: [4, 1] }, body: (g) => { g.append(ln(0, 0, 1.5, 0), pa('M1.5,0 L3.2,-0.9'), ln(3.3, -1, 4, -1), ln(3.3, 1, 4, 1), s('circle', { cx: 1.5, cy: 0, r: 0.12, fill: C.text })); } },
  funcgen: two('pos', 'neg', (g) => { g.append(s('circle', { cx: 2, cy: 0, r: 1, fill: 'none', stroke: C.text, 'stroke-width': W }), pa('M1.4,0 C1.6,-0.6 1.8,-0.6 2,0 S2.4,0.6 2.6,0'), tx(1.2, -0.9, '+', 0.6)); }),
  opamp: {
    pins: { inn: [0, -1], inp: [0, 1], out: [5, 0], vpos: [2, -2.4], vneg: [2, 2.4] },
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
  button: { pins: { '1a': [0, 0], '2a': [4, 0] }, body: (g) => { g.append(ln(0, 0, 1.2, 0), ln(2.8, 0, 4, 0), ln(1.2, -0.6, 2.8, -0.6), ln(2, -0.6, 2, -1.2), ln(1.5, -1.2, 2.5, -1.2), s('circle', { cx: 1.2, cy: 0, r: 0.12, fill: C.text }), s('circle', { cx: 2.8, cy: 0, r: 0.12, fill: C.text })); } },
};

/** Transistors: base/gate on the left, collector/drain up, emitter/source down. */
function transistorSym(t: CPart['type']): Sym {
  const mos = t === 'nmos' || t === 'pmos';
  const [l, u, d] = mos ? ['g', 'd', 's'] : ['b', 'c', 'e'];
  return {
    pins: { [l]: [0, 0], [u]: [2.4, -2], [d]: [2.4, 2] },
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
function boxSym(p: CPart, connected: (pin: string) => boolean): Sym {
  const pins = pinsOf(p).filter((q) => connected(q.id));
  const left = pins.slice(0, Math.ceil(pins.length / 2)), right = pins.slice(Math.ceil(pins.length / 2));
  const rows = Math.max(left.length, right.length, 1), w = 6, h = rows + 1;
  const at: Record<string, Pt> = {};
  left.forEach((q, i) => { at[q.id] = [0, i + 1]; });
  right.forEach((q, i) => { at[q.id] = [w + 2, i + 1]; });
  return {
    pins: at,
    body: (g) => {
      g.append(s('rect', { x: 1, y: 0, width: w, height: h, rx: 0.15, fill: C.surface, stroke: C.text, 'stroke-width': W }));
      left.forEach((q, i) => g.append(ln(0, i + 1, 1, i + 1), tx(1.2, i + 1.2, q.name, 0.45, 'start')));
      right.forEach((q, i) => g.append(ln(w + 1, i + 1, w + 2, i + 1), tx(w + 0.8, i + 1.2, q.name, 0.45, 'end')));
    },
  };
}

const rotate = ([x, y]: Pt, rot: number): Pt => (rot === 90 ? [-y, x] : rot === 180 ? [-x, -y] : rot === 270 ? [y, -x] : [x, y]);

export function buildSchematic(doc: CircuitDoc, partName: (t: CPart['type']) => string): Schematic {
  const net = buildNetlist(doc);
  const root = s('g', { class: 'cx-sch' }) as SVGGElement;
  const pins: SchPin[] = [];
  const parts = doc.parts.filter((p) => p.type !== 'breadboard_full' && p.type !== 'breadboard_half');
  const used = (p: CPart, pin: string) => { const n = net.pinNet(p.id, pin); return n >= 0 && net.componentPins[n] >= 2; };
  for (const p of parts) {
    const sym = SYMBOLS[p.type] ?? (p.type === 'npn' || p.type === 'pnp' || p.type === 'nmos' || p.type === 'pmos' ? transistorSym(p.type) : boxSym(p, (pin) => used(p, pin) || p.type !== 'ev1'));
    const rot = SYMBOLS[p.type] && Object.keys(sym.pins).length === 2 ? p.rot : 0;
    const ox = p.x * SPREAD, oy = p.y * SPREAD;
    const g = s('g', { class: 'cx-sym', 'data-part': p.id, 'data-type': p.type, transform: `translate(${ox},${oy}) rotate(${rot})` }) as SVGGElement;
    sym.body(g, p);
    const isBox = !SYMBOLS[p.type] && !(p.type === 'npn' || p.type === 'pnp' || p.type === 'nmos');
    const title = p.type === 'ev1' ? 'EV-1' : p.type === 'subckt' ? String(p.props.name ?? 'SUB') : isBox ? IC_REF[p.type] ?? partName(p.type) : p.type === 'opamp' ? IC_REF.opamp ?? '' : '';
    g.append(tx(isBox ? 4 : 2, isBox ? -0.4 : p.type === 'opamp' ? -2.9 : 1.4, title, 0.55, 'middle', C.textMuted));
    root.append(g);
    for (const [pin, local] of Object.entries(sym.pins)) {
      const r = rotate(local, rot);
      pins.push({ part: p.id, pin, at: [ox + r[0], oy + r[1]], net: net.pinNet(p.id, pin) });
    }
  }
  // Classify nets: ground (board GND, battery −, generator COM, scope GND) and named supplies.
  const gnd = new Set<number>(), supply = new Map<number, string>();
  for (const p of parts) {
    const nn = (pin: string) => net.pinNet(p.id, pin);
    if (p.type === 'ev1') { for (const q of CATALOG.ev1.pins) if (q.name === 'GND') gnd.add(nn(q.id)); supply.set(nn('5V'), '+5V'); supply.set(nn('3V3'), '+3V3'); supply.set(nn('VIN'), 'VIN'); }
    if (p.type === 'battery9v' || p.type === 'battery_aa' || p.type === 'coin3v') { gnd.add(nn('neg')); if (!supply.has(nn('pos'))) supply.set(nn('pos'), `+${p.type === 'battery9v' ? 9 : p.type === 'coin3v' ? 3 : 1.5 * Number(p.props.count ?? 1)}V`.replace('.', getLang() === 'es' ? ',' : '.')); }
  }
  const wires = s('g', { class: 'cx-sch-nets' });
  const byNet = new Map<number, SchPin[]>();
  for (const q of pins) if (q.net >= 0) byNet.set(q.net, [...(byNet.get(q.net) ?? []), q]);
  let nets = 0;
  for (const [n, list] of byNet) {
    if (gnd.has(n)) {
      nets++;
      for (const q of list) {
        const [x, y] = q.at;
        wires.append(ln(x, y, x, y + 0.8), ln(x - 0.6, y + 0.8, x + 0.6, y + 0.8), ln(x - 0.38, y + 1.05, x + 0.38, y + 1.05), ln(x - 0.16, y + 1.3, x + 0.16, y + 1.3));
      }
      wires.lastElementChild?.setAttribute('data-net', 'gnd');
      continue;
    }
    if (supply.has(n) && list.length > 1) {
      nets++;
      for (const q of list) { const [x, y] = q.at; wires.append(ln(x, y, x, y - 0.8), pa(`M${x - 0.4},${y - 0.8} L${x + 0.4},${y - 0.8}`), tx(x, y - 1.05, supply.get(n)!, 0.5)); }
      continue;
    }
    if (list.length < 2) continue;
    nets++;
    // Prim's minimum spanning tree with Manhattan distance; each edge drawn as an L (horizontal, then vertical).
    const inTree = [list[0]], rest = list.slice(1);
    const deg = new Map<SchPin, number>();
    while (rest.length) {
      let best = 0, from = inTree[0], dmin = Infinity;
      rest.forEach((q, i) => { for (const t of inTree) { const d = Math.abs(q.at[0] - t.at[0]) + Math.abs(q.at[1] - t.at[1]); if (d < dmin) { dmin = d; best = i; from = t; } } });
      const to = rest.splice(best, 1)[0];
      inTree.push(to);
      deg.set(from, (deg.get(from) ?? 0) + 1); deg.set(to, (deg.get(to) ?? 0) + 1);
      const [x1, y1] = from.at, [x2, y2] = to.at;
      wires.append(pa(`M${x1},${y1} L${x2},${y1} L${x2},${y2}`));
    }
    for (const [q, d] of deg) if (d > 1) wires.append(s('circle', { cx: q.at[0], cy: q.at[1], r: 0.16, fill: C.text }));
  }
  root.prepend(wires);
  const xs = pins.map((q) => q.at[0]), ys = pins.map((q) => q.at[1]);
  const bounds: [number, number, number, number] = xs.length ? [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 10, Math.max(...ys) + 4] : [0, 0, 10, 10];
  return { svg: root, pins, bounds, nets, symbols: parts.length };
}
