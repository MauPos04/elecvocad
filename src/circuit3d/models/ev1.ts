/** Procedural EV-1 board (own layout, ELECVO · 16 MHz · 5 V): PCB, headers, USB-C, DC jack, chip, RESET and L/TX/RX/ON LEDs. */
import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, type MeshStandardMaterial } from 'three';
import { CATALOG } from '../../circuits/catalog';
import { LED_HEX } from '../../circuits/colors';
import type { CPart } from '../../circuits/model';
import { textGeometry } from '../../core/font';
import { C, col } from '../colors3d';
import { currentTheme } from '../../theme';
import { EV1_FOOT, EV1_HEADER_H, EV1_HOLE_D, EV1_HOLES_MM, EV1_PCB, EV1_PCB_TOP, ev1HoleLocal, PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

/** Contiguous header groups from the catalogue pins (top row y = 0, bottom row y = 20). */
export function ev1HeaderGroups(): { z: number; x0: number; x1: number; n: number }[] {
  const out: { z: number; x0: number; x1: number; n: number }[] = [];
  for (const row of [0, 20]) {
    const xs = CATALOG.ev1.pins.filter((p) => p.at[1] === row).map((p) => p.at[0]).sort((a, b) => a - b);
    let start = xs[0], prev = xs[0];
    for (const x of [...xs.slice(1), Infinity]) {
      if (x !== prev + 1) { out.push({ z: row, x0: start, x1: prev, n: prev - start + 1 }); start = x; }
      prev = x;
    }
  }
  return out;
}

export function ev1Model(_part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const hole = currentTheme().circuits.hole;
  const pcb = mats.get(C.boardPcb, 'matte');
  const edge = mats.get(currentTheme().circuits.boardEdge, 'matte');
  const p = box(EV1_PCB.x0, EV1_FOOT, EV1_PCB.z0, EV1_PCB.x1, EV1_PCB_TOP, EV1_PCB.z1, [edge, edge, pcb, pcb, edge, edge]);
  p.name = 'ev1-pcb';
  group.add(p);
  // Feet under the mounting holes, and the holes drawn on the top face.
  for (const hm of EV1_HOLES_MM) {
    const [x, z] = ev1HoleLocal(hm);
    group.add(cyl(x, 0, z, 2.2, EV1_FOOT, mats.get(C.plastic, 'matte')));
    group.add(cyl(x, EV1_PCB_TOP, z, EV1_HOLE_D / 2, 0.03, mats.get(hole, 'matte'), 20));
    group.add(cyl(x, EV1_PCB_TOP, z, 2.3, 0.02, mats.get(C.pinPad, 'metal'), 20));
  }
  // Female headers + socket holes.
  const groups = ev1HeaderGroups();
  for (const g of groups) {
    const m = box((g.x0 - 0.5) * PITCH, EV1_PCB_TOP, (g.z - 0.5) * PITCH, (g.x1 + 0.5) * PITCH, EV1_PCB_TOP + EV1_HEADER_H, (g.z + 0.5) * PITCH, mats.get(C.header, 'plastic'));
    m.name = 'ev1-header';
    group.add(m);
  }
  const pins = CATALOG.ev1.pins;
  const sockets = new InstancedMesh(new BoxGeometry(1, 0.06, 1), mats.get(hole, 'matte'), pins.length);
  sockets.name = 'ev1-sockets';
  const mx = new Matrix4();
  pins.forEach((q, i) => { mx.makeTranslation(q.at[0] * PITCH, EV1_PCB_TOP + EV1_HEADER_H + 0.03, q.at[1] * PITCH); sockets.setMatrixAt(i, mx); });
  sockets.instanceMatrix.needsUpdate = true;
  sockets.computeBoundingSphere();
  group.add(sockets);
  // Connectors on the short (left) edge: USB-C and DC 7–12 V jack, overhanging like a real board.
  const usb = box(-1.8, EV1_PCB_TOP, 5.2 * PITCH - 4.5, 5.6, EV1_PCB_TOP + 3.2, 5.2 * PITCH + 4.5, mats.get(C.metal, 'metal'));
  usb.name = 'ev1-usb';
  group.add(usb, box(-1.81, EV1_PCB_TOP + 0.9, 5.2 * PITCH - 3.4, -1.7, EV1_PCB_TOP + 2.3, 5.2 * PITCH + 3.4, mats.get(C.metalDark, 'matte')));
  const jack = box(-2.5, EV1_PCB_TOP, 15.2 * PITCH - 4.5, 11.5, EV1_PCB_TOP + 11, 15.2 * PITCH + 4.5, mats.get(C.plastic, 'plastic'));
  jack.name = 'ev1-jack';
  const bore = cyl(0, 0, 0, 2.6, 0.2, mats.get(C.header, 'matte'), 20);
  bore.rotation.z = Math.PI / 2;
  bore.position.set(-2.6, EV1_PCB_TOP + 5.5, 15.2 * PITCH);
  group.add(jack, bore);
  // Chip, RESET.
  const chip = box(11 * PITCH, EV1_PCB_TOP, 11.5 * PITCH, 23 * PITCH, EV1_PCB_TOP + 3.2, 14.5 * PITCH, mats.get(C.boardChip, 'plastic'));
  chip.name = 'ev1-chip';
  group.add(chip);
  for (let i = 0; i < 14; i++) for (const zz of [11.5 * PITCH - 0.6, 14.5 * PITCH + 0.6]) {
    group.add(box(11 * PITCH + 1.2 + i * PITCH * 0.86, EV1_PCB_TOP, zz - 0.6, 11 * PITCH + 1.8 + i * PITCH * 0.86, EV1_PCB_TOP + 1.6, zz + 0.6, mats.get(C.metal, 'metal')));
  }
  group.add(box(3.2 * PITCH, EV1_PCB_TOP, 1.6 * PITCH, 4.8 * PITCH, EV1_PCB_TOP + 1.4, 3.2 * PITCH, mats.get(C.metal, 'metal')));
  group.add(cyl(4 * PITCH, EV1_PCB_TOP + 1.4, 2.4 * PITCH, 1.1, 0.8, mats.get(C.danger, 'plastic')));
  // Silkscreen (own 5×7 bitmap font): EV-1 and ELECVO · 16 MHz · 5 V.
  const silk = mats.get(C.boardSilk, 'matte');
  const label = (text: string, h: number, x: number, z: number) => {
    const g = textGeometry(text);
    g.scale(h, h, 0.05);
    const t = new Mesh(g, silk);
    t.rotation.x = -Math.PI / 2;
    t.position.set(x, EV1_PCB_TOP + 0.01, z);
    t.name = 'ev1-silk';
    return t;
  };
  group.add(label('EV-1', 4.2, 14.5 * PITCH, 7.6 * PITCH), label('ELECVO 16 MHZ 5 V', 1.4, 14.5 * PITCH, 9.7 * PITCH));
  // Status LEDs (own materials: the simulation drives them).
  const ledMat = (): MeshStandardMaterial => { const m = mats.own(C.ledOff); return m; };
  const mk = (x: number, name: string) => { const m = box(x * PITCH, EV1_PCB_TOP, 3.2 * PITCH, (x + 0.9) * PITCH, EV1_PCB_TOP + 0.8, 3.8 * PITCH, ledMat()); m.name = name; group.add(m); return m.material as MeshStandardMaterial; };
  const l13 = mk(9.5, 'ev1-led-l'), tx = mk(11, 'ev1-led-tx'), rx = mk(12.5, 'ev1-led-rx'), on = mk(21, 'ev1-led-on');
  void rx;
  const setLed = (m: MeshStandardMaterial, lit: string | null, k = 1) => {
    if (lit) { m.color.copy(col(lit)); m.emissive.copy(col(lit)); m.emissiveIntensity = 0.4 + 1.6 * k; } else { m.color.copy(col(C.ledOff)); m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 0; }
  };
  return {
    group,
    update(_st, running, extra) {
      const lv = running ? extra?.boardD13 ?? 0 : 0;
      setLed(l13, lv > 0.5 ? LED_HEX.yellow.on : null, Math.min(1, lv));
      setLed(tx, running && extra?.boardTx ? LED_HEX.yellow.on : null);
      setLed(on, running ? LED_HEX.green.on : null);
      group.userData.l13 = lv > 0.5 ? l13.emissiveIntensity : 0;
    },
    dispose() { for (const m of [l13, tx, rx, on]) m.dispose(); },
  };
}
