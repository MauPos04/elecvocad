/** Proxy for parts without a detailed model yet: a block with the part's footprint and metal legs to its pins. */
import { Group } from 'three';
import { CATALOG } from '../../circuits/catalog';
import type { CPart } from '../../circuits/model';
import { C } from '../colors3d';
import { PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

const COLOR: Partial<Record<CPart['type'], keyof typeof C>> = {
  resistor: 'resistorBody', led: 'ledOff', led_rgb: 'ledOff', battery9v: 'batteryBody', battery_aa: 'batteryAa', coin3v: 'metal',
  servo: 'servoBody', motor: 'motorBody', piezo: 'piezoBody', ldr: 'ldrBody', tmp36: 'tmpBody', multimeter: 'instrumentBody', pot: 'plastic', button: 'plastic',
};
export const LEG = 3;
export function genericModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const [x0, z0, x1, z1] = CATALOG[part.type].body.map((v) => v * PITCH);
  const h = Math.min(10, Math.max(2.5, Math.min(x1 - x0, z1 - z0) * 0.6));
  const body = box(x0, LEG, z0, x1, LEG + h, z1, mats.get(C[COLOR[part.type] ?? 'plastic'], 'plastic'));
  body.name = 'proxy-body';
  group.add(body);
  for (const p of CATALOG[part.type].pins) group.add(cyl(p.at[0] * PITCH, -2, p.at[1] * PITCH, 0.3, LEG + 2, mats.get(C.metal, 'metal'), 8));
  return { group };
}
