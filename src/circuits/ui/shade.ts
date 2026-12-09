/**
 * Volume for the breadboard drawings (1.11.1): a few shared gradients of light and shadow, laid at low opacity over
 * a copy of a part's body. Own procedural style; colours come from the theme (`C.shine`, `C.shade`). The gradients live
 * once in the canvas `<defs>` (`partDefs`), in object-bounding-box units, so one id serves every part of any size.
 */
import { C } from '../colors';
import { s } from './svg';

/** `x`: cylinder lying along x (resistor, diode); `y`: standing cylinder (electrolytic can, LED); `dome`: disc or
 *  rounded top lit from the upper left; `flat`: moulded flat face. */
export type ShadeKind = 'x' | 'y' | 'dome' | 'flat';

type Stop = [offset: number, light: boolean, opacity: number];
const CYL: Stop[] = [[0, false, 0.28], [0.14, true, 0.1], [0.26, true, 0.42], [0.4, true, 0.08], [0.62, false, 0], [0.86, false, 0.16], [1, false, 0.34]];
const FLAT: Stop[] = [[0, true, 0.22], [0.45, true, 0], [1, false, 0.22]];
const DOME: Stop[] = [[0, true, 0.55], [0.3, true, 0.12], [0.62, false, 0], [0.9, false, 0.18], [1, false, 0.32]];

const stops = (list: Stop[]) => list.map(([o, light, a]) => s('stop', { offset: o, 'stop-color': light ? C.shine : C.shade, 'stop-opacity': a }));

/** The gradient elements for the canvas `<defs>`. Rebuild them when the theme changes. */
export function partDefs(): SVGElement[] {
  return [
    s('linearGradient', { id: 'cx-sh-x', x1: 0, y1: 0, x2: 0, y2: 1 }, ...stops(CYL)),
    s('linearGradient', { id: 'cx-sh-y', x1: 0, y1: 0, x2: 1, y2: 0 }, ...stops(CYL)),
    s('linearGradient', { id: 'cx-sh-flat', x1: 0, y1: 0, x2: 1, y2: 1 }, ...stops(FLAT)),
    s('radialGradient', { id: 'cx-sh-dome', cx: 0.36, cy: 0.32, r: 0.78, fx: 0.32, fy: 0.26 }, ...stops(DOME)),
  ];
}

/** A copy of `body`'s outline painted with the `kind` gradient: append it after the body (and after any print on it). */
export function shadeOver(body: SVGElement, kind: ShadeKind): SVGElement {
  const o = body.cloneNode(false) as SVGElement;
  for (const a of ['class', 'stroke', 'stroke-width', 'data-pin', 'data-name', 'opacity', 'fill-opacity']) o.removeAttribute(a);
  o.setAttribute('fill', `url(#cx-sh-${kind})`);
  o.setAttribute('pointer-events', 'none');
  o.setAttribute('data-shade', kind);
  return o;
}
