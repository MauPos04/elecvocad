/**
 * Procedural models for the 1.6.0 parts: sensor modules (board on a pin header with the sensing element on top),
 * bare sensors (photodiode, flex strip, force pad, tilt can, IR receiver), keypad, pin header, DIP switch, the
 * addressable LED strip / ring (pixels follow the simulation), bulb (glows with power), motors, four-digit display,
 * bench supply, solar cell and fruit battery. Sizes are common generic outlines; colours come from the theme.
 */
import { CylinderGeometry, Group, Mesh, SphereGeometry, Color, type MeshStandardMaterial } from 'three';
import { LED_HEX } from '../../circuits/colors';
import { bodyOf, pinsOf } from '../../circuits/catalog';
import type { CPart } from '../../circuits/model';
import { SEG4_DIGITS, SEG7_SEGS } from '../../circuits/sim/circuit';
import { dipSwitchN, stripN } from '../../circuits/variants';
import { C, col } from '../colors3d';
import { PITCH } from '../layout';
import { SEG_BAR, dipModel } from './ics';
import { emissiveFor } from './led';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

type Mats = BuildCtx['mats'];
const legs = (part: CPart, mats: Mats, h: number, r = 0.3) => pinsOf(part).map((p) => cyl(p.at[0] * PITCH, -2, p.at[1] * PITCH, r, h + 2, mats.get(C.metal, 'metal'), 8));
const bodyMm = (part: CPart) => bodyOf(part).map((v) => v * PITCH) as [number, number, number, number];

/** Sensor module: green board standing on its header row, with the sensing element added by `top`. */
function module(part: CPart, mats: Mats, name: string, top: (g: Group, b: [number, number, number, number], y: number) => void): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 3));
  const b = bodyMm(part);
  const pcb = box(b[0], 3, b[1], b[2], 4.6, b[3], mats.get(C.boardPcb, 'matte'));
  pcb.name = `${name}-pcb`;
  group.add(pcb, box(-0.5 * PITCH, 4.6, -0.4 * PITCH, (pinsOf(part).length - 0.5) * PITCH, 7, 0.4 * PITCH, mats.get(C.header, 'plastic')));
  top(group, b, 4.6);
  return { group };
}
const mid = (b: number[]) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] as const;

export const lightSensorModel = (part: CPart, { mats }: BuildCtx) => module(part, mats, 'light', (g, b, y) => {
  const [x, z] = mid(b);
  g.add(cyl(x, y, z - 3, 1.5, 4, mats.get(C.ledOff, 'plastic'), 16));
});
export const pirModel = (part: CPart, { mats }: BuildCtx) => module(part, mats, 'pir', (g, b, y) => {
  const [x, z] = mid(b);
  const dome = new Mesh(new SphereGeometry(11, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.get(C.pirDome, 'plastic'));
  dome.position.set(x, y + 1, z); dome.name = 'pir-dome';
  g.add(box(x - 12, y, z - 12, x + 12, y + 1, z + 12, mats.get(C.plasticLight, 'plastic')), dome);
});
export const soilModel = (part: CPart, { mats }: BuildCtx) => module(part, mats, 'soil', (g, b, y) => {
  // Two long copper fork prongs beyond the pin end.
  const copper = mats.get(C.copper, 'metal');
  g.add(box(b[0] + 0.8, y, b[1] + 1, b[0] + 3, y + 0.1, b[3] - 4, copper), box(b[2] - 3, y, b[1] + 1, b[2] - 0.8, y + 0.1, b[3] - 4, copper));
});
export const gasModel = (part: CPart, { mats }: BuildCtx) => module(part, mats, 'gas', (g, b, y) => {
  const [x, z] = mid(b);
  const can = cyl(x, y, z - 2, 9, 9, mats.get(C.metal, 'metal'), 24);
  can.name = 'gas-can';
  g.add(can, cyl(x, y + 9, z - 2, 8.5, 0.3, mats.get(C.metalDark, 'matte'), 24));
});

export function photodiodeModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 3));
  const lens = mats.get(C.ledOff, 'plastic');
  const cx = 0.5 * PITCH;
  const body = cyl(cx, 3, -1.5, 2.5, 4, lens, 20);
  body.name = 'photodiode-body';
  const dome = new Mesh(new SphereGeometry(2.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), lens);
  dome.position.set(cx, 7, -1.5);
  group.add(body, dome);
  return { group };
}

export function flexModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 2));
  const [x0, z0, x1, z1] = bodyMm(part);
  const strip = box(x0, 2, z0, x1, 2.4, z1, mats.get(C.sensorFilm, 'matte'));
  strip.name = 'flex-strip';
  group.add(strip, box(x0 + 0.6, 2.4, z0 + 1, x1 - 0.6, 2.45, z1 - 4, mats.get(C.metalDark, 'matte')));
  return { group };
}

export function fsrModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 2));
  const [x0, z0, x1] = bodyMm(part);
  const r = (x1 - x0) / 2;
  const pad = cyl((x0 + x1) / 2, 2, z0 + r, r, 0.4, mats.get(C.sensorFilm, 'matte'), 32);
  pad.name = 'fsr-pad';
  group.add(pad, box(-0.3 * PITCH, 2, z0 + 2 * r - 0.5, 1.3 * PITCH, 2.4, -0.2 * PITCH, mats.get(C.sensorFilm, 'matte')));
  return { group };
}

export function tiltModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 2));
  const can = cyl(0.5 * PITCH, 2, -1.6 * PITCH, 3, 10, mats.get(C.metal, 'metal'), 20);
  can.name = 'tilt-can';
  group.add(can);
  return { group };
}

export function irReceiverModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 3, 0.25));
  const body = box(-0.4 * PITCH, 3, -2.2, 2.4 * PITCH, 10, 0.2, mats.get(C.boardChip, 'plastic'));
  body.name = 'ir-body';
  const dome = new Mesh(new SphereGeometry(2.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.get(C.boardChip, 'plastic'));
  dome.rotation.x = -Math.PI / 2; dome.position.set(PITCH, 7, -2.2);
  group.add(body, dome);
  return { group };
}

/** DIP switch: the chip body in the switch colour with one lever per position, moved to ON by the `sw` bits. */
export function dipSwitchModel(part: CPart, ctx: BuildCtx): PartModel {
  const m = dipModel(part, ctx);
  const n = dipSwitchN(part.props.n), lever = ctx.mats.get(C.plasticLight, 'plastic');
  const levers: Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const l = box(i * PITCH - 0.6, 4.3, -1.25 * PITCH, i * PITCH + 0.6, 5.2, -0.75 * PITCH, lever);
    l.name = `dipsw-lever-${i + 1}`; levers.push(l); m.group.add(l);
  }
  const set = (sw: number) => levers.forEach((l, i) => { l.position.z = ((sw >> i) & 1 ? -1.25 : -0.75) * PITCH; });
  set(Number(part.props.sw ?? 0));
  m.group.userData.sw = Number(part.props.sw ?? 0);
  return { group: m.group, update(_st, running, extra) { const sw = Number((running ? extra?.live?.get(part.id)?.sw : undefined) ?? part.props.sw ?? 0); set(sw); m.group.userData.sw = sw; } };
}

export function keypadModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 1));
  const [x0, z0, x1, z1] = bodyMm(part);
  const panel = box(x0, 1, z0, x1, 1.8, z1 - 8, mats.get(C.plastic, 'plastic'));
  panel.name = 'keypad-panel';
  group.add(panel, box(-0.5 * PITCH, 1, z1 - 8, 7.5 * PITCH, 1.2, z1, mats.get(C.metalDark, 'matte')));
  const kw = (x1 - x0) / 4, kh = (z1 - 8 - z0) / 4;
  const key = mats.get(C.plasticLight, 'plastic');
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) group.add(box(x0 + c * kw + 1.2, 1.8, z0 + r * kh + 1.2, x0 + (c + 1) * kw - 1.2, 2.3, z0 + (r + 1) * kh - 1.2, key));
  return { group };
}

export function headerModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const n = pinsOf(part).length;
  const strip = box(-0.5 * PITCH, 0, -0.5 * PITCH, (n - 0.5) * PITCH, 2.5, 0.5 * PITCH, mats.get(C.header, 'plastic'));
  strip.name = 'header-strip';
  group.add(strip);
  for (const p of pinsOf(part)) group.add(box(p.at[0] * PITCH - 0.32, -3, -0.32, p.at[0] * PITCH + 0.32, 8.5, 0.32, mats.get(C.brass, 'metal')));
  return { group };
}

/** Pixel positions (local grid units) of the strip, stick or ring, the same as in the 2D drawing. */
export function stripPixels(part: CPart): [number, number][] {
  const [x0, y0, x1, y1] = bodyOf(part), n = stripN(part.props.n);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - 0.3;
  return Array.from({ length: n }, (_, i) => {
    if (n >= 12) { const r = (x1 - x0) / 2 - 1, a = -Math.PI / 2 + (2 * Math.PI * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
    if (n === 1) return [1.5, -1.8];
    return [x0 + 0.5 + (i * (x1 - x0 - 1)) / (n - 1), -2.2];
  });
}

export function ledStripModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 3));
  const [x0, z0, x1, z1] = bodyMm(part), n = stripN(part.props.n);
  const pcbMat = mats.get(C.boardPcb, 'matte');
  if (n >= 12) {
    const r = (x1 - x0) / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2 - 0.3 * PITCH;
    const ring = new Mesh(new CylinderGeometry(r, r, 1.6, 48, 1, true), pcbMat);
    ring.position.set(cx, 3.8, cz);
    const pts = 32, arc: Mesh[] = [];
    for (let i = 0; i < pts; i++) {
      const a = (2 * Math.PI * i) / pts, seg = box(-1, 3, -PITCH * 0.9, 1, 4.6, PITCH * 0.9, pcbMat);
      seg.position.set(cx + (r - PITCH) * Math.cos(a), 3.8, cz + (r - PITCH) * Math.sin(a));
      seg.rotation.y = -a; seg.scale.x = ((2 * Math.PI * (r - PITCH)) / pts + 0.4) / 2; arc.push(seg);
    }
    ring.name = 'strip-ring';
    group.add(...arc);
  } else {
    const pcb = box(x0, 3, z0, x1, 4.6, z1, pcbMat);
    pcb.name = 'strip-pcb';
    group.add(pcb);
  }
  const own: MeshStandardMaterial[] = [];
  const lensOf = stripPixels(part).map(([x, y]) => {
    group.add(box(x * PITCH - 2.5, 4.6, y * PITCH - 2.5, x * PITCH + 2.5, 6, y * PITCH + 2.5, mats.get(C.plasticLight, 'plastic')));
    const m = mats.own(C.ledOff);
    own.push(m);
    const lens = cyl(x * PITCH, 6, y * PITCH, 1.7, 0.2, m, 16);
    lens.name = 'strip-pixel';
    group.add(lens);
    return m;
  });
  const set = (px: [number, number, number][]) => {
    lensOf.forEach((m, i) => {
      const c = px[i] ?? [0, 0, 0], mx = Math.max(...c);
      if (mx > 0.004) { const k = new Color(c[0] / mx, c[1] / mx, c[2] / mx); m.color.copy(k); m.emissive.copy(k); m.emissiveIntensity = emissiveFor(mx); }
      else { m.color.copy(col(C.ledOff)); m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 0; }
    });
    group.userData.lit = px.filter((c) => Math.max(...c) > 0.004).length;
  };
  set([]);
  return { group, update(st, running) { set(running && st?.pixels ? st.pixels : []); }, dispose() { for (const m of own) m.dispose(); } };
}

export function bulbModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 2));
  const metal = mats.get(C.metal, 'metal');
  const holder = box(-0.5 * PITCH, 2, -1.4 * PITCH, 2.5 * PITCH, 5, -0.2 * PITCH, mats.get(C.plastic, 'plastic'));
  const base = cyl(PITCH, 5, -0.8 * PITCH, 2.6, 5, metal, 20);
  const glass = mats.own(C.bulbGlass);
  glass.transparent = true; glass.opacity = 0.55;
  const bulb = new Mesh(new SphereGeometry(5.5, 24, 16), glass);
  bulb.position.set(PITCH, 14.5, -0.8 * PITCH); bulb.name = 'bulb-glass';
  group.add(holder, base, bulb);
  const set = (b: number) => {
    if (b > 0.02) { glass.emissive.copy(col(C.bulbGlow)); glass.emissiveIntensity = emissiveFor(b); glass.opacity = 0.55 + 0.4 * b; }
    else { glass.emissive.setRGB(0, 0, 0); glass.emissiveIntensity = 0; glass.opacity = 0.55; }
    group.userData.brightness = b;
  };
  set(0);
  return { group, update(st, running) { set(running && st && !st.damaged ? st.brightness ?? 0 : 0); }, dispose() { glass.dispose(); } };
}

export function vibrationModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 2));
  const coin = cyl(0.5 * PITCH, 2, -1.4 * PITCH, 5, 2.7, mats.get(C.metal, 'metal'), 28);
  coin.name = 'vibration-coin';
  group.add(coin);
  return { group, update(st, running) { group.userData.speed = running ? st?.speed ?? 0 : 0; } };
}

export function gearmotorModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 2));
  const [x0, z0, x1, z1] = bodyMm(part);
  const gearbox = box(x0, 2, z0, x1, 20, z0 + (z1 - z0) * 0.55, mats.get(C.motorBody, 'plastic'));
  gearbox.name = 'gearmotor-box';
  const can = new Mesh(new CylinderGeometry(9, 9, (z1 - z0) * 0.45, 24), mats.get(C.metal, 'metal'));
  can.rotation.x = Math.PI / 2; can.position.set((x0 + x1) / 2, 11, z0 + (z1 - z0) * 0.775);
  const shaft = new Mesh(new CylinderGeometry(1.5, 1.5, 9, 12), mats.get(C.plasticLight, 'plastic'));
  shaft.rotation.z = Math.PI / 2; shaft.position.set(x1 + 4.5, 11, z0 + 5); shaft.name = 'gearmotor-shaft';
  group.add(gearbox, can, shaft);
  return { group, update(st, running) { group.userData.rpm = running ? st?.rpm ?? 0 : 0; } };
}

/** Four-digit display: black block whose 32 segments light with the time-averaged simulation. */
export function seg7x4Model(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const c = LED_HEX[String(part.props.color ?? 'red')] ?? LED_HEX.red;
  group.add(...legs(part, mats, 2));
  const [x0, z0, x1, z1] = bodyMm(part), h = 8;
  const body = box(x0, 2, z0, x1, 2 + h, z1, mats.get(C.boardChip, 'plastic'));
  body.name = 'seg7x4-body';
  group.add(body);
  const own: MeshStandardMaterial[] = [];
  const segs = SEG4_DIGITS.flatMap((_, d) => SEG7_SEGS.map((sg) => {
    const [a, b, cc, dd] = SEG_BAR[sg];
    const ox = x0 / PITCH + 1.3 + d * 4.85 - 1.2 * 1.55, oz = -4.6 + 3.3 * 1.4 - 0.3;
    const m = mats.own(C.metalDark);
    own.push(m);
    group.add(box((ox + a * 1.55) * PITCH, 2 + h, (oz + b * 1.4) * PITCH, (ox + cc * 1.55) * PITCH, 2 + h + 0.15, (oz + dd * 1.4) * PITCH, m));
    return m;
  }));
  const set = (levels: number[]) => {
    segs.forEach((m, i) => {
      const v = levels[i] ?? 0;
      if (v > 0.02) { m.color.copy(col(c.on)); m.emissive.copy(col(c.on)); m.emissiveIntensity = emissiveFor(Math.min(1, v * 4)); }
      else { m.color.copy(col(C.metalDark)); m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 0; }
    });
    group.userData.segs = SEG4_DIGITS.map((_, d) => levels.slice(d * 8, d * 8 + 8).map((v) => (v > 0.02 ? 1 : 0)).join('')).join('|');
  };
  set([]);
  return { group, update(st, running) { set(running && st?.segs && !st.damaged ? st.segs : []); }, dispose() { for (const m of own) m.dispose(); } };
}

export function psuModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 1));
  const [x0, z0, x1, z1] = bodyMm(part), h = 12;
  const caseMesh = box(x0, 0, z0, x1, h, z1, mats.get(C.instrumentBody, 'plastic'));
  caseMesh.name = 'psu-case';
  const scr = box(x0 + 2, h, z0 + 2, x1 - 2, h + 0.25, z0 + 9, mats.get(C.instrumentDisplay, 'matte'));
  scr.name = 'psu-screen';
  group.add(caseMesh, scr);
  for (const x of [x0 + 7, x1 - 7]) group.add(cyl(x, h, z0 + 13.5, 2, 1.6, mats.get(C.plasticLight, 'plastic'), 20));
  const jack = (p: number, color: string) => cyl(p, h, z1 - 3, 1.4, 1.4, mats.get(color, 'plastic'), 16);
  group.add(jack(0, C.metalDark), jack(4 * PITCH, C.danger));
  return { group, update(st, running) { group.userData.cc = running && !!st?.cc; } };
}

export function solarModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 3));
  const [x0, z0, x1, z1] = bodyMm(part);
  const frame = box(x0, 3, z0, x1, 4.2, z1, mats.get(C.metal, 'metal'));
  const cell = box(x0 + 0.8, 4.2, z0 + 0.8, x1 - 0.8, 4.4, z1 - 0.8, mats.get(C.solarCell, 'matte'));
  cell.name = 'solar-cell';
  group.add(frame, cell);
  const finger = mats.get(C.metal, 'metal');
  for (let z = z0 + 3; z < z1 - 1.5; z += 2.5) group.add(box(x0 + 1, 4.4, z, x1 - 1, 4.45, z + 0.25, finger));
  return { group };
}

export function fruitModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const lemon = String(part.props.fruit ?? 'lemon') !== 'potato';
  const [x0, z0, x1, z1] = bodyMm(part);
  const fruit = new Mesh(new SphereGeometry(1, 28, 18), mats.get(lemon ? C.fruitLemon : C.fruitPotato, 'matte'));
  fruit.scale.set((x1 - x0) / 2, 8, (z1 - z0) / 2);
  fruit.position.set((x0 + x1) / 2, 8, (z0 + z1) / 2);
  fruit.name = lemon ? 'fruit-lemon' : 'fruit-potato';
  group.add(fruit);
  // Copper (+) and zinc (−) electrodes pushed into the fruit, wired down to the two pins.
  group.add(box(-0.4, 4, z1 - 4, 0.4, 20, z1 - 2, mats.get(C.copper, 'metal')), box(2 * PITCH - 0.4, 4, z1 - 4, 2 * PITCH + 0.4, 20, z1 - 2, mats.get(C.metal, 'metal')));
  group.add(...legs(part, mats, 4));
  return { group };
}
