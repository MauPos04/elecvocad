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

// ---------------------------------------------------------------- 1.6.0 devices

/** Output of a logic function: true = high, false = low, null = high impedance (output disabled). */
export type LogicOut = boolean | null;
/**
 * Generic CMOS logic chip: inputs are read against half the supply (or with Schmitt hysteresis at 40 % / 60 %), `step`
 * computes the outputs from the inputs, the previous inputs (edges) and its memory. Powered from 2 V; without supply
 * the memory clears. The first powered pass only records the inputs, so a level present at switch-on is not an edge.
 */
export function logicDevice(vcc: number, gnd: number, ins: number[], outs: number[], step: (inp: boolean[], prev: boolean[], mem: number[]) => LogicOut[], memInit: number[], schmitt = false): Device {
  const srcs = outs.map((o) => ({ kind: 'V', p: o, n: gnd, volts: 0, r: HIZ }) as VSrc);
  let mem = [...memInit], prev: boolean[] = ins.map(() => false), fresh = true, last: LogicOut[] = outs.map(() => null);
  return {
    elems: srcs,
    update(v) {
      const sup = v[vcc] - v[gnd], on = sup >= 2;
      if (!on) { mem = [...memInit]; fresh = true; last = outs.map(() => null); }
      else {
        const inp = ins.map((n, i) => { const x = v[n] - v[gnd]; return schmitt ? (prev[i] ? x > 0.4 * sup : x > 0.6 * sup) : x > sup / 2; });
        if (fresh) { prev = inp; fresh = false; }
        last = step(inp, prev, mem);
        prev = inp;
      }
      let r = { changed: false, topo: false };
      srcs.forEach((s, i) => { r = merge(r, logicOut(s, vcc, gnd, on && last[i] !== null, last[i] === true)); });
      return r;
    },
    state() { return Object.fromEntries([...last.map((o, i) => [`o${i}`, o === true] as const), ...mem.map((m, i) => [`m${i}`, m] as const)]); },
    save() { return { mem: [...mem], prev: [...prev], fresh }; },
    load(x) { const o = x as { mem: number[]; prev: boolean[]; fresh: boolean } | null; if (o) { mem = [...o.mem]; prev = [...o.prev]; fresh = o.fresh; } },
  };
}

const rise = (inp: boolean[], prev: boolean[], i: number) => inp[i] && !prev[i];
const fall = (inp: boolean[], prev: boolean[], i: number) => !inp[i] && prev[i];

/** Hex Schmitt-trigger inverter: inputs [1A…6A], outputs [1Y…6Y]. */
export const schmittStep = (inp: boolean[]): LogicOut[] => inp.map((x) => !x);
/**
 * Dual D flip-flop with active-low preset and clear (74HC74 family): inputs [D, CLK, PRE, CLR] × 2, outputs [Q, Q̄] × 2.
 * PRE and CLR low together force both outputs high, as in the family's function table.
 */
export function dffStep(inp: boolean[], prev: boolean[], mem: number[]): LogicOut[] {
  const out: LogicOut[] = [];
  for (let k = 0; k < 2; k++) {
    const o = 4 * k, pre = !inp[o + 2], clr = !inp[o + 3];
    if (pre && clr) { mem[k] = 1; out.push(true, true); continue; }
    if (pre) mem[k] = 1; else if (clr) mem[k] = 0; else if (rise(inp, prev, o + 1)) mem[k] = inp[o] ? 1 : 0;
    out.push(!!mem[k], !mem[k]);
  }
  return out;
}
/** Dual JK flip-flop, falling-edge clock, active-low clear (74HC107 family): inputs [J, K, CLK, CLR] × 2, outputs [Q, Q̄] × 2. */
export function jkStep(inp: boolean[], prev: boolean[], mem: number[]): LogicOut[] {
  const out: LogicOut[] = [];
  for (let k = 0; k < 2; k++) {
    const o = 4 * k;
    if (!inp[o + 3]) mem[k] = 0;
    else if (fall(inp, prev, o + 2)) {
      const j = inp[o], kk = inp[o + 1];
      if (j && kk) mem[k] = mem[k] ? 0 : 1; else if (j) mem[k] = 1; else if (kk) mem[k] = 0;
    }
    out.push(!!mem[k], !mem[k]);
  }
  return out;
}
/** Octal transparent latch (74HC573 family): inputs [D0…D7, LE, OE], outputs [Q0…Q7]; OE high = outputs off. */
export function latchStep(inp: boolean[], _prev: boolean[], mem: number[]): LogicOut[] {
  if (inp[8]) mem[0] = inp.slice(0, 8).reduce((a, b, i) => a | ((b ? 1 : 0) << i), 0);
  return Array.from({ length: 8 }, (_, i) => (inp[9] ? null : !!((mem[0] >> i) & 1)));
}
/** Dual 4-bit binary ripple counter (74HC393 family): inputs [CLK, CLR] × 2 (count on the falling edge, CLR high clears), outputs [Q0…Q3] × 2. */
export function counterStep(inp: boolean[], prev: boolean[], mem: number[]): LogicOut[] {
  const out: LogicOut[] = [];
  for (let k = 0; k < 2; k++) {
    if (inp[2 * k + 1]) mem[k] = 0;
    else if (fall(inp, prev, 2 * k)) mem[k] = (mem[k] + 1) & 15;
    for (let b = 0; b < 4; b++) out.push(!!((mem[k] >> b) & 1));
  }
  return out;
}
/** Decade counter with ten decoded outputs (CD4017 family): inputs [CLK, INH, RST], outputs [Q0…Q9, CO]; counts on CLK rising while INH is low. */
export function johnsonStep(inp: boolean[], prev: boolean[], mem: number[]): LogicOut[] {
  if (inp[2]) mem[0] = 0;
  else if (!inp[1] && rise(inp, prev, 0)) mem[0] = (mem[0] + 1) % 10;
  return [...Array.from({ length: 10 }, (_, i) => mem[0] === i), mem[0] < 5];
}
/** 4-bit binary full adder (74HC283 family): inputs [A1…A4, B1…B4, C0], outputs [S1…S4, C4]. */
export function adderStep(inp: boolean[]): LogicOut[] {
  const n = (o: number) => inp.slice(o, o + 4).reduce((a, b, i) => a | ((b ? 1 : 0) << i), 0);
  const s = n(0) + n(4) + (inp[8] ? 1 : 0);
  return [...[0, 1, 2, 3].map((i) => !!((s >> i) & 1)), s > 15];
}
/** Segments a…g lit for the digits 0–9 on a BCD decoder (bit 0 = a); 6 and 9 without tails, codes 10–15 blank. */
export const BCD_SEGS = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7c, 0x07, 0x7f, 0x67];
/**
 * BCD to seven-segment latch/decoder/driver (CD4511 family): inputs [A, B, C, D, LT, BL, LE], outputs [a…g].
 * LT low lights every segment, BL low blanks, LE high holds the last code (LE low = transparent).
 */
export function bcdStep(inp: boolean[], _prev: boolean[], mem: number[]): LogicOut[] {
  if (!inp[6]) mem[0] = inp.slice(0, 4).reduce((a, b, i) => a | ((b ? 1 : 0) << i), 0);
  const segs = !inp[4] ? 0x7f : !inp[5] ? 0 : BCD_SEGS[mem[0]] ?? 0;
  return Array.from({ length: 7 }, (_, i) => !!((segs >> i) & 1));
}

/** Dual comparator with open-collector outputs: the output transistor pulls to GND (about 20 Ω) when IN− > IN+, else it is open. */
export function comparator(vcc: number, gnd: number, units: { p: number; n: number; o: number }[]): Device {
  const sw = units.map((u) => ({ kind: 'R', a: u.o, b: gnd, ohms: HIZ }) as R);
  return {
    elems: sw,
    update(v) {
      const on = v[vcc] - v[gnd] >= 2;
      let topo = false;
      units.forEach((u, i) => { const ohms = on && v[u.n] > v[u.p] ? 20 : HIZ; if (sw[i].ohms !== ohms) { sw[i].ohms = ohms; topo = true; } });
      return { changed: topo, topo };
    },
    state() { return Object.fromEntries(sw.map((s, i) => [`low${i + 1}`, s.ohms < HIZ])); },
    save() { return null; },
    load() { /* combinational */ },
  };
}

/** Driver output stage of the H-bridge: about 1.2 V below VS when high, 0.4 V above GND when low, 1 Ω. */
export const HB_DROP_HIGH = 1.2, HB_DROP_LOW = 0.4;
/**
 * Dual H-bridge driver (L293D family): four half-bridges; outputs 1Y/2Y follow 1A/2A while EN1,2 is high (else open),
 * 3Y/4Y follow 3A/4A with EN3,4. Logic powered from VCC ≥ 4.5 V; outputs switch to VS. Clamp diodes are added by the builder.
 */
export function hbridge(n: { vcc: number; gnd: number; vs: number; en: [number, number]; a: number[]; y: number[] }): Device {
  const outs = n.y.map((y) => ({ kind: 'V', p: y, n: n.gnd, volts: 0, r: HIZ }) as VSrc);
  let st: LogicOut[] = [null, null, null, null];
  return {
    elems: outs,
    update(v) {
      const sup = v[n.vcc] - v[n.gnd], on = sup >= 4.5, th = v[n.gnd] + sup / 2;
      let r = { changed: false, topo: false };
      st = n.a.map((a, i) => (on && v[n.en[i < 2 ? 0 : 1]] > th ? v[a] > th : null));
      outs.forEach((s, i) => { r = merge(r, st[i] === null ? setSrc(s, n.gnd, 0, HIZ) : st[i] ? setSrc(s, n.vs, -HB_DROP_HIGH, 1) : setSrc(s, n.gnd, HB_DROP_LOW, 1)); });
      return r;
    },
    state() { return Object.fromEntries(st.map((x, i) => [`y${i + 1}`, x === null ? -1 : x ? 1 : 0])); },
    save() { return null; },
    load() { /* combinational */ },
  };
}

/**
 * Linear regulator as an ideal series element: a source between IN and OUT set each pass so that OUT = min(Vout,
 * VIN − dropout) (never below GND). Input current = output current; the quiescent current is a resistor added by the builder.
 */
export function regulator(n: { vin: number; gnd: number; out: number }, vout: number, drop: number): Device {
  const s: VSrc = { kind: 'V', p: n.out, n: n.vin, volts: -drop, r: 0.05 };
  return {
    elems: [s],
    update(v) {
      const vin = v[n.vin] - v[n.gnd];
      const target = Math.max(0, Math.min(vout, vin - drop));
      const volts = target - vin;
      if (Math.abs(volts - s.volts) < 1e-6) return { changed: false, topo: false };
      s.volts = volts;
      return { changed: true, topo: false };
    },
    state() { return { dropout: s.volts > -drop - 1e-3 } as Record<string, boolean>; },
    save() { return null; },
    load() { /* stateless */ },
  };
}

/**
 * Optocoupler output: a current source into the internal base node of the output transistor, set each pass to
 * CTR · I(LED) / β, so the collector current follows the LED current (and saturates like the transistor).
 */
export function optoDrive(led: AElem, base: number, emitter: number, ctrOverBeta: number): Device {
  const src = { kind: 'I', p: base, n: emitter, amps: 0 } as Extract<AElem, { kind: 'I' }>;
  return {
    elems: [src],
    update(_v, cur) {
      const amps = Math.max(0, cur(led)) * ctrOverBeta;
      if (Math.abs(amps - src.amps) < 1e-12) return { changed: false, topo: false };
      src.amps = amps;
      return { changed: true, topo: false };
    },
    state() { return { on: src.amps > 1e-7 }; },
    save() { return null; },
    load() { /* stateless */ },
  };
}
