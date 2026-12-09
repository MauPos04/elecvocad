import { describe, expect, it } from 'vitest';
import { AnalogSolver, type AElem } from '../../src/circuits/sim/analog';

// Nodes: 0 ground, 1 = +9 V, 2 = −9 V (split supply), then circuit nodes.
const supplies: AElem[] = [{ kind: 'V', p: 1, n: 0, volts: 9, r: 1e-3 }, { kind: 'V', p: 0, n: 2, volts: 9, r: 1e-3 }];
const oa = (p: number, n: number, o: number): AElem => ({ kind: 'O', p, n, o, vp: 1, vn: 2, gain: 1e5, rout: 50 });

describe('F2-US-28.3 operational amplifier', () => {
  it('inverting amplifier (Rf = 10 kΩ, Rin = 1 kΩ): gain −10 within 1 %', () => {
    for (const vin of [-0.5, 0.1, 0.3]) {
      // 3 = input, 4 = inverting input, 5 = output
      const s = new AnalogSolver(6, [...supplies, { kind: 'V', p: 3, n: 0, volts: vin, r: 1e-3 }, { kind: 'R', a: 3, b: 4, ohms: 1000 }, { kind: 'R', a: 4, b: 5, ohms: 10000 }, oa(0, 4, 5)], 0);
      s.solveDC();
      expect(s.converged).toBe(true);
      expect(Math.abs(s.v[5] / vin + 10)).toBeLessThan(0.1);
    }
  });

  it('voltage follower within 1 %; non-inverting gain 1 + Rf/Rg', () => {
    const f = new AnalogSolver(5, [...supplies, { kind: 'V', p: 3, n: 0, volts: 2.5, r: 1e-3 }, oa(3, 4, 4)], 0);
    f.solveDC();
    expect(Math.abs(f.v[4] - 2.5) / 2.5).toBeLessThan(0.01);
    const n = new AnalogSolver(6, [...supplies, { kind: 'V', p: 3, n: 0, volts: 0.5, r: 1e-3 }, oa(3, 4, 5), { kind: 'R', a: 5, b: 4, ohms: 4700 }, { kind: 'R', a: 4, b: 0, ohms: 1000 }], 0);
    n.solveDC();
    expect(Math.abs(n.v[5] - 0.5 * 5.7) / (0.5 * 5.7)).toBeLessThan(0.01);
  });

  it('output clips 0.1 V inside the rails; open loop works as a comparator around the reference', () => {
    const s = new AnalogSolver(6, [...supplies, { kind: 'V', p: 3, n: 0, volts: 2, r: 1e-3 }, { kind: 'R', a: 3, b: 4, ohms: 1000 }, { kind: 'R', a: 4, b: 5, ohms: 10000 }, oa(0, 4, 5)], 0);
    s.solveDC();
    expect(s.v[5]).toBeCloseTo(-8.9, 1);
    for (const [vin, out] of [[1.9, -8.9], [2.1, 8.9]] as const) {
      const c = new AnalogSolver(6, [...supplies, { kind: 'V', p: 3, n: 0, volts: vin, r: 1e-3 }, { kind: 'V', p: 4, n: 0, volts: 2, r: 1e-3 }, oa(3, 4, 5), { kind: 'R', a: 5, b: 0, ohms: 10000 }], 0);
      c.solveDC();
      expect(c.converged).toBe(true);
      expect(c.v[5]).toBeCloseTo(out, 1);
    }
  });

  it('unpowered op-amp does not drive its output', () => {
    const s = new AnalogSolver(6, [{ kind: 'V', p: 3, n: 0, volts: 1, r: 1e-3 }, oa(3, 4, 4), { kind: 'R', a: 4, b: 0, ohms: 1000 }], 0);
    s.solveDC();
    expect(Math.abs(s.v[4])).toBeLessThan(1e-3);
  });
});
