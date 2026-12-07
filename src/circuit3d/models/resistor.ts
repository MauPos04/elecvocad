/** Procedural axial resistor: body, four colour bands from resistorBands() (same function as the 2D), bent legs. */
import { CylinderGeometry, Group, Mesh } from 'three';
import { resistorBands } from '../../circuits/catalog';
import { BAND_HEX, C } from '../colors3d';
import type { CPart } from '../../circuits/model';
import { PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { cyl } from './util';
import { resSize } from '../../circuits/variants';

export const RES_Y = 4.5;
export const RES_LEN = 6.4;
export const RES_R = 1.25;
export function resistorModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const ohms = Number(part.props.ohms ?? 1000);
  const metal = mats.get(C.metal, 'metal');
  // Size by rated power (¼ W is the reference model; ⅛ W … 2 W scale the body and spread the leads).
  const sz = resSize(part.props.watts), kl = sz.len / 6.3, kr = sz.dia / 2.4;
  const len = RES_LEN * kl, r = RES_R * kr, y = RES_Y + (r - RES_R);
  const span = sz.span * PITCH, cx = span / 2;
  for (const x of [0, span]) group.add(cyl(x, -2, 0, 0.3, y + 2, metal, 8));
  const wire = new Mesh(new CylinderGeometry(0.3, 0.3, span, 8), metal);
  wire.rotation.z = Math.PI / 2; wire.position.set(cx, y, 0); wire.name = 'res-lead';
  group.add(wire);
  const body = new Mesh(new CylinderGeometry(r, r, len, 20), mats.get(C.resistorBody, 'matte'));
  body.rotation.z = Math.PI / 2; body.position.set(cx, y, 0); body.name = 'res-body';
  group.add(body);
  const bands = resistorBands(ohms);
  const x0 = cx - len / 2;
  const offs = [1.0, 2.0, 3.0, 5.2].map((o) => o * kl);
  bands.forEach((b, i) => {
    const m = new Mesh(new CylinderGeometry(r + 0.06, r + 0.06, 0.6 * kl, 20), mats.get(BAND_HEX[b], 'matte'));
    m.rotation.z = Math.PI / 2; m.position.set(x0 + offs[i], y, 0); m.name = `res-band-${i}`; m.userData.band = b;
    group.add(m);
  });
  group.userData.bands = bands;
  return { group };
}
