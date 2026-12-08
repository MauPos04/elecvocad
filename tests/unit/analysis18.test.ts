/** v1.8.0: analyses (DC sweep, Bode, parameter), SPICE netlists, subcircuits and hierarchical sheets, bill of materials (F2-US-39 … F2-US-43). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOG, pinsOf } from '../../src/circuits/catalog';
import { EXAMPLES } from '../../src/circuits/examples';
import { validateCircuit, type CircuitDoc, type CPart } from '../../src/circuits/model';
import { acSweep, analysisCsv, cornerFrequency, dcSweep, decades, probesOf, sweepTargets, sweepValues, type AcResult, type DcResult } from '../../src/circuits/sim/analysis';
import { evaluateCircuit } from '../../src/circuits/sim/circuit';
import { SimEngine } from '../../src/circuits/sim/engine';
import { exportSpice, importSpice, spiceNumber } from '../../src/circuits/spice';
import { flattenDoc, isRecursive, makeSubckt, MAX_DEPTH, mergeSheet, outerId, portsOf, sheetDoc, syncInstances, type SubcktDef } from '../../src/circuits/subckt';
import { CircuitStore } from '../../src/circuits/store';
import { BOM_DEFAULT, bomCsv, buildBom, loadBomOptions, saveBomOptions } from '../../src/circuits/bom';
import { footprintOf } from '../../src/circuits/pcb/footprints';
import { footprints } from '../../src/circuits/pcb/board';
import { MODELS } from '../../src/circuit3d/models';
import { ct, partName } from '../../src/circuits/i18n';
import { setLang } from '../../src/core/lang';
import { doc, part, pin, wire } from './circuit-helpers';

const ex = (id: string) => EXAMPLES.find((e) => e.id === id)!.build();
const ac = (d: CircuitDoc, f0 = 10, f1 = 1e5, ppd = 60) => { const r = acSweep(d, decades(f0, f1, ppd)); if (typeof r === 'string') throw new Error(r); return r; };
const at = (r: AcResult, f: number, k = 0) => { const i = r.f.reduce((b, x, j) => (Math.abs(Math.log(x / f)) < Math.abs(Math.log(r.f[b] / f)) ? j : b), 0); return { mag: r.traces[k].mag[i], phase: r.traces[k].phase[i] }; };
const RC_FC = 1 / (2 * Math.PI * 1000 * 100e-9);

// The unit tests run in Node: a small in-memory localStorage stands in for the browser's.
beforeEach(() => {
  setLang('es');
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear() });
});

describe('F2-US-39 analyses', () => {
  it('F2-US-39.1 Bode of the RC low-pass: corner at 1/(2πRC) within 1 %, −45° there, −20 dB per decade above it', () => {
    const r = ac(ex('bode'));
    expect(r.traces).toHaveLength(1);
    const fc = cornerFrequency(r.f, r.traces[0].mag);
    expect(Math.abs(fc / RC_FC - 1)).toBeLessThan(0.01);
    expect(at(r, 10).mag).toBeCloseTo(0, 1);
    expect(at(r, RC_FC).phase).toBeGreaterThan(-47);
    expect(at(r, RC_FC).phase).toBeLessThan(-43);
    expect(at(r, 1e5).mag - at(r, 1e4).mag).toBeCloseTo(-20, 0);
  });

  it('F2-US-39.2 series RLC: the voltage on the capacitor peaks at 1/(2π√LC)', () => {
    const d = ex('rlc');
    const c = d.parts.find((p) => p.type === 'capacitor')!, g = d.parts.find((p) => p.type === 'funcgen')!;
    const vm = part('voltmeter', 40, 30);
    const withMeter = { ...d, parts: [...d.parts, vm], wires: [...d.wires, wire(pin(vm, 'pos'), pin(c, 'p1')), wire(pin(vm, 'neg'), pin(g, 'neg'))] };
    const r = ac(withMeter, 100, 10e3, 200);
    const peak = r.f[r.traces[0].mag.indexOf(Math.max(...r.traces[0].mag))];
    const f0 = 1 / (2 * Math.PI * Math.sqrt(0.1 * 100e-9));
    expect(Math.abs(peak / f0 - 1)).toBeLessThan(0.03);
    expect(Math.max(...r.traces[0].mag)).toBeGreaterThan(6);
  });

  it('F2-US-39.3 the op-amp is linearised at its operating point: the non-inverting amplifier has gain 2 (6 dB) and no phase shift', () => {
    const d = ex('opamp');
    const oa = d.parts.find((p) => p.type === 'opamp')!, bat = d.parts.find((p) => p.type === 'battery9v')!;
    const vm = part('voltmeter', 40, 40);
    const withMeter = { ...d, parts: [...d.parts, vm], wires: [...d.wires, wire(pin(vm, 'pos'), pin(oa, 'out')), wire(pin(vm, 'neg'), pin(bat, 'neg'))] };
    const r = ac(withMeter, 100, 1000, 10);
    expect(at(r, 500).mag).toBeCloseTo(20 * Math.log10(2), 1);
    expect(Math.abs(at(r, 500).phase)).toBeLessThan(1);
  });

  it('F2-US-39.4 DC sweep of the LED curve: no current below the knee, (5 V − Vf) / 220 Ω at the top, the LED voltage levels off', () => {
    const d = ex('ivsweep');
    const ps = d.parts.find((p) => p.type === 'psu')!;
    const t = sweepTargets(d).find((x) => x.partId === ps.id && x.prop === 'volts')!;
    expect(t).toMatchObject({ unit: 'V', log: false });
    const r = dcSweep(d, t, sweepValues(0, 5, 11, false)) as DcResult;
    const i = r.traces.find((x) => x.unit === 'A')!.y, v = r.traces.find((x) => x.unit === 'V')!.y;
    expect(i[2]).toBeLessThan(1e-5);
    for (let k = 1; k < i.length; k++) expect(i[k]).toBeGreaterThanOrEqual(i[k - 1] - 1e-9);
    expect(i.at(-1)!).toBeGreaterThan(0.010);
    expect(i.at(-1)!).toBeLessThan(0.016);
    expect(v.at(-1)! - v.at(-3)!).toBeLessThan(0.1);
  });

  it('F2-US-39.5 parameter sweep: doubling R halves the corner; log sweeps are evenly spaced in decades', () => {
    const d = ex('bode');
    const r = d.parts.find((p) => p.type === 'resistor')!;
    const fs = decades(10, 1e5, 60);
    const fc = [1000, 2000].map((ohms) => { const x = acSweep(d, fs, { target: { partId: r.id, prop: 'ohms' }, value: ohms }) as AcResult; return cornerFrequency(x.f, x.traces[0].mag); });
    expect(fc[0] / fc[1]).toBeCloseTo(2, 1);
    expect(sweepValues(1, 1000, 4, true).map((x) => Math.round(x))).toEqual([1, 10, 100, 1000]);
    expect(decades(10, 1000, 10)).toHaveLength(21);
  });

  it('F2-US-39.6 a circuit without a meter or a generator says so; a 1.0 circuit is not changed by an analysis', () => {
    const blink = ex('blink');
    const before = JSON.stringify(blink);
    expect(acSweep(blink, [100])).toBe('noProbe');
    expect(dcSweep(blink, { partId: 'x', prop: 'ohms' }, [1])).toBe('noProbe');
    expect(acSweep(ex('ivsweep'), [100])).toBe('noGenerator');
    expect(JSON.stringify(blink)).toBe(before);
    expect(probesOf(ex('logic')).map((p) => p.unit).sort()).toEqual(['A', 'V']);
  });

  it('F2-US-39.7 results export as CSV: one column per meter (dB and degrees for Bode), one row per point', () => {
    const r = ac(ex('bode'), 10, 1000, 10);
    const csv = analysisCsv(r, () => 'Vc', 'f (Hz)').trim().split('\n');
    expect(csv[0]).toBe('f (Hz),Vc (dB),Vc (°)');
    expect(csv).toHaveLength(r.f.length + 1);
    expect(csv[1].split(',').map(Number).every(Number.isFinite)).toBe(true);
  });
});

describe('F2-US-40 SPICE netlists', () => {
  it('F2-US-40.1 export: ground is node 0, generic models only, the generator has AC 1 and its 50 Ω, meters are marked', () => {
    const { text, skipped } = exportSpice(ex('ivsweep'), 'curva LED');
    expect(text.split('\n')[0]).toBe('* curva LED');
    expect(text).toMatch(/^V1 N\d+ 0 DC 5$/m);
    expect(text).toMatch(/DC 0 ; ammeter$/m);
    expect(text).toMatch(/10meg ; voltmeter$/m);
    expect(text).toMatch(/^\.model DLED_RED D\(/m);
    expect(text.trim().endsWith('.end')).toBe(true);
    expect(skipped).toEqual([]);
    const bode = exportSpice(ex('bode')).text;
    expect(bode).toMatch(/^V1 V1_int 0 DC 0 AC 1 SIN\(0 1 1000\)$/m);
    expect(bode).toMatch(/^R1_OUT V1_int N\d+ 50$/m);
    expect(exportSpice(ex('blink')).skipped.length).toBe(1);
  });

  it('F2-US-40.2 round trip: an exported filter imports back with the same parts and the same Bode corner', () => {
    for (const id of ['bode', 'subckt']) {
      const d = ex(id);
      const back = importSpice(exportSpice(d).text);
      expect(back.skipped).toEqual([]);
      expect(evaluateCircuit(back.doc).alerts).toEqual([]);
      const a = ac(d), b = ac(back.doc);
      expect(Math.abs(cornerFrequency(b.f, b.traces[0].mag) / cornerFrequency(a.f, a.traces[0].mag) - 1)).toBeLessThan(0.01);
    }
    const iv = importSpice(exportSpice(ex('ivsweep')).text).doc.parts.map((p) => p.type).sort();
    expect(iv).toEqual(['ammeter', 'led', 'psu', 'resistor', 'voltmeter']);
  });

  it('F2-US-40.3 import of a hand-written netlist: suffixes, continuation lines, models; unsupported lines are listed with their number', () => {
    const net = [
      'divider and transistor',
      'V1 vcc 0 DC 9',
      'R1 vcc b 47k',
      'R2 b 0',
      '+ 10k',
      'Q1 c b 0 QG',
      'RC vcc c 2.2k ; collector',
      'D1 c 0 DZ',
      'M1 d g 0 0 PM',
      '.model QG NPN(BF=150)',
      '.model DZ D(BV=5.1)',
      '.model PM PMOS(VTO=-2)',
      '.subckt BOX a b', 'R9 a b 1', '.ends',
      'K1 L1 L2 0.9',
      '.tran 1u 1m',
      '.end',
    ].join('\n');
    const r = importSpice(net);
    const types = r.doc.parts.map((p) => p.type);
    expect(types).toEqual(['psu', 'resistor', 'resistor', 'npn', 'resistor', 'zener']);
    expect(r.doc.parts[2].props.ohms).toBe(10000);
    expect(r.doc.parts[3].props.beta).toBe(150);
    expect(r.doc.parts[5].props.vz).toBeCloseTo(5.1);
    expect(r.skipped.map((s) => s.line)).toEqual([9, 13, 16]);
    expect(() => validateCircuit(JSON.parse(JSON.stringify(r.doc)))).not.toThrow();
    const res = evaluateCircuit(r.doc);
    expect(res.alerts.filter((a) => a.kind === 'short')).toEqual([]);
  });

  it('F2-US-40.4 SPICE numbers: scale suffixes and trailing units', () => {
    expect(spiceNumber('4.7k')).toBe(4700);
    expect(spiceNumber('1meg')).toBe(1e6);
    expect(spiceNumber('100nF')).toBeCloseTo(1e-7, 15);
    expect(spiceNumber('10u')).toBeCloseTo(1e-5, 15);
    expect(spiceNumber('2.2e-9')).toBeCloseTo(2.2e-9, 18);
    expect(spiceNumber('3m')).toBeCloseTo(3e-3, 12);
    expect(Number.isNaN(spiceNumber('abc'))).toBe(true);
  });
});

describe('F2-US-41 subcircuits and hierarchical sheets', () => {
  it('F2-US-41.1 two copies of an RC block simulate as the flat circuit: corner of two loaded RC stages (≈ 595 Hz)', () => {
    const d = ex('subckt');
    const flat = flattenDoc(d);
    expect(flat.parts.filter((p) => p.type === 'resistor')).toHaveLength(2);
    expect(flat.parts.some((p) => p.type === 'subckt')).toBe(false);
    expect(flat.parts.filter((p) => p.id.includes('/')).every((p) => d.parts.some((q) => q.id === outerId(p.id)))).toBe(true);
    const blink = ex('blink');
    expect(flattenDoc(blink)).toBe(blink);
    const r = ac(d);
    // |H| = 1/|1 + 3jωRC − (ωRC)²| falls 3 dB at ωRC ≈ 0.3742.
    expect(Math.abs(cornerFrequency(r.f, r.traces[0].mag) / (0.37415 * RC_FC) - 1)).toBeLessThan(0.01);
    expect(evaluateCircuit(d).alerts).toEqual([]);
    const eng = new SimEngine(d);
    expect(eng.start()).toEqual([]);
  });

  it('F2-US-41.2 a selection with ports becomes a block; wires on the ports move to the instance; the circuit still behaves the same', () => {
    const d = ex('bode');
    const r = d.parts.find((p) => p.type === 'resistor')!, c = d.parts.find((p) => p.type === 'capacitor')!;
    // Put ports on the RC: IN on the resistor input, OUT on the capacitor top, GND on its bottom.
    const pIn = part('port', pin(r, 'p1')[0], pin(r, 'p1')[1], { name: 'IN' });
    const pOut = part('port', pin(c, 'p1')[0], pin(c, 'p1')[1], { name: 'OUT' });
    const pG = part('port', pin(c, 'p2')[0], pin(c, 'p2')[1], { name: 'GND' });
    const withPorts = { ...d, parts: [...d.parts, pIn, pOut, pG] };
    const made = makeSubckt(withPorts, [r.id, c.id, pIn.id, pOut.id, pG.id], [], 'sx', 'ux', 'RC');
    if ('problems' in made) throw new Error(made.problems.join());
    expect(made.def.parts).toHaveLength(5);
    expect(made.instance.props.ports).toBe(portsOf(made.def).join(','));
    expect(made.doc.parts.filter((p) => p.type === 'resistor')).toHaveLength(0);
    expect(validateCircuit(JSON.parse(JSON.stringify(made.doc)))).toBeTruthy();
    const a = ac(d), b = ac(made.doc);
    expect(Math.abs(cornerFrequency(b.f, b.traces[0].mag) / cornerFrequency(a.f, a.traces[0].mag) - 1)).toBeLessThan(0.01);
    expect(makeSubckt(withPorts, [r.id], [], 's', 'u', 'X')).toEqual({ problems: ['noPort'] });
    expect(makeSubckt(withPorts, [], [], 's', 'u', 'X')).toEqual({ problems: ['empty'] });
    const blink = ex('blink');
    expect(makeSubckt({ ...blink, parts: [...blink.parts, part('port', 0, 0)] }, blink.parts.map((p) => p.id).concat(), [], 's', 'u', 'X')).toEqual({ problems: ['noPort', 'board'] });
  });

  it('F2-US-41.3 nesting: a block inside a block flattens to the inside parts; recursion is detected and stops at the depth limit', () => {
    const inner: SubcktDef = { id: 'in', name: 'R', parts: [part('port', 0, 0, { name: 'A' }), part('port', 4, 0, { name: 'B' }), part('resistor', 0, 0, { ohms: 100 })], wires: [] };
    const outer: SubcktDef = { id: 'out', name: 'RR', parts: [part('port', 0, 0, { name: 'A' }), part('subckt', 0, 0, { def: 'in', ports: 'A,B' })], wires: [] };
    const top = doc([part('subckt', 0, 0, { def: 'out', ports: 'A' })]);
    const flat = flattenDoc({ ...top, subckts: [inner, outer] });
    expect(flat.parts.filter((p) => p.type === 'resistor')).toHaveLength(1);
    expect(flat.parts.find((p) => p.type === 'resistor')!.id.split('/')).toHaveLength(3);
    const loop: SubcktDef = { id: 'loop', name: 'L', parts: [part('subckt', 0, 0, { def: 'loop' }), part('resistor', 0, 0)], wires: [] };
    expect(isRecursive([loop], loop)).toBe(true);
    expect(isRecursive([inner, outer], outer)).toBe(false);
    const f = flattenDoc({ ...doc([part('subckt', 0, 0, { def: 'loop' })]), subckts: [loop] });
    expect(f.parts.filter((p) => p.type === 'resistor')).toHaveLength(MAX_DEPTH);
  });

  it('F2-US-41.4 sheets: editing a block is one undo step on the main circuit; a renamed port renames the terminal of every copy', () => {
    const d = ex('subckt');
    const store = new CircuitStore(d);
    const def = d.subckts![0];
    store.enterSheet(def.id, sheetDoc(store.doc, def), (parent, sheet) => mergeSheet(parent, def.id, sheet));
    expect(store.sheetPath).toEqual([def.id]);
    const out = store.doc.parts.find((p) => p.type === 'port' && p.props.name === 'OUT')!;
    store.run('rename', (x) => ({ ...x, parts: x.parts.map((p) => (p.id === out.id ? { ...p, props: { ...p.props, name: 'Y' } } : p)) }));
    store.run('value', (x) => ({ ...x, parts: x.parts.map((p) => (p.type === 'resistor' ? { ...p, props: { ...p.props, ohms: 2200 } } : p)) }));
    expect(store.rootDoc.parts.filter((p) => p.type === 'subckt').every((p) => p.props.ports === 'IN,Y,GND')).toBe(true);
    expect(store.exitSheet('Subcircuito')).toBe(true);
    expect(store.sheetPath).toEqual([]);
    expect(store.doc.subckts![0].parts.find((p) => p.type === 'resistor')!.props.ohms).toBe(2200);
    expect(store.doc.parts.filter((p) => p.type === 'subckt').map((p) => p.props.ports)).toEqual(['IN,Y,GND', 'IN,Y,GND']);
    store.undo();
    expect(store.doc).toBe(d);
    expect(store.exitSheet('x')).toBe(false);
    expect(syncInstances(d)).toBe(d);
  });

  it('F2-US-41.5 save and open: subcircuits survive JSON; a bad definition is refused; a 1.7.0 project opens unchanged', () => {
    const d = ex('subckt');
    expect(validateCircuit(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(() => validateCircuit({ ...d, subckts: [{ id: 'x' }] })).toThrow();
    expect(() => validateCircuit({ ...d, subckts: 'no' })).toThrow();
    const old = JSON.parse(JSON.stringify(ex('logic')));
    expect(validateCircuit(old)).toEqual(old);
    expect(flattenDoc(old)).toBe(old);
  });

  it('F2-US-41.6 parts inside blocks get their own footprints on the board; the port and the block itself have none', () => {
    const fps = footprints(ex('subckt'));
    expect(fps.map((f) => f.ref).sort()).toEqual(['C1', 'C2', 'R1', 'R2']);
    expect(fps.every((f) => f.key.includes('/'))).toBe(true);
    expect(footprintOf(part('port', 0, 0))).toBeNull();
    expect(footprintOf(part('subckt', 0, 0, { ports: 'A,B' }))).toBeNull();
  });
});

describe('F2-US-42 bill of materials', () => {
  it('F2-US-42.1 grouped by value with references and packages; parts inside blocks are counted; instruments only on request', () => {
    const rows = buildBom(ex('subckt'), { group: true, instruments: false, columns: ['ref', 'name', 'qty', 'package'] });
    expect(rows.map((r) => [r.refs.join(' '), r.qty])).toEqual([['C1 C2', 2], ['R1 R2', 2]]);
    expect(rows.every((r) => r.pkg.length > 0)).toBe(true);
    const all = buildBom(ex('subckt'), { group: true, instruments: true, columns: ['ref'] });
    expect(all.map((r) => r.type).sort()).toEqual(['capacitor', 'funcgen', 'resistor', 'voltmeter']);
    const each = buildBom(ex('subckt'), { group: false, instruments: false, columns: ['ref'] });
    expect(each).toHaveLength(4);
  });

  it('F2-US-42.2 CSV follows the chosen columns; the default keeps the 1.0 header; English headers', () => {
    const d = ex('blink');
    expect(bomCsv(buildBom(d), BOM_DEFAULT.columns).split('\n')[0]).toBe('Nombre,Cantidad,Componente,Valor');
    const csv = bomCsv(buildBom(d, { ...BOM_DEFAULT, columns: ['ref', 'value', 'package'] }), ['ref', 'value', 'package']);
    expect(csv.split('\n')[0]).toBe('Referencia,Valor,Encapsulado');
    expect(csv).toMatch(/^R1,220 Ω,Axial/m);
    setLang('en');
    expect(bomCsv([], ['ref', 'qty']).trim()).toBe('Reference,Quantity');
  });

  it('F2-US-42.3 the options are saved; damaged saved options fall back to the defaults', () => {
    expect(loadBomOptions()).toEqual(BOM_DEFAULT);
    saveBomOptions({ group: false, instruments: true, columns: ['package', 'ref'] });
    expect(loadBomOptions()).toEqual({ group: false, instruments: true, columns: ['ref', 'package'] });
    localStorage.setItem('elecvocad:bom', '{bad');
    expect(loadBomOptions()).toEqual(BOM_DEFAULT);
  });
});

describe('F2-US-43 parts and examples', () => {
  it('F2-US-43.1 port and subcircuit: ES/EN names, catalogue entries, 3D models, pins from the port list', () => {
    for (const t of ['port', 'subckt'] as const) {
      expect(CATALOG[t]).toBeTruthy();
      expect(MODELS[t]).toBeTruthy();
      setLang('es'); const es = partName(t);
      setLang('en'); const en = partName(t);
      expect(es).not.toBe(t); expect(en).not.toBe(t); expect(es).not.toBe(en);
    }
    const sub: CPart = part('subckt', 0, 0, { ports: 'IN, OUT ,GND' });
    expect(pinsOf(sub).map((p) => [p.id, p.at])).toEqual([['IN', [0, 0]], ['OUT', [2, 0]], ['GND', [4, 0]]]);
    expect(portsOf({ parts: [part('port', 5, 1, { name: 'B' }), part('port', 0, 1, { name: 'A' }), part('port', 0, 0, { name: 'A' })] })).toEqual(['A', 'A2', 'B']);
  });

  it('F2-US-43.2 the three 1.8.0 examples run without alerts and have ES/EN names', () => {
    for (const id of ['bode', 'ivsweep', 'subckt']) {
      const e = EXAMPLES.find((x) => x.id === id)!;
      expect(evaluateCircuit(e.build()).alerts, id).toEqual([]);
      setLang('es'); const es = ct(e.name as never);
      setLang('en'); const en = ct(e.name as never);
      expect(es).not.toBe(en);
    }
  });
});
