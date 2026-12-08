/**
 * Fabrication output (1.5.0, ADR 0015): Gerber RS-274X layers and an Excellon drill file, written by our own code from
 * the published format descriptions, and a store-only ZIP to download them together. Metric, Gerber format 4.6,
 * absolute coordinates, origin at the board's bottom-left corner (Gerber y grows up; the editor's y grows down).
 * These files are checked in the tests with an independent parser; they have not been checked by a board maker.
 */
import { APP_VERSION } from '../../config';
import type { Board, BoardPad, Layer, XY } from './board';

export const MASK_EXPANSION = 0.1;
export const SILK_WIDTH = 0.15;
export const EDGE_WIDTH = 0.1;

const f6 = (v: number) => v.toFixed(6);
const coord = (v: number) => String(Math.round(v * 1e6));

class GerberWriter {
  private aps = new Map<string, number>();
  private body: string[] = [];
  private current = -1;
  constructor(private func: string, private board: Board) {}
  private ap(def: string): number {
    let c = this.aps.get(def);
    if (c === undefined) { c = 10 + this.aps.size; this.aps.set(def, c); }
    return c;
  }
  private use(def: string) { const c = this.ap(def); if (c !== this.current) { this.body.push(`D${c}*`); this.current = c; } }
  private xy(p: XY) { return `X${coord(p[0])}Y${coord(this.board.pcb.h - p[1])}`; }
  flash(pad: BoardPad, grow = 0) {
    const w = pad.W + 2 * grow, h = pad.H + 2 * grow;
    const def = pad.shape === 'rect' ? `R,${f6(w)}X${f6(h)}` : pad.shape === 'oval' && w !== h ? `O,${f6(w)}X${f6(h)}` : `C,${f6(w)}`;
    this.use(def);
    this.body.push(`${this.xy([pad.X, pad.Y])}D03*`);
  }
  polyline(pts: XY[], width: number) {
    if (pts.length < 2) return;
    this.use(`C,${f6(width)}`);
    this.body.push(`${this.xy(pts[0])}D02*`);
    for (const p of pts.slice(1)) this.body.push(`${this.xy(p)}D01*`);
  }
  text(): string {
    const head = [
      `G04 Elecvocad ${APP_VERSION} PCB export (not verified by a board maker)*`,
      `%TF.GenerationSoftware,Elecvocad,PCB,${APP_VERSION}*%`,
      `%TF.FileFunction,${this.func}*%`,
      '%TF.FilePolarity,Positive*%',
      '%FSLAX46Y46*%',
      '%MOMM*%',
      ...[...this.aps].map(([def, c]) => `%ADD${c}${def}*%`),
      '%LPD*%',
      'G01*',
    ];
    return [...head, ...this.body, 'M02*', ''].join('\n');
  }
}

function circlePts(cx: number, cy: number, r: number, n = 36): XY[] {
  return Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n)] as XY);
}
function fpToWorld(f: Board['fps'][number], x: number, y: number): XY {
  const [dx, dy] = rot(x, y, f.place.rot);
  return [f.place.x + dx, f.place.y + dy];
}
function rot(x: number, y: number, r: number): XY {
  switch (r) { case 90: return [-y, x]; case 180: return [-x, -y]; case 270: return [y, -x]; default: return [x, y]; }
}

export function copperLayer(b: Board, layer: Layer): string {
  const g = new GerberWriter(layer === 'F' ? 'Copper,L1,Top' : 'Copper,L2,Bot', b);
  for (const p of b.pads) g.flash(p);
  for (const t of b.pcb.tracks) if (t.layer === layer) g.polyline(t.pts, t.w);
  return g.text();
}
export function maskLayer(b: Board, layer: Layer): string {
  const g = new GerberWriter(layer === 'F' ? 'Soldermask,Top' : 'Soldermask,Bot', b);
  for (const p of b.pads) g.flash(p, MASK_EXPANSION);
  return g.text();
}
export function silkLayer(b: Board): string {
  const g = new GerberWriter('Legend,Top', b);
  for (const f of b.fps) {
    for (const [x1, y1, x2, y2] of f.fp.lines) g.polyline([fpToWorld(f, x1, y1), fpToWorld(f, x2, y2)], SILK_WIDTH);
    for (const [cx, cy, r] of f.fp.circles) { const [X, Y] = fpToWorld(f, cx, cy); g.polyline(circlePts(X, Y, r), SILK_WIDTH); }
  }
  return g.text();
}
export function outlineLayer(b: Board): string {
  const g = new GerberWriter('Profile,NP', b);
  const { w, h } = b.pcb;
  g.polyline([[0, 0], [w, 0], [w, h], [0, h], [0, 0]], EDGE_WIDTH);
  return g.text();
}
/** Excellon drill file: plated through holes, metric, decimal coordinates; tools by diameter. */
export function drillFile(b: Board): string {
  const tools = [...new Set(b.pads.map((p) => p.drill))].sort((x, y) => x - y);
  const lines = ['M48', `; Elecvocad ${APP_VERSION} drill file, plated through holes (not verified by a board maker)`, '; FORMAT={-:-/ absolute / metric / decimal}', 'METRIC,TZ'];
  tools.forEach((d, i) => lines.push(`T${i + 1}C${d.toFixed(3)}`));
  lines.push('M95');
  tools.forEach((d, i) => {
    lines.push(`T${i + 1}`);
    for (const p of b.pads) if (p.drill === d) lines.push(`X${p.X.toFixed(3)}Y${(b.pcb.h - p.Y).toFixed(3)}`);
  });
  lines.push('M30', '');
  return lines.join('\n');
}

export interface FabFile { name: string; text: string }
export function fabricationFiles(b: Board, base: string): FabFile[] {
  return [
    { name: `${base}-F_Cu.gbr`, text: copperLayer(b, 'F') },
    { name: `${base}-B_Cu.gbr`, text: copperLayer(b, 'B') },
    { name: `${base}-F_Mask.gbr`, text: maskLayer(b, 'F') },
    { name: `${base}-B_Mask.gbr`, text: maskLayer(b, 'B') },
    { name: `${base}-F_Silkscreen.gbr`, text: silkLayer(b) },
    { name: `${base}-Edge_Cuts.gbr`, text: outlineLayer(b) },
    { name: `${base}-PTH.drl`, text: drillFile(b) },
  ];
}

// ------------------------------------------------------------------ ZIP (store only, no compression)
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** A ZIP archive with the files stored uncompressed (fixed 1980-01-01 date so the output is reproducible). */
export function zipStore(files: FabFile[]): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0, true); local.setUint16(8, 0, true);
    local.setUint16(10, 0, true); local.setUint16(12, 0x21, true); local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true); local.setUint32(22, data.length, true); local.setUint16(26, name.length, true); local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0, true); cd.setUint16(10, 0, true);
    cd.setUint16(12, 0, true); cd.setUint16(14, 0x21, true); cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true); cd.setUint16(30, 0, true); cd.setUint16(32, 0, true); cd.setUint16(34, 0, true); cd.setUint16(36, 0, true);
    cd.setUint32(38, 0, true); cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, a) => s + a.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, a) => s + a.length, 0));
  let o = 0;
  for (const a of all) { out.set(a, o); o += a.length; }
  return out;
}
