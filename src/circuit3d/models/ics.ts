/**
 * Procedural models for the 1.2.0 parts: dual in-line chips (DIP-8/14/16, 7.62 mm between rows, 2.54 mm pitch),
 * a single-digit seven-segment display whose segments light with the simulation, and a sealed changeover relay.
 * Dimensions are generic, taken from the common package sizes; colours come from the theme.
 */
import { CylinderGeometry, Group, Mesh, type MeshStandardMaterial } from 'three';
import { LED_HEX } from '../../circuits/colors';
import { bodyOf, pinsOf } from '../../circuits/catalog';
import type { CPart } from '../../circuits/model';
import { SEG7_SEGS } from '../../circuits/sim/circuit';
import { C, col } from '../colors3d';
import { PITCH } from '../layout';
import { emissiveFor } from './led';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

const legs = (part: CPart, mats: BuildCtx['mats'], h: number, r = 0.25) => pinsOf(part).map((p) => cyl(p.at[0] * PITCH, -2, p.at[1] * PITCH, r, h + 2, mats.get(C.metal, 'metal'), 8));

/** DIP chip: black body 3.3 mm tall between the two pin rows, notch on the pin-1 end, gull-wing legs. */
export function dipModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const pins = pinsOf(part), n = pins.length;
  const metal = mats.get(C.metal, 'metal');
  const x0 = -0.5 * PITCH, x1 = (n / 2 - 0.5) * PITCH, zTop = -2 * PITCH, zBot = 0;
  const body = box(x0, 1, zTop + 0.95, x1, 4.3, zBot - 0.95, mats.get(C.boardChip, 'plastic'));
  body.name = 'dip-body';
  body.userData.pins = n;
  group.add(body);
  for (const p of pins) {
    const x = p.at[0] * PITCH, z = p.at[1] * PITCH, inward = z < -PITCH ? 1 : -1;
    group.add(cyl(x, -2, z, 0.22, 4.2, metal, 6));
    group.add(box(x - 0.25, 1.9, z, x + 0.25, 2.2, z + inward * 1, metal));
  }
  const notch = new Mesh(new CylinderGeometry(0.7, 0.7, 0.3, 16, 1, false, 0, Math.PI), mats.get(C.metalDark, 'matte'));
  notch.position.set(x0 + 0.05, 4.2, -PITCH); notch.name = 'dip-notch';
  const dot = cyl(x0 + 1.1, 4.3, zBot - 1.6, 0.35, 0.05, mats.get(C.plasticLight, 'matte'), 12);
  dot.name = 'dip-pin1';
  group.add(notch, dot);
  return { group };
}

/** Segment bars on the display face (local units of the 2D drawing: the digit spans x 1.25…2.85, y −3.25…−0.85). */
export const SEG_BAR: Record<string, [number, number, number, number]> = {
  a: [1.45, -3.3, 2.65, -3.1], g: [1.45, -2.15, 2.65, -1.95], d: [1.45, -1.0, 2.65, -0.8],
  f: [1.2, -3.15, 1.4, -2.15], b: [2.7, -3.15, 2.9, -2.15], e: [1.2, -1.95, 1.4, -0.95], c: [2.7, -1.95, 2.9, -0.95], dp: [3.1, -1.0, 3.3, -0.8],
};
export function seg7Model(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const c = LED_HEX[String(part.props.color ?? 'red')] ?? LED_HEX.red;
  group.add(...legs(part, mats, 2));
  const [x0, z0, x1, z1] = bodyOf(part).map((v) => v * PITCH);
  const h = 8;
  const body = box(x0, 2, z0, x1, 2 + h, z1, mats.get(C.boardChip, 'plastic'));
  body.name = 'seg7-body';
  group.add(body);
  const own: MeshStandardMaterial[] = [];
  const segs = SEG7_SEGS.map((sg) => {
    const [a, b, cc, d] = SEG_BAR[sg].map((v) => v * PITCH);
    const m = mats.own(C.metalDark); // unlit segment: dark, so a lit digit reads clearly
    own.push(m);
    const seg = box(a, 2 + h, b, cc, 2 + h + 0.15, d, m);
    seg.name = `seg7-${sg}`;
    group.add(seg);
    return m;
  });
  const set = (levels: number[]) => {
    segs.forEach((m, i) => {
      const v = levels[i] ?? 0;
      if (v > 0.02) { m.color.copy(col(c.on)); m.emissive.copy(col(c.on)); m.emissiveIntensity = emissiveFor(v); }
      else { m.color.copy(col(C.metalDark)); m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 0; }
    });
    group.userData.segs = levels.map((v) => (v > 0.1 ? 1 : 0)).join('');
  };
  set([]);
  return { group, update(st, running) { set(running && st?.segs && !st.damaged ? st.segs : []); }, dispose() { for (const m of own) m.dispose(); } };
}

/** Sealed changeover relay (about 19 × 15 × 15 mm) on five legs. */
export function relayModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  group.add(...legs(part, mats, 1, 0.3));
  const [x0, z0, x1, z1] = bodyOf(part).map((v) => v * PITCH);
  const body = box(x0, 1, z0, x1, 15, z1, mats.get(C.servoBody, 'plastic'));
  body.name = 'relay-body';
  group.add(body);
  return { group, update(st, running) { group.userData.on = running && !!st?.on; } };
}
