/**
 * PCB view (1.5.0, ADR 0015): the circuit's footprints on a rectangular board, drawn in millimetres in an SVG.
 * Footprints are dragged on the 1.27 mm grid and rotated with R; tracks are drawn point by point on the top or bottom
 * copper (L switches); the ratsnest and the DRC markers are derived from the circuit's netlist on every change.
 * Every edit goes through the circuit store, so it is undoable and saved with the project.
 */
import { C } from '../colors';
import { ct, type CKey } from '../i18n';
import type { CircuitStore } from '../store';
import type { CircuitDoc, Rot } from '../model';
import { newId, rotatePt } from '../model';
import { s } from '../ui/svg';
import { h, download } from '../../ui/dom';
import {
  BOARD_MAX, BOARD_MIN, TRACK_WIDTHS, buildBoard, connectivity, contains, drc, emptyPcb, padShape, ptSeg, snap, withPlacements,
  type Board, type BoardPad, type Connectivity, type DrcItem, type Layer, type PcbDoc, type XY,
} from './board';
import { fabricationFiles, zipStore } from './gerber';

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

export class PcbView {
  readonly el: HTMLElement;
  private svg: SVGSVGElement;
  private world: SVGGElement;
  private panel: HTMLElement;
  private cam = { cx: 30, cy: 20, s: 8 };
  tool: 'select' | 'route' = 'select';
  layer: Layer = 'F';
  width = 0.5;
  sel: { fp: string | null; track: string | null } = { fp: null, track: null };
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
    this.el = h('div', { class: 'cx-pcbhost', 'data-testid': 'cx-pcb', hidden: true },
      this.svg as unknown as Node, this.panel,
      h('div', { class: 'cx-3d-note cx-pcb-note', 'data-testid': 'pcb-hint' }, ct('pcbHelp')));
    this.bind();
  }

  // ---------------------------------------------------------------- visibility and camera
  setVisible(v: boolean) {
    this.shown = v;
    this.el.hidden = !v;
    if (v) { this.render(); requestAnimationFrame(() => { if (!this.fitted) this.fit(); else this.applyCam(); }); }
    else this.cancelRoute();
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
  setTool(t: 'select' | 'route') { this.tool = t; this.cancelRoute(); if (t === 'route') this.sel = { fp: null, track: null }; this.svg.classList.toggle('routing', t === 'route'); this.render(); }
  setLayer(l: Layer) {
    this.layer = l;
    if (this.route) this.route.layer = l;
    const tr = this.selTrack();
    if (tr && !this.route && tr.layer !== l) this.setTrackLayer(tr.id, l);
    this.render();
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

  // ---------------------------------------------------------------- input
  /** Keys while the PCB view is shown. Returns true when the key was used. */
  onKey(e: KeyboardEvent): boolean {
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') { if (this.route) this.cancelRoute(); else { this.sel = { fp: null, track: null }; this.render(); } return true; }
    if (e.key === 'Enter' && this.route) { this.finishRoute(); return true; }
    if (e.key === 'Delete' || e.key === 'Backspace') { if (this.route) { this.route.pts.pop(); if (this.route.pts.length === 0) this.cancelRoute(); else this.drawPreview(); } else if (this.sel.track) this.deleteTrack(this.sel.track); return true; }
    if (k === 'r') { if (this.sel.fp) this.rotateFootprint(this.sel.fp); return true; }
    if (k === 'l') { this.setLayer(this.layer === 'F' ? 'B' : 'F'); return true; }
    if (k === 't') { this.setTool('route'); return true; }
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
      const fp = this.fpAt(p);
      const tr = this.trackAt(p);
      if (tr && !this.padAt(p)) { this.sel = { fp: null, track: tr }; const t = this.selTrack(); if (t) this.layer = t.layer; this.render(); return; }
      if (fp) {
        const o = this.board.pcb.place[fp];
        this.sel = { fp, track: null };
        this.drag = { kind: 'fp', key: fp, sx: p[0], sy: p[1], ox: o.x, oy: o.y, dx: 0, dy: 0, moved: false };
        sv.setPointerCapture(e.pointerId);
        this.render();
        return;
      }
      this.sel = { fp: null, track: null };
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
    if (this.sel.fp && !this.board.pcb.place[this.sel.fp]) this.sel.fp = null;
    if (this.sel.track && !this.selTrack()) this.sel.track = null;
    const b = this.board, W = this.world;
    this.fpGroups.clear();
    W.replaceChildren();
    this.preview = null;
    const { w, h: bh } = b.pcb;
    W.append(s('rect', { x: 0, y: 0, width: w, height: bh, fill: C.pcbBoard, stroke: C.pcbSilk, 'stroke-width': 0.1, 'data-testid': 'pcb-outline', 'data-w': w, 'data-h': bh }));
    const trackEl = (layer: Layer) => {
      const g = s('g', { 'data-layer': layer, opacity: layer === this.layer ? 1 : 0.55 });
      for (const t of b.pcb.tracks) if (t.layer === layer) {
        const sel = t.id === this.sel.track;
        g.append(s('polyline', { points: t.pts.map((q) => q.join(',')).join(' '), fill: 'none', stroke: layer === 'F' ? C.pcbCopperF : C.pcbCopperB, 'stroke-width': t.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'data-track': t.id, 'data-testid': 'pcb-track', class: sel ? 'sel' : '' }));
        if (sel) g.append(s('polyline', { points: t.pts.map((q) => q.join(',')).join(' '), fill: 'none', stroke: C.select, 'stroke-width': 0.12, 'stroke-dasharray': '0.4 0.3', 'pointer-events': 'none' }));
      }
      return g;
    };
    // The active layer is drawn on top.
    W.append(...(this.layer === 'F' ? [trackEl('B'), trackEl('F')] : [trackEl('F'), trackEl('B')]));
    for (const f of b.fps) {
      const g = s('g', { 'data-fp': f.key, 'data-ref': f.ref, 'data-testid': 'pcb-fp', class: `cx-pcb-fp${f.key === this.sel.fp ? ' sel' : ''}` });
      const tw = (x: number, y: number) => { const [dx, dy] = rotatePt([x, y], f.place.rot); return [f.place.x + dx, f.place.y + dy]; };
      for (const [x1, y1, x2, y2] of f.fp.lines) { const a = tw(x1, y1), c = tw(x2, y2); g.append(s('line', { x1: a[0], y1: a[1], x2: c[0], y2: c[1], stroke: C.pcbSilk, 'stroke-width': 0.15, 'stroke-linecap': 'round' })); }
      for (const [cx, cy, r] of f.fp.circles) { const a = tw(cx, cy); g.append(s('circle', { cx: a[0], cy: a[1], r, fill: 'none', stroke: C.pcbSilk, 'stroke-width': 0.15 })); }
      for (const p of f.pads) {
        const attrs = { fill: C.pcbPad, 'data-pad': `${p.ref}.${p.num}`, 'data-net': p.net };
        if (p.shape === 'circle') g.append(s('circle', { cx: p.X, cy: p.Y, r: p.W / 2, ...attrs }));
        else g.append(s('rect', { x: p.X - p.W / 2, y: p.Y - p.H / 2, width: p.W, height: p.H, rx: p.shape === 'oval' ? Math.min(p.W, p.H) / 2 : 0, ...attrs }));
        g.append(s('circle', { cx: p.X, cy: p.Y, r: p.drill / 2, fill: C.pcbDrill, 'pointer-events': 'none' }));
      }
      const [x0, y0, x1, y1] = f.box;
      g.append(s('text', { x: (x0 + x1) / 2, y: y0 - 0.4, 'font-size': 1.3, 'text-anchor': 'middle', fill: C.pcbSilk, 'pointer-events': 'none', class: 'cx-pcb-ref' }, f.ref));
      if (f.key === this.sel.fp) g.append(s('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: 'none', stroke: C.select, 'stroke-width': 0.15, 'stroke-dasharray': '0.5 0.3', 'pointer-events': 'none' }));
      this.fpGroups.set(f.key, g);
      W.append(g);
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
    this.renderPanel();
    this.lastRenderMs = performance.now() - t0;
  }

  /** Pad labels stay (R1.2); track ids become "track 3" (their order on the board). */
  private who(id: string): string {
    const i = this.board.pcb.tracks.findIndex((t) => t.id === id);
    return i < 0 ? id : ct('pcbTrackN', i + 1);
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
    const list = h('ul', { class: 'cx-pcb-drc', 'data-testid': 'pcb-drc-list' },
      ...this.items.slice(0, 40).map((it) => h('li', { 'data-kind': it.kind },
        h('button', { type: 'button', onclick: () => { this.cam.cx = it.at[0]; this.cam.cy = it.at[1]; this.cam.s = Math.max(this.cam.s, 16); this.applyCam(); } }, this.drcText(it)))));
    const status = h('p', { class: `cx-pcb-drcstate ${this.items.length ? 'bad' : 'ok'}`, 'data-testid': 'pcb-drc-state' }, this.items.length ? ct('pcbDrcN', this.items.length) : ct('pcbDrcOk'));
    const r = b.pcb.rules;
    const kids: (Node | null)[] = [
      h('h3', {}, ct('pcbBoard')),
      h('div', { class: 'cx-row' }, num(ct('pcbBoardW'), 'board-w', b.pcb.w, (v) => this.setSize(v, b.pcb.h)), num(ct('pcbBoardH'), 'board-h', b.pcb.h, (v) => this.setSize(b.pcb.w, v))),
      seg(ct('pcbTool'), 'tool', this.tool, [['select', ct('pcbToolSelect')], ['route', ct('pcbToolRoute')]], (v) => this.setTool(v)),
      seg(ct('pcbLayer'), 'layer', this.layer, [['F', ct('pcbLayerF')], ['B', ct('pcbLayerB')]], (v) => this.setLayer(v)),
      h('label', { class: 'cx-field' }, h('span', { class: 'cx-label' }, ct('pcbWidth')), widthSel),
      fp ? h('div', { class: 'cx-row', 'data-testid': 'pcb-sel' }, h('strong', {}, `${fp.ref}`), h('span', { class: 'cx-muted cx-small' }, fp.fp.name),
        h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-rotate', onclick: () => this.rotateFootprint(fp.key) }, ct('pcbRotate'))) : null,
      tr ? h('div', { class: 'cx-row', 'data-testid': 'pcb-sel' }, h('strong', {}, `${ct('pcbSelTrack')} ${fmt(tr.w)} mm`),
        h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-delete', onclick: () => this.deleteTrack(tr.id) }, ct('pcbDelete'))) : null,
      h('p', { class: 'cx-muted cx-small', 'data-testid': 'pcb-summary' }, b.fps.length ? ct('pcbSummary', b.fps.length, nets, this.con.ratsnest.length) : ct('pcbEmpty')),
      h('button', { type: 'button', class: 'cx-btn', 'data-testid': 'pcb-drc', onclick: () => { this.render(); this.host.toast(this.items.length ? ct('pcbDrcN', this.items.length) : ct('pcbDrcOk')); } }, ct('pcbDrc')),
      status, list,
      h('p', { class: 'cx-muted cx-small' }, ct('pcbRules', fmt(r.clearance), fmt(r.minWidth), fmt(r.edge))),
      h('button', { type: 'button', class: 'cx-btn cx-primary', 'data-testid': 'pcb-export', disabled: !b.fps.length, onclick: () => this.exportZip() }, ct('pcbExport')),
      h('p', { class: 'cx-muted cx-small', 'data-testid': 'pcb-note' }, ct('pcbNote')),
      this.route || this.tool === 'route' ? h('p', { class: 'cx-small', 'data-testid': 'pcb-routing' }, ct('pcbRouting')) : null,
    ];
    this.panel.replaceChildren(...kids.filter((k): k is Node => !!k));
  }
}
