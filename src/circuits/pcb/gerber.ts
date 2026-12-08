/**
 * Fabrication output (1.5.0, ADR 0015): Gerber RS-274X layers and an Excellon drill file, written by our own code from
 * the published format descriptions, and a store-only ZIP to download them together. Metric, Gerber format 4.6,
 * absolute coordinates, origin at the board's bottom-left corner (Gerber y grows up; the editor's y grows down).
 * These files are checked in the tests with an independent parser; they have not been checked by a board maker.
 */
import { APP_VERSION } from '../../config';
import { MOUNT_HOLE, connectivity, fpWorld, pourKnockouts, teardrops, viaShape, type Board, type BoardPad, type Connectivity, type Layer, type Shape, type XY } from './board';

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
  circle(at: XY, d: number) { this.use(`C,${f6(d)}`); this.body.push(`${this.xy(at)}D03*`); }
  /** A filled polygon (G36/G37 region). */
  region(pts: XY[]) {
    if (pts.length < 3) return;
    this.body.push('G36*', `${this.xy(pts[0])}D02*`, ...pts.slice(1).map((p) => `${this.xy(p)}D01*`), `${this.xy(pts[0])}D01*`, 'G37*');
  }
  /** A copper shape grown by `grow` (pour knock-outs): round ends for segments, a region with a stroked edge for polygons. */
  shape(sh: Shape, grow: number) {
    if (sh.k === 'cap') {
      const d = 2 * (sh.r + grow);
      if (sh.a[0] === sh.b[0] && sh.a[1] === sh.b[1]) this.circle(sh.a, d); else this.polyline([sh.a, sh.b], d);
    } else { this.region(sh.pts); if (grow > 0) this.polyline([...sh.pts, sh.pts[0]], 2 * grow); }
  }
  polarity(clear: boolean) { this.body.push(clear ? '%LPC*%' : '%LPD*%'); }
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
const fpToWorld = (f: Board['fps'][number], x: number, y: number): XY => fpWorld(f.place, x, y);

export function copperLayer(b: Board, layer: Layer, con: Connectivity = connectivity(b)): string {
  const g = new GerberWriter(layer === 'F' ? 'Copper,L1,Top' : 'Copper,L2,Bot', b);
  const tds = teardrops(b, con);
  // Pours first (dark), then their knock-outs (clear), then every other copper item (dark again).
  const pours = b.pours.filter((bp) => bp.pour.layer === layer && bp.net >= 0 && bp.outline.length >= 3);
  if (pours.length) {
    for (const bp of pours) g.region(bp.outline);
    g.polarity(true);
    for (const bp of pours) for (const k of pourKnockouts(b, bp, (i) => con.trackNet[i], (i) => con.viaNet[i], tds)) g.shape(k.s, k.grow);
    g.polarity(false);
  }
  for (const p of b.pads) if (p.layers.includes(layer)) g.flash(p);
  for (const t of b.pcb.tracks) if (t.layer === layer) g.polyline(t.pts, t.w);
  for (const v of b.vias) g.shape(viaShape(v), 0);
  for (const td of tds) if (td.layer === layer) g.region(td.pts);
  return g.text();
}
export function maskLayer(b: Board, layer: Layer): string {
  const g = new GerberWriter(layer === 'F' ? 'Soldermask,Top' : 'Soldermask,Bot', b);
  // Vias are tented (covered by the mask); every pad on this side is opened.
  for (const p of b.pads) if (p.layers.includes(layer)) g.flash(p, MASK_EXPANSION);
  return g.text();
}
/** Solder paste stencil: surface-mount pads of this side only. */
export function pasteLayer(b: Board, layer: Layer): string {
  const g = new GerberWriter(layer === 'F' ? 'Paste,Top' : 'Paste,Bot', b);
  for (const p of b.pads) if (p.smd && p.layers.includes(layer)) g.flash(p);
  return g.text();
}
export function silkLayer(b: Board, side: Layer = 'F'): string {
  const g = new GerberWriter(side === 'F' ? 'Legend,Top' : 'Legend,Bot', b);
  for (const f of b.fps) {
    if (f.side !== side) continue;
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
/** Excellon drill file: plated through holes (pads and vias), or the non-plated mounting holes; metric, decimal coordinates. */
export function drillFile(b: Board, plated = true): string {
  const holes: [number, XY][] = plated
    ? [...b.pads.filter((p) => p.drill > 0).map((p) => [p.drill, [p.X, p.Y]] as [number, XY]), ...b.vias.map((v) => [v.drill, [v.x, v.y]] as [number, XY])]
    : b.holes.map((q) => [MOUNT_HOLE.drill, q] as [number, XY]);
  const tools = [...new Set(holes.map(([d]) => d))].sort((x, y) => x - y);
  const lines = ['M48', `; Elecvocad ${APP_VERSION} drill file, ${plated ? 'plated' : 'non-plated'} through holes (not verified by a board maker)`, '; FORMAT={-:-/ absolute / metric / decimal}', 'METRIC,TZ'];
  tools.forEach((d, i) => lines.push(`T${i + 1}C${d.toFixed(3)}`));
  lines.push('M95');
  tools.forEach((d, i) => {
    lines.push(`T${i + 1}`);
    for (const [hd, [x, y]] of holes) if (hd === d) lines.push(`X${x.toFixed(3)}Y${(b.pcb.h - y).toFixed(3)}`);
  });
  lines.push('M30', '');
  return lines.join('\n');
}

export interface FabFile { name: string; text: string }
/** The fabrication set. Paste, bottom silkscreen and NPTH files are added only when the board needs them (1.10.0). */
export function fabricationFiles(b: Board, base: string): FabFile[] {
  const con = connectivity(b);
  const smd = (l: Layer) => b.pads.some((p) => p.smd && p.layers.includes(l));
  return [
    { name: `${base}-F_Cu.gbr`, text: copperLayer(b, 'F', con) },
    { name: `${base}-B_Cu.gbr`, text: copperLayer(b, 'B', con) },
    { name: `${base}-F_Mask.gbr`, text: maskLayer(b, 'F') },
    { name: `${base}-B_Mask.gbr`, text: maskLayer(b, 'B') },
    ...(smd('F') ? [{ name: `${base}-F_Paste.gbr`, text: pasteLayer(b, 'F') }] : []),
    ...(smd('B') ? [{ name: `${base}-B_Paste.gbr`, text: pasteLayer(b, 'B') }] : []),
    { name: `${base}-F_Silkscreen.gbr`, text: silkLayer(b, 'F') },
    ...(b.fps.some((f) => f.side === 'B') ? [{ name: `${base}-B_Silkscreen.gbr`, text: silkLayer(b, 'B') }] : []),
    { name: `${base}-Edge_Cuts.gbr`, text: outlineLayer(b) },
    { name: `${base}-PTH.drl`, text: drillFile(b) },
    ...(b.holes.length ? [{ name: `${base}-NPTH.drl`, text: drillFile(b, false) }] : []),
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
