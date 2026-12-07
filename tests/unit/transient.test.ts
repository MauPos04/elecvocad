import { describe, expect, it } from 'vitest';
import { AnalogSolver, type AElem } from '../../src/circuits/sim/analog';
import { solveDC, type Elem } from '../../src/circuits/sim/mna';

/** Run a transient for `tEnd` seconds with step `h`, sampling the node-voltage function `probe` at every step. */
function run(s: AnalogSolver, h: number, tEnd: number, probe: (s: AnalogSolver) => number) {
  const t: number[] = [], y: number[] = [];
  const steps = Math.round(tEnd / h);
  for (let k = 0; k < steps; k++) { s.step(h); t.push(s.t); y.push(probe(s)); }
  return { t, y };
}
const at = (r: { t: number[]; y: number[] }, time: number) => {
  const i = r.t.findIndex((x) => x >= time - 1e-12);
  return r.y[i];
};
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('F2-US-26 transient solver: reference circuits with explicit tolerances', () => {
  it('changing the step size mid-run keeps the RC curve (regression: the matrix must follow the new step)', () => {
    const s = new AnalogSolver(3, [{ kind: 'V', p: 1, n: 0, volts: 5, r: 1e-3 }, { kind: 'R', a: 1, b: 2, ohms: 1000 }, { kind: 'C', a: 2, b: 0, farads: 1e-6 }], 0);
    for (let k = 0; k < 50; k++) s.step(10e-6);
    s.step(1e-9); // a digital device settling pass
    for (let k = 0; k < 50; k++) s.step(10e-6);
    expect(rel(s.v[2], 5 * (1 - Math.exp(-1)))).toBeLessThan(0.005);
  });

  it('RC charge (5 V, 1 kΩ, 1 µF, τ = 1 ms): v(τ), v(3τ), v(5τ) within 0.5 % of 5·(1 − e^(−t/τ))', () => {
    // 1 = +5 V, 2 = capacitor top, 0 = ground.
    const els: AElem[] = [{ kind: 'V', p: 1, n: 0, volts: 5, r: 1e-3 }, { kind: 'R', a: 1, b: 2, ohms: 1000 }, { kind: 'C', a: 2, b: 0, farads: 1e-6 }];
    const s = new AnalogSolver(3, els, 0);
    const r = run(s, 10e-6, 6e-3, (x) => x.v[2]);
    for (const k of [1, 3, 5]) expect(rel(at(r, k * 1e-3), 5 * (1 - Math.exp(-k)))).toBeLessThan(0.005);
    expect(r.y[0]).toBeLessThan(0.06); // starts discharged (switch-on at t = 0)
  });

  it('RL rise (5 V, 100 Ω, 10 mH, τ = 100 µs): i(τ) and i(4τ) within 0.5 % of 50 mA·(1 − e^(−t/τ))', () => {
    const L: AElem = { kind: 'L', a: 2, b: 0, henries: 10e-3 };
    const s = new AnalogSolver(3, [{ kind: 'V', p: 1, n: 0, volts: 5, r: 1e-3 }, { kind: 'R', a: 1, b: 2, ohms: 100 }, L], 0);
    const r = run(s, 1e-6, 500e-6, (x) => x.cur[2]);
    for (const k of [1, 4]) expect(rel(at(r, k * 100e-6), 0.05 * (1 - Math.exp(-k)))).toBeLessThan(0.005);
  });

  it('series RLC step (10 Ω, 10 mH, 1 µF): ringing period within 1 % and peak decay within 3 % of theory', () => {
    const R = 10, Lh = 10e-3, Cf = 1e-6;
    const els: AElem[] = [{ kind: 'V', p: 1, n: 0, volts: 5, r: 1e-3 }, { kind: 'R', a: 1, b: 2, ohms: R }, { kind: 'L', a: 2, b: 3, henries: Lh }, { kind: 'C', a: 3, b: 0, farads: Cf }];
    const s = new AnalogSolver(4, els, 0);
    const r = run(s, 1e-6, 6e-3, (x) => x.v[3] - 5);
    const alpha = R / (2 * Lh), w0 = 1 / Math.sqrt(Lh * Cf), wd = Math.sqrt(w0 * w0 - alpha * alpha);
    const Td = (2 * Math.PI) / wd;
    // Local maxima of the ringing.
    const peaks: { t: number; y: number }[] = [];
    for (let i = 1; i < r.y.length - 1; i++) if (r.y[i] > r.y[i - 1] && r.y[i] >= r.y[i + 1] && r.y[i] > 0) peaks.push({ t: r.t[i], y: r.y[i] });
    expect(peaks.length).toBeGreaterThanOrEqual(4);
    const period = (peaks[3].t - peaks[0].t) / 3;
    expect(rel(period, Td)).toBeLessThan(0.01);
    const decay = peaks[2].y / peaks[1].y;
    expect(rel(decay, Math.exp(-alpha * Td))).toBeLessThan(0.03);
  });

  it('RC low-pass with a 1 V sine at the cut-off frequency: gain 0.707 ± 2 %, phase −45° ± 2°', () => {
    const R = 1000, Cf = 100e-9, fc = 1 / (2 * Math.PI * R * Cf);
    const src: AElem = { kind: 'V', p: 1, n: 0, volts: 0, r: 1e-3, at: (t) => Math.sin(2 * Math.PI * fc * t) };
    const s = new AnalogSolver(3, [src, { kind: 'R', a: 1, b: 2, ohms: R }, { kind: 'C', a: 2, b: 0, farads: Cf }], 0);
    const T = 1 / fc, h = T / 400;
    const r = run(s, h, 12 * T, (x) => x.v[2]);
    // Fourier components over the last 4 periods.
    let a = 0, b = 0, n = 0;
    for (let i = 0; i < r.t.length; i++) if (r.t[i] > 8 * T) { const w = 2 * Math.PI * fc * r.t[i]; a += r.y[i] * Math.sin(w); b += r.y[i] * Math.cos(w); n++; }
    const gain = (2 * Math.hypot(a, b)) / n, phase = (Math.atan2(b, a) * 180) / Math.PI;
    expect(Math.abs(gain - Math.SQRT1_2) / Math.SQRT1_2).toBeLessThan(0.02);
    expect(Math.abs(phase + 45)).toBeLessThan(2);
  });

  it('NPN as a switch: base through 1 kΩ at 5 V saturates (Vce < 0.2 V, LED ≈ 13 mA); base at 0 V cuts off (< 1 µA)', () => {
    // 1 = 5 V, 2 = base drive, 3 = base, 4 = LED anode, 5 = collector.
    const mk = (vb: number) => {
      const q: AElem = { kind: 'Q', c: 5, b: 3, e: 0, pnp: false, beta: 100 };
      const led: AElem = { kind: 'D', a: 4, k: 5, vf: 2, rs: 2 };
      const s = new AnalogSolver(6, [{ kind: 'V', p: 1, n: 0, volts: 5, r: 1e-3 }, { kind: 'V', p: 2, n: 0, volts: vb, r: 1e-3 }, { kind: 'R', a: 2, b: 3, ohms: 1000 }, { kind: 'R', a: 1, b: 4, ohms: 220 }, led, q], 0);
      s.solveDC();
      return { s, ic: s.cur[5], iled: s.cur[4] };
    };
    const on = mk(5);
    expect(on.s.converged).toBe(true);
    expect(on.s.v[5]).toBeLessThan(0.2);
    expect(on.s.v[3]).toBeGreaterThan(0.6);
    expect(on.s.v[3]).toBeLessThan(0.85);
    expect(on.iled).toBeGreaterThan(0.012);
    expect(on.iled).toBeLessThan(0.0136);
    const off = mk(0);
    expect(Math.abs(off.ic)).toBeLessThan(1e-6);
  });

  it('NPN in the active region: Ic ≈ β·Ib within 5 %', () => {
    // Base current 10 µA from a 5 V source through 430 kΩ; collector to 5 V through 1 kΩ: Ic ≈ 1 mA, active.
    const q: AElem = { kind: 'Q', c: 3, b: 2, e: 0, pnp: false, beta: 100 };
    const s = new AnalogSolver(4, [{ kind: 'V', p: 1, n: 0, volts: 5, r: 1e-3 }, { kind: 'R', a: 1, b: 2, ohms: 430e3 }, { kind: 'R', a: 1, b: 3, ohms: 1000 }, q], 0);
    s.solveDC();
    const ib = s.baseCurrent(3), ic = s.cur[3];
    expect(rel(ic / ib, 100)).toBeLessThan(0.05);
    expect(s.v[3]).toBeGreaterThan(1);
  });

  it('PNP high-side switch: base pulled to 0 V through 1 kΩ conducts, base at 5 V is off', () => {
    const mk = (vb: number) => {
      const q: AElem = { kind: 'Q', c: 3, b: 4, e: 1, pnp: true, beta: 100 };
      const s = new AnalogSolver(5, [{ kind: 'V', p: 1, n: 0, volts: 5, r: 1e-3 }, { kind: 'V', p: 2, n: 0, volts: vb, r: 1e-3 }, { kind: 'R', a: 2, b: 4, ohms: 1000 }, { kind: 'R', a: 3, b: 0, ohms: 220 }, q], 0);
      s.solveDC();
      return s;
    };
    const on = mk(0);
    expect(on.converged).toBe(true);
    expect(on.v[3]).toBeGreaterThan(4.7); // load sees almost the full 5 V
    expect(on.cur[4]).toBeLessThan(-0.02); // current flows out of the collector (sign: into the collector)
    expect(mk(5).v[3]).toBeLessThan(1e-3);
  });

  it('N-MOSFET (Vth 2 V, k 0.5 A/V²): gate at 5 V switches a 220 Ω + LED load (Vds < 20 mV); gate at 0 V is off', () => {
    const mk = (vg: number) => {
      const m: AElem = { kind: 'M', d: 4, g: 2, s: 0, vth: 2, k: 0.5, lambda: 0.01 };
      const s = new AnalogSolver(5, [{ kind: 'V', p: 1, n: 0, volts: 5, r: 1e-3 }, { kind: 'V', p: 2, n: 0, volts: vg, r: 1e-3 }, { kind: 'R', a: 1, b: 3, ohms: 220 }, { kind: 'D', a: 3, k: 4, vf: 2, rs: 2 }, m], 0);
      s.solveDC();
      return s;
    };
    const on = mk(5);
    expect(on.converged).toBe(true);
    expect(on.v[4]).toBeLessThan(0.02);
    expect(on.cur[4]).toBeGreaterThan(0.012);
    expect(Math.abs(mk(0).cur[4])).toBeLessThan(1e-6);
  });

  it('operating point matches the DC solver on a linear + LED network (same model, no drift)', () => {
    const els: Elem[] = [{ kind: 'V', p: 1, n: 0, volts: 9, r: 1e-3 }, { kind: 'R', a: 1, b: 2, ohms: 470 }, { kind: 'D', a: 2, k: 3, vf: 2, rs: 2 }, { kind: 'R', a: 3, b: 0, ohms: 1000 }, { kind: 'R', a: 2, b: 0, ohms: 2200 }];
    const ref = solveDC(5, els, 0);
    const s = new AnalogSolver(5, els as AElem[], 0);
    s.solveDC();
    for (let i = 0; i < 5; i++) expect(s.v[i]).toBeCloseTo(ref.v[i], 6);
  });
});
