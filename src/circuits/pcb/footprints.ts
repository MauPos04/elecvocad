/**
 * Footprints: through-hole (1.5.0, ADR 0015) and, since 1.10.0 (ADR 0020), surface-mount chips (0805, 1206), SOD-123,
 * SOT-23, SOIC and the TO-126 and wide DIP (600 mil) packages. Own, generic geometry in millimetres: pad positions come from the part's
 * pin grid (0.1 in = 2.54 mm) and its variants, with overrides where the breadboard drawing is not the real package
 * (DIP rows 7.62 mm apart, 6 × 6 mm push button, seven-segment rows, relay). Pin 1 gets a square pad.
 * Not taken from any footprint library; real parts may differ, so check the part's own data before ordering a board.
 */
import { bodyOf, pinsOf } from '../catalog';
import type { CPart, PartType } from '../model';
import { capCan, capVolts, ledSize, mountOf, pkgOf } from '../variants';

export const MIL = 2.54;
export type PadShape = 'circle' | 'rect' | 'oval';
/** A pad; `smd` pads have no hole (drill 0) and sit on the copper of the part's side only. */
export interface FpPad { pin: string; name: string; num: number; x: number; y: number; shape: PadShape; w: number; h: number; drill: number; smd?: boolean }
/** Silkscreen: line segments [x1, y1, x2, y2] and circles [cx, cy, r]. */
export interface Footprint { name: string; prefix: string; pads: FpPad[]; lines: [number, number, number, number][]; circles: [number, number, number][]; box: [number, number, number, number]; smd?: boolean; body?: Body3d }
/** Generic body for the 3D board view (1.10.0): a box or a cylinder over the footprint, in local footprint coordinates (mm). */
export interface Body3d { kind: 'box' | 'cyl' | 'axial' | 'dome'; x: number; y: number; w: number; d: number; h: number; z?: number; color: 'black' | 'beige' | 'blue' | 'green' | 'grey' | 'red' | 'clear' | 'white' | 'metal' }

/** Parts that never go on the board: breadboards only connect, instruments and the bench supply stay on the bench, the EV-1 is reached through a header. */
export const OFF_BOARD: ReadonlySet<PartType> = new Set<PartType>(['breadboard_full', 'breadboard_half', 'multimeter', 'funcgen', 'scope', 'ev1', 'psu',
  'logic_analyzer', 'pattern_gen', 'freq_counter', 'i2c_analyzer', 'spi_analyzer', 'voltmeter', 'ammeter', 'port', 'subckt']);

const PREFIX: Partial<Record<PartType, string>> = {
  resistor: 'R', ldr: 'R', pot: 'RV', capacitor: 'C', inductor: 'L', diode: 'D', led: 'D', led_rgb: 'D', npn: 'Q', pnp: 'Q', nmos: 'Q',
  button: 'SW', switch_slide: 'SW', battery9v: 'BT', battery_aa: 'BT', coin3v: 'BT', motor: 'M', piezo: 'LS', servo: 'J', ultrasonic: 'J',
  seg7: 'DS', lcd: 'DS', relay: 'K', tmp36: 'U', gate_and: 'U', gate_or: 'U', gate_nand: 'U', gate_nor: 'U', gate_xor: 'U', gate_not: 'U',
  timer555: 'U', opamp: 'U', shift595: 'U',
  // 1.6.0
  photodiode: 'D', zener: 'D', flex: 'R', fsr: 'R', tilt: 'SW', dip_switch: 'SW', keypad: 'J', header: 'J', light_sensor: 'J', pir: 'J', soil: 'J', gas: 'J',
  ir_receiver: 'U', pmos: 'Q', darlington: 'Q', regulator: 'U', relay_dpdt: 'K', ledstrip: 'J', bulb: 'DS', vibration: 'M', gearmotor: 'M', seg7x4: 'DS',
  solar: 'J', fruit: 'J',
  // 1.7.0
  i2c_expander: 'U', lcd_i2c: 'DS', motor_encoder: 'M',
};
const DIP: ReadonlySet<PartType> = new Set<PartType>([
  'gate_and', 'gate_or', 'gate_nand', 'gate_nor', 'gate_xor', 'gate_not', 'timer555', 'opamp', 'shift595',
  'comparator', 'optocoupler', 'hbridge', 'timer556', 'schmitt', 'dff', 'jkff', 'latch573', 'counter393', 'johnson4017', 'adder283', 'bcd7seg', 'dip_switch', 'relay_dpdt',
]);
/** Two-wire parts brought to the board through a 2-way terminal block. */
const TERMINAL: ReadonlySet<PartType> = new Set<PartType>(['battery9v', 'battery_aa', 'coin3v', 'motor', 'bulb', 'vibration', 'gearmotor', 'solar', 'fruit']);
/** Modules and connectors on a single 2.54 mm pin header. */
const HEADER: ReadonlySet<PartType> = new Set<PartType>(['lcd', 'ultrasonic', 'servo', 'light_sensor', 'pir', 'soil', 'gas', 'keypad', 'header', 'ledstrip', 'i2c_expander', 'lcd_i2c', 'motor_encoder']);

const rect = (x0: number, y0: number, x1: number, y1: number): [number, number, number, number][] => [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
const r2 = (v: number) => Math.round(v * 1000) / 1000;

/** Footprint of a part, or null for off-board parts. Local coordinates: the first pin's grid point is the origin. */
export function footprintOf(part: CPart): Footprint | null {
  if (OFF_BOARD.has(part.type)) return null;
  const t = part.type;
  const pins = pinsOf(part);
  let pad = { shape: 'circle' as PadShape, w: 1.7, h: 1.7, drill: 0.9 };
  let pos = (at: [number, number]): [number, number] => [at[0] * MIL, at[1] * MIL];
  let name = '';
  const lines: Footprint['lines'] = [];
  const circles: Footprint['circles'] = [];
  const [bx0, by0, bx1, by1] = bodyOf(part).map((v) => v * MIL);
  let body = true;

  const smdFp = smdFootprint(part);
  if (smdFp) return smdFp;
  const mount = mountOf(t, part.props);
  if (t === 'resistor' || t === 'inductor' || t === 'diode' || t === 'zener') {
    pad = { shape: 'circle', w: 1.8, h: 1.8, drill: 1.0 };
    const span = (pins[1].at[0] - pins[0].at[0]) * MIL;
    name = `Axial ${r2(span)} mm`;
    if (t === 'diode' || t === 'zener') lines.push([bx1 - 0.6, by0, bx1 - 0.6, by1]); // cathode band
  } else if (DIP.has(t)) {
    // Catalogue rows are 2 grid steps apart (to fit the breadboard drawing); a real DIP has 7.62 mm between rows.
    const row = mount === 'dip600' ? 15.24 : 7.62;
    pos = (at) => [at[0] * MIL, at[1] === 0 ? 0 : -row];
    pad = { shape: 'oval', w: 1.6, h: 2.2, drill: 0.8 };
    const n = pins.length;
    name = t === 'relay_dpdt' ? `Relay DPDT, DIP-${n} outline` : t === 'dip_switch' ? `DIP switch, DIP-${n}` : mount === 'dip600' ? `DIP-${n} wide (15.24 mm)` : `DIP-${n}`;
    const x1 = (n / 2 - 1) * MIL;
    lines.push(...rect(-1.3, -row + 1.2, x1 + 1.3, -1.2));
    circles.push([-1.3, -row / 2, 0.8]); // notch
    body = false;
  } else if (t === 'button') {
    pos = (at) => [at[0] * 3.25, at[1] * 2.25];
    pad = { shape: 'circle', w: 2.0, h: 2.0, drill: 1.0 };
    name = 'Tact switch 6 × 6 mm';
    lines.push(...rect(0.25, -0.75, 6.25, 5.25));
    circles.push([3.25, 2.25, 1.7]);
    body = false;
  } else if (t === 'seg7') {
    pos = (at) => [at[0] * MIL, at[1] === 0 ? 0 : -15.24];
    pad = { shape: 'circle', w: 1.7, h: 1.7, drill: 0.9 };
    name = '7-segment, 10 pins, 15.24 mm rows';
    lines.push(...rect(-1.2, -17.1, 11.4, 1.9));
    body = false;
  } else if (t === 'seg7x4') {
    pad = { shape: 'circle', w: 1.7, h: 1.7, drill: 0.9 };
    name = '4-digit 7-segment, 12 pins, 15.24 mm rows';
    lines.push(...rect(bx0, -17.1, bx1, 1.9));
    body = false;
  } else if (t === 'relay') {
    const RELAY: Record<string, [number, number]> = { com: [0, 0], c1: [2.0, -6.0], c2: [2.0, 6.0], nc: [14.2, -6.0], no: [14.2, 6.0] };
    pos = (at) => { const q = pins.find((p) => p.at[0] === at[0] && p.at[1] === at[1]); return RELAY[q?.id ?? 'com']; };
    pad = { shape: 'circle', w: 2.5, h: 2.5, drill: 1.3 };
    name = 'Relay SPDT, 5 pins';
    lines.push(...rect(-1.9, -7.8, 17.4, 7.8));
    body = false;
  } else if (t === 'npn' || t === 'pnp' || t === 'nmos' || t === 'pmos' || t === 'darlington' || t === 'regulator') {
    const pkg = t === 'darlington' || t === 'regulator' ? 'to220' : pkgOf(t, part.props.pkg);
    if (pkg === 'to220') {
      pad = { shape: 'oval', w: 1.8, h: 2.6, drill: 1.2 };
      name = 'TO-220';
      lines.push(...rect(-2.6, -3.2, 7.68, 1.4), [-2.6, -2.0, 7.68, -2.0]);
    } else if (pkg === 'to126') {
      // Leads 2.29 mm apart (0.09 in), not on the 2.54 mm grid.
      pos = (at) => [at[0] * 2.29, 0];
      pad = { shape: 'oval', w: 1.6, h: 2.4, drill: 1.0 };
      name = 'TO-126 (leads at 2.29 mm)';
      lines.push(...rect(-1.71, -2.0, 6.29, 1.2));
    } else {
      pad = { shape: 'circle', w: 1.5, h: 1.5, drill: 0.8 };
      name = 'TO-92 (leads at 2.54 mm)';
      lines.push([-0.6, 1.6, 5.68, 1.6]);
      circles.push([2.54, 0, 3.0]);
    }
    body = false;
  } else if (t === 'tmp36' || t === 'ir_receiver') {
    pad = { shape: 'circle', w: 1.5, h: 1.5, drill: 0.8 };
    name = 'TO-92 (leads at 2.54 mm)';
    lines.push([-0.6, 1.6, 5.68, 1.6]);
    circles.push([2.54, 0, 3.0]);
    body = false;
  } else if (t === 'photodiode' || t === 'tilt') {
    pad = { shape: 'circle', w: 1.6, h: 1.6, drill: 0.8 };
    name = t === 'photodiode' ? 'Photodiode 5 mm, 2.54 mm' : 'Tilt switch Ø 6 mm, 2.54 mm';
    circles.push([MIL / 2, 0, t === 'photodiode' ? 2.9 : 3.2]);
    body = false;
  } else if (t === 'flex' || t === 'fsr') {
    pad = { shape: 'circle', w: 1.8, h: 1.8, drill: 1.0 };
    name = `${t === 'flex' ? 'Flex' : 'Force'} sensor tail, 2 pins 2.54 mm`;
    lines.push(...rect(-1.27, -1.27, MIL + 1.27, 1.27));
    body = false;
  } else if (t === 'led' || t === 'led_rgb') {
    pad = { shape: 'circle', w: 1.7, h: 1.7, drill: 0.9 };
    const cx = ((pins.length - 1) * MIL) / 2;
    const d = t === 'led' ? ledSize(part.props.size) : 5, r = d / 2 + 0.4;
    name = t === 'led' ? `LED ${d} mm` : 'RGB LED 5 mm, 4 leads';
    circles.push([cx, 0, r]);
    lines.push([cx + r - 0.5, -r * 0.55, cx + r - 0.5, r * 0.55]); // flat side
    body = false;
  } else if (t === 'capacitor') {
    const can = capCan(Number(part.props.farads) || 10e-6, capVolts(part.props.vmax));
    const pitch = can.dia < 8 ? MIL : 2 * MIL;
    pos = (at) => [at[0] === 0 ? 0 : pitch, 0];
    pad = { shape: 'circle', w: 1.6, h: 1.6, drill: 0.8 };
    name = `Radial ${r2(pitch)} mm, Ø ${r2(can.dia)} mm`;
    circles.push([pitch / 2, 0, can.dia / 2 + 0.2]);
    lines.push([-1.9, -1.0, -1.9, 0.0], [-2.4, -0.5, -1.4, -0.5]); // + mark
    body = false;
  } else if (TERMINAL.has(t)) {
    pos = (at) => [at[0] === 0 ? 0 : 5.08, 0];
    pad = { shape: 'circle', w: 2.6, h: 2.6, drill: 1.3 };
    name = 'Terminal block 2 × 5.08 mm';
    lines.push(...rect(-2.5, -4.0, 7.58, 3.6));
    body = false;
  } else if (t === 'piezo') {
    pos = (at) => [at[0] === 0 ? 0 : 7.62, 0];
    name = 'Buzzer Ø 12 mm, 7.62 mm';
    circles.push([3.81, 0, 6.2]);
    body = false;
  } else if (HEADER.has(t)) {
    pad = { shape: 'circle', w: 1.7, h: 1.7, drill: 1.0 };
    name = `Pin header 1 × ${pins.length}`;
    const xs = pins.map((p) => pos(p.at)[0]), ys = pins.map((p) => pos(p.at)[1]);
    lines.push(...rect(Math.min(...xs) - 1.27, Math.min(...ys) - 1.27, Math.max(...xs) + 1.27, Math.max(...ys) + 1.27));
    body = false;
  } else {
    name = `${pins.length} pins, 2.54 mm`;
  }
  if (body) lines.push(...rect(bx0, Math.min(by0, -1.2), bx1, Math.max(by1, 1.2)));

  const pads: FpPad[] = pins.map((p, i) => {
    const [x, y] = pos(p.at);
    return { pin: p.id, name: p.name, num: i + 1, x: r2(x), y: r2(y), ...pad, ...(i === 0 ? { shape: 'rect' as PadShape, h: pad.shape === 'oval' ? pad.h : pad.w } : {}) };
  });
  return { name, prefix: PREFIX[t] ?? 'U', pads, lines, circles, box: courtyard(pads, lines, circles), body: thtBody(part, pads) };
}

/** Header for off-board connections (J1): one pad per net, 2.54 mm apart, labels from the EV-1 pin names. */
export function headerFootprint(labels: string[]): Footprint {
  const pads: FpPad[] = labels.map((l, i) => ({ pin: `h${i + 1}`, name: l, num: i + 1, x: i * MIL, y: 0, shape: i === 0 ? 'rect' : 'circle', w: 1.7, h: 1.7, drill: 1.0 }));
  const lines = rect(-1.27, -1.27, (labels.length - 1) * MIL + 1.27, 1.27);
  return { name: `Pin header 1 × ${labels.length}`, prefix: 'J', pads, lines, circles: [], box: courtyard(pads, lines, []) };
}

function courtyard(pads: FpPad[], lines: Footprint['lines'], circles: Footprint['circles']): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const p of pads) { add(p.x - p.w / 2, p.y - p.h / 2); add(p.x + p.w / 2, p.y + p.h / 2); }
  for (const [a, b, c, d] of lines) { add(a, b); add(c, d); }
  for (const [cx, cy, r] of circles) { add(cx - r, cy - r); add(cx + r, cy + r); }
  const m = 0.25;
  return [r2(x0 - m), r2(y0 - m), r2(x1 + m), r2(y1 + m)];
}

// ------------------------------------------------------------------ surface mount (1.10.0)
/** Generic land patterns (mm): pad centre pitch, pad width × height, body length × width × height. Own nominal values. */
const CHIP = {
  '0805': { pitch: 1.9, pw: 1.0, ph: 1.3, bl: 2.0, bw: 1.25, bh: 0.5 },
  '1206': { pitch: 2.9, pw: 1.15, ph: 1.8, bl: 3.2, bw: 1.6, bh: 0.6 },
  sod123: { pitch: 3.3, pw: 0.9, ph: 1.2, bl: 2.7, bw: 1.6, bh: 1.1 },
} as const;
export const SOIC = { pitch: 1.27, row: 5.4, pw: 0.6, ph: 1.55, bw: 3.9, bh: 1.5 };
export const SOT23 = { pitch: 1.9, row: 2.2, pw: 0.8, ph: 1.0 };

/** Surface-mount footprint of a part, or null when it goes through holes. Pad 1 is at the origin. */
export function smdFootprint(part: CPart): Footprint | null {
  const t = part.type;
  const pins = pinsOf(part);
  const smdPad = (pin: { id: string; name: string }, num: number, x: number, y: number, w: number, h: number, shape: PadShape = 'rect'): FpPad =>
    ({ pin: pin.id, name: pin.name, num, x: r2(x), y: r2(y), shape, w, h, drill: 0, smd: true });
  const fin = (name: string, pads: FpPad[], lines: Footprint['lines'], circles: Footprint['circles'], body: Body3d): Footprint =>
    ({ name, prefix: PREFIX[t] ?? 'U', pads, lines, circles, box: courtyard(pads, lines, circles), smd: true, body });
  if ((t === 'npn' || t === 'pnp' || t === 'nmos' || t === 'pmos') && pkgOf(t, part.props.pkg) === 'sot23') {
    // Pin 1 base/gate, pin 2 emitter/source, pin 3 collector/drain (the usual SOT-23 order; the TO-92 pin order setting does not apply).
    const at: Record<string, [number, number, number]> = { b: [1, 0, 0], g: [1, 0, 0], e: [2, SOT23.pitch, 0], s: [2, SOT23.pitch, 0], c: [3, SOT23.pitch / 2, -SOT23.row], d: [3, SOT23.pitch / 2, -SOT23.row] };
    const pads = pins.map((p) => { const [n, x, y] = at[p.id] ?? [1, 0, 0]; return smdPad(p, n, x, y, SOT23.pw, SOT23.ph); });
    const cx = SOT23.pitch / 2, cy = -SOT23.row / 2;
    return fin('SOT-23', pads, [[cx - 1.45, cy - 0.65, cx + 1.45, cy - 0.65], [cx - 1.45, cy + 0.65, cx + 1.45, cy + 0.65]], [],
      { kind: 'box', x: cx, y: cy, w: 2.9, d: 1.3, h: 1.0, color: 'black' });
  }
  const mount = mountOf(t, part.props);
  if (mount === '0805' || mount === '1206' || mount === 'sod123') {
    const c = CHIP[mount];
    const pads = pins.slice(0, 2).map((p, i) => smdPad(p, i + 1, i * c.pitch, 0, c.pw, c.ph));
    const cx = c.pitch / 2, hw = c.bw / 2 + 0.25;
    const lines: Footprint['lines'] = [[cx - c.bl / 2 + 0.3, -hw, cx + c.bl / 2 - 0.3, -hw], [cx - c.bl / 2 + 0.3, hw, cx + c.bl / 2 - 0.3, hw]];
    // Polarity: a bar next to the cathode (diodes and LEDs: the second pin).
    if (t === 'diode' || t === 'zener' || t === 'led') lines.push([c.pitch + c.pw / 2 + 0.35, -hw, c.pitch + c.pw / 2 + 0.35, hw]);
    const label = mount === 'sod123' ? 'SOD-123' : `${mount} (${c.bl} × ${c.bw} mm)`;
    const color: Body3d['color'] = t === 'resistor' ? 'black' : t === 'capacitor' ? 'beige' : t === 'led' ? 'clear' : 'black';
    return fin(label, pads, lines, [], { kind: 'box', x: cx, y: 0, w: c.bl, d: c.bw, h: c.bh, color });
  }
  if (mount === 'soic') {
    const n = pins.length;
    const pads = pins.map((p, i) => smdPad(p, i + 1, p.at[0] * SOIC.pitch, p.at[1] === 0 ? 0 : -SOIC.row, SOIC.pw, SOIC.ph));
    const x1 = (n / 2 - 1) * SOIC.pitch, cx = x1 / 2, cy = -SOIC.row / 2, bl = (n / 2) * SOIC.pitch - 0.2;
    const lines = rect(cx - bl / 2, cy - SOIC.bw / 2 + 0.6, cx + bl / 2, cy + SOIC.bw / 2 - 0.6);
    return fin(`SOIC-${n}`, pads, lines, [[-0.9, 1.0, 0.25]], { kind: 'box', x: cx, y: cy, w: bl, d: SOIC.bw, h: SOIC.bh, color: 'black' });
  }
  return null;
}

/** Generic 3D body of a through-hole footprint, from its type and pads. */
function thtBody(part: CPart, pads: FpPad[]): Body3d {
  const t = part.type;
  const xs = pads.map((p) => p.x), ys = pads.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const span = Math.max(x1 - x0, 2.54);
  if (t === 'resistor' || t === 'inductor' || t === 'diode' || t === 'zener') {
    const dia = t === 'resistor' ? 2.4 : t === 'inductor' ? 3.4 : 2.2;
    return { kind: 'axial', x: cx, y: cy, w: Math.min(span - 2.5, t === 'resistor' ? 6.3 : 5), d: dia, h: dia, z: dia / 2 + 0.4, color: t === 'resistor' ? 'beige' : t === 'inductor' ? 'green' : 'black' };
  }
  if (t === 'led') { const d = ledSize(part.props.size); return { kind: 'dome', x: cx, y: cy, w: d, d, h: d * 1.7, color: 'red' }; }
  if (t === 'led_rgb' || t === 'photodiode') return { kind: 'dome', x: cx, y: cy, w: 5, d: 5, h: 8.6, color: t === 'led_rgb' ? 'white' : 'black' };
  if (t === 'capacitor') {
    const can = capCan(Number(part.props.farads) || 10e-6, capVolts(part.props.vmax));
    return { kind: 'cyl', x: cx, y: cy, w: can.dia, d: can.dia, h: can.h, color: 'blue' };
  }
  if (DIP_BODY.has(t)) {
    const row = y1 - y0;
    return { kind: 'box', x: cx, y: cy, w: span + 1.6, d: Math.max(2, row - 1.3), h: 3.3, color: 'black' };
  }
  if (t === 'npn' || t === 'pnp' || t === 'nmos' || t === 'pmos' || t === 'darlington' || t === 'regulator') {
    const pkg = t === 'darlington' || t === 'regulator' ? 'to220' : pkgOf(t, part.props.pkg);
    if (pkg === 'to220') return { kind: 'box', x: cx, y: cy - 0.9, w: 10.2, d: 4.5, h: 15.5, color: 'black' };
    if (pkg === 'to126') return { kind: 'box', x: cx, y: cy - 0.4, w: 8, d: 3.2, h: 11, color: 'black' };
  }
  if (t === 'npn' || t === 'pnp' || t === 'nmos' || t === 'pmos' || t === 'tmp36' || t === 'ir_receiver') return { kind: 'cyl', x: cx, y: cy - 0.4, w: 4.8, d: 4.8, h: 4.6, color: 'black' };
  if (t === 'button') return { kind: 'box', x: cx, y: cy, w: 6, d: 6, h: 3.5, color: 'black' };
  if (t === 'relay' || t === 'relay_dpdt') return { kind: 'box', x: cx, y: cy, w: span + 4, d: Math.max(10, y1 - y0 + 4), h: 15, color: 'blue' };
  if (t === 'seg7' || t === 'seg7x4') return { kind: 'box', x: cx, y: cy, w: span + 3, d: 19, h: 8, color: 'grey' };
  if (t === 'piezo') return { kind: 'cyl', x: cx, y: cy, w: 12, d: 12, h: 9.5, color: 'black' };
  if (TERMINAL.has(t)) return { kind: 'box', x: cx, y: cy - 0.2, w: 10.1, d: 7.6, h: 10, color: 'green' };
  if (HEADER.has(t)) return { kind: 'box', x: cx, y: cy, w: span + 2.54, d: 2.54, h: 2.5, color: 'black' };
  return { kind: 'box', x: cx, y: cy, w: span + 2, d: Math.max(2.5, y1 - y0 + 2), h: 3, color: 'grey' };
}
const DIP_BODY = DIP;
