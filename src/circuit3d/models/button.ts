/** Procedural tactile push button: 4 legs, body and a cap that sinks while the contact is closed (C3D-US-03.3). */
import { CylinderGeometry, Group, Mesh } from 'three';
import type { CPart } from '../../circuits/model';
import type { PartState } from '../../circuits/sim/circuit';
import { C } from '../colors3d';
import { PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

export const BTN_BASE = 3;
export const BTN_H = 3.5;
export const BTN_CAP_UP = 1.8;
export const BTN_SINK = 0.9;
/** Cap height above the table-of-the-part for a pressed/released state. */
export const capOffset = (pressed: boolean) => (pressed ? BTN_CAP_UP - BTN_SINK : BTN_CAP_UP);
export const isPressed = (st: PartState | undefined, running: boolean) => !!(running && st?.pressed);

export function buttonModel(_part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const c = PITCH; // pins at (0,0) (2,0) (0,2) (2,2) grid; body centred on (1,1)
  for (const [x, z] of [[0, 0], [2, 0], [0, 2], [2, 2]]) group.add(cyl(x * PITCH, -2, z * PITCH, 0.3, BTN_BASE + 2, mats.get(C.metal, 'metal'), 8));
  const body = box(c - 3.1, BTN_BASE, c - 3.1, c + 3.1, BTN_BASE + BTN_H, c + 3.1, mats.get(C.plastic, 'plastic'));
  body.name = 'btn-body';
  group.add(body);
  const cap = new Mesh(new CylinderGeometry(1.8, 1.8, 2.6, 20), mats.get(C.metalDark, 'plastic'));
  cap.name = 'btn-cap';
  const setY = (pressed: boolean) => { cap.position.set(c, BTN_BASE + BTN_H + capOffset(pressed) - 1.3, c); group.userData.pressed = pressed; };
  setY(false);
  group.add(cap);
  return { group, update(st, running) { setY(isPressed(st, running)); } };
}
