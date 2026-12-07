/**
 * Small DC solver: nodal analysis (MNA restricted to Norton-form sources, so the unknowns are
 * node voltages only) with piecewise-linear diodes iterated to a consistent on/off state.
 */
export type Elem =
  | { kind: 'R'; a: number; b: number; ohms: number; tag?: string }
  /** Voltage source V from n (−) to p (+) with internal resistance r (Norton form). */
  | { kind: 'V'; p: number; n: number; volts: number; r: number; tag?: string }
  /** Current source pushing `amps` into node p, out of node n. */
  | { kind: 'I'; p: number; n: number; amps: number; tag?: string }
  /** Diode/LED: off = tiny leakage; on = vf + rs (piecewise linear). */
  | { kind: 'D'; a: number; k: number; vf: number; rs: number; tag?: string };

export interface Solution { v: Float64Array; current: (e: Elem) => number; converged: boolean; diodeOn: boolean[] }

export const GMIN = 1e-9;
const G_OFF = 1e-9;

/** Solve A·x = b in place (partial pivoting). Returns false if singular. */
export function gaussSolve(A: Float64Array[], b: Float64Array): boolean {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let piv = c, best = Math.abs(A[c][c]);
    for (let r = c + 1; r < n; r++) { const v = Math.abs(A[r][c]); if (v > best) { best = v; piv = r; } }
    if (best < 1e-18) return false;
    if (piv !== c) { [A[c], A[piv]] = [A[piv], A[c]]; [b[c], b[piv]] = [b[piv], b[c]]; }
    const rowC = A[c];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / rowC[c];
      if (f === 0) continue;
      const row = A[r];
      for (let k = c; k < n; k++) row[k] -= f * rowC[k];
      b[r] -= f * b[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * b[k];
    b[r] = s / A[r][r];
  }
  return true;
}

/**
 * Solve a network of `nodeCount` nodes; node `ground` is the 0 V reference. Every other node gets GMIN
 * to ground so floating parts never make the matrix singular.
 */
export function solveDC(nodeCount: number, elems: Elem[], ground = 0): Solution {
  const idx = new Int32Array(nodeCount).fill(-1);
  let n = 0;
  for (let i = 0; i < nodeCount; i++) if (i !== ground) idx[i] = n++;
  const diodes = elems.filter((e) => e.kind === 'D') as Extract<Elem, { kind: 'D' }>[];
  const on = diodes.map(() => false);
  let v = new Float64Array(nodeCount);
  let converged = false;
  const seen = new Set<string>();
  for (let iter = 0; iter < 60; iter++) {
    const A = Array.from({ length: n }, () => new Float64Array(n));
    const b = new Float64Array(n);
    const G = (x: number, y: number, g: number) => {
      const i = idx[x], j = idx[y];
      if (i >= 0) A[i][i] += g;
      if (j >= 0) A[j][j] += g;
      if (i >= 0 && j >= 0) { A[i][j] -= g; A[j][i] -= g; }
    };
    const J = (x: number, amps: number) => { const i = idx[x]; if (i >= 0) b[i] += amps; };
    for (let i = 0; i < n; i++) A[i][i] += GMIN;
    let d = 0;
    for (const e of elems) {
      if (e.kind === 'R') G(e.a, e.b, 1 / Math.max(e.ohms, 1e-6));
      else if (e.kind === 'V') { const g = 1 / e.r; G(e.p, e.n, g); J(e.p, e.volts * g); J(e.n, -e.volts * g); }
      else if (e.kind === 'I') { J(e.p, e.amps); J(e.n, -e.amps); }
      else {
        if (on[d]) { const g = 1 / e.rs; G(e.a, e.k, g); J(e.a, e.vf * g); J(e.k, -e.vf * g); } else G(e.a, e.k, G_OFF);
        d++;
      }
    }
    if (!gaussSolve(A, b)) break;
    const nv = new Float64Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) nv[i] = idx[i] >= 0 ? b[idx[i]] : 0;
    v = nv;
    let changed = false;
    diodes.forEach((e, i) => {
      const vd = v[e.a] - v[e.k];
      if (!on[i] && vd > e.vf + 1e-9) { on[i] = true; changed = true; }
      else if (on[i] && vd < e.vf - 1e-9) { on[i] = false; changed = true; }
    });
    if (!changed) { converged = true; break; }
    const key = on.map((x) => (x ? 1 : 0)).join('');
    if (seen.has(key)) {
      // Oscillation between states: turn on only the most forward-biased diode and retry.
      let bestI = -1, best = -Infinity;
      diodes.forEach((e, i) => { const vd = v[e.a] - v[e.k] - e.vf; if (on[i] && vd > best) { best = vd; bestI = i; } });
      on.fill(false);
      if (bestI >= 0) on[bestI] = true;
    }
    seen.add(key);
  }
  const diodeIndex = new Map(diodes.map((e, i) => [e, i]));
  const current = (e: Elem): number => {
    switch (e.kind) {
      case 'R': return (v[e.a] - v[e.b]) / Math.max(e.ohms, 1e-6);
      case 'V': return (e.volts - (v[e.p] - v[e.n])) / e.r; // current delivered out of +
      case 'I': return e.amps;
      case 'D': { const i = diodeIndex.get(e)!; const vd = v[e.a] - v[e.k]; return on[i] ? (vd - e.vf) / e.rs : vd * G_OFF; }
    }
  };
  return { v, current, converged, diodeOn: on };
}
