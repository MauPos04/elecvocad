/**
 * Procedural models for the 1.3.0 parts: the character LCD module (board on its 16-pin header, black bezel,
 * glass that follows the backlight and shows the characters through a canvas texture) and the ultrasonic
 * sensor (board with two transducer cans). Sizes are the common module outlines; colours come from the theme.
 */
import { CanvasTexture, Group, Mesh, MeshStandardMaterial, NearestFilter, PlaneGeometry } from 'three';
import { bodyOf, pinsOf } from '../../circuits/catalog';
import type { CPart } from '../../circuits/model';
import { glyphRows, lcdSize } from '../../circuits/sim/hd44780';
import { C, col } from '../colors3d';
import { PITCH } from '../layout';
import type { BuildCtx, PartModel } from './types';
import { box, cyl } from './util';

export function lcdModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const metal = mats.get(C.metal, 'metal');
  for (const q of pinsOf(part)) group.add(cyl(q.at[0] * PITCH, -2, q.at[1] * PITCH, 0.3, 10.5, metal, 6));
  const [x0, z0, x1, z1] = bodyOf(part).map((v) => v * PITCH);
  const pcb = box(x0, 8.5, z0, x1, 10.1, z1, mats.get(C.boardPcb, 'matte'));
  pcb.name = 'lcd-pcb';
  group.add(pcb);
  const { cols, rows } = lcdSize(part.props.size);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2 - 0.6 * PITCH;
  const tw = cols * 1.4 * PITCH, th = rows * 2.3 * PITCH;
  group.add(box(cx - tw / 2 - 4, 10.1, cz - th / 2 - 3.8, cx + tw / 2 + 4, 16, cz + th / 2 + 3.8, mats.get(C.boardChip, 'plastic')));
  const green = String(part.props.backlight ?? 'blue') === 'green';
  const lit = green ? C.lcdGreenLit : C.lcdBlueLit, dim = green ? C.lcdGreenDim : C.lcdBlueDim, inkCss = green ? C.lcdGreenInk : C.lcdBlueInk;
  const glassMat = new MeshStandardMaterial({ color: col(dim), roughness: 0.25, metalness: 0 });
  const glass = new Mesh(new PlaneGeometry(tw + 3.5, th + 3), glassMat);
  glass.rotation.x = -Math.PI / 2;
  glass.position.set(cx, 16.02, cz);
  glass.name = 'lcd-glass';
  group.add(glass);
  // Characters: a small canvas (6 × 9 px per cell) used as an emissive map; not available without a DOM (tests).
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  let tex: CanvasTexture | null = null;
  if (canvas) {
    canvas.width = cols * 6 + 4; canvas.height = rows * 10 + 4;
    tex = new CanvasTexture(canvas);
    tex.magFilter = NearestFilter;
    const textMat = new MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, metalness: 0 });
    const text = new Mesh(new PlaneGeometry(tw + 1.6, th + 1.4), textMat);
    text.rotation.x = -Math.PI / 2;
    text.position.set(cx, 16.05, cz);
    text.name = 'lcd-text';
    group.add(text);
  }
  let last = '';
  const paint = (codes: number[], cgram: number[], contrast: number) => {
    const key = codes.join(',') + '|' + cgram.join(',') + '|' + contrast.toFixed(2);
    if (key === last || !canvas || !tex) return;
    last = key;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = inkCss;
    ctx.globalAlpha = Math.max(0.05, contrast);
    codes.forEach((code, i) => {
      const r = Math.floor(i / cols), c = i % cols;
      glyphRows(code, cgram).forEach((bits, y) => { for (let x = 0; x < 5; x++) if (bits & (16 >> x)) ctx.fillRect(2 + c * 6 + x, 2 + r * 10 + y, 1, 1); });
    });
    tex.needsUpdate = true;
  };
  return {
    group,
    update(st, running) {
      const bl = running && (st?.brightness ?? 0) > 0.1;
      glassMat.color.copy(col(bl ? lit : dim));
      glassMat.emissive.copy(col(bl ? lit : dim));
      glassMat.emissiveIntensity = bl ? 0.35 : 0;
      const v = running ? st?.lcd?.view : undefined;
      const on = !!(v && st?.lcd?.powered && v.on);
      paint(on && v ? v.codes : [], v?.cgram ?? [], st?.lcd?.contrast ?? 1);
      group.userData.lcdOn = on;
    },
    dispose() { glassMat.dispose(); tex?.dispose(); },
  };
}

export function ultrasonicModel(part: CPart, { mats }: BuildCtx): PartModel {
  const group = new Group();
  const metal = mats.get(C.metal, 'metal');
  for (const q of pinsOf(part)) group.add(cyl(q.at[0] * PITCH, -2, q.at[1] * PITCH, 0.3, 4, metal, 6));
  const [x0, z0, x1, z1] = bodyOf(part).map((v) => v * PITCH);
  // Board stands on its edge facing −z like the module plugged into a breadboard, approximated as a flat board here.
  const pcb = box(x0, 2, z0, x1, 3.6, z1, mats.get(C.boardPcb, 'matte'));
  pcb.name = 'sonar-pcb';
  group.add(pcb);
  for (const x of [-2.6, 5.6]) {
    const can = cyl(x * PITCH, 3.6, -4.3 * PITCH, 8, 12, mats.get(C.metal, 'metal'), 24);
    can.name = 'sonar-can';
    group.add(can, cyl(x * PITCH, 15.6, -4.3 * PITCH, 6.2, 0.1, mats.get(C.metalDark, 'matte'), 24));
  }
  return { group, update(st, running) { group.userData.echo = running && !!st?.echo; group.userData.dist = st?.dist; } };
}
