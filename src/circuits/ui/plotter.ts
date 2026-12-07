/**
 * Serial plotter: reads the numbers of each complete serial line and draws them as series over the last
 * PLOT_POINTS lines, with automatic vertical scale. A line holds values separated by spaces, commas, tabs or
 * semicolons; a value may carry a label (`temp:23.5`). Unlabelled values are named by position (1, 2, …).
 */
import { C } from '../colors';
import { s } from './svg';

export const PLOT_POINTS = 300;
export const PLOT_MAX_SERIES = 6;

/** Parse one serial line into [label, value] pairs (empty if it holds no number). */
export function parsePlotLine(line: string): [string, number][] {
  const out: [string, number][] = [];
  let i = 0;
  for (const tok of line.trim().split(/[\s,;]+/)) {
    if (!tok) continue;
    const m = tok.match(/^(?:([^:=]+)[:=])?(-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)$/);
    if (!m) continue;
    i++;
    out.push([m[1] ?? String(i), Number(m[2])]);
  }
  return out.slice(0, PLOT_MAX_SERIES);
}

export class SerialPlotter {
  /** Values per series label, oldest first; a series missing from a line repeats NaN (a gap). */
  readonly series = new Map<string, number[]>();
  count = 0;
  private partial = '';

  feed(text: string) {
    for (const ch of text) {
      if (ch === '\r') continue;
      if (ch === '\n') { this.line(this.partial); this.partial = ''; } else this.partial += ch;
    }
  }
  line(l: string) {
    const vals = parsePlotLine(l);
    if (!vals.length) return;
    for (const [k] of vals) if (!this.series.has(k) && this.series.size < PLOT_MAX_SERIES) this.series.set(k, new Array(Math.min(this.count, PLOT_POINTS)).fill(NaN));
    const got = new Map(vals);
    for (const [k, arr] of this.series) { arr.push(got.get(k) ?? NaN); if (arr.length > PLOT_POINTS) arr.shift(); }
    this.count++;
  }
  clear() { this.series.clear(); this.count = 0; this.partial = ''; }

  /** Draw into an SVG of viewBox 0 0 100 60 (axis labels on the left). */
  render(svg: SVGSVGElement, colors: string[]) {
    svg.replaceChildren();
    const W = 100, H = 60, L = 12, T = 3, B = 4;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.append(s('rect', { x: 0, y: 0, width: W, height: H, fill: C.serialBg }));
    let lo = Infinity, hi = -Infinity;
    for (const a of this.series.values()) for (const v of a) if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (!Number.isFinite(lo)) { lo = -1; hi = 1; }
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    for (let k = 0; k <= 4; k++) {
      const v = lo + ((hi - lo) * k) / 4, yy = y(v);
      svg.append(s('line', { x1: L, y1: yy, x2: W, y2: yy, stroke: C.serialMuted, 'stroke-width': 0.1, opacity: 0.5 }));
      svg.append(s('text', { x: L - 1, y: yy + 1, 'font-size': 2.6, fill: C.serialMuted, 'text-anchor': 'end', 'font-family': 'ui-monospace, monospace' }, fmtNum(v)));
    }
    const n = PLOT_POINTS, x = (i: number, len: number) => L + ((W - L) * (n - len + i)) / (n - 1);
    let si = 0, lx = L + 1;
    for (const [name, arr] of this.series) {
      const color = colors[si % colors.length];
      let d = '', pen = false;
      arr.forEach((v, i) => { if (!Number.isFinite(v)) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i, arr.length).toFixed(2)},${y(v).toFixed(2)}`; pen = true; });
      svg.append(s('path', { class: 'cx-plot-line', 'data-series': name, d, fill: 'none', stroke: color, 'stroke-width': 0.5, 'stroke-linejoin': 'round' }));
      const last = [...arr].reverse().find((v) => Number.isFinite(v));
      const t = `${name}${last !== undefined ? ` ${fmtNum(last)}` : ''}`;
      svg.append(s('rect', { x: lx, y: 0.6, width: 1.8, height: 1.8, fill: color }), s('text', { x: lx + 2.4, y: 2.3, 'font-size': 2.4, fill: C.serialText, 'font-family': 'ui-monospace, monospace' }, t));
      lx += 4 + t.length * 1.5;
      si++;
    }
    svg.dataset.series = String(this.series.size);
    svg.dataset.points = String(this.count);
  }
}

function fmtNum(v: number): string {
  const a = Math.abs(v);
  if (a >= 1000 || (a > 0 && a < 0.01)) return v.toExponential(1);
  return String(+v.toFixed(a >= 100 ? 0 : a >= 10 ? 1 : 2));
}
