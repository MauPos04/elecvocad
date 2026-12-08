/** Procedural 3, 5 or 10 mm LED: flange, body, domed lens and two legs. The lens glows (emissive + halo) with the simulated brightness. */
import { AdditiveBlending, CylinderGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, type MeshStandardMaterial } from 'three';
import { LED_HEX, C } from '../../circuits/colors';
import type { CPart } from '../../circuits/model';
import type { PartState } from '../../circuits/sim/circuit';
import { col } from '../colors3d';
import { PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { cyl } from './util';
import { ledSize } from '../../circuits/variants';

export type LedVisual = { state: 'off' | 'on' | 'over' | 'damaged'; brightness: number };
/** Pure mapping from the simulation state of a part to what the 3D LED shows (C3D-US-03.1). */
export function ledVisual(st: PartState | undefined, running: boolean): LedVisual {
  if (!running || !st) return { state: 'off', brightness: 0 };
  if (st.damaged) return { state: 'damaged', brightness: 0 };
  const b = Math.max(0, Math.min(1, st.brightness ?? 0));
  return { state: st.over ? 'over' : b > 0.02 ? 'on' : 'off', brightness: b };
}
export const emissiveFor = (b: number) => (b > 0.02 ? 0.15 + 2.5 * b : 0);

export function ledModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const c = LED_HEX[String(part.props.color ?? 'red')] ?? LED_HEX.red;
  const cx = 0.5 * PITCH;
  const metal = mats.get(C.metal, 'metal');
  const a = cyl(0, -2, 0, 0.3, 7.5, metal, 8); a.name = 'led-leg-a';
  const k = cyl(PITCH, -2, 0, 0.3, 6.5, metal, 8); k.name = 'led-leg-k';
  group.add(a, k);
  const lens = mats.own(c.off);
  lens.transparent = true;
  const flange = new Mesh(new CylinderGeometry(2.9, 2.9, 1, 20), lens);
  flange.position.set(cx, 4.5, 0); flange.name = 'led-flange';
  const body = new Mesh(new CylinderGeometry(2.5, 2.5, 5, 20), lens);
  body.position.set(cx, 7.5, 0); body.name = 'led-body';
  const dome = new Mesh(new SphereGeometry(2.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), lens);
  dome.position.set(cx, 10, 0); dome.name = 'led-lens';
  group.add(flange, body, dome);
  // 3, 5 or 10 mm body: the lens is drawn for 5 mm and scaled about the top of the legs.
  const sz = ledSize(part.props.size) / 5;
  for (const m of [flange, body, dome]) { m.scale.setScalar(sz); m.position.y = 4 + (m.position.y - 4) * sz; }
  group.userData.size = ledSize(part.props.size);
  const haloMat = new MeshBasicMaterial({ color: col(c.on), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
  const halo = new Mesh(new SphereGeometry(6.5, 16, 10), haloMat);
  halo.scale.setScalar(sz); halo.position.set(cx, 4 + 5 * sz, 0); halo.name = 'led-halo'; halo.visible = false;
  group.add(halo);
  const set = (v: LedVisual) => {
    const m = lens as MeshStandardMaterial;
    if (v.state === 'damaged') { m.color.copy(col(C.damaged)); m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 0; m.opacity = 1; }
    else if (v.state === 'off') { m.color.copy(col(c.off)); m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 0; m.opacity = 1; }
    else { m.color.copy(col(c.on)); m.emissive.copy(col(c.on)); m.emissiveIntensity = emissiveFor(v.brightness); m.opacity = 0.55 + 0.45 * v.brightness; }
    haloMat.opacity = v.state === 'off' || v.state === 'damaged' ? 0 : 0.35 * v.brightness;
    halo.visible = haloMat.opacity > 0.01;
    group.userData.brightness = v.brightness;
    group.userData.state = v.state;
    group.userData.emissive = m.emissiveIntensity;
  };
  set(ledVisual(undefined, false));
  return { group, update(st, running) { set(ledVisual(st, running)); }, dispose() { lens.dispose(); haloMat.dispose(); halo.geometry.dispose(); } };
}
