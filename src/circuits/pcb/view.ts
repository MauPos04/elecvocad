/**
 * PCB view (1.5.0, ADR 0015): the circuit's footprints on a rectangular board, drawn in millimetres in an SVG.
 * Footprints are dragged on the 1.27 mm grid and rotated with R; tracks are drawn point by point on the top or bottom
 * copper (L switches); the ratsnest and the DRC markers are derived from the circuit's netlist on every change.
 * Every edit goes through the circuit store, so it is undoable and saved with the project.
 * 1.10.0 (ADR 0020): vias, copper pours, keep-out areas, teardrops, mounting holes, parts on the bottom side, the
 * autorouter, a 3D board view, pick-and-place and IPC-D-356 files and an enclosure from the board outline.
 */
import { C } from '../colors';
import { ct, type CKey } from '../i18n';
import type { CircuitStore } from '../store';
import type { CircuitDoc, Rot } from '../model';
import { newId } from '../model';
import { s } from '../ui/svg';
import { h, download } from '../../ui/dom';
import {
  BOARD_MAX, BOARD_MIN, MOUNT_HOLE, TRACK_WIDTHS, VIA_DEFAULT, buildBoard, connectivity, contains, drc, emptyPcb, fpWorld, inPoly, padShape, pourKnockouts, ptSeg, snap, teardrops, withPlacements,
  type Board, type BoardPad, type Connectivity, type DrcItem, type Layer, type NetAnchor, type PcbDoc, type Teardrop, type XY,
} from './board';
import { autoroute, type AutorouteResult } from './autoroute';
import { ipcD356, pickPlaceCsv } from './fab';
import { fabricationFiles, zipStore } from './gerber';
import type { PcbBoard3dView } from './view3d';

export type PcbTool = 'select' | 'route' | 'via' | 'pour' | 'keepout';
interface PcbSel { fp: string | null; track: string | null; via: string | null; pour: string | null; keepout: string | null }
const NO_SEL: PcbSel = { fp: null, track: null, via: null, pour: null, keepout: null };

export interface PcbHost {
  /** False (and a message shown) while the simulation runs: the document is locked. */
  guard(): boolean;
  toast(msg: string): void;
  /** ASCII base name for exported files. */
  fileBase(): string;
}

type Drag =
  | { kind: 'fp'; key: string; sx: number; sy: number; ox: number; oy: number; dx: number; dy: number; moved: boolean }
  | { kind: 'pan'; sx: number; sy: number; cx: number; cy: number };

/** The board for a document: its stored PCB (or a new one) with every footprint placed. */
export function boardOf(doc: CircuitDoc): Board { return buildBoard(doc, withPlacements(doc, doc.pcb ?? emptyPcb())); }

const fmt = (v: number) => String(Math.round(v * 100) / 100);
/** Half the placement grid: vias and pour corners snap to it. */
const PCB_HALF = 0.635;

export class PcbView {
  readonly el: HTMLElement;
  private svg: SVGSVGElement;
  private world: SVGGElement;
  private panel: HTMLElement;
  private cam = { cx: 30, cy: 20, s: 8 };
  tool: PcbTool = 'select';
  layer: Layer = 'F';
  width = 0.5;
  sel: PcbSel = { ...NO_SEL };
  /** First corner of a pour or keep-out being drawn. */
  private corner: XY | null = null;
  private cornerEl: SVGRectElement | null = null;
  /** Net for the next pour (a pad that names it); the net with most pads when unset. */
  pourNet: NetAnchor | null = null;
  mode: '2d' | '3d' = '2d';
  private view3d: PcbBoard3dView | null = null;
  private host3d: HTMLElement;
  tds: Teardrop[] = [];
  lastAutoroute: AutorouteResult | null = null;
  private drag: Drag | null = null;
  private route: { pts: XY[]; layer: Layer } | null = null;
  private mouse: XY = [0, 0];
  private fitted = false;
  private shown = false;
  board!: Board;
  con!: Connectivity;
  items: DrcItem[] = [];
  private fpGroups = new Map<string, SVGGElement>();
  private preview: SVGPathElement | null = null;
  /** Milliseconds the last full redraw took (board, connectivity, DRC and SVG). */
  lastRenderMs = 0;

  constructor(private store: CircuitStore, private host: PcbHost) {
    this.svg = s('svg', { class: 'cx-pcb-svg', 'data-testid': 'pcb-svg', role: 'application', 'aria-label': ct('pcbLabel'), tabindex: 0 }) as SVGSVGElement;
    this.world = s('g', {});
    this.svg.append(this.world);
    this.panel = h('aside', { class: 'cx-pcb-panel', 'data-testid': 'pcb-panel', 'aria-label': ct('pcbBoard') });
    this.host3d = h('div', { class: 'cx-pcb3d-host', hidden: true });
    this.el = h('div', { class: 'cx-pcbhost', 'data-testid': 'cx-pcb', hidden: true },
      this.svg as unknown as Node, this.host3d, this.panel,
      h('div', { class: 'cx-3d-note cx-pcb-note', 'data-testid': 'pcb-hint' }, ct('pcbHelp')));
    this.bind();
  }

  // ---------------------------------------------------------------- visibility and camera
  setVisible(v: boolean) {
    this.shown = v;
    this.el.hidden = !v;
    if (v) { this.render(); requestAnimationFrame(() => { if (!this.fitted) this.fit(); else this.applyCam(); }); }
    else { this.cancelRoute(); this.cancelCorner(); }
  }
  get visible() { return this.shown; }
  private applyCam() {
    const r = this.svg.getBoundingClientRect();
    const w = (r.width || 800) / this.cam.s, hh = (r.height || 600) / this.cam.s;
    this.svg.setAttribute('viewBox', `${this.cam.cx - w / 2} ${this.cam.cy - hh / 2} ${w} ${hh}`);
  }
  fit() {
    const r = this.svg.getBoundingClientRect();
    if (!r.width || !this.board) { this.applyCam(); return; }
    const { w, h: bh } = this.board.pcb;
    let x0 = 0, y0 = 0, x1 = w, y1 = bh;
    for (const f of this.board.fps) { x0 = Math.min(x0, f.box[0]); y0 = Math.min(y0, f.box[1]); x1 = Math.max(x1, f.box[2]); y1 = Math.max(y1, f.box[3]); }
    const panelW = this.panel.getBoundingClientRect().width + 16;
    const m = 4, availW = Math.max(120, r.width - panelW);
    this.cam.s = Math.min(60, Math.max(1, Math.min(availW / (x1 - x0 + 2 * m), r.height / (y1 - y0 + 2 * m))));
    // Centre the board in the space left of the side panel.
    this.cam.cx = (x0 + x1) / 2 + panelW / 2 / this.cam.s;
    this.cam.cy = (y0 + y1) / 2;
    this.fitted = true;
    this.applyCam();
  }
  zoomBy(f: number, clientX?: number, clientY?: number) {
    const r = this.svg.getBoundingClientRect();
    const px = clientX ?? r.left + r.width / 2, py = clientY ?? r.top + r.height / 2;
    const [wx, wy] = this.toWorld(px, py);
    this.cam.s = Math.min(80, Math.max(0.5, this.cam.s * f));
    this.cam.cx = wx - (px - r.left - r.width / 2) / this.cam.s;
    this.cam.cy = wy - (py - r.top - r.height / 2) / this.cam.s;
    this.applyCam();
  }
  get zoomPct() { return Math.round((this.cam.s / 8) * 100); }
  toWorld(clientX: number, clientY: number): XY {
    const r = this.svg.getBoundingClientRect();
    return [this.cam.cx + (clientX - r.left - r.width / 2) / this.cam.s, this.cam.cy + (clientY - r.top - r.height / 2) / this.cam.s];
  }
  toScreen(x: number, y: number) {
    const r = this.svg.getBoundingClientRect();
    return { x: r.left + r.width / 2 + (x - this.cam.cx) * this.cam.s, y: r.top + r.height / 2 + (y - this.cam.cy) * this.cam.s };
  }

  // ---------------------------------------------------------------- edits (all through the store)
  private commit(label: string, f: (p: PcbDoc) => PcbDoc): boolean {
    if (!this.host.guard()) return false;
    return this.store.run(label, (d) => {
      const cur = withPlacements(d, d.pcb ?? emptyPcb());
      const next = f(cur);
      return next === cur ? d : { ...d, pcb: next };
    });
  }
  moveFootprint(key: string, x: number, y: number) {
    this.commit(ct('pcbSelFp'), (p) => {
      const o = p.place[key];
      if (!o || (o.x === snap(x) && o.y === snap(y))) return p;
      return { ...p, place: { ...p.place, [key]: { ...o, x: snap(x), y: snap(y) } } };
    });
  }
  rotateFootprint(key: string) {
    this.commit(ct('pcbRotate'), (p) => {
      const o = p.place[key];
      if (!o) return p;
      return { ...p, place: { ...p.place, [key]: { ...o, rot: ((o.rot + 90) % 360) as Rot } } };
    });
  }
  setSize(w: number, hh: number) {
    if (!(w >= BOARD_MIN && w <= BOARD_MAX && hh >= BOARD_MIN && hh <= BOARD_MAX)) { this.host.toast(ct('pcbBadSize', BOARD_MIN, BOARD_MAX)); this.render(); return; }
    this.commit(ct('pcbBoard'), (p) => (p.w === w && p.h === hh ? p : { ...p, w, h: hh }));
  }
  addTrack(pts: XY[], layer: Layer, w: number): string | null {
    const clean = pts.filter((q, i) => i === 0 || q[0] !== pts[i - 1][0] || q[1] !== pts[i - 1][1]);
    if (clean.length < 2) return null;
    const id = newId('tk');
    this.commit(ct('pcbSelTrack'), (p) => ({ ...p, tracks: [...p.tracks, { id, layer, w, pts: clean }] }));
    return id;
  }
  deleteTrack(id: string) {
    this.commit(ct('pcbDelete'), (p) => (p.tracks.some((t) => t.id === id) ? { ...p, tracks: p.tracks.filter((t) => t.id !== id) } : p));
    if (this.sel.track === id) this.sel.track = null;
  }
  setTrackWidth(id: string, w: number) {
    this.commit(ct('pcbWidth'), (p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, w } : t)) }));
  }
  setTrackLayer(id: string, layer: Layer) {
    this.commit(ct('pcbLayer'), (p) => ({ ...p, tracks: p.tracks.map((t) => (t.id === id ? { ...t, layer } : t)) }));
  }
  addVia(x: number, y: number): string {
    const id = newId('via');
    this.commit(ct('pcbToolVia'), (p) => ({ ...p, vias: [...(p.vias ?? []), { id, x: snap(x, PCB_HALF), y: snap(y, PCB_HALF), ...VIA_DEFAULT }] }));
    return id;
  }
  deleteVia(id: string) { this.commit(ct('pcbDelete'), (p) => ({ ...p, vias: (p.vias ?? []).filter((v) => v.id !== id) })); if (this.sel.via === id) this.sel.via = null; }
  /** The net a new pour takes: the chosen one if its pad still exists, else the net with most pads (usually ground). */
  defaultPourNet(): NetAnchor | null {
    const b = this.board ?? boardOf(this.store.doc);
    if (this.pourNet && b.pads.some((p) => p.key === this.pourNet!.key && p.pin === this.pourNet!.pin)) return this.pourNet;
    const count = new Map<number, number>();
    for (const p of b.pads) if (p.net >= 0) count.set(p.net, (count.get(p.net) ?? 0) + 1);
    const best = [...count].sort((a, c) => c[1] - a[1])[0];
    const pad = best ? b.pads.find((p) => p.net === best[0]) : null;
    return pad ? { key: pad.key, pin: pad.pin } : null;
  }
  addPour(a: XY, c: XY, layer: Layer = this.layer, net: NetAnchor | null = this.defaultPourNet()): string | null {
    if (!net) { this.host.toast(ct('pcbEmpty')); return null; }
    const id = newId('pour');
    const [x0, x1] = [Math.min(a[0], c[0]), Math.max(a[0], c[0])], [y0, y1] = [Math.min(a[1], c[1]), Math.max(a[1], c[1])];
    if (x1 - x0 < 1 || y1 - y0 < 1) return null;
    this.commit(ct('pcbPour'), (p) => ({ ...p, pours: [...(p.pours ?? []), { id, layer, net, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] }] }));
    return id;
  }
  setPourNet(id: string, net: NetAnchor) { this.pourNet = net; this.commit(ct('pcbPourNet'), (p) => ({ ...p, pours: (p.pours ?? []).map((q) => (q.id === id ? { ...q, net } : q)) })); }
  setPourLayer(id: string, layer: Layer) { this.commit(ct('pcbLayer'), (p) => ({ ...p, pours: (p.pours ?? []).map((q) => (q.id === id ? { ...q, layer } : q)) })); }
  deletePour(id: string) { this.commit(ct('pcbDelete'), (p) => ({ ...p, pours: (p.pours ?? []).filter((q) => q.id !== id) })); if (this.sel.pour === id) this.sel.pour = null; }
  addKeepout(a: XY, c: XY): string | null {
    const id = newId('ko');
    const [x0, x1] = [Math.min(a[0], c[0]), Math.max(a[0], c[0])], [y0, y1] = [Math.min(a[1], c[1]), Math.max(a[1], c[1])];
    if (x1 - x0 < 0.5 || y1 - y0 < 0.5) return null;
    this.commit(ct('pcbKeepout'), (p) => ({ ...p, keepouts: [...(p.keepouts ?? []), { id, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], layers: ['F', 'B'], tracks: true, vias: true, pours: true }] }));
    return id;
  }
  deleteKeepout(id: string) { this.commit(ct('pcbDelete'), (p) => ({ ...p, keepouts: (p.keepouts ?? []).filter((k) => k.id !== id) })); if (this.sel.keepout === id) this.sel.keepout = null; }
  /** Put a footprint on the other side of the board (mirrored). */
  flipFootprint(key: string) {
    this.commit(ct('pcbFlip'), (p) => {
      const o = p.place[key];
      if (!o) return p;
      return { ...p, place: { ...p.place, [key]: { ...o, side: o.side === 'B' ? 'F' : 'B' } } };
    });
  }
  setOption(key: 'teardrops' | 'mountHoles', v: boolean) { this.commit(ct(key === 'teardrops' ? 'pcbTeardrops' : 'pcbMountHoles'), (p) => (!!p[key] === v ? p : { ...p, [key]: v })); }
  /** Route every connection left in the ratsnest with the current track width; one undo step. */
  runAutoroute(): AutorouteResult | null {
    const b = boardOf(this.store.doc);
    if (!connectivity(b).ratsnest.length) { this.host.toast(ct('pcbAutoNone')); return null; }
    const r = autoroute(b, { width: this.width });
    this.lastAutoroute = r;
    if (r.tracks.length || r.vias.length) this.commit(ct('pcbAutoroute'), (p) => ({ ...p, tracks: [...p.tracks, ...r.tracks], vias: [...(p.vias ?? []), ...r.vias] }));
    this.host.toast(ct('pcbAutorouted', r.routed, r.failed.length, Math.round(r.ms)));
    this.render();
    return r;
  }
  setTool(t: PcbTool) {
    this.tool = t; this.cancelRoute(); this.cancelCorner();
    if (t !== 'select') this.sel = { ...NO_SEL };
    this.svg.classList.toggle('routing', t !== 'select');
    this.render();
  }
  setLayer(l: Layer) {
    const r = this.route;
    if (r && r.layer !== l && r.pts.length >= 2) {
      // Changing layer in the middle of a track: end it here with a via and go on from the via on the other layer.
      const at = r.pts.at(-1)!, id = newId('tk'), vid = newId('via'), w = this.width, pts = r.pts.slice();
      const onPad = this.padAt(at);
      this.commit(ct('pcbToolVia'), (p) => ({ ...p, tracks: [...p.tracks, { id, layer: r.layer, w, pts }], vias: onPad && onPad.drill > 0 ? (p.vias ?? []) : [...(p.vias ?? []), { id: vid, x: at[0], y: at[1], ...VIA_DEFAULT }] }));
      this.route = { pts: [at], layer: l };
    } else if (r) r.layer = l;
    this.layer = l;
    const tr = this.selTrack();
    if (tr && !this.route && tr.layer !== l) this.setTrackLayer(tr.id, l);
    const pr = this.selPour();
    if (pr && pr.layer !== l) this.setPourLayer(pr.id, l);
    this.render();
  }
  /** Open the 3D board view (loads three.js parts on first use) or go back to the 2D editor. */
  async setMode(m: '2d' | '3d') {
    this.mode = m;
    this.cancelRoute(); this.cancelCorner();
    if (m === '3d' && !this.view3d) {
      const { PcbBoard3dView } = await import('./view3d');
      if (this.mode !== '3d') return;
      this.view3d = new PcbBoard3dView(ct('pcb3dLabel'));
      this.host3d.append(this.view3d.el);
    }
    this.svg.style.display = m === '3d' ? 'none' : '';
    this.host3d.hidden = m !== '3d';
    this.el.dataset.mode = m;
    this.render();
  }
  exportText(name: string, text: string, mime: string) { download(name, text, mime); this.host.toast(ct('pcbFileDone', name)); return { name, text }; }
  exportPickPlace() { return this.exportText(`${this.host.fileBase()}-pos.csv`, pickPlaceCsv(boardOf(this.store.doc)), 'text/csv'); }
  exportIpc() { return this.exportText(`${this.host.fileBase()}.ipc`, ipcD356(boardOf(this.store.doc), this.host.fileBase()), 'text/plain'); }
  /** STL of an enclosure around the board (and its lid), sized from the outline and the tallest parts. */
  async exportBox(): Promise<{ names: string[]; posts: number } | null> {
    const b = boardOf(this.store.doc);
    const [{ generatePcbBox }, { exportSTLBinary }, { toStlFrame }] = await Promise.all([import('./enclosure'), import('../../core/stl'), import('../../circuit3d/enclosure/ev1-box')]);
    let out: ReturnType<typeof generatePcbBox>;
    try { out = generatePcbBox(b); } catch { this.host.toast(ct('pcbBoxNeedsEngine')); return null; }
    const base = this.host.fileBase();
    const names = [`${base}-caja.stl`];
    download(names[0], exportSTLBinary(toStlFrame(out.box)), 'model/stl');
    if (out.lid) { names.push(`${base}-tapa.stl`); const lid = out.lid; setTimeout(() => download(names[1], exportSTLBinary(toStlFrame(lid)), 'model/stl'), 250); }
    this.host.toast(b.holes.length ? ct('pcbFileDone', names.join(', ')) : ct('pcbBoxNoHoles'));
    return { names, posts: out.dims.posts.length };
  }
  exportZip(): { name: string; bytes: Uint8Array; files: string[] } {
    const base = this.host.fileBase();
    const files = fabricationFiles(boardOf(this.store.doc), base);
    const bytes = zipStore(files);
    const name = `${base}-gerber.zip`;
    download(name, bytes as BlobPart, 'application/zip');
    this.host.toast(ct('pcbExported', name));
    return { name, bytes, files: files.map((f) => f.name) };
  }
  private selTrack() { return this.sel.track ? this.board?.pcb.tracks.find((t) => t.id === this.sel.track) ?? null : null; }
  private selPour() { return this.sel.pour ? this.board?.pcb.pours?.find((q) => q.id === this.sel.pour) ?? null : null; }
  private cancelCorner() { this.corner = null; this.cornerEl?.remove(); this.cornerEl = null; }

  // ---------------------------------------------------------------- input
  /** Keys while the PCB view is shown. Returns true when the key was used. */
  onKey(e: KeyboardEvent): boolean {
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') { if (this.route) this.cancelRoute(); else if (this.corner) this.cancelCorner(); else { this.sel = { ...NO_SEL }; this.render(); } return true; }
    if (e.key === 'Enter' && this.route) { this.finishRoute(); return true; }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.route) { this.route.pts.pop(); if (this.route.pts.length === 0) this.cancelRoute(); else this.drawPreview(); }
      else if (this.sel.track) this.deleteTrack(this.sel.track);
      else if (this.sel.via) this.deleteVia(this.sel.via);
      else if (this.sel.pour) this.deletePour(this.sel.pour);
      else if (this.sel.keepout) this.deleteKeepout(this.sel.keepout);
      return true;
    }
    if (k === 'r') { if (this.sel.fp) this.rotateFootprint(this.sel.fp); return true; }
    if (k === 'b') { if (this.sel.fp) this.flipFootprint(this.sel.fp); return true; }
    if (k === 'l') { this.setLayer(this.layer === 'F' ? 'B' : 'F'); return true; }
    if (k === 't') { this.setTool('route'); return true; }
    if (k === 'v') { this.setTool('via'); return true; }
    if (k === 's') { this.setTool('select'); return true; }
    if (k === 'f') { this.fit(); return true; }
    return false;
  }
  private padAt(p: XY): BoardPad | null {
    for (const q of this.board.pads) if (contains(padShape(q), p)) return q;
    return null;
  }
  private trackAt(p: XY): string | null {
    const tol = 4 / this.cam.s;
    let best: string | null = null, bd = Infinity;
    for (const t of this.board.pcb.tracks) for (let i = 1; i < t.pts.length; i++) {
      const d = ptSeg(p, t.pts[i - 1], t.pts[i]) - t.w / 2;
      if (d < Math.max(tol, 0) && d < bd) { bd = d; best = t.id; }
    }
    return best;
  }
  private viaAt(p: XY): string | null {
    for (const v of this.board.vias) if (Math.hypot(p[0] - v.x, p[1] - v.y) <= v.d / 2 + 2 / this.cam.s) return v.id;
    return null;
  }
  private areaAt(p: XY): { pour: string | null; keepout: string | null } {
    const ko = (this.board.pcb.keepouts ?? []).find((k) => inPoly(p, k.pts));
    if (ko) return { pour: null, keepout: ko.id };
    // The pour of the active layer first.
    const pours = [...this.board.pours].sort((a, c) => Number(c.pour.layer === this.layer) - Number(a.pour.layer === this.layer));
    const q = pours.find((bp) => inPoly(p, bp.pour.pts));
    return { pour: q ? q.pour.id : null, keepout: null };
  }
  private fpAt(p: XY): string | null {
    for (const f of [...this.board.fps].reverse()) { const [x0, y0, x1, y1] = f.box; if (p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1) return f.key; }
    return null;
  }
  /** Where a click lands while routing: a pad centre, a point on a track of the same layer, or the grid. */
  private routePoint(p: XY): { at: XY; pad: BoardPad | null } {
    const pad = this.padAt(p);
    if (pad) return { at: [pad.X, pad.Y], pad };
    return { at: [snap(p[0]), snap(p[1])], pad: null };
  }
  private bind() {
    const sv = this.svg;
    sv.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
    sv.addEventListener('contextmenu', (e) => e.preventDefault());
    sv.addEventListener('pointerdown', (e) => {
      sv.focus({ preventScroll: true });
      const p = this.toWorld(e.clientX, e.clientY);
      if (e.button === 1 || e.button === 2) { this.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, cx: this.cam.cx, cy: this.cam.cy }; sv.setPointerCapture(e.pointerId); return; }
      if (e.button !== 0) return;
      if (this.tool === 'route') { this.routeClick(p, e.detail >= 2); return; }
      if (this.tool === 'via') { this.addVia(p[0], p[1]); this.render(); return; }
      if (this.tool === 'pour' || this.tool === 'keepout') { this.cornerClick(p); return; }
      const via = this.viaAt(p);
      if (via && !this.padAt(p)) { this.sel = { ...NO_SEL, via }; this.render(); return; }
      const fp = this.fpAt(p);
      const tr = this.trackAt(p);
      if (tr && !this.padAt(p)) { this.sel = { ...NO_SEL, track: tr }; const t = this.selTrack(); if (t) this.layer = t.layer; this.render(); return; }
      if (fp) {
        const o = this.board.pcb.place[fp];
        this.sel = { ...NO_SEL, fp };
        this.drag = { kind: 'fp', key: fp, sx: p[0], sy: p[1], ox: o.x, oy: o.y, dx: 0, dy: 0, moved: false };
        sv.setPointerCapture(e.pointerId);
        this.render();
        return;
      }
      const area = this.areaAt(p);
      this.sel = { ...NO_SEL, ...area };
      if (area.pour) { const q = this.selPour(); if (q) this.layer = q.layer; }
      this.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, cx: this.cam.cx, cy: this.cam.cy };
      sv.setPointerCapture(e.pointerId);
      this.render();
    });
    sv.addEventListener('pointermove', (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      this.mouse = p;
      const d = this.drag;
      if (d?.kind === 'pan') { this.cam.cx = d.cx - (e.clientX - d.sx) / this.cam.s; this.cam.cy = d.cy - (e.clientY - d.sy) / this.cam.s; this.applyCam(); return; }
      if (d?.kind === 'fp') {
        d.dx = snap(d.ox + p[0] - d.sx) - d.ox; d.dy = snap(d.oy + p[1] - d.sy) - d.oy;
        if (d.dx || d.dy) d.moved = true;
        this.fpGroups.get(d.key)?.setAttribute('transform', `translate(${d.dx} ${d.dy})`);
        return;
      }
      if (this.route) this.drawPreview();
      if (this.corner) this.drawCorner();
    });
    const up = () => {
      const d = this.drag;
      this.drag = null;
      if (d?.kind === 'fp' && d.moved) this.moveFootprint(d.key, d.ox + d.dx, d.oy + d.dy);
      else if (d?.kind === 'fp') this.render();
    };
    sv.addEventListener('pointerup', up);
    // A double-click ends the track where it is (PointerEvent.detail is not a reliable click count).
    sv.addEventListener('dblclick', () => { if (this.route && this.route.pts.length > 1) this.finishRoute(); });
    sv.addEventListener('pointercancel', up);
  }
  private routeClick(p: XY, double: boolean) {
    const { at, pad } = this.routePoint(p);
    if (!this.route) {
      this.route = { pts: [at], layer: this.layer };
      this.drawPreview();
      return;
    }
    const last = this.route.pts.at(-1)!;
    if (at[0] !== last[0] || at[1] !== last[1]) this.route.pts.push(at);
    if (double || (pad && this.route.pts.length > 1)) this.finishRoute();
    else this.drawPreview();
  }
  private finishRoute() {
    const r = this.route;
    this.route = null;
    this.preview?.remove(); this.preview = null;
    if (!r) return;
    // The new track is not selected: L and the width list keep applying to the next track being drawn.
    this.addTrack(r.pts, r.layer, this.width);
    this.render();
  }
  cancelRoute() { this.route = null; this.preview?.remove(); this.preview = null; }
  /** Pour and keep-out tools: the first click sets a corner, the second the opposite one. */
  private cornerClick(p: XY) {
    const at: XY = [snap(p[0], PCB_HALF), snap(p[1], PCB_HALF)];
    if (!this.corner) { this.corner = at; this.drawCorner(); return; }
    const a = this.corner, kind = this.tool;
    this.cancelCorner();
    const id = kind === 'pour' ? this.addPour(a, at) : this.addKeepout(a, at);
    if (id) { this.tool = 'select'; this.svg.classList.remove('routing'); this.sel = { ...NO_SEL, [kind === 'pour' ? 'pour' : 'keepout']: id }; }
    this.render();
  }
  private drawCorner() {
    if (!this.corner) return;
    const m: XY = [snap(this.mouse[0], PCB_HALF), snap(this.mouse[1], PCB_HALF)], a = this.corner;
    if (!this.cornerEl) { this.cornerEl = s('rect', { 'data-testid': 'pcb-area-preview', fill: 'none', stroke: C.select, 'stroke-width': 0.15, 'stroke-dasharray': '0.6 0.4', 'pointer-events': 'none' }) as SVGRectElement; this.world.append(this.cornerEl); }
    this.cornerEl.setAttribute('x', String(Math.min(a[0], m[0]))); this.cornerEl.setAttribute('y', String(Math.min(a[1], m[1])));
    this.cornerEl.setAttribute('width', String(Math.abs(m[0] - a[0]))); this.cornerEl.setAttribute('height', String(Math.abs(m[1] - a[1])));
  }
  private drawPreview() {
    if (!this.route) return;
    const pts = [...this.route.pts, this.routePoint(this.mouse).at];
    if (!this.preview) {
      this.preview = s('path', { 'data-testid': 'pcb-route-preview', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.75, 'pointer-events': 'none' });
      this.world.append(this.preview);
    }
    this.preview.setAttribute('d', pts.map((q, i) => `${i ? 'L' : 'M'}${q[0]},${q[1]}`).join(' '));
    this.preview.setAttribute('stroke', this.route.layer === 'F' ? C.pcbCopperF : C.pcbCopperB);
    this.preview.setAttribute('stroke-width', String(this.width));
  }

  // ---------------------------------------------------------------- drawing
  render() {
    if (!this.shown) return;
    const t0 = performance.now();
    this.board = boardOf(this.store.doc);
    this.con = connectivity(this.board);
    this.items = drc(this.board, this.con);
    this.tds = teardrops(this.board, this.con);
    if (this.sel.fp && !this.board.pcb.place[this.sel.fp]) this.sel.fp = null;
    if (this.sel.track && !this.selTrack()) this.sel.track = null;
    if (this.sel.via && !this.board.vias.some((v) => v.id === this.sel.via)) this.sel.via = null;
    if (this.sel.pour && !this.selPour()) this.sel.pour = null;
    if (this.sel.keepout && !this.board.pcb.keepouts?.some((k) => k.id === this.sel.keepout)) this.sel.keepout = null;
    const b = this.board, W = this.world;
    this.fpGroups.clear();
    W.replaceChildren();
    this.preview = null;
    this.cornerEl = null;
    const { w, h: bh } = b.pcb;
    W.append(s('rect', { x: 0, y: 0, width: w, height: bh, fill: C.pcbBoard, stroke: C.pcbSilk, 'stroke-width': 0.1, 'data-testid': 'pcb-outline', 'data-w': w, 'data-h': bh }));
    const copper = (layer: Layer) => (layer === 'F' ? C.pcbCopperF : C.pcbCopperB);
    const pts = (q: XY[]) => q.map((r) => r.join(',')).join(' ');
    const pourEl = (layer: Layer) => {
      const g = s('g', { 'data-pours': layer, opacity: layer === this.layer ? 0.6 : 0.4, 'pointer-events': 'none' });
      b.pours.forEach((bp) => {
        if (bp.pour.layer !== layer || bp.outline.length < 3) return;
        const mid = `cxpcb-pour-${bp.pour.id}`;
        const mask = s('mask', { id: mid, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: w, height: bh });
        mask.append(s('polygon', { points: pts(bp.outline), fill: 'white' }));
        if (bp.net >= 0) for (const k of pourKnockouts(b, bp, (i) => this.con.trackNet[i], (i) => this.con.viaNet[i], this.tds)) {
          if (k.s.k === 'cap') mask.append(s('line', { x1: k.s.a[0], y1: k.s.a[1], x2: k.s.b[0], y2: k.s.b[1], stroke: 'black', 'stroke-width': 2 * (k.s.r + k.grow), 'stroke-linecap': 'round' }));
          else mask.append(s('polygon', { points: pts(k.s.pts), fill: 'black', stroke: 'black', 'stroke-width': 2 * k.grow, 'stroke-linejoin': 'round' }));
        }
        g.append(mask, s('polygon', { points: pts(bp.outline), fill: copper(layer), mask: `url(#${mid})`, 'data-testid': 'pcb-pour', 'data-pour': bp.pour.id, 'data-net': bp.net }));
        if (bp.pour.id === this.sel.pour) g.append(s('polygon', { points: pts(bp.pour.pts), fill: 'none', stroke: C.select, 'stroke-width': 0.2, 'stroke-dasharray': '0.6 0.4' }));
      });
      return g;
    };
    W.append(...(this.layer === 'F' ? [pourEl('B'), pourEl('F')] : [pourEl('F'), pourEl('B')]));
    const trackEl = (layer: Layer) => {
      const g = s('g', { 'data-layer': layer, opacity: layer === this.layer ? 1 : 0.55 });
      for (const td of this.tds) if (td.layer === layer) g.append(s('polygon', { points: pts(td.pts), fill: copper(layer), 'data-testid': 'pcb-teardrop', 'pointer-events': 'none' }));
      for (const t of b.pcb.tracks) if (t.layer === layer) {
        const sel = t.id === this.sel.track;
        g.append(s('polyline', { points: t.pts.map((q) => q.join(',')).join(' '), fill: 'none', stroke: layer === 'F' ? C.pcbCopperF : C.pcbCopperB, 'stroke-width': t.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'data-track': t.id, 'data-testid': 'pcb-track', class: sel ? 'sel' : '' }));
        if (sel) g.append(s('polyline', { points: t.pts.map((q) => q.join(',')).join(' '), fill: 'none', stroke: C.select, 'stroke-width': 0.12, 'stroke-dasharray': '0.4 0.3', 'pointer-events': 'none' }));
      }
      return g;
    };
    // The active layer is drawn on top.
    W.append(...(this.layer === 'F' ? [trackEl('B'), trackEl('F')] : [trackEl('F'), trackEl('B')]));
    const viaG = s('g', { 'data-testid': 'pcb-vias' });
    for (const v of b.vias) {
      viaG.append(s('circle', { cx: v.x, cy: v.y, r: v.d / 2, fill: C.pcbPad, 'data-testid': 'pcb-via', 'data-via': v.id }));
      viaG.append(s('circle', { cx: v.x, cy: v.y, r: v.drill / 2, fill: C.pcbDrill, 'pointer-events': 'none' }));
      if (v.id === this.sel.via) viaG.append(s('circle', { cx: v.x, cy: v.y, r: v.d / 2 + 0.25, fill: 'none', stroke: C.select, 'stroke-width': 0.15, 'pointer-events': 'none' }));
    }
    W.append(viaG);
    for (const [x, y] of b.holes) W.append(s('circle', { cx: x, cy: y, r: MOUNT_HOLE.drill / 2, fill: C.pcbDrill, stroke: C.pcbSilk, 'stroke-width': 0.15, 'data-testid': 'pcb-hole', 'pointer-events': 'none' }));
    for (const f of b.fps) {
      const bottom = f.side === 'B';
      const g = s('g', { 'data-fp': f.key, 'data-ref': f.ref, 'data-side': f.side, 'data-testid': 'pcb-fp', class: `cx-pcb-fp${f.key === this.sel.fp ? ' sel' : ''}${bottom ? ' bottom' : ''}`, opacity: bottom && this.layer === 'F' ? 0.7 : 1 });
      const tw = (x: number, y: number) => fpWorld(f.place, x, y);
      const silk = bottom ? C.pcbCopperB : C.pcbSilk;
      for (const [x1, y1, x2, y2] of f.fp.lines) { const a = tw(x1, y1), c = tw(x2, y2); g.append(s('line', { x1: a[0], y1: a[1], x2: c[0], y2: c[1], stroke: silk, 'stroke-width': 0.15, 'stroke-linecap': 'round' })); }
      for (const [cx, cy, r] of f.fp.circles) { const a = tw(cx, cy); g.append(s('circle', { cx: a[0], cy: a[1], r, fill: 'none', stroke: silk, 'stroke-width': 0.15 })); }
      for (const p of f.pads) {
        const attrs = { fill: p.smd && bottom ? C.pcbCopperB : C.pcbPad, 'data-pad': `${p.ref}.${p.num}`, 'data-net': p.net, 'data-smd': p.smd ? '1' : '0' };
        if (p.shape === 'circle') g.append(s('circle', { cx: p.X, cy: p.Y, r: p.W / 2, ...attrs }));
        else g.append(s('rect', { x: p.X - p.W / 2, y: p.Y - p.H / 2, width: p.W, height: p.H, rx: p.shape === 'oval' ? Math.min(p.W, p.H) / 2 : 0, ...attrs }));
        if (p.drill > 0) g.append(s('circle', { cx: p.X, cy: p.Y, r: p.drill / 2, fill: C.pcbDrill, 'pointer-events': 'none' }));
      }
      const [x0, y0, x1, y1] = f.box;
      g.append(s('text', { x: (x0 + x1) / 2, y: y0 - 0.4, 'font-size': 1.3, 'text-anchor': 'middle', fill: C.pcbSilk, 'pointer-events': 'none', class: 'cx-pcb-ref' }, f.ref));
      if (f.key === this.sel.fp) g.append(s('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: 'none', stroke: C.select, 'stroke-width': 0.15, 'stroke-dasharray': '0.5 0.3', 'pointer-events': 'none' }));
      this.fpGroups.set(f.key, g);
      W.append(g);
    }
    for (const k of b.pcb.keepouts ?? []) {
      const sel = k.id === this.sel.keepout;
      W.append(s('polygon', { points: pts(k.pts), fill: C.pcbDrc, 'fill-opacity': 0.12, stroke: sel ? C.select : C.pcbDrc, 'stroke-width': sel ? 0.25 : 0.15, 'stroke-dasharray': '0.8 0.5', 'data-testid': 'pcb-keepout', 'data-keepout': k.id, 'pointer-events': 'none' }));
    }
    const rats = s('g', { 'data-testid': 'pcb-ratsnest', 'pointer-events': 'none' });
    for (const [p, q] of this.con.ratsnest) rats.append(s('line', { x1: p.X, y1: p.Y, x2: q.X, y2: q.Y, stroke: C.pcbRats, 'stroke-width': 0.12, 'stroke-dasharray': '0.6 0.4' }));
    W.append(rats);
    const marks = s('g', { 'data-testid': 'pcb-drc-marks', 'pointer-events': 'none' });
    for (const it of this.items) if (it.kind !== 'unrouted') marks.append(s('circle', { cx: it.at[0], cy: it.at[1], r: 1.1, fill: 'none', stroke: C.pcbDrc, 'stroke-width': 0.25, 'data-kind': it.kind }));
    W.append(marks);
    if (this.route) this.drawPreview();
    this.svg.dataset.footprints = String(b.fps.length);
    this.svg.dataset.unrouted = String(this.con.ratsnest.length);
    this.svg.dataset.drc = String(this.items.length);
    this.svg.dataset.layer = this.layer;
    this.svg.dataset.tool = this.tool;
    this.svg.dataset.vias = String(b.vias.length);
    this.svg.dataset.pours = String(b.pours.length);
    this.svg.dataset.keepouts = String(b.pcb.keepouts?.length ?? 0);
    this.svg.dataset.teardrops = String(this.tds.length);
    this.svg.dataset.holes = String(b.holes.length);
    this.svg.dataset.bottom = String(b.fps.filter((f) => f.side === 'B').length);
    this.svg.dataset.smd = String(b.fps.filter((f) => f.fp.smd).length);
    if (this.corner) this.drawCorner();
    if (this.mode === '3d' && this.view3d) this.view3d.setBoard(b, this.con);
    this.renderPanel();
    this.lastRenderMs = performance.now() - t0;
  }

  /** Pad labels stay (R1.2); track ids become "track 3" (their order on the board). */
  private who(id: string): string {
    const i = this.board.pcb.tracks.findIndex((t) => t.id === id);
    if (i >= 0) return ct('pcbTrackN', i + 1);
    const v = this.board.vias.findIndex((x) => x.id === id);
    if (v >= 0) return ct('pcbViaN', v + 1);
    if (id === 'teardrop') return ct('pcbTeardrop');
    if (this.board.pcb.pours?.some((q) => q.id === id)) return ct('pcbPour');
    if (this.board.pcb.keepouts?.some((k) => k.id === id)) return ct('pcbKeepout');
    return id;
  }
  private drcText(it: DrcItem): string {
    const key = it.kind === 'short' && !it.b ? 'drc_shortNet' : `drc_${it.kind}`;
    return ct(key as CKey, this.who(it.a), it.b ? this.who(it.b) : '', it.value === undefined ? '' : fmt(it.value));
  }
  private renderPanel() {
    if (!this.board) return;
    const b = this.board;
    const nets = new Set(b.pads.filter((p) => p.net >= 0).map((p) => p.net)).size;
    const seg = <T extends string>(label: string, id: string, cur: T, opts: [T, string][], on: (v: T) => void) =>
      h('div', { class: 'cx-field' }, h('span', { class: 'cx-label' }, label),
        h('div', { class: 'cx-seg', role: 'radiogroup', 'aria-label': label }, ...opts.map(([v, l]) => h('button', { type: 'button', class: v === cur ? 'on' : '', role: 'radio', 'aria-checked': String(v === cur), 'data-testid': `pcb-${id}-${v}`, onclick: () => on(v) }, l))));
    const num = (label: string, id: string, v: number, on: (n: number) => void) => {
      const i = h('input', { type: 'number', min: BOARD_MIN, max: BOARD_MAX, step: 1, value: String(v), 'data-testid': `pcb-${id}`, 'aria-label': label }) as HTMLInputElement;
      i.addEventListener('change', () => on(Number(i.value)));
      return h('label', { class: 'cx-field' }, h('span', { class: 'cx-label' }, label), i);
    };
    const tr = this.selTrack();
    const widthSel = h('select', { 'data-testid': 'pcb-width', 'aria-label': ct('pcbWidth') }, ...TRACK_WIDTHS.map((v) => h('option', { value: String(v), selected: (tr ? tr.w : this.width) === v }, fmt(v)))) as HTMLSelectElement;
    widthSel.addEventListener('change', () => { const v = Number(widthSel.value); this.width = v; if (tr) this.setTrackWidth(tr.id, v); });
    const fp = this.sel.fp ? b.fps.find((f) => f.key === this.sel.fp) : null;
    const pour = this.selPour();
    const list = h('ul', { class: 'cx-pcb-drc', 'data-testid': 'pcb-drc-list' },
      ...this.items.slice(0, 40).map((it) => h('li', { 'data-kind': it.kind },
        h('button', { type: 'button', onclick: () => { this.cam.cx = it.at[0]; this.cam.cy = it.at[1]; this.cam.s = Math.max(this.cam.s, 16); this.applyCam(); } }, this.drcText(it)))));
    const status = h('p', { class: `cx-pcb-drcstate ${this.items.length ? 'bad' : 'ok'}`, 'data-testid': 'pcb-drc-state' }, this.items.length ? ct('pcbDrcN', this.items.length) : ct('pcbDrcOk'));
    const r = b.pcb.rules;
    // Nets that a pour can take: one pad per net, named like the ratsnest (EV-1 pin names for header nets).
    const netPads = new Map<number, BoardPad>();
    for (const p of b.pads) if (p.net >= 0 && !netPads.has(p.net)) netPads.set(p.net, p);
    const netOpts = [...netPads.values()].sort((a, c) => (b.netNames.get(a.net) ?? '').localeCompare(b.netNames.get(c.net) ?? ''));
    const curPourNet = pour?.net ?? this.defaultPourNet();
    const curNet = curPourNet ? b.pads.find((p) => p.key === curPourNet.key && p.pin === curPourNet.pin)?.net ?? -1 : -1;
    const netSel = h('select', { 'data-testid': 'pcb-pour-net', 'aria-label': ct('pcbPourNet') },
      ...netOpts.map((p) => h('option', { value: String(p.net), selected: p.net === curNet }, b.netNames.get(p.net) ?? `${p.ref}.${p.num}`))) as HTMLSelectElement;
    netSel.addEventListener('change', () => {
      const p = netPads.get(Number(netSel.value));
      if (!p) return;
      const a = { key: p.key, pin: p.pin };
      if (pour) this.setPourNet(pour.id, a); else { this.pourNet = a; this.render(); }
    });
    const check = (label: string, id: string, v: boolean, on: (x: boolean) => void) => {
      const i = h('input', { type: 'checkbox', checked: v, 'data-testid': `pcb-${id}` }) as HTMLInputElement;
      i.addEventListener('change', () => on(i.checked));
      return h('label', { class: 'cx-field cx-check' }, i, h('span', {}, label));
    };
    const hint = this.tool === 'pour' ? ct('pcbPourHint') : this.tool === 'keepout' ? ct('pcbKeepoutHint') : this.tool === 'via' ? ct('pcbViaHint') : this.route || this.tool === 'route' ? ct('pcbRouting') : null;
    const kids: (Node | null)[] = [
      h('h3', {}, ct('pcbBoard')),
      seg(ct('pcbViewMode'), 'view', this.mode, [['2d', ct('pcbView2d')], ['3d', ct('pcbView3d')]], (v) => { void this.setMode(v); }),
      h('div', { class: 'cx-row' }, num(ct('pcbBoardW'), 'board-w', b.pcb.w, (v) => this.setSize(v, b.pcb.h)), num(ct('pcbBoardH'), 'board-h', b.pcb.h, (v) => this.setSize(b.pcb.w, v))),
      seg(ct('pcbTool'), 'tool', this.tool, [['select', ct('pcbToolSelect')], ['route', ct('pcbToolRoute')], ['via', ct('pcbToolVia')], ['pour', ct('pcbToolPour')], ['keepout', ct('pcbToolKeepout')]], (v) => this.setTool(v)),
      seg(ct('pcbLayer'), 'layer', this.layer, [['F', ct('pcbLayerF')], ['B', ct('pcbLayerB')]], (v) => this.setLayer(v)),
      h('label', { class: 'cx-field' }, h('span', { class: 'cx-label' }, ct('pcbWidth')), widthSel),
      this.tool === 'pour' || pour ? h('label', { class: 'cx-field' }, h('span', { class: 'cx-label' }, ct('pcbPourNet')), netSel) : null,
      hint ? h('p', { class: 'cx-small', 'data-testid': 'pcb-routing' }, hint) : null,
      fp ? h('div', { class: 'cx-pcb-selbox', 'data-testid': 'pcb-sel' },
        h('div', { class: 'cx-row' }, h('strong', {}, `${fp.ref}`), h('span', { class: 'cx-muted cx-small' }, fp.fp.name)),
        h('div', { class: 'cx-row' },
          h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-rotate', onclick: () => this.rotateFootprint(fp.key) }, ct('pcbRotate')),
          h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-flip', onclick: () => this.flipFootprint(fp.key) }, ct('pcbFlip'))),
        h('p', { class: 'cx-muted cx-small', 'data-testid': 'pcb-side' }, `${ct('pcbSide')}: ${fp.side === 'B' ? ct('pcbSideB') : ct('pcbSideF')}`)) : null,
      tr ? h('div', { class: 'cx-row', 'data-testid': 'pcb-sel' }, h('strong', {}, `${ct('pcbSelTrack')} ${fmt(tr.w)} mm`),
        h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-delete', onclick: () => this.deleteTrack(tr.id) }, ct('pcbDelete'))) : null,
      this.sel.via ? h('div', { class: 'cx-row', 'data-testid': 'pcb-sel' }, h('strong', {}, ct('pcbToolVia')),
        h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-delete', onclick: () => this.deleteVia(this.sel.via!) }, ct('pcbDeleteSel'))) : null,
      pour ? h('div', { class: 'cx-row', 'data-testid': 'pcb-sel' }, h('strong', {}, `${ct('pcbPour')} · ${pour.layer === 'F' ? ct('pcbLayerF') : ct('pcbLayerB')}`),
        h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-delete', onclick: () => this.deletePour(pour.id) }, ct('pcbDeleteSel'))) : null,
      this.sel.keepout ? h('div', { class: 'cx-row', 'data-testid': 'pcb-sel' }, h('strong', {}, ct('pcbKeepout')),
        h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-delete', onclick: () => this.deleteKeepout(this.sel.keepout!) }, ct('pcbDeleteSel'))) : null,
      h('p', { class: 'cx-muted cx-small', 'data-testid': 'pcb-summary' }, b.fps.length ? ct('pcbSummary', b.fps.length, nets, this.con.ratsnest.length) : ct('pcbEmpty')),
      h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-autoroute', disabled: !this.con.ratsnest.length, onclick: () => this.runAutoroute() }, ct('pcbAutoroute')),
      check(ct('pcbTeardrops'), 'teardrops', !!b.pcb.teardrops, (v) => this.setOption('teardrops', v)),
      check(ct('pcbMountHoles'), 'holes', !!b.pcb.mountHoles, (v) => this.setOption('mountHoles', v)),
      h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-drc', onclick: () => { this.render(); this.host.toast(this.items.length ? ct('pcbDrcN', this.items.length) : ct('pcbDrcOk')); } }, ct('pcbDrc')),
      status, list,
      h('p', { class: 'cx-muted cx-small' }, ct('pcbRules', fmt(r.clearance), fmt(r.minWidth), fmt(r.edge))),
      h('h3', {}, ct('pcbExports')),
      h('button', { type: 'button', class: 'cx-btn cx-primary', 'data-testid': 'pcb-export', disabled: !b.fps.length, onclick: () => this.exportZip() }, ct('pcbExport')),
      h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-export-pos', disabled: !b.fps.length, onclick: () => this.exportPickPlace() }, ct('pcbExportPos')),
      h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-export-ipc', disabled: !b.fps.length, onclick: () => this.exportIpc() }, ct('pcbExportIpc')),
      h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-export-box', disabled: !b.fps.length, onclick: () => { void this.exportBox(); } }, ct('pcbExportBox')),
      h('p', { class: 'cx-muted cx-small', 'data-testid': 'pcb-note' }, ct('pcbNote')),
      h('p', { class: 'cx-muted cx-small' }, ct('pcbAdvancedNote')),
    ];
    this.panel.replaceChildren(...kids.filter((k): k is Node => !!k));
  }
}
