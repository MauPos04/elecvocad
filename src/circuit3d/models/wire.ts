/** Wires as smooth tubes through the 2D route (bends included), plugged into their sockets. */
import { CatmullRomCurve3, Group, Mesh, TubeGeometry, Vector3 } from 'three';
import type { CircuitDoc, CWire } from '../../circuits/model';
import { wireColor, type MaterialCache } from '../colors3d';
import { wirePoints, type MountMap } from '../layout';

export const WIRE_R = 0.55;
export function wireCurve(doc: CircuitDoc, w: CWire, map: MountMap): CatmullRomCurve3 {
  return new CatmullRomCurve3(wirePoints(doc, w, map).map(([x, y, z]) => new Vector3(x, y, z)), false, 'centripetal');
}
export function wireSegments(curve: CatmullRomCurve3): number {
  return Math.round(Math.min(96, Math.max(16, curve.getLength() / 1.5)));
}
export function wireModel(doc: CircuitDoc, w: CWire, map: MountMap, mats: MaterialCache): Group {
  const curve = wireCurve(doc, w, map);
  const g = new Group();
  g.name = 'wire';
  g.userData.wireId = w.id;
  const tube = new Mesh(new TubeGeometry(curve, wireSegments(curve), WIRE_R, 6, false), mats.get(wireColor(w.color), 'plastic'));
  tube.name = 'wire-tube';
  g.add(tube);
  return g;
}
