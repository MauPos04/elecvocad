/**
 * Time-domain analog solver (transient analysis) used by circuits that contain capacitors, inductors,
 * transistors, the signal generator or the oscilloscope. Not SPICE: a small nodal solver with
 *  - Norton-form sources (like the DC solver), optionally time-dependent,
 *  - capacitors and inductors as companion models integrated with BDF2 (Gear order 2) on a fixed step,
 *    starting with one backward-Euler step (the circuit is switched on at t = 0 with no stored energy),
 *  - piecewise-linear diodes (the same model as the DC solver),
 *  - bipolar transistors (simplified Ebers–Moll transport model) and N- and P-channel MOSFETs (square law),
 *    linearised with Newton–Raphson and junction-voltage limiting.
 * `dc: true` solves an operating point instead (capacitors open, inductors as 1 mΩ).
 */
import { GMIN } from './mna';

export interface VSrc { kind: 'V'; p: number; n: number; volts: number; r: number; tag?: string; at?: (t: number) => number }
export type AElem =
  | { kind: 'R'; a: number; b: number; ohms: number; tag?: string }
  | VSrc
  | { kind: 'I'; p: number; n: number; amps: number; tag?: string }
  | { kind: 'D'; a: number; k: number; vf: number; rs: number; tag?: string }
  | { kind: 'C'; a: number; b: number; farads: number; tag?: string }
  | { kind: 'L'; a: number; b: number; henries: number; tag?: string }
  /** Bipolar transistor; `pnp` flips every junction. */
  | { kind: 'Q'; c: number; b: number; e: number; pnp: boolean; beta: number; tag?: string }
  /** Enhancement MOSFET (gate isolated; drain and source are symmetric); `p` = P-channel (every voltage and current reversed, `vth` given as a magnitude). */
  | { kind: 'M'; d: number; g: number; s: number; vth: number; k: number; lambda: number; p?: boolean; tag?: string }
  /** Operational amplifier: inputs p (+) and n (−), output o, supplies vp / vn; open-loop `gain`, output resistance `rout`. */
  | { kind: 'O'; p: number; n: number; o: number; vp: number; vn: number; gain: number; rout: number; tag?: string };

export const VT = 0.025852; // thermal voltage at 27 °C
export const BJT_IS = 1e-14;
export const BJT_BR = 1;
const G_OFF = 1e-9;
const G_JUNCTION = 1e-12;
const L_DC_R = 1e-3;
const VCRIT = VT * Math.log(VT / (Math.SQRT2 * BJT_IS));

/** SPICE-style junction voltage limiting (keeps exp() from exploding between Newton iterations). */
export function pnjlim(vnew: number, vold: number): number {
  if (vnew > VCRIT && Math.abs(vnew - vold) > 2 * VT) {
    if (vold > 0) {
      const arg = 1 + (vnew - vold) / VT;
      return arg > 0 ? vold + VT * Math.log(arg) : VCRIT;
    }
    return VT * Math.log(Math.max(vnew / VT, 1e-30));
  }
  return vnew;
}
const expj = (v: number) => Math.exp(Math.min(v / VT, 80));

/** Ebers–Moll (transport form) for an NPN with voltages already sign-corrected. Returns Ic, Ib and their partials. */
export function bjtEval(vbe: number, vbc: number, beta: number) {
  const ef = expj(vbe), er = expj(vbc);
  const iF = BJT_IS * (ef - 1), iR = BJT_IS * (er - 1);
  const gF = (BJT_IS / VT) * ef + G_JUNCTION, gR = (BJT_IS / VT) * er + G_JUNCTION;
  const ic = iF - iR - iR / BJT_BR + G_JUNCTION * (vbe - vbc) - G_JUNCTION * vbc;
  const ib = iF / beta + iR / BJT_BR + G_JUNCTION * vbe + G_JUNCTION * vbc;
  return { ic, ib, dIcdVbe: gF, dIcdVbc: -gR - gR / BJT_BR, dIbdVbe: gF / beta, dIbdVbc: gR / BJT_BR };
}

/** Square-law MOSFET for vds ≥ 0. Returns Id and partials (gm = ∂Id/∂vgs, gds = ∂Id/∂vds). */
/**
 * Op-amp transfer: target output = mid + half·tanh(gain·(v+ − v−)/half), with the output swing 0.1 V inside the supplies.
 * Without at least 0.3 V of supply the output is off (high impedance).
 */
export function opampEval(d: number, vpos: number, vneg: number, gain: number) {
  const half = (vpos - vneg) / 2 - 0.1, mid = (vpos + vneg) / 2;
  if (half <= 0.05) return { on: false, x: 0, half: 0, mid };
  return { on: true, x: (gain * d) / half, half, mid };
}

export function mosEval(vgs: number, vds: number, vth: number, k: number, lambda: number) {
  const vov = vgs - vth;
  if (vov <= 0) return { id: G_JUNCTION * vds, gm: 0, gds: G_JUNCTION };
  const cl = 1 + lambda * vds;
  if (vds < vov) {
    const id = k * (vov * vds - (vds * vds) / 2) * cl;
    return { id, gm: k * vds * cl, gds: k * (vov - vds) * cl + k * (vov * vds - (vds * vds) / 2) * lambda + G_JUNCTION };
  }
  const id = (k / 2) * vov * vov * cl;
  return { id, gm: k * vov * cl, gds: (k / 2) * vov * vov * lambda + G_JUNCTION };
}

/** LU factorisation with partial pivoting of a dense n×n row-major matrix, in place. Returns false if singular. */
export function luFactor(A: Float64Array, n: number, piv: Int32Array): boolean {
  for (let i = 0; i < n; i++) piv[i] = i;
  for (let c = 0; c < n; c++) {
    let p = c, best = Math.abs(A[c * n + c]);
    for (let r = c + 1; r < n; r++) { const v = Math.abs(A[r * n + c]); if (v > best) { best = v; p = r; } }
    if (best < 1e-18) return false;
    if (p !== c) {
      for (let k = 0; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t; }
      const t = piv[c]; piv[c] = piv[p]; piv[p] = t;
    }
    const d = A[c * n + c];
    for (let r = c + 1; r < n; r++) {
      const f = A[r * n + c] / d;
      if (f === 0) { A[r * n + c] = 0; continue; }
      A[r * n + c] = f;
      for (let k = c + 1; k < n; k++) A[r * n + k] -= f * A[c * n + k];
    }
  }
  return true;
}
export function luSolve(LU: Float64Array, n: number, piv: Int32Array, b: Float64Array, x: Float64Array): void {
  for (let i = 0; i < n; i++) x[i] = b[piv[i]];
  for (let i = 0; i < n; i++) { let s = x[i]; for (let k = 0; k < i; k++) s -= LU[i * n + k] * x[k]; x[i] = s; }
  for (let i = n - 1; i >= 0; i--) { let s = x[i]; for (let k = i + 1; k < n; k++) s -= LU[i * n + k] * x[k]; x[i] = s / LU[i * n + i]; }
}

/**
 * One analog network. Nodes 0…nodeCount-1 are the netlist nets; `ground` is the 0 V reference. Only nets that
 * some element touches become unknowns (empty breadboard strips stay at 0 V and cost nothing).
 */
export class AnalogSolver {
  /** Node voltages (full netlist size) of the last solved instant. */
  readonly v: Float64Array;
  /**
   * Current of each element at the last solved instant: R, C, L, D from a to b (anode to cathode), V out of +,
   * Q into the collector, M into the drain.
   */
  readonly cur: Float64Array;
  /** Simulated time of `v`, in seconds. */
  t = 0;
  converged = true;
  iterations = 0;
  private readonly n: number;
  private readonly idx: Int32Array;
  private readonly A0: Float64Array;
  private readonly A: Float64Array;
  private readonly b: Float64Array;
  private readonly x: Float64Array;
  private readonly piv: Int32Array;
  private luValid = false;
  private staticDirty = true;
  private dc = false;
  private h = 0;
  /** True when the history holds two points spaced by `h` (BDF2); otherwise backward Euler. */
  private ready = false;
  private builtDc = false;
  private builtReady = false;
  /** Step the static matrix was built for (capacitor and inductor conductances depend on it). */
  private builtH = -1;
  /** Integration history per element: [x_n, x_{n-1}] (capacitor voltage a→b or inductor current a→b). */
  private readonly hist: Float64Array;
  private readonly diodeOn: Uint8Array;
  /** Last (limited) junction voltages: Vbe, Vbc for Q; Vgs for M. */
  private readonly jn: Float64Array;
  private readonly nonlinear: boolean;
  /** Set while stamping when a junction limiter clipped a voltage: the iterate is not a solution yet. */
  private limited = false;

  constructor(readonly nodeCount: number, readonly elems: AElem[], readonly ground = 0) {
    this.v = new Float64Array(nodeCount);
    this.cur = new Float64Array(elems.length);
    this.idx = new Int32Array(nodeCount).fill(-1);
    const used = new Uint8Array(nodeCount);
    const mark = (...ns: number[]) => { for (const x of ns) if (x >= 0 && x < nodeCount) used[x] = 1; };
    for (const e of elems) {
      switch (e.kind) {
        case 'R': case 'C': case 'L': mark(e.a, e.b); break;
        case 'V': case 'I': mark(e.p, e.n); break;
        case 'D': mark(e.a, e.k); break;
        case 'Q': mark(e.c, e.b, e.e); break;
        case 'M': mark(e.d, e.g, e.s); break;
        case 'O': mark(e.p, e.n, e.o, e.vp, e.vn); break;
      }
    }
    let n = 0;
    for (let i = 0; i < nodeCount; i++) if (i !== ground && used[i]) this.idx[i] = n++;
    this.n = n;
    this.A0 = new Float64Array(n * n); this.A = new Float64Array(n * n);
    this.b = new Float64Array(n); this.x = new Float64Array(n); this.piv = new Int32Array(n);
    this.hist = new Float64Array(elems.length * 2);
    this.diodeOn = new Uint8Array(elems.length);
    this.jn = new Float64Array(elems.length * 2);
    this.nonlinear = elems.some((e) => e.kind === 'D' || e.kind === 'Q' || e.kind === 'M' || e.kind === 'O');
  }

  /** Number of unknowns. */
  get size() { return this.n; }
  /** Step used by the last `step()` call (s). */
  get stepSize() { return this.h; }

  /** Call after changing an element's `r`, `ohms`, `farads`… in place (not needed for `volts` or `at`). */
  invalidate() { this.staticDirty = true; }

  /** Set the stored state of reactive elements (capacitor voltage or inductor current, a→b); restarts with one BE step. */
  setState(stateOf: (e: AElem, i: number) => number | undefined) {
    this.elems.forEach((e, i) => {
      if (e.kind !== 'C' && e.kind !== 'L') return;
      const s = stateOf(e, i) ?? 0;
      this.hist[2 * i] = s; this.hist[2 * i + 1] = s;
    });
    this.ready = false;
  }
  /** Copy node voltages and diode / junction states from another solver over the same nets (warm start). */
  warmStart(v: ArrayLike<number>) { for (let i = 0; i < this.nodeCount && i < v.length; i++) this.v[i] = v[i]; }
  /** Stored state of a capacitor (voltage a→b) or inductor (current a→b). */
  stateOf(i: number): number { return this.hist[2 * i]; }

  private stampG(A: Float64Array, x: number, y: number, g: number) {
    const n = this.n, i = this.idx[x], j = this.idx[y];
    if (i >= 0) A[i * n + i] += g;
    if (j >= 0) A[j * n + j] += g;
    if (i >= 0 && j >= 0) { A[i * n + j] -= g; A[j * n + i] -= g; }
  }
  private stampJ(x: number, amps: number) { const i = this.idx[x]; if (i >= 0) this.b[i] += amps; }
  /** Current leaving `node` into a device = c + Σ g_k · v(nodes_k). */
  private stampRow(A: Float64Array, node: number, nodes: [number, number, number], g: [number, number, number], c: number) {
    const r = this.idx[node];
    if (r < 0) return;
    const n = this.n;
    for (let k = 0; k < 3; k++) { const j = this.idx[nodes[k]]; if (j >= 0) A[r * n + j] += g[k]; }
    this.b[r] -= c;
  }

  /** Companion model of C / L for the current step: i(a→b) = G·v(a,b) + J. */
  private compG(e: AElem): number {
    if (e.kind === 'C') return this.dc ? 0 : this.ready ? (3 * e.farads) / (2 * this.h) : e.farads / this.h;
    if (e.kind === 'L') return this.dc ? 1 / L_DC_R : this.ready ? (2 * this.h) / (3 * e.henries) : this.h / e.henries;
    return 0;
  }
  private compJ(e: AElem, i: number): number {
    if (this.dc) return 0;
    const x0 = this.hist[2 * i], x1 = this.hist[2 * i + 1];
    if (e.kind === 'C') return -(this.ready ? (e.farads / (2 * this.h)) * (4 * x0 - x1) : (e.farads / this.h) * x0);
    if (e.kind === 'L') return this.ready ? (4 * x0 - x1) / 3 : x0;
    return 0;
  }

  private buildStatic() {
    const A = this.A0, n = this.n;
    A.fill(0);
    for (let i = 0; i < n; i++) A[i * n + i] += GMIN;
    for (const e of this.elems) {
      if (e.kind === 'R') this.stampG(A, e.a, e.b, 1 / Math.max(e.ohms, 1e-6));
      else if (e.kind === 'V') this.stampG(A, e.p, e.n, 1 / e.r);
      else if (e.kind === 'C' || e.kind === 'L') { const g = this.compG(e); if (g) this.stampG(A, e.a, e.b, g); }
    }
    this.staticDirty = false;
    this.luValid = false;
    this.builtDc = this.dc;
    this.builtReady = this.ready;
    this.builtH = this.h;
  }

  private solveAt(t: number): boolean {
    if (this.staticDirty || this.builtDc !== this.dc || this.builtReady !== this.ready || (!this.dc && this.builtH !== this.h)) this.buildStatic();
    const n = this.n, A = this.A, b = this.b, x = this.x, v = this.v, idx = this.idx, elems = this.elems;
    b.fill(0);
    for (let i = 0; i < elems.length; i++) {
      const e = elems[i];
      if (e.kind === 'V') { const vs = e.at ? e.at(t) : e.volts; const g = 1 / e.r; this.stampJ(e.p, vs * g); this.stampJ(e.n, -vs * g); }
      else if (e.kind === 'I') { this.stampJ(e.p, e.amps); this.stampJ(e.n, -e.amps); }
      else if (e.kind === 'C' || e.kind === 'L') { const j = this.compJ(e, i); if (j) { this.stampJ(e.a, -j); this.stampJ(e.b, j); } }
    }
    if (!this.nonlinear) {
      if (!this.luValid) { A.set(this.A0); if (!luFactor(A, n, this.piv)) return false; this.luValid = true; }
      luSolve(A, n, this.piv, b, x);
      for (let k = 0; k < this.nodeCount; k++) v[k] = idx[k] >= 0 ? x[idx[k]] : 0;
      this.iterations = 1;
      this.converged = true;
      return true;
    }
    this.luValid = false;
    const b0 = Float64Array.from(b);
    let freeze = false;
    for (let it = 0; it < 150; it++) {
      A.set(this.A0);
      b.set(b0);
      this.limited = false;
      for (let i = 0; i < elems.length; i++) {
        const e = elems[i];
        if (e.kind === 'D') {
          if (this.diodeOn[i]) { const g = 1 / e.rs; this.stampG(A, e.a, e.k, g); this.stampJ(e.a, e.vf * g); this.stampJ(e.k, -e.vf * g); }
          else this.stampG(A, e.a, e.k, G_OFF);
        } else if (e.kind === 'Q') this.stampBjt(A, e, i);
        else if (e.kind === 'M') this.stampMos(A, e, i);
        else if (e.kind === 'O') this.stampOpamp(A, e, i);
      }
      if (!luFactor(A, n, this.piv)) { this.converged = false; return false; }
      luSolve(A, n, this.piv, b, x);
      let moved = false;
      for (let k = 0; k < this.nodeCount; k++) {
        const nv = idx[k] >= 0 ? x[idx[k]] : 0;
        if (Math.abs(nv - v[k]) > 1e-6 + 1e-6 * Math.abs(nv)) moved = true;
        v[k] = nv;
      }
      let flipped = false;
      if (!freeze) for (let i = 0; i < elems.length; i++) {
        const e = elems[i];
        if (e.kind !== 'D') continue;
        const vd = v[e.a] - v[e.k];
        if (!this.diodeOn[i] && vd > e.vf + 1e-9) { this.diodeOn[i] = 1; flipped = true; }
        else if (this.diodeOn[i] && vd < e.vf - 1e-9) { this.diodeOn[i] = 0; flipped = true; }
      }
      if (it >= 60) freeze = true; // diode states cycling: keep them and let the smooth devices settle
      this.iterations = it + 1;
      if (!moved && !flipped && !this.limited) { this.converged = true; return true; }
    }
    this.converged = false;
    return true;
  }

  /** Linearised BJT around the limited junction voltages (SPICE-style companion). */
  private stampBjt(A: Float64Array, e: Extract<AElem, { kind: 'Q' }>, i: number) {
    const s = e.pnp ? -1 : 1, v = this.v;
    const rbe = s * (v[e.b] - v[e.e]), rbc = s * (v[e.b] - v[e.c]);
    const vbe = pnjlim(rbe, this.jn[2 * i]);
    const vbc = pnjlim(rbc, this.jn[2 * i + 1]);
    if (Math.abs(vbe - rbe) > 1e-9 || Math.abs(vbc - rbc) > 1e-9) this.limited = true;
    this.jn[2 * i] = vbe; this.jn[2 * i + 1] = vbc;
    const m = bjtEval(vbe, vbc, e.beta);
    // I_actual ≈ s·(I' − g_be·vbe − g_bc·vbc) + g_be·(vb − ve) + g_bc·(vb − vc)   (s² = 1)
    const icC0 = s * (m.ic - m.dIcdVbe * vbe - m.dIcdVbc * vbc);
    const ibC0 = s * (m.ib - m.dIbdVbe * vbe - m.dIbdVbc * vbc);
    const nodes: [number, number, number] = [e.b, e.e, e.c];
    const gc: [number, number, number] = [m.dIcdVbe + m.dIcdVbc, -m.dIcdVbe, -m.dIcdVbc];
    const gb: [number, number, number] = [m.dIbdVbe + m.dIbdVbc, -m.dIbdVbe, -m.dIbdVbc];
    this.stampRow(A, e.c, nodes, gc, icC0);
    this.stampRow(A, e.b, nodes, gb, ibC0);
    this.stampRow(A, e.e, nodes, [-gc[0] - gb[0], -gc[1] - gb[1], -gc[2] - gb[2]], -icC0 - ibC0);
  }
  private stampMos(A: Float64Array, e: Extract<AElem, { kind: 'M' }>, i: number) {
    const v = this.v, sg = e.p ? -1 : 1;
    let d = e.d, s = e.s;
    if (sg * v[d] < sg * v[s]) { d = e.s; s = e.d; }
    let vgs = sg * (v[e.g] - v[s]);
    const vds = sg * (v[d] - v[s]);
    const old = this.jn[2 * i];
    if (Math.abs(vgs - old) > 2) { vgs = old + Math.sign(vgs - old) * 2; this.limited = true; }
    this.jn[2 * i] = vgs;
    const m = mosEval(vgs, vds, e.vth, e.k, e.lambda);
    // Id ≈ c + gm·(vg − vs) + gds·(vd − vs), leaving the drain (P-channel: sg·Id with sg² = 1 on the slopes).
    const c = sg * (m.id - m.gm * vgs - m.gds * vds);
    this.stampRow(A, d, [e.g, s, d], [m.gm, -m.gm - m.gds, m.gds], c);
    this.stampRow(A, s, [e.g, s, d], [-m.gm, m.gm + m.gds, -m.gds], -c);
  }

  /** Op-amp: Norton output (target voltage through `rout`) linearised around the limited argument of the tanh. */
  private stampOpamp(A: Float64Array, e: Extract<AElem, { kind: 'O' }>, i: number) {
    const v = this.v, m = opampEval(v[e.p] - v[e.n], v[e.vp], v[e.vn], e.gain);
    if (!m.on) { this.stampRow(A, e.o, [e.p, e.n, e.o], [0, 0, G_OFF], 0); return; }
    let x = Math.max(-20, Math.min(20, m.x)); // |x| > 20: fully saturated (tanh = ±1 to double precision)
    const old = this.jn[2 * i];
    if (Math.abs(x - old) > 3) { x = old + Math.sign(x - old) * 3; this.limited = true; }
    this.jn[2 * i] = x;
    const t = Math.tanh(x), vt = m.mid + m.half * t, dt = e.gain * (1 - t * t), d0 = (x * m.half) / e.gain;
    // Current leaving the output node into the op-amp: (vo − vt − dt·(vd − d0)) / rout.
    this.stampRow(A, e.o, [e.p, e.n, e.o], [-dt / e.rout, dt / e.rout, 1 / e.rout], (-vt + dt * d0) / e.rout);
  }

  /** Operating point at time `t` (capacitors open, inductors as 1 mΩ). */
  solveDC(t = 0): boolean {
    this.dc = true;
    const ok = this.solveAt(t);
    this.t = t;
    this.updateCurrents();
    this.dc = false;
    return ok;
  }

  /**
   * Small-signal conductance matrix at the last operating point (1.8.0, AC analysis): resistors, source resistances,
   * diodes by their state and the Newton companion slopes of transistors and op-amps. Capacitors and inductors are left
   * out (the caller adds jωC and 1/(jωL)). `idx` maps a node to its row (−1 for ground and unused nodes).
   */
  smallSignal(): { n: number; idx: Int32Array; G: Float64Array } {
    const n = this.n, G = new Float64Array(n * n), b = Float64Array.from(this.b);
    for (let i = 0; i < n; i++) G[i * n + i] += GMIN;
    this.elems.forEach((e, i) => {
      if (e.kind === 'R') this.stampG(G, e.a, e.b, 1 / Math.max(e.ohms, 1e-6));
      else if (e.kind === 'V') this.stampG(G, e.p, e.n, 1 / e.r);
      else if (e.kind === 'D') this.stampG(G, e.a, e.k, this.diodeOn[i] ? 1 / e.rs : G_OFF);
      else if (e.kind === 'Q') this.stampBjt(G, e, i);
      else if (e.kind === 'M') this.stampMos(G, e, i);
      else if (e.kind === 'O') this.stampOpamp(G, e, i);
    });
    this.b.set(b);
    return { n, idx: this.idx, G };
  }

  /** Advance one step of `h` seconds (switch-on at t = 0 with zero stored energy unless `setState` was used). */
  step(h: number): boolean {
    if (h !== this.h) { this.h = h; this.ready = false; }
    const t = this.t + h;
    const ok = this.solveAt(t);
    this.t = t;
    this.updateCurrents();
    for (let i = 0; i < this.elems.length; i++) {
      const e = this.elems[i];
      if (e.kind !== 'C' && e.kind !== 'L') continue;
      this.hist[2 * i + 1] = this.hist[2 * i];
      this.hist[2 * i] = e.kind === 'C' ? this.v[e.a] - this.v[e.b] : this.cur[i];
    }
    this.ready = true;
    return ok;
  }

  private updateCurrents() {
    const v = this.v;
    for (let i = 0; i < this.elems.length; i++) {
      const e = this.elems[i];
      let c = 0;
      switch (e.kind) {
        case 'R': c = (v[e.a] - v[e.b]) / Math.max(e.ohms, 1e-6); break;
        case 'V': c = ((e.at ? e.at(this.t) : e.volts) - (v[e.p] - v[e.n])) / e.r; break;
        case 'I': c = e.amps; break;
        case 'D': { const vd = v[e.a] - v[e.k]; c = this.diodeOn[i] ? (vd - e.vf) / e.rs : vd * G_OFF; break; }
        case 'C': case 'L': c = this.compG(e) * (v[e.a] - v[e.b]) + this.compJ(e, i); break;
        case 'Q': { const s = e.pnp ? -1 : 1; c = s * bjtEval(s * (v[e.b] - v[e.e]), s * (v[e.b] - v[e.c]), e.beta).ic; break; }
        case 'M': {
          const sg = e.p ? -1 : 1;
          let d = e.d, so = e.s, sign = sg;
          if (sg * v[d] < sg * v[so]) { d = e.s; so = e.d; sign = -sg; }
          c = sign * mosEval(sg * (v[e.g] - v[so]), sg * (v[d] - v[so]), e.vth, e.k, e.lambda).id;
          break;
        }
        case 'O': { const m = opampEval(v[e.p] - v[e.n], v[e.vp], v[e.vn], e.gain); c = m.on ? (m.mid + m.half * Math.tanh(m.x) - v[e.o]) / e.rout : -v[e.o] * G_OFF; break; }
      }
      this.cur[i] = c;
    }
  }

  /** Base current of a BJT at the last solution. */
  baseCurrent(i: number): number {
    const e = this.elems[i];
    if (e.kind !== 'Q') return 0;
    const s = e.pnp ? -1 : 1, v = this.v;
    return s * bjtEval(s * (v[e.b] - v[e.e]), s * (v[e.b] - v[e.c]), e.beta).ib;
  }
}
