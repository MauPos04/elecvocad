/** Procedural 180° servo: body with ears, output shaft and a horn that follows the simulated angle (C3D-US-03.5). */
import { Group } from 'three';
import type { CPart } from '../../circuits/model';
import type { PartState } from '../../circuits/sim/circuit';
import { C } from '../colors3d';
import { PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

/** Horn rotation about Y (rad). 90° = pointing to -z (up on the 2D canvas), 0° = -x, 180° = +x; same as the 2D arm. */
export const hornAngle = (deg: number) => (-(Math.max(0, Math.min(180, deg)) - 90) * Math.PI) / 180;
export const servoAngle = (st: PartState | undefined, running: boolean, fallback = 90) => (running && st?.angle !== undefined ? st.angle : fallback);

export function servoModel(_part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const metal = mats.get(C.metal, 'metal');
  // 3-pin male header at the pins (x = 0, z = −1…1 grid) and its housing.
  for (const z of [-1, 0, 1]) group.add(cyl(0, -2, z * PITCH, 0.3, 6, metal, 8));
  group.add(box(-1.2, 3.5, -1.6 * PITCH, 1.4, 6.5, 1.6 * PITCH, mats.get(C.plastic, 'plastic')));
  const x0 = 0.7 * PITCH, x1 = 8 * PITCH, z0 = -2.2 * PITCH, z1 = 2.2 * PITCH;
  const body = box(x0, 4, z0, x1, 24, z1, mats.get(C.servoBody, 'plastic'));
  body.name = 'servo-body';
  group.add(body);
  group.add(box(x0 - 3.5, 20, z0, x0, 22, z1, mats.get(C.servoBody, 'plastic')), box(x1, 20, z0, x1 + 3.5, 22, z1, mats.get(C.servoBody, 'plastic')));
  const cx = 5.4 * PITCH;
  group.add(cyl(cx, 24, 0, 2.6, 2.5, mats.get(C.servoBody, 'plastic')));
  const horn = new Group();
  horn.name = 'servo-horn';
  horn.position.set(cx, 26.5, 0);
  const arm = box(-1.6, 0, -16, 1.6, 1.6, 0, mats.get(C.servoArm, 'plastic'));
  arm.name = 'servo-arm';
  horn.add(arm, cyl(0, 0, 0, 3.4, 1.6, mats.get(C.servoArm, 'plastic'), 20));
  group.add(horn);
  const set = (deg: number) => { horn.rotation.y = hornAngle(deg); group.userData.angle = deg; };
  set(90);
  return { group, update(st, running) { set(servoAngle(st, running)); } };
}
