/**
 * Procedural models for the 1.7.0 parts: the 8-bit I2C port expander module, the character LCD with I2C backpack
 * (the LCD model plus a small board under it), the gear motor with a quadrature encoder, and the digital
 * instruments (logic analyser, pattern generator, frequency counter, I2C and SPI analysers, voltmeter, ammeter).
 * Sizes are generic outlines; every colour comes from the theme.
 */
import { CylinderGeometry, Group, Mesh, type MeshStandardMaterial } from 'three';
import { LED_HEX, WIRE_COLORS } from '../../circuits/colors';
import { bodyOf, CATALOG, pinsOf } from '../../circuits/catalog';
import type { CPart } from '../../circuits/model';
import { C, col } from '../colors3d';
import { PITCH } from '../layout';
import { lcdModel } from './display';
import { emissiveFor } from './led';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

type Mats = BuildCtx['mats'];
const legs = (part: CPart, mats: Mats, h: number, r = 0.3) => pinsOf(part).map((p) => cyl(p.at[0] * PITCH, -2, p.at[1] * PITCH, r, h + 2, mats.get(C.metal, 'metal'), 8));
const bodyMm = (part: CPart) => bodyOf(part).map((v) => v * PITCH) as [number, number, number, number];

/** Small surface-mount style lamp whose colour and glow follow the simulation (its own material, disposed with the model). */
function lampMat(mats: Mats, group: Group, own: MeshStandardMaterial[], x: number, y: number, z: number, w: number, name: string): MeshStandardMaterial {
  const mat = mats.own(C.ledOff);
  own.push(mat);
  const b = box(x - w / 2, y, z - w / 2, x + w / 2, y + 0.6, z + w / 2, mat);
  b.name = name;
  group.add(b);
  return mat;
}

const light = (m: MeshStandardMaterial, on: boolean, css: string = LED_HEX.green.on) => {
  if (on) { m.color.copy(col(css)); m.emissive.copy(col(css)); m.emissiveIntensity = emissiveFor(0.8); } else { m.color.copy(col(C.ledOff)); m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 0; }
};

/** Expander module: green board on a 13-pin header, SO-16 style chip, address pads and one lamp per output bit plus INT. */
export function i2cExpanderModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 3));
  const [x0, z0, x1, z1] = bodyMm(part);
  const pcb = box(x0, 3, z0, x1, 4.6, z1, mats.get(C.boardPcb, 'matte'));
  pcb.name = 'expander-pcb';
  const n = pinsOf(part).length;
  const strip = box(-0.5 * PITCH, 3, -0.4 * PITCH, (n - 0.5) * PITCH, 5.6, 0.4 * PITCH, mats.get(C.header, 'plastic'));
  strip.name = 'expander-header';
  const chip = box(3.6 * PITCH, 4.6, -5.4 * PITCH, 8.4 * PITCH, 6.4, -3.1 * PITCH, mats.get(C.boardChip, 'plastic'));
  chip.name = 'expander-chip';
  group.add(pcb, strip, chip);
  for (let i = 0; i < 3; i++) group.add(box((9.2 + i * 1) * PITCH - 1, 4.6, -4.6 * PITCH, (9.2 + i * 1) * PITCH + 1, 4.8, -4.0 * PITCH, mats.get(C.brass, 'metal')));
  const own: MeshStandardMaterial[] = [];
  const bits = Array.from({ length: 8 }, (_, i) => lampMat(mats, group, own, (5 + i) * PITCH, 4.6, -1.75 * PITCH, 1.6, `expander-bit-${i}`));
  const intLamp = lampMat(mats, group, own, 4 * PITCH, 4.6, -1.75 * PITCH, 1.6, 'expander-int');
  const set = (v: number | undefined, intOn: boolean) => {
    bits.forEach((m, i) => light(m, v !== undefined && ((v >> i) & 1) === 1));
    light(intLamp, intOn, LED_HEX.yellow.on);
    group.userData.bits = v ?? -1;
  };
  set(undefined, false);
  return { group, update(st, running) { set(running ? st?.bits : undefined, running && !!st?.on); }, dispose() { for (const m of own) m.dispose(); } };
}

/** Character LCD on an I2C backpack: the LCD model with a small board soldered under its header and the backlight taken from `on`. */
export function lcdI2cModel(part: CPart, ctx: BuildCtx): PartModel {
  const base = lcdModel(part, ctx);
  const { mats } = ctx;
  const board = box(-0.7 * PITCH, 5, -2.5 * PITCH, 4.7 * PITCH, 6.4, -0.45 * PITCH, mats.get(C.boardPcb, 'matte'));
  board.name = 'lcd-i2c-backpack';
  const chip = box(0.2 * PITCH, 3.2, -2.3 * PITCH, 1.9 * PITCH, 5, -1.5 * PITCH, mats.get(C.boardChip, 'plastic'));
  chip.name = 'lcd-i2c-chip';
  const trim = cyl(3.5 * PITCH, 3.4, -1.85 * PITCH, 1.4, 1.6, mats.get(C.metal, 'metal'), 12);
  base.group.add(board, chip, trim);
  return {
    group: base.group,
    update(st, running, extra) {
      base.update?.(st ? { ...st, brightness: st.on ? 1 : 0 } : st, running, extra);
      base.group.userData.backlight = running && !!st?.on;
    },
    dispose: base.dispose,
  };
}

/** Gear motor with encoder: gearbox with output shaft, motor can, magnet disc and a small Hall board at the back. Shaft and disc turn with the rpm. */
export function motorEncoderModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 2));
  const [x0, z0, x1, z1] = bodyMm(part);
  const cx = (x0 + x1) / 2, L = z1 - z0, cy = 11;
  const gearbox = box(x0, 2, z0, x1, 20, z0 + L * 0.34, mats.get(C.motorBody, 'plastic'));
  gearbox.name = 'motor-encoder-box';
  const can = new Mesh(new CylinderGeometry(9, 9, L * 0.42, 24), mats.get(C.metal, 'metal'));
  can.rotation.x = Math.PI / 2; can.position.set(cx, cy, z0 + L * 0.34 + L * 0.21); can.name = 'motor-encoder-can';
  const shaft = new Mesh(new CylinderGeometry(1.5, 1.5, 9, 12), mats.get(C.plasticLight, 'plastic'));
  shaft.rotation.z = Math.PI / 2; shaft.position.set(x1 + 4.5, cy + 3, z0 + 5); shaft.name = 'motor-encoder-shaft';
  const spin = new Group(); // turns about the x axis through the shaft centre
  spin.position.set(x1 + 4.5, cy + 3, z0 + 5);
  const flat = box(-4, -0.4, -1.5, 4, 0.4, 1.5, mats.get(C.metalDark, 'matte'));
  spin.add(flat);
  const pcb = box(x0 + 2, 3, z1 - 3, x1 - 2, 19, z1 - 1.4, mats.get(C.boardPcb, 'matte'));
  pcb.name = 'motor-encoder-pcb';
  const disc = new Mesh(new CylinderGeometry(6, 6, 1, 24), mats.get(C.plasticLight, 'plastic'));
  disc.rotation.x = Math.PI / 2; disc.position.set(cx, cy, z1 - 4.3); disc.name = 'motor-encoder-disc';
  const mark = box(-0.8, -6, -0.6, 0.8, 0, 0.6, mats.get(C.metalDark, 'matte'));
  const discGroup = new Group();
  discGroup.position.set(cx, cy, z1 - 4.3);
  discGroup.add(mark);
  group.add(gearbox, can, shaft, spin, pcb, disc, discGroup);
  // Two Hall sensors on the board face, one each side of the disc.
  for (const dx of [-5, 5]) group.add(box(cx + dx - 1.2, cy - 1, z1 - 3.1, cx + dx + 1.2, cy + 1, z1 - 2.1, mats.get(C.boardChip, 'plastic')));
  let ang = 0;
  return {
    group,
    update(st, running) {
      const r = running ? st?.rpm ?? 0 : 0;
      ang = (ang + r * 0.1 * (Math.PI / 180)) % (2 * Math.PI);
      spin.rotation.x = ang;
      discGroup.rotation.z = ang * Number(part.props.ratio ?? 30);
      group.userData.rpm = r;
      group.userData.speed = running ? st?.speed ?? 0 : 0;
    },
  };
}

/** Bench-style instrument case on the catalogue footprint with a screen and one jack per pin. */
function instrument(part: CPart, mats: Mats, h: number, screen: [number, number, number, number], screenCss: string, name: string): Group {
  const group = new Group();
  const [x0, z0, x1, z1] = CATALOG[part.type].body.map((v) => v * PITCH);
  const caseMesh = box(x0, 0, z0, x1, h, z1, mats.get(C.instrumentBody, 'plastic'));
  caseMesh.name = `${name}-case`;
  const [sx0, sz0, sx1, sz1] = screen.map((v) => v * PITCH);
  const scr = box(sx0, h, sz0, sx1, h + 0.25, sz1, mats.get(screenCss, 'matte'));
  scr.name = `${name}-screen`;
  group.add(caseMesh, scr);
  for (const p of CATALOG[part.type].pins) {
    group.add(cyl(p.at[0] * PITCH, h, (p.at[1] - 0.9) * PITCH, 0.9, 0.8, mats.get(C.metal, 'metal'), 16), cyl(p.at[0] * PITCH, -2, p.at[1] * PITCH, 0.3, 2.5, mats.get(C.metal, 'metal'), 8));
  }
  return group;
}

export function logicAnalyzerModel(part: CPart, { mats }: BuildCtx): PartModel {
  const h = 9;
  const group = instrument(part, mats, h, [-0.4, -7.5, 8.4, -3.7], C.scopeScreen, 'logic-analyzer');
  // Eight traces on the screen, one colour per channel (decorative pulse trains of different length).
  for (let i = 0; i < 8; i++) {
    const z = (-7.2 + i * 0.46) * PITCH, len = (2 + (i % 4) * 1.4) * PITCH, c = WIRE_COLORS[1 + i]?.hex ?? C.scopeTrace1;
    group.add(box(-0.2 * PITCH, h + 0.25, z, -0.2 * PITCH + len, h + 0.4, z + 0.5, mats.get(c, 'matte')));
  }
  return { group, update(st, running) { group.userData.used = running ? st?.trace?.ch.filter((c) => c.used).length ?? 0 : 0; } };
}

export function patternGenModel(part: CPart, { mats }: BuildCtx): PartModel {
  const h = 9;
  const group = instrument(part, mats, h, [-0.4, -7.5, 8.4, -3.5], C.instrumentDisplay, 'pattern-gen');
  const own: MeshStandardMaterial[] = [];
  const bits = Array.from({ length: 8 }, (_, i) => lampMat(mats, group, own, (1 + i) * PITCH, h, -2.5 * PITCH, 2, `pattern-bit-${i}`));
  const set = (v: number | undefined) => { bits.forEach((m, i) => light(m, v !== undefined && ((v >> i) & 1) === 1)); group.userData.bits = v ?? -1; };
  set(undefined);
  return { group, update(st, running) { set(running ? st?.bits : undefined); }, dispose() { for (const m of own) m.dispose(); } };
}

export function freqCounterModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = instrument(part, mats, 8, [-0.5, -5.4, 4.5, -2.1], C.instrumentDisplay, 'freq-counter');
  return { group, update(st, running) { group.userData.freq = running ? st?.counter?.freq ?? 0 : 0; } };
}

export function i2cAnalyzerModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = instrument(part, mats, 8, [-0.5, -5.4, 4.5, -2.1], C.instrumentDisplay, 'i2c-analyzer');
  return { group, update(st, running) { group.userData.transfers = running ? st?.i2c?.length ?? 0 : 0; } };
}

export function spiAnalyzerModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = instrument(part, mats, 8, [-0.5, -5.4, 5.5, -2.1], C.instrumentDisplay, 'spi-analyzer');
  return { group, update(st, running) { group.userData.frames = running ? st?.spi?.length ?? 0 : 0; } };
}

/** Voltmeter and ammeter: small case, screen and a coloured band (red for current, blue for voltage). */
export function meterModel(part: CPart, { mats }: BuildCtx): PartModel {
  const amp = part.type === 'ammeter';
  const h = 8;
  const group = instrument(part, mats, h, [-0.5, -4.5, 3.5, -2.1], C.instrumentDisplay, amp ? 'ammeter' : 'voltmeter');
  group.add(box(-0.8 * PITCH, h, -4.9 * PITCH, 3.8 * PITCH, h + 0.2, -4.7 * PITCH, mats.get(amp ? C.railPos : C.railNeg, 'matte')));
  return { group, update(st, running) { const r = st?.reading; group.userData.reading = running && r && Number.isFinite(r.value) ? r.value : null; } };
}

/** 1.8.0: subcircuit instance, a closed module box with its port pins and a lighter lid. */
export function subcktModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 3));
  const [x0, z0, x1, z1] = bodyMm(part);
  group.add(box(x0, 1, z0, x1, 7, z1, mats.get(C.boardChip, 'matte')), box(x0 + 0.8, 7, z0 + 0.8, x1 - 0.8, 7.3, z1 - 0.8, mats.get(C.plasticLight, 'matte')));
  group.name = 'subckt';
  return { group, update() {} };
}

/** 1.8.0: hierarchical port, a small flag post on its connection point. */
export function portModel(_part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(cyl(0, -2, 0, 0.3, 8, mats.get(C.metal, 'metal'), 8), box(0.3, 4, -1, 0.3 + 2.5 * PITCH, 6, 1, mats.get(C.boardChip, 'matte')));
  group.name = 'port';
  return { group, update() {} };
}
