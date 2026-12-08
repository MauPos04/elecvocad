/**
 * Time-domain simulation of a circuit document: owns an AnalogSolver built from the same elements as the DC path,
 * steps it on a fixed grid, applies the EV-1 pin drives as real waveforms (PWM, tone and servo pulses are square
 * waves in time), averages what the parts show over each displayed frame and feeds the oscilloscopes.
 */
import { flattenDoc } from '../subckt';
import type { CircuitDoc } from '../model';
import { AnalogSolver, type AElem, type VSrc } from './analog';
import {
  buildCircuit, deriveResult, elemPower, PIN_R_OUT, PIN_R_PULLUP, SCOPE_POINTS, tmpElement,
  type Accum, type BuiltCircuit, type CircuitInputs, type CircuitResult, type PinDrive, type PinEl, type ScopeView, type Tagged,
} from './circuit';

/** Largest step (s): 100 points per period of the 490 Hz PWM. */
export const H_MAX = 20e-6;
/** Smallest step (s) the automatic choice may use. */
export const H_MIN = 0.1e-6;
/** Settling step (s) after a digital device switches: about the propagation delay of a logic gate. */
export const H_SETTLE = 1e-9;
/** At most this many settling passes per instant (a ring oscillator made of gates would otherwise never settle). */
const SETTLE_MAX = 40;
/** Peak currents (damage, shorts) are taken after a 100 µs low-pass so microsecond inrush spikes do not count. */
const PEAK_TAU = 100e-6;
const PIN_R_IN = 1e12;

/** Source values of a board pin for the time-domain solver. */
export function pinSource(d: PinDrive): { volts: number; r: number; at?: (t: number) => number } {
  if (d.mode === 'pullup') return { volts: 5, r: PIN_R_PULLUP };
  if (d.mode !== 'out') return { volts: 0, r: PIN_R_IN };
  if (d.duty !== undefined && d.duty > 0 && d.duty < 1 && d.freq) {
    const f = d.freq, duty = d.duty;
    return { volts: 0, r: PIN_R_OUT, at: (t) => (t * f - Math.floor(t * f) < duty ? 5 : 0) };
  }
  return { volts: (d.duty ?? d.level) >= 0.5 ? 5 : 0, r: PIN_R_OUT };
}

/** Smallest 1-2-5 value ≥ x. */
export function nice125(x: number): number {
  if (!(x > 0)) return 1;
  const e = Math.floor(Math.log10(x)), m = x / 10 ** e;
  const k = m <= 1 + 1e-9 ? 1 : m <= 2 + 1e-9 ? 2 : m <= 5 + 1e-9 ? 5 : 10;
  return k * 10 ** e;
}
/** Time-per-division settings offered by the oscilloscope (s). */
export const TDIV_STEPS = [10e-6, 20e-6, 50e-6, 100e-6, 200e-6, 500e-6, 1e-3, 2e-3, 5e-3, 10e-3, 20e-3, 50e-3, 100e-3, 200e-3, 500e-3, 1];

const RING = SCOPE_POINTS * 3;
class ScopeBuffer {
  readonly b1 = new Float32Array(RING);
  readonly b2 = new Float32Array(RING);
  count = 0;
  nextT = 0;
  constructor(readonly id: string, public ch1: number, public ch2: number, public gnd: number, public tdiv: number) {}
  get ts() { return (this.tdiv * 10) / SCOPE_POINTS; }
  sample(t: number, v: Float64Array) {
    if (t + 1e-12 < this.nextT) return;
    const g = this.gnd >= 0 ? v[this.gnd] : 0;
    const k = this.count % RING;
    this.b1[k] = this.ch1 >= 0 ? v[this.ch1] - g : 0;
    this.b2[k] = this.ch2 >= 0 ? v[this.ch2] - g : 0;
    this.count++;
    this.nextT = Math.max(this.nextT + this.ts, t + this.ts * 0.5);
  }
  view(): ScopeView {
    const avail = Math.min(this.count, RING);
    const first = this.count - avail;
    const get = (buf: Float32Array, i: number) => buf[i % RING];
    const trig = this.ch1 >= 0 ? this.b1 : this.b2;
    let start = Math.max(first, this.count - SCOPE_POINTS);
    let triggered = false;
    if (avail > SCOPE_POINTS && (this.ch1 >= 0 || this.ch2 >= 0)) {
      let lo = Infinity, hi = -Infinity;
      for (let i = first; i < this.count; i++) { const x = get(trig, i); if (x < lo) lo = x; if (x > hi) hi = x; }
      if (hi - lo > 1e-3) {
        const level = (lo + hi) / 2;
        for (let k = this.count - SCOPE_POINTS; k > first; k--) {
          if (get(trig, k - 1) < level && get(trig, k) >= level) { start = k; triggered = true; break; }
        }
      }
    } else if (avail <= SCOPE_POINTS) start = first;
    const n = Math.min(SCOPE_POINTS, this.count - start);
    const out = (on: boolean, buf: Float32Array) => {
      if (!on) return null;
      const a = new Float32Array(SCOPE_POINTS);
      for (let i = 0; i < n; i++) a[i] = get(buf, start + i);
      return a;
    };
    const c1 = out(this.ch1 >= 0, this.b1), c2 = out(this.ch2 >= 0, this.b2);
    const vdiv = (a: Float32Array | null): number => {
      if (!a) return 1;
      let m = 0;
      for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(a[i]));
      return Math.max(1e-3, nice125(m / 3.8));
    };
    return { tdiv: this.tdiv, ch: [c1, c2], n, vdiv: [vdiv(c1), vdiv(c2)], triggered };
  }
}

export class TransientCircuit {
  /** Simulated time (s). */
  t = 0;
  /** Integration step (s). */
  h = H_MAX;
  /** Measured cost of one step (ms, moving average); the engine uses it to keep frames within budget. */
  stepMs = 0.01;
  private b!: BuiltCircuit;
  private solver!: AnalogSolver;
  private tagged: Tagged[] = [];
  private pinTagged: [PinEl, VSrc][] = [];
  private tmpOn = new Map<string, boolean>();
  private scopes: ScopeBuffer[] = [];
  /** Called after every time step with the time reached (s): the engine samples instrument probes there. */
  onStep: ((t: number) => void) | null = null;
  private inputs: CircuitInputs = {};
  // frame accumulators
  private w = 0;
  private vSum = new Float64Array(0);
  private curSum = new Float64Array(0);
  private filt = new Float64Array(0);
  private peak = new Float64Array(0);
  /** Energy (J) per dissipating element (R, Q, M) over the frame, and their indices. */
  private powSum = new Float64Array(0);
  private powIdx: number[] = [];
  private instant: CircuitResult | null = null;
  /** Index of every element in the solver (devices read the current of other elements, e.g. a relay coil). */
  private elemIdx = new Map<AElem, number>();
  /** Saved memory of the digital devices by part id (kept across rebuilds). */
  private devSaved = new Map<string, unknown>();

  readonly doc: CircuitDoc;
  constructor(doc: CircuitDoc, inputs: CircuitInputs = {}) { this.doc = flattenDoc(doc); this.rebuild(inputs); }

  /** Rebuild the network (topology or part values changed). Stored capacitor/inductor energy is kept. */
  rebuild(inputs: CircuitInputs) {
    this.inputs = inputs;
    const old = this.solver, oldTagged = this.tagged;
    if (this.b) for (const { part, d } of this.b.devices) this.devSaved.set(part, d.save());
    const state = new Map<string, number>();
    if (old) oldTagged.forEach((t, i) => { if (t.e.kind === 'C' || t.e.kind === 'L') state.set(`${t.part}:${t.role}`, old.stateOf(i)); });
    const b = buildCircuit(this.doc, inputs);
    this.b = b;
    for (const { part, d } of b.devices) if (this.devSaved.has(part)) d.load(this.devSaved.get(part));
    const pn = (id: string, pin: string) => b.net.pinNet(id, pin);
    const tmp: Tagged[] = b.tmpParts.filter((p) => (this.tmpOn.get(p.id) ?? true) && pn(p.id, 'vout') !== pn(p.id, 'gnd')).map((p) => tmpElement(p, b.net, inputs.live));
    this.pinTagged = b.pinEls.filter((pe) => pe.node !== pe.gnd).map((pe) => [pe, { kind: 'V', p: pe.node, n: pe.gnd, ...pinSource(pe.drive) } as VSrc]);
    this.tagged = [...b.base, ...tmp];
    const elems: AElem[] = [...this.tagged.map((t) => t.e), ...this.pinTagged.map((x) => x[1])];
    const s = new AnalogSolver(b.N, elems, b.ground);
    s.t = this.t;
    s.setState((_e, i) => (i < this.tagged.length ? state.get(`${this.tagged[i].part}:${this.tagged[i].role}`) : undefined));
    if (old && old.nodeCount === b.N) s.warmStart(old.v);
    this.solver = s;
    this.elemIdx = new Map(elems.map((e, i) => [e, i]));
    // Oscilloscopes: keep the captured trace when the probes stay on the same nets.
    const prev = new Map(this.scopes.map((x) => [x.id, x]));
    this.scopes = this.doc.parts.filter((p) => p.type === 'scope').map((p) => {
      const conn = (pin: string) => { const n = pn(p.id, pin); return n >= 0 && b.net.componentPins[n] >= 2 ? n : -1; };
      const tdiv = Number(inputs.live?.get(p.id)?.tdiv ?? p.props.tdiv ?? 1e-3) || 1e-3;
      const c1 = conn('ch1'), c2 = conn('ch2'), g = conn('gnd');
      const o = prev.get(p.id);
      if (o && o.tdiv === tdiv && o.ch1 === c1 && o.ch2 === c2 && o.gnd === g) return o;
      const sb = new ScopeBuffer(p.id, c1, c2, g, tdiv);
      sb.nextT = this.t;
      return sb;
    });
    const n = elems.length;
    this.vSum = new Float64Array(b.N); this.curSum = new Float64Array(n); this.filt = new Float64Array(n); this.peak = new Float64Array(n);
    this.powSum = new Float64Array(this.tagged.length);
    this.powIdx = this.tagged.flatMap((t, i) => (t.e.kind === 'R' || t.e.kind === 'Q' || t.e.kind === 'M' ? [i] : []));
    this.w = 0;
    this.h = this.chooseStep();
    this.instant = null;
    if (this.t === 0) this.zeroReactive();
    if (b.devices.length) this.settle(true);
  }

  /**
   * Let the digital devices react to the last solution: each one reads its inputs and sets its outputs; when any output
   * changed, solve again 1 ns later and repeat until nothing changes (a chain of gates settles one gate per pass).
   * `first` takes one settling step before looking (new pin drives are not solved yet).
   */
  private settle(first = false) {
    const devs = this.b.devices;
    if (!devs.length) return;
    const s = this.solver, cur = (e: AElem) => s.cur[this.elemIdx.get(e) ?? -1] ?? 0;
    if (first) this.stepOnce(H_SETTLE);
    for (let k = 0; k < SETTLE_MAX; k++) {
      let changed = false, topo = false;
      for (const { d } of devs) { const r = d.update(s.v, cur); changed ||= r.changed; topo ||= r.topo; }
      if (!changed) return;
      if (topo) s.invalidate();
      this.stepOnce(H_SETTLE);
    }
  }

  /** At switch-on capacitors are discharged and inductors carry no current: solve t = 0 with that state. */
  private zeroReactive() {
    // A DC solve shorts inductors and opens capacitors; for t = 0 we want the opposite, so take one tiny step.
    this.solver.step(1e-9);
    this.solver.t = 0;
  }

  /** New pin drives from the program (cheap: sources change in place). */
  setDrives(inputs: CircuitInputs) {
    this.inputs = inputs;
    let rChanged = false;
    for (const [pe, src] of this.pinTagged) {
      const d = inputs.drives?.get(pe.part)?.[pe.pin];
      if (!d) continue;
      pe.drive = d;
      const ps = pinSource(d);
      if (ps.r !== src.r) rChanged = true;
      src.volts = ps.volts; src.r = ps.r; src.at = ps.at;
    }
    if (rChanged) this.solver.invalidate();
    this.h = this.chooseStep();
    this.instant = null;
    this.settle(true);
  }

  /** Step size: fine enough for the fastest source, the oscilloscope resolution and any LC resonance. */
  chooseStep(): number {
    let h = H_MAX;
    const live = this.inputs.live;
    for (const p of this.doc.parts) {
      if (p.type === 'funcgen') { const f = Number(live?.get(p.id)?.freq ?? p.props.freq ?? 1000); if (f > 0) h = Math.min(h, 1 / (f * 200)); }
    }
    for (const [pe] of this.pinTagged) if (pe.drive.mode === 'out' && pe.drive.freq && pe.drive.duty && pe.drive.duty < 1) h = Math.min(h, 1 / (pe.drive.freq * 100));
    for (const sc of this.scopes) h = Math.min(h, sc.ts);
    const Ls = this.tagged.filter((t) => t.e.kind === 'L').map((t) => (t.e as Extract<AElem, { kind: 'L' }>).henries);
    const Cs = this.tagged.filter((t) => t.e.kind === 'C').map((t) => (t.e as Extract<AElem, { kind: 'C' }>).farads);
    for (const L of Ls) for (const C of Cs) h = Math.min(h, Math.max(1e-6, (2 * Math.PI * Math.sqrt(L * C)) / 60));
    return Math.max(H_MIN, h);
  }

  /** Advance on the fixed grid up to `tEnd` (s) or until `deadline` (performance.now). Returns the reached time. */
  advanceTo(tEnd: number, deadline = Infinity): number {
    const h = this.h;
    let n = 0;
    const t0 = performance.now();
    const digital = this.b.devices.length > 0;
    while (this.t + h <= tEnd + 1e-12) {
      this.stepOnce(h);
      if (digital) this.settle();
      if ((++n & 31) === 0 && performance.now() > deadline) break;
    }
    if (n) this.stepMs = 0.8 * this.stepMs + 0.2 * ((performance.now() - t0) / n);
    return this.t;
  }

  private stepOnce(h: number) {
    const s = this.solver;
    s.step(h);
    this.t = s.t;
    const v = s.v, cur = s.cur, a = Math.min(1, h / PEAK_TAU);
    for (let i = 0; i < this.vSum.length; i++) this.vSum[i] += v[i] * h;
    for (let i = 0; i < cur.length; i++) {
      this.curSum[i] += cur[i] * h;
      const f = (this.filt[i] += (cur[i] - this.filt[i]) * a);
      if (Math.abs(f) > Math.abs(this.peak[i])) this.peak[i] = f;
    }
    for (const i of this.powIdx) this.powSum[i] += this.powerAt(i) * h;
    this.w += h;
    for (const sc of this.scopes) sc.sample(this.t, v);
    this.instant = null;
    this.onStep?.(this.t);
  }

  private powerAt(i: number): number {
    const e = this.tagged[i].e, s = this.solver;
    return elemPower(e, s.v, s.cur[i], e.kind === 'Q' ? s.baseCurrent(i) : 0);
  }

  /** Instantaneous voltage at a part pin (what the microcontroller reads). */
  pinVoltage(partId: string, pinId: string): number { const n = this.b.net.pinNet(partId, pinId); return n >= 0 ? this.solver.v[n] : 0; }
  get netlist() { return this.b.net; }
  get converged() { return this.solver.converged; }
  get size() { return this.solver.size; }

  /** Result at the current instant (no averaging); cached until the next step. */
  current(): CircuitResult {
    if (!this.instant) this.instant = this.derive(this.solver.v, (i) => this.solver.cur[i], (i) => this.solver.cur[i], (i) => this.powerAt(i));
    return this.instant;
  }

  /** Result averaged since the last call (one displayed frame), then reset the accumulators. */
  frame(): CircuitResult {
    if (this.w <= 0) return this.current();
    const w = this.w;
    const vAvg = this.vSum.map((x) => x / w);
    const r = this.derive(vAvg, (i) => this.curSum[i] / w, (i) => this.peak[i], (i) => this.powSum[i] / w);
    this.vSum.fill(0); this.curSum.fill(0); this.peak.fill(0); this.powSum.fill(0); this.w = 0;
    // TMP36 power state follows the averaged supply; a change rebuilds on the next call.
    let changed = false;
    for (const p of this.b.tmpParts) {
      const on = vAvg[this.b.net.pinNet(p.id, 'vs')] - vAvg[this.b.net.pinNet(p.id, 'gnd')] >= 2.7;
      if (on !== (this.tmpOn.get(p.id) ?? true)) { this.tmpOn.set(p.id, on); changed = true; }
    }
    if (changed) this.rebuild(this.inputs);
    return r;
  }

  private derive(v: Float64Array, avg: (i: number) => number, max: (i: number) => number, pow: (i: number) => number): CircuitResult {
    const acc: Accum = { vAvg: v, curAvg: new Map(), curMax: new Map(), pinCurAvg: new Map(), pinCurMax: new Map(), scopes: new Map(), powAvg: new Map() };
    this.tagged.forEach((t, i) => { acc.curAvg.set(t, avg(i)); acc.curMax.set(t, max(i)); });
    for (const i of this.powIdx) acc.powAvg!.set(this.tagged[i], pow(i));
    const off = this.tagged.length;
    this.pinTagged.forEach(([pe], k) => { acc.pinCurAvg.set(pe, avg(off + k)); acc.pinCurMax.set(pe, max(off + k)); });
    for (const sc of this.scopes) acc.scopes!.set(sc.id, sc.view());
    const sv = this.solver.v;
    return deriveResult(this.doc, this.inputs, this.b, acc, (partId, pinId) => { const n = this.b.net.pinNet(partId, pinId); return n >= 0 ? sv[n] : 0; });
  }
}
