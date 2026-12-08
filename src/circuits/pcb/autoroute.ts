/**
 * Basic autorouter (1.10.0, ADR 0020): our own grid maze router, written from the textbook Lee / A* idea, no code from
 * any other router. The board is a grid of cells on two layers; every copper item of another net, the board edge,
 * mounting holes and keep-outs block the cells closer than the clearance plus half the track width. Each missing
 * connection of the ratsnest (shortest first) is searched with A* (8 directions, a small cost per bend, a via cost to
 * change layer); found paths become tracks and vias and block the cells around them for the next nets.
 * It is a helper: it does not rip up and retry, so a dense board may keep some connections for manual routing.
 */
import { newId } from '../model';
import {
  MOUNT_HOLE, VIA_DEFAULT, connectivity, contains, extent, gap, padShape, viaShape,
  type Board, type BoardPad, type Layer, type PcbTrack, type PcbVia, type Shape, type XY,
} from './board';

export interface AutorouteOptions { width: number; grid?: number; viaCost?: number; maxMs?: number; layers?: Layer[] }
export interface AutorouteResult { tracks: PcbTrack[]; vias: PcbVia[]; routed: number; failed: [string, string][]; ms: number }

const FREE = -1, HARD = -2;
const DIRS: [number, number][] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

class MinHeap {
  private k: number[] = [];
  private v: number[] = [];
  get size() { return this.k.length; }
  push(key: number, val: number) {
    const k = this.k, v = this.v;
    let i = k.length;
    k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop(): number {
    const k = this.k, v = this.v, top = v[0], lk = k.pop()!, lv = v.pop()!;
    if (k.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= k.length) break;
        if (c + 1 < k.length && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

export function autoroute(b: Board, opts: AutorouteOptions): AutorouteResult {
  const t0 = performance.now();
  const g = opts.grid ?? 0.635, w = opts.width, viaCost = opts.viaCost ?? 10, maxMs = opts.maxMs ?? 4000;
  const layers: Layer[] = opts.layers ?? ['F', 'B'];
  const R = b.pcb.rules, cl = R.clearance;
  const cols = Math.floor(b.pcb.w / g) + 1, rows = Math.floor(b.pcb.h / g) + 1, N = cols * rows;
  const L = (l: Layer) => (l === 'F' ? 0 : 1);
  const grid = [new Int32Array(N).fill(FREE), new Int32Array(N).fill(FREE)];
  const viaGrid = new Int32Array(N).fill(FREE);
  const vd = VIA_DEFAULT.d;
  const cell = (i: number, j: number): XY => [i * g, j * g];
  const mark = (arr: Int32Array, idx: number, net: number) => { const c = arr[idx]; arr[idx] = c === FREE ? net : c === net ? c : HARD; };
  /** Block the cells whose track (or via) of radius `r` would come closer than the clearance to `sh`. */
  const stamp = (sh: Shape, ls: Layer[], net: number, onVia = true, clear = cl) => {
    const [x0, y0, x1, y1] = extent(sh);
    const reach = clear + Math.max(w / 2, vd / 2);
    const i0 = Math.max(0, Math.floor((x0 - reach) / g)), i1 = Math.min(cols - 1, Math.ceil((x1 + reach) / g));
    const j0 = Math.max(0, Math.floor((y0 - reach) / g)), j1 = Math.min(rows - 1, Math.ceil((y1 + reach) / g));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = cell(i, j), d = gap({ k: 'cap', a: c, b: c, r: 0 }, sh), idx = j * cols + i;
      if (d < clear + w / 2 - 1e-9) for (const l of ls) mark(grid[L(l)], idx, net);
      if (onVia && d < clear + vd / 2 - 1e-9) mark(viaGrid, idx, net);
    }
  };
  const con = connectivity(b);
  // Board edge.
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const [x, y] = cell(i, j), d = Math.min(x, y, b.pcb.w - x, b.pcb.h - y), idx = j * cols + i;
    if (d < R.edge + w / 2) { grid[0][idx] = HARD; grid[1][idx] = HARD; }
    if (d < R.edge + vd / 2) viaGrid[idx] = HARD;
  }
  b.pads.forEach((p) => stamp(padShape(p), p.layers, p.net >= 0 ? p.net : HARD));
  b.pcb.tracks.forEach((t, ti) => { const net = con.trackNet[ti] >= 0 ? con.trackNet[ti] : HARD; for (let k = 1; k < t.pts.length; k++) stamp({ k: 'cap', a: t.pts[k - 1], b: t.pts[k], r: t.w / 2 }, [t.layer], net); });
  b.vias.forEach((v, vi) => stamp(viaShape(v), ['F', 'B'], con.viaNet[vi] >= 0 ? con.viaNet[vi] : HARD));
  for (const [x, y] of b.holes) stamp({ k: 'cap', a: [x, y], b: [x, y], r: MOUNT_HOLE.drill / 2 }, ['F', 'B'], HARD);
  for (const k of b.pcb.keepouts ?? []) {
    const sh: Shape = { k: 'poly', pts: k.pts };
    if (k.tracks) stamp(sh, k.layers, HARD, false, 0);
    if (k.vias) stamp(sh, [], HARD, true, 0);
  }
  // Pours are not obstacles: they are refilled around whatever is routed through them.
  for (const l of [0, 1] as const) if (!layers.includes(l === 0 ? 'F' : 'B')) grid[l].fill(HARD);

  const tracks: PcbTrack[] = [];
  const vias: PcbVia[] = [];
  const failed: [string, string][] = [];
  let routed = 0;
  /** Grid cells (with layer) inside a pad, usable by its net. */
  const padCells = (p: BoardPad): number[] => {
    const out: number[] = [];
    const sh = padShape(p);
    const [x0, y0, x1, y1] = extent(sh);
    for (let j = Math.max(0, Math.floor(y0 / g)); j <= Math.min(rows - 1, Math.ceil(y1 / g)); j++) for (let i = Math.max(0, Math.floor(x0 / g)); i <= Math.min(cols - 1, Math.ceil(x1 / g)); i++) {
      if (!contains(sh, cell(i, j))) continue;
      for (const l of p.layers) { const li = L(l), c = grid[li][j * cols + i]; if (c === FREE || c === p.net) out.push(li * N + j * cols + i); }
    }
    if (!out.length) {
      // A small or off-grid pad: the nearest free cell centre, joined to the pad centre by a short stub.
      const i = Math.round(p.X / g), j = Math.round(p.Y / g);
      for (const l of p.layers) { const li = L(l); if (i >= 0 && j >= 0 && i < cols && j < rows) { const c = grid[li][j * cols + i]; if (c === FREE || c === p.net) out.push(li * N + j * cols + i); } }
    }
    return out;
  };
  const conns = [...con.ratsnest].sort((a, c) => Math.hypot(a[0].X - a[1].X, a[0].Y - a[1].Y) - Math.hypot(c[0].X - c[1].X, c[0].Y - c[1].Y));
  for (const [pa, pb] of conns) {
    if (performance.now() - t0 > maxMs) { failed.push([`${pa.ref}.${pa.num}`, `${pb.ref}.${pb.num}`]); continue; }
    const net = pa.net;
    const starts = padCells(pa), goals = new Set(padCells(pb));
    const path = starts.length && goals.size ? search(starts, goals, net, pb) : null;
    if (!path) { failed.push([`${pa.ref}.${pa.num}`, `${pb.ref}.${pb.num}`]); continue; }
    routed++;
    emit(path, net, pa, pb);
  }
  return { tracks, vias, routed, failed, ms: performance.now() - t0 };

  function search(starts: number[], goals: Set<number>, net: number, target: BoardPad): number[] | null {
    // State = layer * N + cell, times 9 headings (8 directions + none).
    const S = 2 * N * 9;
    const gcost = new Float32Array(S).fill(Infinity);
    const prev = new Int32Array(S).fill(-1);
    const heap = new MinHeap();
    const ti = target.X / g, tj = target.Y / g;
    const hcost = (idx: number) => { const i = idx % cols, j = (idx - i) / cols, dx = Math.abs(i - ti), dy = Math.abs(j - tj); return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy); };
    const pass = (li: number, idx: number) => { const c = grid[li][idx]; return c === FREE || c === net; };
    for (const s of starts) { const st = s * 9 + 8; gcost[st] = 0; heap.push(hcost(s % N), st); }
    let expanded = 0;
    while (heap.size) {
      const st = heap.pop();
      const node = Math.floor(st / 9), dir = st % 9;
      if (goals.has(node)) {
        const out: number[] = [];
        for (let x = st; x >= 0; x = prev[x]) out.push(Math.floor(x / 9));
        return out.reverse();
      }
      if (++expanded > 600000) return null;
      const gc = gcost[st];
      const li = Math.floor(node / N), idx = node % N, i = idx % cols, j = (idx - i) / cols;
      for (let d = 0; d < 8; d++) {
        const ni = i + DIRS[d][0], nj = j + DIRS[d][1];
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const nidx = nj * cols + ni;
        if (!pass(li, nidx)) continue;
        if (DIRS[d][0] && DIRS[d][1] && (!pass(li, j * cols + ni) || !pass(li, nj * cols + i))) continue;
        const step = DIRS[d][0] && DIRS[d][1] ? Math.SQRT2 : 1;
        const turn = dir === 8 || dir === d ? 0 : (Math.abs(dir - d) % 4 === 0 ? 3 : 0.4);
        const ns = (li * N + nidx) * 9 + d, nc = gc + step + turn;
        if (nc < gcost[ns]) { gcost[ns] = nc; prev[ns] = st; heap.push(nc + hcost(nidx), ns); }
      }
      // Change layer through a via.
      const oli = 1 - li, vc = viaGrid[idx];
      if ((vc === FREE || vc === net) && pass(oli, idx)) {
        const ns = (oli * N + idx) * 9 + 8, nc = gc + viaCost;
        if (nc < gcost[ns]) { gcost[ns] = nc; prev[ns] = st; heap.push(nc + hcost(idx), ns); }
      }
    }
    return null;
  }

  function emit(path: number[], net: number, pa: BoardPad, pb: BoardPad) {
    const at = (node: number): XY => { const idx = node % N, i = idx % cols; return [Math.round(i * g * 1000) / 1000, Math.round(((idx - i) / cols) * g * 1000) / 1000]; };
    const runs: { li: number; pts: XY[] }[] = [];
    const added: PcbVia[] = [];
    for (const node of path) {
      const li = Math.floor(node / N), p = at(node), last = runs.at(-1);
      if (!last || last.li !== li) {
        if (last) added.push({ id: newId('via'), x: p[0], y: p[1], ...VIA_DEFAULT });
        runs.push({ li, pts: [p] });
      } else last.pts.push(p);
    }
    runs[0].pts.unshift([pa.X, pa.Y]);
    runs.at(-1)!.pts.push([pb.X, pb.Y]);
    for (const r of runs) {
      // Drop repeated and collinear points.
      const pts: XY[] = [];
      for (const p of r.pts) {
        if (pts.length && pts.at(-1)![0] === p[0] && pts.at(-1)![1] === p[1]) continue;
        if (pts.length >= 2) {
          const a = pts.at(-2)!, c = pts.at(-1)!;
          if (Math.abs((c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0])) < 1e-6) { pts[pts.length - 1] = p; continue; }
        }
        pts.push(p);
      }
      if (pts.length < 2) continue;
      const layer: Layer = r.li === 0 ? 'F' : 'B';
      tracks.push({ id: newId('tk'), layer, w, pts });
      for (let k = 1; k < pts.length; k++) stamp({ k: 'cap', a: pts[k - 1], b: pts[k], r: w / 2 }, [layer], net);
    }
    for (const v of added) { vias.push(v); stamp(viaShape(v), ['F', 'B'], net); }
  }
}
