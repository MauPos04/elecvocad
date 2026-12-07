/** Procedural breadboard (830 / 400): body, central channel, ± rails and every hole as one InstancedMesh. */
import { BoxGeometry, Group, InstancedMesh, Matrix4 } from 'three';
import { BB_RAILS, bbRailXs, CATALOG } from '../../circuits/catalog';
import type { CPart } from '../../circuits/model';
import { C } from '../colors3d';
import { BB_HEIGHT, PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { box } from './util';

export const BB_HOLE = 0.9;
export function breadboardModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const [bx0, bz0, bx1, bz1] = CATALOG[part.type].body.map((v) => v * PITCH);
  const body = mats.get(C.breadboardBody, 'matte');
  const side = mats.get(C.breadboardBorder, 'matte');
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z.
  const b = box(bx0, 0, bz0, bx1, BB_HEIGHT, bz1, [side, side, body, side, side, side]);
  b.name = 'bb-body';
  group.add(b);
  // Central channel (separates rows a–e from f–j).
  const ch = box(bx0 + 0.8, BB_HEIGHT - 0.01, 7.75 * PITCH, bx1 - 0.8, BB_HEIGHT + 0.02, 8.25 * PITCH, side);
  ch.name = 'bb-channel';
  group.add(ch);
  // Rail stripes.
  for (const r of BB_RAILS) {
    const xs = bbRailXs(part.type);
    const lz = (r.y + (r.id === 'tp' || r.id === 'bp' ? -0.55 : 0.55)) * PITCH;
    const s = box((xs[0] - 0.5) * PITCH, BB_HEIGHT, lz - 0.15, (xs[xs.length - 1] + 0.5) * PITCH, BB_HEIGHT + 0.04, lz + 0.15, mats.get(r.sign === '+' ? C.railPos : C.railNeg, 'matte'));
    s.name = `bb-rail-${r.id}`;
    group.add(s);
  }
  // Holes.
  const pins = CATALOG[part.type].pins;
  const holes = new InstancedMesh(new BoxGeometry(BB_HOLE, 0.06, BB_HOLE), mats.get(C.breadboardHole, 'matte'), pins.length);
  holes.name = 'bb-holes';
  const m = new Matrix4();
  pins.forEach((p, i) => { m.makeTranslation(p.at[0] * PITCH, BB_HEIGHT + 0.03, p.at[1] * PITCH); holes.setMatrixAt(i, m); });
  holes.instanceMatrix.needsUpdate = true;
  holes.computeBoundingSphere();
  group.add(holes);
  return { group };
}
