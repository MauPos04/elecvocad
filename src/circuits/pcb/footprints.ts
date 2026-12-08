/**
 * Through-hole footprints (1.5.0, ADR 0015). Own, generic geometry in millimetres: pad positions come from the part's
 * pin grid (0.1 in = 2.54 mm) and its variants, with overrides where the breadboard drawing is not the real package
 * (DIP rows 7.62 mm apart, 6 × 6 mm push button, seven-segment rows, relay). Pin 1 gets a square pad.
 * Not taken from any footprint library; real parts may differ, so check the part's own data before ordering a board.
 */
import { bodyOf, pinsOf } from '../catalog';
import type { CPart, PartType } from '../model';
import { capCan, capVolts, pkgOf } from '../variants';

export const MIL = 2.54;
export type PadShape = 'circle' | 'rect' | 'oval';
export interface FpPad { pin: string; name: string; num: number; x: number; y: number; shape: PadShape; w: number; h: number; drill: number }
/** Silkscreen: line segments [x1, y1, x2, y2] and circles [cx, cy, r]. */
export interface Footprint { name: string; prefix: string; pads: FpPad[]; lines: [number, number, number, number][]; circles: [number, number, number][]; box: [number, number, number, number] }

/** Parts that never go on the board: breadboards only connect, instruments measure, the EV-1 is reached through a header. */
export const OFF_BOARD: ReadonlySet<PartType> = new Set<PartType>(['breadboard_full', 'breadboard_half', 'multimeter', 'funcgen', 'scope', 'ev1']);

const PREFIX: Partial<Record<PartType, string>> = {
  resistor: 'R', ldr: 'R', pot: 'RV', capacitor: 'C', inductor: 'L', diode: 'D', led: 'D', led_rgb: 'D', npn: 'Q', pnp: 'Q', nmos: 'Q',
  button: 'SW', switch_slide: 'SW', battery9v: 'BT', battery_aa: 'BT', coin3v: 'BT', motor: 'M', piezo: 'LS', servo: 'J', ultrasonic: 'J',
  seg7: 'DS', lcd: 'DS', relay: 'K', tmp36: 'U', gate_and: 'U', gate_or: 'U', gate_nand: 'U', gate_nor: 'U', gate_xor: 'U', gate_not: 'U',
  timer555: 'U', opamp: 'U', shift595: 'U',
};
const DIP: ReadonlySet<PartType> = new Set<PartType>(['gate_and', 'gate_or', 'gate_nand', 'gate_nor', 'gate_xor', 'gate_not', 'timer555', 'opamp', 'shift595']);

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

  if (t === 'resistor' || t === 'inductor' || t === 'diode') {
    pad = { shape: 'circle', w: 1.8, h: 1.8, drill: 1.0 };
    const span = (pins[1].at[0] - pins[0].at[0]) * MIL;
    name = `Axial ${r2(span)} mm`;
    if (t === 'diode') lines.push([bx1 - 0.6, by0, bx1 - 0.6, by1]); // cathode band
  } else if (DIP.has(t)) {
    // Catalogue rows are 2 grid steps apart (to fit the breadboard drawing); a real DIP has 7.62 mm between rows.
    pos = (at) => [at[0] * MIL, at[1] === 0 ? 0 : -7.62];
    pad = { shape: 'oval', w: 1.6, h: 2.2, drill: 0.8 };
    const n = pins.length;
    name = `DIP-${n}`;
    const x1 = (n / 2 - 1) * MIL;
    lines.push(...rect(-1.3, -6.4, x1 + 1.3, -1.2));
    circles.push([-1.3, -3.81, 0.8]); // notch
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
  } else if (t === 'relay') {
    const RELAY: Record<string, [number, number]> = { com: [0, 0], c1: [2.0, -6.0], c2: [2.0, 6.0], nc: [14.2, -6.0], no: [14.2, 6.0] };
    pos = (at) => { const q = pins.find((p) => p.at[0] === at[0] && p.at[1] === at[1]); return RELAY[q?.id ?? 'com']; };
    pad = { shape: 'circle', w: 2.5, h: 2.5, drill: 1.3 };
    name = 'Relay SPDT, 5 pins';
    lines.push(...rect(-1.9, -7.8, 17.4, 7.8));
    body = false;
  } else if (t === 'npn' || t === 'pnp' || t === 'nmos') {
    const pkg = pkgOf(t, part.props.pkg);
    if (pkg === 'to220') {
      pad = { shape: 'oval', w: 1.8, h: 2.6, drill: 1.2 };
      name = 'TO-220';
      lines.push(...rect(-2.6, -3.2, 7.68, 1.4), [-2.6, -2.0, 7.68, -2.0]);
    } else {
      pad = { shape: 'circle', w: 1.5, h: 1.5, drill: 0.8 };
      name = 'TO-92 (leads at 2.54 mm)';
      lines.push([-0.6, 1.6, 5.68, 1.6]);
      circles.push([2.54, 0, 3.0]);
    }
    body = false;
  } else if (t === 'tmp36') {
    pad = { shape: 'circle', w: 1.5, h: 1.5, drill: 0.8 };
    name = 'TO-92 (leads at 2.54 mm)';
    lines.push([-0.6, 1.6, 5.68, 1.6]);
    circles.push([2.54, 0, 3.0]);
    body = false;
  } else if (t === 'led' || t === 'led_rgb') {
    pad = { shape: 'circle', w: 1.7, h: 1.7, drill: 0.9 };
    const cx = ((pins.length - 1) * MIL) / 2;
    name = t === 'led' ? 'LED 5 mm' : 'RGB LED 5 mm, 4 leads';
    circles.push([cx, 0, 2.9]);
    lines.push([cx + 2.4, -1.6, cx + 2.4, 1.6]); // flat side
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
  } else if (t === 'battery9v' || t === 'battery_aa' || t === 'coin3v' || t === 'motor') {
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
  } else if (t === 'lcd' || t === 'ultrasonic' || t === 'servo') {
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
  return { name, prefix: PREFIX[t] ?? 'U', pads, lines, circles, box: courtyard(pads, lines, circles) };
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
