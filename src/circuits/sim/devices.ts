/**
 * Mixed-signal devices for the time-domain path: logic gates, 555 timer, shift register, relay.
 * Each device reads node voltages after a solver step, keeps its own digital state, and drives
 * its outputs through `VSrc` elements (level and output resistance) or switches through `R` elements.
 * `update()` returns true when an element changed; the transient circuit then re-settles with a 1 ns step.
 * Models are written from the published logic functions and block diagrams; parameters are generic.
 */
import type { AElem, VSrc } from './analog';

export const LOGIC_R_OUT = 50;
export const HIZ = 1e9;
export const R_ON = 0.05;

type R = Extract<AElem, { kind: 'R' }>;

export interface Device {
  /** Elements this device adds to the circuit (sources, switches, internal resistors). */
  elems: AElem[];
  /** Read node voltages; update outputs; true if an element changed. `topo` is set when an output resistance changed (LU invalid). */
  update(v: ArrayLike<number>, cur: (e: AElem) => number): { changed: boolean; topo: boolean };
  /** For the result: states to show (outputs, relay contact, 555 latch…). */
  state(): Record<string, number | boolean>;
  /** Internal memory (latches, registers), kept when the circuit is rebuilt (a button press, a wire change). */
  save(): unknown;
  load(s: unknown): void;
}

/** Point an output source at a reference node (VCC when high, GND when low) with an offset and a resistance. */
const setSrc = (s: VSrc, ref: number, volts: number, r: number) => {
  const topo = s.r !== r || s.n !== ref;
  const changed = topo || Math.abs(s.volts - volts) > 1e-9;
  s.n = ref; s.volts = volts; s.r = r;
  return { changed, topo };
};
/** Logic output: high = VCC through `r`, low = GND through `r`, off = high impedance. */
const logicOut = (s: VSrc, vcc: number, gnd: number, on: boolean, high: boolean) => setSrc(s, on && high ? vcc : gnd, 0, on ? LOGIC_R_OUT : HIZ);
const merge = (a: { changed: boolean; topo: boolean }, b: { changed: boolean; topo: boolean }) => ({ changed: a.changed || b.changed, topo: a.topo || b.topo });

export type GateKind = 'and' | 'or' | 'nand' | 'nor' | 'xor' | 'not';
export const GATE_FN: Record<GateKind, (a: boolean, b: boolean) => boolean> = {
  and: (a, b) => a && b, or: (a, b) => a || b, nand: (a, b) => !(a && b), nor: (a, b) => !(a || b), xor: (a, b) => a !== b, not: (a) => !a,
};

/** Powered when VCC − GND ≥ 2 V. Inputs: logic 1 above half the supply. */
export function gateChip(kind: GateKind, vcc: number, gnd: number, gates: { a: number; b: number; y: number }[]): Device {
  const outs = gates.map((g) => ({ g, s: { kind: 'V', p: g.y, n: gnd, volts: 0, r: HIZ } as VSrc }));
  return {
    elems: outs.map((o) => o.s),
    update(v) {
      const sup = v[vcc] - v[gnd], on = sup >= 2;
      let r = { changed: false, topo: false };
      for (const { g, s } of outs) {
        const th = v[gnd] + sup / 2;
        r = merge(r, logicOut(s, vcc, gnd, on, on && GATE_FN[kind](v[g.a] > th, v[g.b] > th)));
      }
      return r;
    },
    state() { return Object.fromEntries(outs.map(({ s }, i) => [`y${i + 1}`, s.r < HIZ && s.n === vcc])); },
    save() { return null; },
    load() { /* combinational */ },
  };
}

/**
 * 555 timer (bipolar type): internal divider VCC–CTRL 5 kΩ and CTRL–GND 10 kΩ (equivalent of 3 × 5 kΩ),
 * comparators at V(CTRL) (threshold) and V(CTRL)/2 (trigger), SR latch with reset, open-collector discharge,
 * totem-pole output about 1.5 V below VCC when high.
 */
export function timer555(n: { gnd: number; trig: number; out: number; reset: number; ctrl: number; thr: number; dis: number; vcc: number }): Device {
  const out: VSrc = { kind: 'V', p: n.out, n: n.gnd, volts: 0, r: HIZ };
  const dis: R = { kind: 'R', a: n.dis, b: n.gnd, ohms: 10 };
  const elems: AElem[] = [out, dis, { kind: 'R', a: n.vcc, b: n.ctrl, ohms: 5000 }, { kind: 'R', a: n.ctrl, b: n.gnd, ohms: 10000 }];
  let q = false;
  return {
    elems,
    update(v) {
      const sup = v[n.vcc] - v[n.gnd];
      if (sup < 3) { q = false; }
      else if (v[n.reset] - v[n.gnd] < 0.7) q = false;
      else {
        const vc = v[n.ctrl] - v[n.gnd];
        if (v[n.trig] - v[n.gnd] < vc / 2) q = true;
        else if (v[n.thr] - v[n.gnd] > vc) q = false;
      }
      // Output stage: about 1.5 V below VCC when high, 0.1 V above GND when low.
      const r = sup < 3 ? setSrc(out, n.gnd, 0, HIZ) : q ? setSrc(out, n.vcc, -1.5, 10) : setSrc(out, n.gnd, 0.1, 10);
      const ohms = q || sup < 3 ? HIZ : 10;
      const topo = dis.ohms !== ohms;
      dis.ohms = ohms;
      return { changed: r.changed || topo, topo: r.topo || topo };
    },
    state() { return { q }; },
    save() { return q; },
    load(x) { q = !!x; },
  };
}

/** 74HC595-type shift register: shift on SRCLK rising edge (SER in), copy to the latch on RCLK rising edge, SRCLR low clears, OE high = outputs off. */
export function shiftRegister(n: { vcc: number; gnd: number; ser: number; srclk: number; rclk: number; srclr: number; oe: number; q: number[]; qh2: number }): Device {
  const outs = n.q.map((node) => ({ kind: 'V', p: node, n: n.gnd, volts: 0, r: HIZ }) as VSrc);
  const qh2: VSrc = { kind: 'V', p: n.qh2, n: n.gnd, volts: 0, r: HIZ };
  let sr = 0, latch = 0, lastS = false, lastR = false;
  return {
    elems: [...outs, qh2],
    update(v) {
      const sup = v[n.vcc] - v[n.gnd], on = sup >= 2, th = v[n.gnd] + sup / 2;
      const hi = (x: number) => v[x] > th;
      let res = { changed: false, topo: false };
      if (on) {
        const s = hi(n.srclk), rc = hi(n.rclk);
        if (!hi(n.srclr)) sr = 0;
        else if (s && !lastS) sr = ((sr << 1) | (hi(n.ser) ? 1 : 0)) & 0xff;
        if (rc && !lastR) latch = sr;
        lastS = s; lastR = rc;
      } else { sr = 0; latch = 0; lastS = lastR = false; }
      const enabled = on && !hi(n.oe);
      // QA is the first bit shifted in last: bit 0 of sr is the newest → QA; QH = bit 7.
      outs.forEach((o, i) => { res = merge(res, logicOut(o, n.vcc, n.gnd, enabled, !!((latch >> i) & 1))); });
      res = merge(res, logicOut(qh2, n.vcc, n.gnd, on, !!((sr >> 7) & 1)));
      return res;
    },
    state() { return { sr, latch }; },
    save() { return { sr, latch, lastS, lastR }; },
    load(x) { const o = x as { sr: number; latch: number; lastS: boolean; lastR: boolean } | null; if (o) ({ sr, latch, lastS, lastR } = o); },
  };
}

/**
 * SPDT relay: the coil (resistance + inductance, elements added by the builder) pulls in above 75 % of its rated
 * current and drops out below 25 %; contacts COM–NO and COM–NC are switches (0.05 Ω / open).
 */
export function relay(n: { com: number; no: number; nc: number }, coil: AElem, iRated: number): Device {
  const no: R = { kind: 'R', a: n.com, b: n.no, ohms: HIZ };
  const nc: R = { kind: 'R', a: n.com, b: n.nc, ohms: R_ON };
  let on = false;
  return {
    elems: [no, nc],
    update(_v, cur) {
      const i = Math.abs(cur(coil));
      const next = on ? i > 0.25 * iRated : i > 0.75 * iRated;
      if (next === on) return { changed: false, topo: false };
      on = next;
      no.ohms = on ? R_ON : HIZ; nc.ohms = on ? HIZ : R_ON;
      return { changed: true, topo: true };
    },
    state() { return { on }; },
    save() { return on; },
    load(x) { on = !!x; no.ohms = on ? R_ON : HIZ; nc.ohms = on ? HIZ : R_ON; },
  };
}
