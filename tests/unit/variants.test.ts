import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bodyOf, CATALOG, pinsOf } from '../../src/circuits/catalog';
import { EXAMPLES } from '../../src/circuits/examples';
import type { CPart } from '../../src/circuits/model';
import { evaluateCircuit } from '../../src/circuits/sim/circuit';
import { SimEngine } from '../../src/circuits/sim/engine';
import { BJT_PKG, capCan, MOS_PKG, resSize } from '../../src/circuits/variants';
import { MaterialCache } from '../../src/circuit3d/colors3d';
import { modelFor } from '../../src/circuit3d/models';
import { doc, part, pin, wire } from './circuit-helpers';

const at = (p: CPart, id: string) => pinsOf(p).find((x) => x.id === id)!.at;
const ctx = () => ({ mats: new MaterialCache(), map: new Map<string, number>() });
const size = (p: CPart, name: string) => new Box3().setFromObject(modelFor(p.type)(p, ctx()).group.getObjectByName(name)!).getSize(new Vector3());
const run = (d: ReturnType<typeof doc>, ms = 200) => { const e = new SimEngine(d); expect(e.start()).toEqual([]); let f = e.frame(16, 1e9); for (let t = 0; t < ms; t += 16) f = e.frame(16, 1e9); return f; };

describe('F2-US-27 part variants: ratings, packages and pin orders', () => {
  it('parts saved before 1.1 (no variant properties) keep their pins and size', () => {
    for (const t of ['resistor', 'capacitor', 'npn', 'pnp', 'nmos'] as const) {
      const p = part(t, 0, 0);
      expect(pinsOf(p).map((x) => x.at)).toEqual(CATALOG[t].pins.map((x) => x.at));
      if (t !== 'capacitor') expect(bodyOf(p)).toEqual(CATALOG[t].body);
    }
  });

  it('resistor: higher power ratings are longer and spread the leads (⅛ W 3 steps … 2 W 8 steps)', () => {
    expect([0.125, 0.25, 0.5, 1, 2].map((w) => at(part('resistor', 0, 0, { watts: w }), 'p2')[0])).toEqual([3, 4, 5, 6, 8]);
    expect(resSize(99).span).toBe(4); // unknown value → ¼ W
    const l1 = size(part('resistor', 0, 0, { watts: 0.25 }), 'res-body').x, l2 = size(part('resistor', 0, 0, { watts: 2 }), 'res-body').x;
    expect(l2 / l1).toBeCloseTo(15 / 6.3, 1);
  });

  it('electrolytic capacitor: the can grows with C·V; pins stay at 5.08 mm', () => {
    expect(capCan(10e-6, 25)).toEqual({ dia: 6.3, h: 11 });
    expect(capCan(1000e-6, 63).dia).toBeGreaterThan(capCan(1000e-6, 16).dia);
    const small = part('capacitor', 0, 0, { farads: 10e-6, vmax: 16 }), big = part('capacitor', 0, 0, { farads: 2200e-6, vmax: 63 });
    expect(at(big, 'p2')).toEqual(at(small, 'p2'));
    expect(size(big, 'cap-electrolytic').x).toBeGreaterThan(size(small, 'cap-electrolytic').x * 2);
    expect(bodyOf(big)[2] - bodyOf(big)[0]).toBeGreaterThan(bodyOf(small)[2] - bodyOf(small)[0]);
  });

  it('transistor pin order follows the chosen pinout; TO-220 is a bigger body with a tab', () => {
    const q = part('npn', 0, 0, { pinout: 'CBE' });
    expect([at(q, 'c')[0], at(q, 'b')[0], at(q, 'e')[0]]).toEqual([0, 1, 2]);
    const m = part('nmos', 0, 0, { pinout: 'SGD' });
    expect([at(m, 's')[0], at(m, 'g')[0], at(m, 'd')[0]]).toEqual([0, 1, 2]);
    expect(bodyOf(part('npn', 0, 0, { pkg: 'to220' }))[1]).toBeLessThan(bodyOf(part('npn', 0, 0, { pkg: 'to92' }))[1]);
    expect(modelFor('npn')(part('npn', 0, 0, { pkg: 'to220' }), ctx()).group.getObjectByName('to220-tab')).toBeTruthy();
    expect(modelFor('nmos')(part('nmos', 0, 0, { pkg: 'to92' }), ctx()).group.getObjectByName('to92-body')).toBeTruthy();
  });

  it('resistor over its power rating: 9 V on 100 Ω (0.81 W) warns as ¼ W, not as 1 W', () => {
    const mk = (watts: number) => {
      const b = part('battery9v', 0, 0), r = part('resistor', 0, 10, { ohms: 100, watts });
      return { r, res: evaluateCircuit(doc([b, r], [wire(pin(b, 'pos'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(b, 'neg'))]), {}) };
    };
    const q = mk(0.25);
    expect(q.res.parts.get(q.r.id)!.power!).toBeCloseTo(0.81, 2);
    expect(q.res.alerts.some((a) => a.kind === 'overPower' && a.partId === q.r.id && a.limit === 0.25)).toBe(true);
    expect(mk(1).res.alerts.some((a) => a.kind === 'overPower')).toBe(false);
  });

  it('capacitor over its voltage rating: 9 V on a 6.3 V electrolytic warns, on a 16 V one it does not', () => {
    const mk = (vmax: number) => {
      const b = part('battery9v', 0, 0), r = part('resistor', 0, 10, { ohms: 100 }), c = part('capacitor', 10, 10, { farads: 10e-6, vmax });
      return run(doc([b, r, c], [wire(pin(b, 'pos'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(c, 'p1')), wire(pin(c, 'p2'), pin(b, 'neg'))]));
    };
    expect(mk(6.3).alerts.some((a) => a.kind === 'overVoltage' && a.limit === 6.3)).toBe(true);
    expect(mk(16).alerts.some((a) => a.kind === 'overVoltage')).toBe(false);
  });

  it('package limits: 1 A through a TO-92 transistor is over its limit, through a TO-220 it is not', () => {
    expect(BJT_PKG.to92.imax).toBeLessThan(1);
    expect(BJT_PKG.to220.imax).toBeGreaterThan(1);
    const mk = (pkg: string) => {
      // 9 V, 8.2 Ω collector load (≈ 1 A), base through 220 Ω.
      const b = part('battery9v', 0, 0), rb = part('resistor', 0, 10, { ohms: 220 }), q = part('npn', 10, 10, { pkg, beta: 100 }), rl = part('resistor', 20, 10, { ohms: 8.2, watts: 2 });
      const f = run(doc([b, rb, q, rl], [wire(pin(b, 'pos'), pin(rb, 'p1')), wire(pin(rb, 'p2'), pin(q, 'b')), wire(pin(q, 'e'), pin(b, 'neg')), wire(pin(b, 'pos'), pin(rl, 'p1')), wire(pin(rl, 'p2'), pin(q, 'c'))]));
      return { f, q };
    };
    const small = mk('to92'), power = mk('to220');
    expect(small.f.parts.get(small.q.id)!.current!).toBeGreaterThan(0.9);
    expect(small.f.alerts.some((a) => a.kind === 'overCurrent' && a.partId === small.q.id)).toBe(true);
    expect(power.f.alerts.some((a) => a.partId === power.q.id && (a.kind === 'overCurrent' || a.kind === 'overPower'))).toBe(false);
  });

  it('small-signal MOSFET (TO-92) conducts less than a power one at the same gate voltage', () => {
    expect(MOS_PKG.to92.k).toBeLessThan(MOS_PKG.to220.k);
    const mk = (pkg: string) => {
      const b = part('battery9v', 0, 0), rg = part('resistor', 0, 10, { ohms: 1000 }), m = part('nmos', 10, 10, { pkg, vth: 2 }), rl = part('resistor', 20, 10, { ohms: 10, watts: 2 });
      const f = run(doc([b, rg, m, rl], [wire(pin(b, 'pos'), pin(rg, 'p1')), wire(pin(rg, 'p2'), pin(m, 'g')), wire(pin(m, 's'), pin(b, 'neg')), wire(pin(b, 'pos'), pin(rl, 'p1')), wire(pin(rl, 'p2'), pin(m, 'd'))]));
      return f.parts.get(m.id)!.current!;
    };
    expect(mk('to92')).toBeLessThan(mk('to220'));
  });

  it('the twelve examples raise no power or voltage-rating alert', () => {
    for (const ex of EXAMPLES) {
      const d = ex.build();
      const r = d.parts.some((p) => ['capacitor', 'inductor', 'npn', 'pnp', 'nmos', 'funcgen', 'scope'].includes(p.type)) ? run(d, 300) : evaluateCircuit(d, {});
      expect(r.alerts.filter((a) => a.kind === 'overPower' || a.kind === 'overVoltage').map((a) => `${ex.id}:${a.kind}`)).toEqual([]);
    }
  });
});
