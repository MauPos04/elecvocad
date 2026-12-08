/**
 * PCB example (1.5.0): the "LED and battery" circuit laid out on a 34 × 22 mm board, routed on both layers, DRC clean.
 */
import type { CircuitDoc } from '../model';
import { emptyPcb, footprints, type PcbDoc } from './board';

export function withExamplePcb(doc: CircuitDoc): CircuitDoc {
  const refOf = new Map(footprints(doc).map((f) => [f.ref, f.key]));
  const key = (ref: string) => refOf.get(ref) ?? ref;
  const pcb: PcbDoc = {
    ...emptyPcb(), w: 34, h: 22,
    place: {
      [key('D1')]: { x: 10.16, y: 6.35, rot: 0 },
      [key('R1')]: { x: 17.78, y: 6.35, rot: 0 },
      [key('BT1')]: { x: 10.16, y: 15.24, rot: 0 },
    },
    tracks: [
      { id: 'tk1', layer: 'F', w: 0.8, pts: [[10.16, 6.35], [10.16, 15.24]] },
      { id: 'tk2', layer: 'F', w: 0.5, pts: [[12.7, 6.35], [17.78, 6.35]] },
      { id: 'tk3', layer: 'B', w: 0.8, pts: [[27.94, 6.35], [27.94, 15.24], [15.24, 15.24]] },
    ],
  };
  return { ...doc, pcb };
}
