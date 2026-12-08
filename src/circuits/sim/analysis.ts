/**
 * Circuit analyses (1.8.0): DC sweep, small-signal frequency response (Bode) and parameter sweep.
 * Not SPICE: the same nodal solver as the simulation. The DC sweep re-solves the operating point for each value;
 * the AC analysis linearises every device at the operating point (the Newton companion conductances of the last
 * iteration), adds jωC and 1/(jωL) and solves the complex system with the signal generator as a 1 V source.
 * Board pins are high-impedance inputs and logic chips keep their initial state during an analysis.
 */
import { AnalogSolver, luFactor, luSolve, type AElem } from './analog';
import { buildCircuit, evaluateCircuit, type CircuitInputs } from './circuit';
import { flattenDoc } from '../subckt';
import type { CircuitDoc, CPart } from '../model';

/** A measurement taken by a meter of the circuit: voltmeter, ammeter or the multimeter in V / A mode. */
export interface Probe { partId: string; unit: 'V' | 'A'; a: string; b: string; role?: string }

export function probesOf(doc: CircuitDoc): Probe[] {
  const out: Probe[] = [];
  for (const p of doc.parts) {
    if (p.type === 'voltmeter') out.push({ partId: p.id, unit: 'V', a: 'pos', b: 'neg' });
    else if (p.type === 'ammeter') out.push({ partId: p.id, unit: 'A', a: 'pos', b: 'neg', role: 'amm' });
    else if (p.type === 'multimeter') {
      const mode = String(p.props.mode ?? 'V');
      if (mode === 'V') out.push({ partId: p.id, unit: 'V', a: 'pos', b: 'com' });
      else if (mode === 'A') out.push({ partId: p.id, unit: 'A', a: 'pos', b: 'com', role: 'amm' });
    }
  }
  return out;
}

/** A value of the circuit that an analysis can step: a source voltage or a component value. */
export interface SweepTarget { partId: string; prop: string; unit: string; log: boolean; min: number; max: number; value: number }

const TARGETS: Partial<Record<CPart['type'], { prop: string; unit: string; log: boolean; min: number; max: number; def: number }[]>> = {
  resistor: [{ prop: 'ohms', unit: 'Ω', log: true, min: 1, max: 10e6, def: 1000 }],
  pot: [{ prop: 'pos', unit: '', log: false, min: 0, max: 1, def: 0.5 }, { prop: 'ohms', unit: 'Ω', log: true, min: 100, max: 1e6, def: 10000 }],
  capacitor: [{ prop: 'farads', unit: 'F', log: true, min: 1e-12, max: 0.1, def: 10e-6 }],
  inductor: [{ prop: 'henries', unit: 'H', log: true, min: 1e-9, max: 10, def: 10e-3 }],
  psu: [{ prop: 'volts', unit: 'V', log: false, min: 0, max: 30, def: 5 }],
  funcgen: [{ prop: 'offset', unit: 'V', log: false, min: -20, max: 20, def: 0 }],
  ldr: [{ prop: 'light', unit: '%', log: false, min: 0, max: 100, def: 50 }],
  npn: [{ prop: 'beta', unit: '', log: true, min: 10, max: 1000, def: 100 }],
  pnp: [{ prop: 'beta', unit: '', log: true, min: 10, max: 1000, def: 100 }],
  nmos: [{ prop: 'vth', unit: 'V', log: false, min: 0.3, max: 10, def: 2 }],
};

export function sweepTargets(doc: CircuitDoc): SweepTarget[] {
  const out: SweepTarget[] = [];
  for (const p of doc.parts) for (const t of TARGETS[p.type] ?? []) {
    const v = Number(p.props[t.prop]);
    out.push({ partId: p.id, prop: t.prop, unit: t.unit, log: t.log, min: t.min, max: t.max, value: Number.isFinite(v) ? v : t.def });
  }
  return out;
}

/** `n` values from `a` to `b`, evenly spaced or (log) evenly spaced in decades. */
export function sweepValues(a: number, b: number, n: number, log: boolean): number[] {
  const k = Math.max(2, Math.min(1001, Math.round(n)));
  if (log && a > 0 && b > 0) { const la = Math.log10(a), lb = Math.log10(b); return Array.from({ length: k }, (_, i) => 10 ** (la + ((lb - la) * i) / (k - 1))); }
  return Array.from({ length: k }, (_, i) => a + ((b - a) * i) / (k - 1));
}
/** Frequencies from f0 to f1, `perDecade` points per decade (both ends included). */
export function decades(f0: number, f1: number, perDecade: number): number[] {
  const n = Math.max(2, Math.round(Math.log10(f1 / f0) * perDecade) + 1);
  return sweepValues(f0, f1, n, true);
}

export interface Trace { partId: string; unit: string; param?: number; y: number[] }
export interface DcResult { x: number[]; traces: Trace[] }
export interface AcTrace { partId: string; unit: string; param?: number; mag: number[]; phase: number[] }
export interface AcResult { f: number[]; gen: string; traces: AcTrace[] }
export type AnalysisError = 'noProbe' | 'noGenerator' | 'singular';

/** Generators hold their offset during DC analyses (amplitude 0). */
function quietGenerators(doc: CircuitDoc, live: Map<string, Record<string, number | string>>) {
  for (const p of doc.parts) if (p.type === 'funcgen') live.set(p.id, { ...(live.get(p.id) ?? {}), amp: 0 });
}
const withValue = (live: Map<string, Record<string, number | string>>, t: { partId: string; prop: string } | undefined, v: number | undefined) => {
  if (t && v !== undefined) live.set(t.partId, { ...(live.get(t.partId) ?? {}), [t.prop]: v });
  return live;
};

/** Operating point for each value of `target`; one trace per meter. */
export function dcSweep(doc: CircuitDoc, target: { partId: string; prop: string }, values: number[], param?: { target: { partId: string; prop: string }; value: number }): DcResult | AnalysisError {
  const probes = probesOf(doc);
  if (!probes.length) return 'noProbe';
  const traces: Trace[] = probes.map((p) => ({ partId: p.partId, unit: p.unit, param: param?.value, y: [] }));
  for (const v of values) {
    const live = new Map<string, Record<string, number | string>>();
    quietGenerators(doc, live);
    withValue(live, param?.target, param?.value);
    withValue(live, target, v);
    const r = evaluateCircuit(doc, { live } as CircuitInputs);
    probes.forEach((p, i) => traces[i].y.push(r.parts.get(p.partId)?.reading?.value ?? NaN));
  }
  return { x: values, traces };
}

/** Small-signal transfer from the (first) signal generator to every meter, at each frequency. Magnitude in dB, phase in degrees. */
export function acSweep(doc: CircuitDoc, freqs: number[], param?: { target: { partId: string; prop: string }; value: number }): AcResult | AnalysisError {
  const probes = probesOf(doc);
  if (!probes.length) return 'noProbe';
  const flat = flattenDoc(doc);
  const gen = flat.parts.find((p) => p.type === 'funcgen');
  if (!gen) return 'noGenerator';
  const live = new Map<string, Record<string, number | string>>();
  quietGenerators(flat, live);
  withValue(live, param?.target, param?.value);
  const b = buildCircuit(flat, { live });
  const elems: AElem[] = b.base.map((t) => t.e);
  const src = b.base.find((t) => t.part === gen.id && t.role === 'src')?.e;
  if (!src || src.kind !== 'V') return 'noGenerator';
  const s = new AnalogSolver(b.N, elems, b.ground);
  s.solveDC(0);
  const lin = s.smallSignal();
  const n = lin.n, m = 2 * n, ix = (node: number) => (node >= 0 && node < lin.idx.length ? lin.idx[node] : -1);
  const M = new Float64Array(m * m), piv = new Int32Array(m), rhs = new Float64Array(m), x = new Float64Array(m);
  const roleR = (partId: string, role: string) => {
    const e = b.base.find((t) => t.part === partId && t.role === role)?.e;
    return e && e.kind === 'R' ? e.ohms : NaN;
  };
  const nodes = probes.map((p) => ({ a: b.net.pinNet(p.partId, p.a), b: b.net.pinNet(p.partId, p.b), r: p.role ? roleR(p.partId, p.role) : NaN }));
  const traces: AcTrace[] = probes.map((p) => ({ partId: p.partId, unit: p.unit, param: param?.value, mag: [], phase: [] }));
  const volt = (node: number): [number, number] => { const i = ix(node); return i >= 0 ? [x[i], x[i + n]] : [0, 0]; };
  for (const f of freqs) {
    const w = 2 * Math.PI * f;
    M.fill(0);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const g = lin.G[r * n + c]; M[r * m + c] = g; M[(r + n) * m + c + n] = g; }
    const stampB = (a: number, bb: number, y: number) => {
      const i = ix(a), j = ix(bb);
      const add = (r: number, c: number, v: number) => { M[r * m + c + n] -= v; M[(r + n) * m + c] += v; };
      if (i >= 0) add(i, i, y);
      if (j >= 0) add(j, j, y);
      if (i >= 0 && j >= 0) { add(i, j, -y); add(j, i, -y); }
    };
    for (const e of elems) {
      if (e.kind === 'C') stampB(e.a, e.b, w * e.farads);
      else if (e.kind === 'L') stampB(e.a, e.b, -1 / (w * e.henries));
    }
    rhs.fill(0);
    const g = 1 / src.r, ip = ix(src.p), inn = ix(src.n);
    if (ip >= 0) rhs[ip] += g;
    if (inn >= 0) rhs[inn] -= g;
    if (!luFactor(M, m, piv)) return 'singular';
    luSolve(M, m, piv, rhs, x);
    const [pr, pi] = volt(src.p), [nr, ni] = volt(src.n);
    const refR = pr - nr, refI = pi - ni, ref2 = refR * refR + refI * refI || 1e-300;
    nodes.forEach((q, k) => {
      const [ar, ai] = volt(q.a), [br, bi] = volt(q.b);
      let hr = ar - br, hi = ai - bi;
      if (traces[k].unit === 'A') { hr /= q.r; hi /= q.r; }
      // H = probe / Vref
      const re = (hr * refR + hi * refI) / ref2, im = (hi * refR - hr * refI) / ref2;
      traces[k].mag.push(20 * Math.log10(Math.max(Math.hypot(re, im), 1e-15)));
      traces[k].phase.push((Math.atan2(im, re) * 180) / Math.PI);
    });
  }
  return { f: freqs, gen: gen.id, traces };
}

/** Frequency (Hz) where a magnitude curve first falls `drop` dB below its value at the first point (linear interpolation in log f). */
export function cornerFrequency(f: number[], mag: number[], drop = 3): number {
  const ref = mag[0] - drop;
  for (let i = 1; i < f.length; i++) if (mag[i] <= ref && mag[i - 1] > ref) {
    const t = (mag[i - 1] - ref) / (mag[i - 1] - mag[i]);
    return 10 ** (Math.log10(f[i - 1]) + t * (Math.log10(f[i]) - Math.log10(f[i - 1])));
  }
  return NaN;
}

/** CSV of a DC or AC result (header names come from `name`). Decimal point, comma separator. */
export function analysisCsv(r: DcResult | AcResult, name: (t: Trace | AcTrace) => string, xName: string): string {
  if ('x' in r) {
    const head = [xName, ...r.traces.map(name)];
    return [head.join(','), ...r.x.map((x, i) => [x, ...r.traces.map((t) => t.y[i])].map(String).join(','))].join('\n') + '\n';
  }
  const head = [xName, ...r.traces.flatMap((t) => [`${name(t)} (dB)`, `${name(t)} (°)`])];
  return [head.join(','), ...r.f.map((f, i) => [f, ...r.traces.flatMap((t) => [t.mag[i], t.phase[i]])].map(String).join(','))].join('\n') + '\n';
}
