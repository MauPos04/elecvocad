/**
 * Advanced PCB example (1.10.0): the 555 blinker with surface-mount resistors, ceramic capacitor and LED, the timer in
 * SOIC-8 and the LED resistor on the bottom side; mounting holes, a ground pour on the bottom copper, a keep-out area,
 * teardrops, and tracks laid by the autorouter. Built when the example is opened, so it always matches the router.
 */
import type { CircuitDoc } from '../model';
import { autoroute } from './autoroute';
import { buildBoard, emptyPcb, footprints, withPlacements, type PcbDoc } from './board';

export function withAdvancedPcb(doc: CircuitDoc): CircuitDoc {
  const parts = doc.parts.map((p) => {
    if (p.type === 'resistor' || p.type === 'led') return { ...p, props: { ...p.props, mount: '0805' } };
    if (p.type === 'capacitor' && Number(p.props.farads) < 1e-6) return { ...p, props: { ...p.props, kind: 'ceramic', mount: '0805' } };
    if (p.type === 'timer555') return { ...p, props: { ...p.props, mount: 'soic' } };
    return p;
  });
  const d: CircuitDoc = { ...doc, parts };
  const fps = footprints(d);
  const key = (ref: string) => fps.find((f) => f.ref === ref)?.key ?? ref;
  const bat = fps.find((f) => f.fp.prefix === 'BT');
  const base: PcbDoc = {
    ...emptyPcb(), w: 46, h: 32, mountHoles: true, teardrops: true,
    place: {
      [key('U1')]: { x: 17.78, y: 17.78, rot: 0 },
      [key('R1')]: { x: 13.97, y: 8.89, rot: 0 },
      [key('R2')]: { x: 20.32, y: 8.89, rot: 0 },
      [key('C1')]: { x: 29.21, y: 12.7, rot: 0 },
      [key('C2')]: { x: 29.21, y: 20.32, rot: 0 },
      [key('D1')]: { x: 13.97, y: 24.13, rot: 0 },
      [key('R3')]: { x: 20.32, y: 24.13, rot: 0, side: 'B' },
      ...(bat ? { [bat.key]: { x: 6.35, y: 15.24, rot: 90 } } : {}),
    },
    keepouts: [{ id: 'ko1', pts: [[33, 20], [39, 20], [39, 26], [33, 26]], layers: ['F', 'B'], tracks: true, vias: true, pours: true }],
  };
  const pcb = withPlacements(d, base);
  const r = autoroute(buildBoard(d, pcb), { width: 0.4, viaCost: 14 });
  // Ground pour on the bottom copper, named by the battery's negative terminal.
  const pours = bat ? [{ id: 'gnd', layer: 'B' as const, net: { key: bat.key, pin: 'neg' }, pts: [[0, 0], [46, 0], [46, 32], [0, 32]] as [number, number][] }] : [];
  return { ...d, pcb: { ...pcb, tracks: r.tracks, vias: r.vias, pours } };
}
