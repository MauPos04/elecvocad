/** Procedural rotary potentiometer: body, shaft and knob with an indicator; 270° travel, 0 % = CCW stop (C3D-US-03.4). */
import { CylinderGeometry, Group, Mesh } from 'three';
import type { CPart } from '../../circuits/model';
import { C } from '../colors3d';
import { PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

/** Knob angle about Y in radians for a 0..1 position. The indicator starts pointing to -z (up on the 2D canvas); 2D draws rotate(-135 + 270·pos) clockwise on screen (0 % = lower-left, 100 % = lower-right). */
export const potAngle = (pos: number) => ((135 - 270 * Math.max(0, Math.min(1, pos))) * Math.PI) / 180;
export const potDegrees = (pos: number) => -135 + 270 * Math.max(0, Math.min(1, pos));

export function potModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  for (let i = 0; i < 3; i++) group.add(cyl(i * PITCH, -2, 0, 0.3, 5, mats.get(C.metal, 'metal'), 8));
  const cz = -1.55 * PITCH;
  const body = box(-0.6 * PITCH, 3, -2.8 * PITCH, 2.6 * PITCH, 10, -0.3 * PITCH, mats.get(C.servoBody, 'plastic'));
  body.name = 'pot-body';
  group.add(body);
  group.add(cyl(1 * PITCH, 10, cz, 1.6, 2, mats.get(C.metal, 'metal')));
  const knob = new Group();
  knob.name = 'pot-knob';
  knob.position.set(PITCH, 12, cz);
  const disc = new Mesh(new CylinderGeometry(3.2, 3.2, 4, 28), mats.get(C.plasticLight, 'plastic'));
  disc.position.y = 2;
  const mark = box(-0.3, 4, -3.0, 0.3, 4.15, 0, mats.get(C.plastic, 'matte'));
  mark.name = 'pot-mark';
  knob.add(disc, mark);
  group.add(knob);
  const set = (pos: number) => { knob.rotation.y = potAngle(pos); group.userData.pos = pos; group.userData.degrees = potDegrees(pos); };
  set(Number(part.props.pos ?? 0.5));
  return { group, update(_st, running, extra) { set(Number((running ? extra?.live?.get(part.id)?.pos : undefined) ?? part.props.pos ?? 0.5)); } };
}
