/**
 * SVG for laser cutting (1.9.0): outlines as hairline paths in millimetres, red = cut, no fill, one path per
 * part. Parts can keep their places (top view) or be laid out in a row with a gap, which is what a cutter needs
 * for several flat parts. Outlines come from the projection of each part or from a slice at a height.
 */
import { LASER_COLORS } from '../theme/tokens';

export type Poly = [number, number][];
export interface LaserPart { name: string; polys: Poly[] }
export interface LaserOptions {
  /** 'place' keeps the top-view positions; 'row' lines parts up left to right. */
  layout: 'place' | 'row';
  /** Gap between parts in a row and margin round the drawing, mm. */
  gap: number;
  /** Stroke width in mm (cutters read a hairline as "cut"). */
  stroke: number;
}
export const LASER_DEFAULT: LaserOptions = { layout: 'row', gap: 3, stroke: 0.01 };

interface Bounds { minX: number; minY: number; maxX: number; maxY: number }
export function polysBounds(polys: Poly[]): Bounds | null {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of polys) for (const [x, y] of p) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
}

const xmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Laid-out parts: each part's offset so it sits in the drawing (y grows downwards, top view flipped). */
export function layoutParts(parts: LaserPart[], opts: LaserOptions): { offsets: [number, number][]; width: number; height: number } {
  const bs = parts.map((p) => polysBounds(p.polys));
  const g = opts.gap;
  if (opts.layout === 'place') {
    const all = polysBounds(parts.flatMap((p) => p.polys));
    if (!all) return { offsets: parts.map(() => [0, 0]), width: 0, height: 0 };
    // x' = x − minX + gap, y' = maxY − y + gap: same offset for every part.
    return { offsets: parts.map(() => [g - all.minX, all.maxY + g]), width: all.maxX - all.minX + 2 * g, height: all.maxY - all.minY + 2 * g };
  }
  let x = g, h = 0;
  const offsets: [number, number][] = [];
  for (const b of bs) {
    if (!b) { offsets.push([0, 0]); continue; }
    offsets.push([x - b.minX, b.maxY + g]);
    x += b.maxX - b.minX + g;
    h = Math.max(h, b.maxY - b.minY);
  }
  return { offsets, width: x, height: h + 2 * g };
}

export function laserSvg(parts: LaserPart[], opts: LaserOptions = LASER_DEFAULT): string {
  const used = parts.filter((p) => p.polys.some((q) => q.length >= 3));
  const { offsets, width, height } = layoutParts(used, opts);
  const f = (n: number) => String(+n.toFixed(4));
  const paths = used.map((p, i) => {
    const [ox, oy] = offsets[i];
    const d = p.polys.filter((q) => q.length >= 3).map((q) => 'M' + q.map(([x, y]) => `${f(x + ox)} ${f(oy - y)}`).join(' L') + ' Z').join(' ');
    return `  <path id="part-${i + 1}" data-name="${xmlEsc(p.name)}" d="${d}" fill="none" stroke="${LASER_COLORS.cut}" stroke-width="${f(opts.stroke)}"/>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f(width)}mm" height="${f(height)}mm" viewBox="0 0 ${f(width)} ${f(height)}">\n${paths.join('\n')}\n</svg>\n`;
}
