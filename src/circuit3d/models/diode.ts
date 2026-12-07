/** Procedural axial diode (dark body, metal band on the cathode side) and RGB LED (colour from the simulation). */
import { CylinderGeometry, Group, Mesh, SphereGeometry, Color, type MeshStandardMaterial } from 'three';
import type { CPart } from '../../circuits/model';
import type { PartState } from '../../circuits/sim/circuit';
import { C, col } from '../colors3d';
import { PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { cyl } from './util';

export function diodeModel(_part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const metal = mats.get(C.metal, 'metal');
  const span = 3 * PITCH;
  for (const x of [0, span]) group.add(cyl(x, -2, 0, 0.3, 6.5, metal, 8));
  const wire = new Mesh(new CylinderGeometry(0.3, 0.3, span, 8), metal);
  wire.rotation.z = Math.PI / 2; wire.position.set(span / 2, 4.5, 0);
  group.add(wire);
  const len = 4.2;
  const body = new Mesh(new CylinderGeometry(1.3, 1.3, len, 20), mats.get(C.plastic, 'plastic'));
  body.rotation.z = Math.PI / 2; body.position.set(span / 2, 4.5, 0); body.name = 'diode-body';
  const band = new Mesh(new CylinderGeometry(1.36, 1.36, 0.7, 20), metal);
  band.rotation.z = Math.PI / 2; band.position.set(span / 2 + len / 2 - 0.6, 4.5, 0); band.name = 'diode-band';
  group.add(body, band);
  return { group };
}

export type RgbVisual = { state: 'off' | 'on' | 'damaged'; rgb: [number, number, number] };
/** Simulated RGB channels (0..1) → what the lens shows. The colour is the channel mix normalised to its strongest channel. */
export function rgbVisual(st: PartState | undefined, running: boolean): RgbVisual {
  if (!running || !st) return { state: 'off', rgb: [0, 0, 0] };
  if (st.damaged) return { state: 'damaged', rgb: [0, 0, 0] };
  const rgb = (st.rgb ?? [0, 0, 0]).map((v) => Math.max(0, Math.min(1, v))) as [number, number, number];
  return { state: Math.max(...rgb) > 0.02 ? 'on' : 'off', rgb };
}

export function ledRgbModel(_part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const metal = mats.get(C.metal, 'metal');
  for (let i = 0; i < 4; i++) group.add(cyl(i * PITCH, -2, 0, 0.3, i === 1 ? 6.5 : 7.5, metal, 8));
  const cx = 1.5 * PITCH;
  const lens = mats.own(C.ledOff);
  lens.transparent = true;
  const flange = new Mesh(new CylinderGeometry(3.3, 3.3, 1, 24), lens); flange.position.set(cx, 4.5, 0);
  const body = new Mesh(new CylinderGeometry(2.9, 2.9, 5, 24), lens); body.position.set(cx, 7.5, 0);
  const dome = new Mesh(new SphereGeometry(2.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lens); dome.position.set(cx, 10, 0); dome.name = 'rgb-lens';
  group.add(flange, body, dome);
  const m = lens as MeshStandardMaterial;
  const set = (v: RgbVisual) => {
    if (v.state === 'damaged') { m.color.copy(col(C.damaged)); m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 0; m.opacity = 1; }
    else if (v.state === 'off') { m.color.copy(col(C.ledOff)); m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 0; m.opacity = 1; }
    else {
      const mx = Math.max(...v.rgb);
      const c = new Color(v.rgb[0] / mx, v.rgb[1] / mx, v.rgb[2] / mx);
      m.color.copy(c); m.emissive.copy(c); m.emissiveIntensity = 0.15 + 2.5 * mx; m.opacity = 0.55 + 0.45 * mx;
    }
    group.userData.state = v.state; group.userData.rgb = v.rgb; group.userData.emissive = m.emissiveIntensity;
  };
  set(rgbVisual(undefined, false));
  return { group, update(st, running) { set(rgbVisual(st, running)); }, dispose() { lens.dispose(); } };
}
