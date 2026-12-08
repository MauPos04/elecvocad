/**
 * Procedural models for the time-domain parts (1.1.0): radial capacitor (electrolytic ≥ 1 µF, ceramic disc below),
 * axial inductor, TO-92 bipolar transistor, TO-220 MOSFET, and the two bench instruments (generator, oscilloscope).
 * Dimensions are generic, drawn from common package sizes; colours come from the theme.
 */
import { CylinderGeometry, Group, Mesh, SphereGeometry, TorusGeometry } from 'three';
import { CATALOG, pinsOf } from '../../circuits/catalog';
import { capCan, capVolts, pkgOf } from '../../circuits/variants';
import type { CPart } from '../../circuits/model';
import { C } from '../colors3d';
import { PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

const legs = (part: CPart, mats: BuildCtx['mats'], h: number) => pinsOf(part).map((p) => cyl(p.at[0] * PITCH, -2, p.at[1] * PITCH, 0.3, h + 2, mats.get(C.metal, 'metal'), 8));

export function capacitorModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const cx = PITCH; // between the two pins (0 and 2 steps)
  const farads = Number(part.props.farads ?? 10e-6);
  const electrolytic = farads >= 1e-6;
  if (electrolytic) {
    // Can size from capacitance × rated voltage (typical radial sizes, variants.ts).
    const { dia, h } = capCan(farads, capVolts(part.props.vmax)), r = dia / 2;
    group.add(...legs(part, mats, 2));
    const can = cyl(cx, 2, 0, r, h, mats.get(C.capElectrolytic, 'plastic'), 24);
    can.name = 'cap-electrolytic';
    can.userData.size = [dia, h];
    // Negative stripe on the − side (pin 2, +x).
    const stripe = box(cx + r - 0.75, 2.4, -r * 0.35, cx + r + 0.05, 2 + h - 0.2, r * 0.35, mats.get(C.capStripe, 'matte'));
    stripe.name = 'cap-stripe';
    const top = cyl(cx, 2 + h, 0, r - 0.25, 0.12, mats.get(C.metal, 'metal'), 24);
    group.add(can, stripe, top);
  } else {
    group.add(...legs(part, mats, 3));
    const disc = new Mesh(new CylinderGeometry(2.6, 2.6, 1.6, 24), mats.get(C.capCeramic, 'plastic'));
    disc.rotation.x = Math.PI / 2; disc.position.set(cx, 6.5, 0); disc.name = 'cap-ceramic';
    group.add(disc);
  }
  return { group };
}

export function inductorModel(_part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const metal = mats.get(C.metal, 'metal');
  const span = 4 * PITCH;
  for (const x of [0, span]) group.add(cyl(x, -2, 0, 0.3, 6.5, metal, 8));
  const core = new Mesh(new CylinderGeometry(1.4, 1.4, 6.5, 16), mats.get(C.ferrite, 'matte'));
  core.rotation.z = Math.PI / 2; core.position.set(span / 2, 4.5, 0); core.name = 'inductor-core';
  group.add(core);
  const copper = mats.get(C.copper, 'metal');
  for (let i = 0; i < 9; i++) {
    const turn = new Mesh(new TorusGeometry(1.55, 0.22, 6, 16), copper);
    turn.rotation.y = Math.PI / 2; turn.position.set(span / 2 - 2.8 + i * 0.7, 4.5, 0);
    group.add(turn);
  }
  return { group };
}

/** TO-92: half-cylinder body, flat face towards −z, three legs. */
export function to92Model({ mats }: BuildCtx): PartModel {
  const group = new Group();
  for (let i = 0; i < 3; i++) group.add(cyl(i * PITCH, -2, 0, 0.25, 6, mats.get(C.metal, 'metal'), 8));
  const body = new Mesh(new CylinderGeometry(2.4, 2.4, 5, 24, 1, false, -Math.PI / 2, Math.PI), mats.get(C.plastic, 'plastic'));
  body.position.set(PITCH, 6.5, -0.4); body.name = 'to92-body';
  const flat = box(PITCH - 2.4, 4, -0.45, PITCH + 2.4, 9, -0.35, mats.get(C.plastic, 'plastic'));
  group.add(body, flat);
  return { group };
}

/** TO-220: plastic body with a metal tab and hole above it, three legs. */
export function to220Model({ mats }: BuildCtx): PartModel {
  const group = new Group();
  for (let i = 0; i < 3; i++) group.add(cyl(i * PITCH, -2, 0, 0.35, 5.5, mats.get(C.metal, 'metal'), 8));
  const body = box(PITCH - 5, 3.5, -2.2, PITCH + 5, 12.5, 2.2, mats.get(C.plastic, 'plastic'));
  body.name = 'to220-body';
  const tab = box(PITCH - 5, 12.5, 1.4, PITCH + 5, 19, 2.2, mats.get(C.metal, 'metal'));
  tab.name = 'to220-tab';
  const hole = new Mesh(new CylinderGeometry(1.8, 1.8, 0.9, 20), mats.get(C.metalDark, 'metal'));
  hole.rotation.x = Math.PI / 2; hole.position.set(PITCH, 16, 1.8);
  group.add(body, tab, hole);
  return { group };
}

/** NPN, PNP, N- and P-MOSFET: the model follows the package chosen in the inspector. */
export function transistorModel(part: CPart, ctx: BuildCtx): PartModel {
  return pkgOf(part.type, part.props.pkg) === 'to220' ? to220Model(ctx) : to92Model(ctx);
}

/** Bench instrument: dark case at the catalogue footprint with a sloped front panel and a screen (display colour). */
function instrument(part: CPart, mats: BuildCtx['mats'], screen: [number, number, number, number], screenColor: string, name: string): Group {
  const group = new Group();
  const [x0, z0, x1, z1] = CATALOG[part.type].body.map((v) => v * PITCH);
  const h = 9;
  const caseMesh = box(x0, 0, z0, x1, h, z1, mats.get(C.instrumentBody, 'plastic'));
  caseMesh.name = `${name}-case`;
  const [sx0, sz0, sx1, sz1] = screen.map((v) => v * PITCH);
  const scr = box(sx0, h, sz0, sx1, h + 0.25, sz1, mats.get(screenColor, 'matte'));
  scr.name = `${name}-screen`;
  group.add(caseMesh, scr);
  for (const p of CATALOG[part.type].pins) {
    const jack = cyl(p.at[0] * PITCH, h, (p.at[1] - 0.9) * PITCH, 0.9, 0.8, mats.get(C.metal, 'metal'), 16);
    group.add(jack, cyl(p.at[0] * PITCH, -2, p.at[1] * PITCH, 0.3, 2.5, mats.get(C.metal, 'metal'), 8));
  }
  return group;
}

export function funcgenModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = instrument(part, mats, [-0.4, -6.8, 8.4, -3.8], C.instrumentDisplay, 'funcgen');
  const knob = cyl(7 * PITCH, 9, -2.2 * PITCH, 1.6, 1.6, mats.get(C.plasticLight, 'plastic'), 20);
  group.add(knob);
  return { group };
}

export function scopeModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = instrument(part, mats, [0, -12.2, 12, -2.6], C.scopeScreen, 'scope');
  for (let i = 0; i < 3; i++) {
    const knob = new Mesh(new SphereGeometry(1.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.get(C.plasticLight, 'plastic'));
    knob.position.set(14.2 * PITCH, 9, (-10 + i * 2.6) * PITCH);
    group.add(knob);
  }
  return { group };
}
