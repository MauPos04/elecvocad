/** Procedural batteries: 9 V block with snap terminals and an AA holder with its cells (distinct models, no brand marks; C3D-US-03.6). */
import { CylinderGeometry, Group, Mesh } from 'three';
import { CATALOG } from '../../circuits/catalog';
import type { CPart } from '../../circuits/model';
import { C } from '../colors3d';
import { PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

export function battery9vModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const [x0, z0, x1, z1] = CATALOG[part.type].body.map((v) => v * PITCH);
  const metal = mats.get(C.metal, 'metal');
  for (const p of CATALOG[part.type].pins) { group.add(cyl(p.at[0] * PITCH, -2, 0, 0.3, 6, metal, 8)); group.add(box(p.at[0] * PITCH - 0.3, 3.7, z1, p.at[0] * PITCH + 0.3, 4.3, 0.3, metal)); }
  const body = box(x0, 4, z0, x1, 21.5, z1 - 0.3, mats.get(C.batteryBody, 'plastic'));
  body.name = 'bat9-body';
  const label = box(x0 - 0.05, 8, z0 - 0.05, x1 + 0.05, 17, z1 - 0.25, mats.get(C.batteryLabel, 'matte'));
  label.name = 'bat9-label';
  group.add(body, label);
  // Snap terminals on top: round (+) and hexagonal (−).
  const zc = (z0 + z1) / 2;
  const plus = cyl(CATALOG[part.type].pins[0].at[0] * PITCH, 21.5, zc, 2.1, 1.8, metal, 20);
  const minus = new Mesh(new CylinderGeometry(2.3, 2.3, 1.8, 6), metal);
  minus.position.set(CATALOG[part.type].pins[1].at[0] * PITCH, 21.5 + 0.9, zc);
  plus.name = 'bat9-plus'; minus.name = 'bat9-minus';
  group.add(plus, minus);
  return { group };
}

export function batteryAaModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const [x0, z0, x1, z1] = CATALOG[part.type].body.map((v) => v * PITCH);
  const n = Math.min(4, Math.max(1, Math.round(Number(part.props.count ?? 1))));
  const metal = mats.get(C.metal, 'metal');
  for (const p of CATALOG[part.type].pins) { group.add(cyl(p.at[0] * PITCH, -2, 0, 0.3, 6, metal, 8)); group.add(box(p.at[0] * PITCH - 0.3, 3.7, z1, p.at[0] * PITCH + 0.3, 4.3, 0.3, metal)); }
  const tray = box(x0, 4, z0, x1, 7, z1 - 0.3, mats.get(C.batteryAa, 'plastic'));
  tray.name = 'bataa-tray';
  group.add(tray);
  const r = Math.min(3.2, (x1 - x0) / (2 * n + 1));
  for (let i = 0; i < n; i++) {
    const c = new Mesh(new CylinderGeometry(r, r, z1 - z0 - 1.6, 16), mats.get(C.metalDark, 'metal'));
    c.rotation.x = Math.PI / 2;
    c.position.set(x0 + (x1 - x0) * ((i + 0.5) / n), 7 + r, (z0 + z1) / 2 - 0.15);
    c.name = `bataa-cell-${i}`;
    group.add(c);
  }
  return { group };
}
