/**
 * Procedural models for the time-domain parts (1.1.0): radial capacitor (electrolytic ≥ 1 µF, ceramic disc below),
 * axial inductor, TO-92 bipolar transistor, TO-220 MOSFET, and the two bench instruments (generator, oscilloscope).
 * Dimensions are generic, drawn from common package sizes; colours come from the theme.
 */
import { CylinderGeometry, Group, Mesh, SphereGeometry, TorusGeometry, Vector3, type Material } from 'three';
import { CATALOG, pinsOf } from '../../circuits/catalog';
import { capCan, capPolar, capVolts, pkgOf } from '../../circuits/variants';
import type { CPart } from '../../circuits/model';
import { C } from '../colors3d';
import { PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

const legs = (part: CPart, mats: BuildCtx['mats'], h: number) => pinsOf(part).map((p) => cyl(p.at[0] * PITCH, -2, p.at[1] * PITCH, 0.3, h + 2, mats.get(C.metal, 'metal'), 8));

/** A straight round lead between two points (kinked legs). */
function rod(a: [number, number, number], b: [number, number, number], r: number, mat: Material): Mesh {
  const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = new Mesh(new CylinderGeometry(r, r, d.length(), 8), mat);
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
  return m;
}

export function capacitorModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const cx = PITCH; // between the two pins (0 and 2 steps)
  const farads = Number(part.props.farads ?? 10e-6);
  if (capPolar(part.props.kind, farads)) {
    // Can size from capacitance × rated voltage (typical radial sizes, variants.ts).
    const { dia, h } = capCan(farads, capVolts(part.props.vmax)), r = dia / 2, sleeve = mats.get(C.capElectrolytic, 'plastic');
    group.add(...legs(part, mats, 2));
    // Rubber seal, sleeved can with its crimp groove, sleeve rolled over the top edge.
    group.add(cyl(cx, 1.6, 0, r - 0.35, 0.5, mats.get(C.plastic, 'matte'), 24));
    const can = cyl(cx, 2, 0, r, h - 0.2, sleeve, 32);
    can.name = 'cap-electrolytic';
    can.userData.size = [dia, h];
    const groove = new Mesh(new TorusGeometry(r - 0.05, 0.16, 8, 32), mats.get(C.plastic, 'plastic'));
    groove.rotation.x = Math.PI / 2; groove.position.set(cx, 2 + Math.min(1.6, h * 0.16), 0);
    const roll = new Mesh(new TorusGeometry(r - 0.22, 0.22, 8, 32), sleeve);
    roll.rotation.x = Math.PI / 2; roll.position.set(cx, 1.8 + h, 0);
    // Polarity stripe: a band of the sleeve on the − side (pin 2, +x), with its column of minus signs.
    const sh = h - 0.9, span = Math.min(0.55, 1.6 / r);
    const sg = new CylinderGeometry(r + 0.02, r + 0.02, sh, 10, 1, true, Math.PI / 2 - span, 2 * span).translate(-r, 0, 0);
    const stripe = new Mesh(sg, mats.get(C.capStripe, 'matte'));
    stripe.position.set(cx + r, 2.4 + sh / 2, 0);
    stripe.name = 'cap-stripe';
    const minus = mats.get(C.capElectrolytic, 'matte'), n = Math.max(2, Math.floor(sh / 2.2));
    for (let k = 0; k < n; k++) group.add(box(cx + r - 0.02, 2.4 + (sh * (k + 0.5)) / n - 0.15, -0.5, cx + r + 0.08, 2.4 + (sh * (k + 0.5)) / n + 0.15, 0.5, minus));
    // Aluminium top with the stamped vent cross.
    const top = cyl(cx, 1.9 + h, 0, r - 0.3, 0.12, mats.get(C.metal, 'metal'), 32);
    const vent = mats.get(C.metalDark, 'metal'), vr = (r - 0.6) * 0.8;
    group.add(can, groove, roll, stripe, top, box(cx - vr, 2.02 + h, -0.08, cx + vr, 2.08 + h, 0.08, vent), box(cx - 0.08, 2.02 + h, -vr, cx + 0.08, 2.08 + h, vr, vent));
  } else {
    // Dipped ceramic disc: lens-shaped body, the coating runs down onto the kinked legs.
    const metal = mats.get(C.metal, 'metal'), coat = mats.get(C.capCeramic, 'plastic');
    group.add(...legs(part, mats, 1.5));
    for (const [x, bx] of [[0, cx - 1.1], [2 * PITCH, cx + 1.1]]) group.add(rod([x, 1.5, 0], [bx, 3.6, 0], 0.3, metal));
    const disc = new Mesh(new SphereGeometry(2.6, 28, 16), coat);
    disc.scale.set(1, 1, 0.38); disc.position.set(cx, 6.4, 0); disc.name = 'cap-ceramic';
    const drip = new Mesh(new CylinderGeometry(1.9, 1.0, 2.2, 20), coat);
    drip.scale.set(1, 1, 0.45); drip.position.set(cx, 4.4, 0);
    group.add(disc, drip);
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
