/**
 * Digital instruments and bus devices (1.7.0), all Elecvocad's own code:
 * - probe channels that record the edges of a net (logic analyser, frequency counter, SPI analyser);
 * - the SPI decoder (any of the four modes, MSB or LSB first, framed by CS or by gaps);
 * - the frequency counter (gate time, period from the last edges);
 * - the encoder outputs of a gear motor (quadrature, exact edge times from the shaft speed);
 * - I2C devices: the 8-bit port expander (PCF8574-type behaviour from its published description) and the
 *   character LCD backpack built on it.
 */
import { Hd44780, lcdSize, type LcdView } from './hd44780';
import type { Held } from './peripherals';
import type { CPart } from '../model';

/** Logic analyser screen: window [t1 − span, t1] in µs; per channel the level at the window start and its edges [t, level, …]. */
export interface LogicView { t1: number; span: number; ch: { l0: number; e: number[]; used: boolean }[] }
export interface CounterView { freq: number; period: number; count: number; duty: number }
/** One I2C transfer: start time (µs), 7-bit address, direction, bytes, address acknowledged, index of a refused data byte. */
export interface I2cRecord { t: number; addr: number; read: boolean; bytes: number[]; ack: boolean; nackAt?: number }
/** One SPI frame (CS low, or bytes close together when CS is not wired). */
export interface SpiFrame { t: number; mosi: number[]; miso: number[] }

const MAX_EDGES = 20_000;
const MAX_RECORDS = 200;

/** Edges seen on one probe. Pushing the level it already has does nothing. */
export class Channel {
  /** Flat list [t0, level0, t1, level1, …] in time order (oldest dropped past MAX_EDGES). */
  edges: number[] = [];
  level = -1;
  rises = 0;
  /** Where edges come from when the solver cannot see them: a PWM drive or a peripheral output with known timing. */
  pwm: { freq: number; duty: number; t0: number } | null = null;
  held: Held | null = null;
  /** Edges synthesised up to this time (µs). */
  genT = 0;
  listeners: ((t: number, level: number) => void)[] = [];
  constructor(readonly part: string, readonly pin: string, readonly used: boolean) {}
  push(t: number, lv: number) {
    if (lv === this.level) return;
    if (this.level === 0 && lv === 1) this.rises++;
    this.level = lv;
    this.edges.push(t, lv);
    if (this.edges.length > MAX_EDGES * 2) this.edges.splice(0, this.edges.length - MAX_EDGES * 2);
    for (const l of this.listeners) l(t, lv);
  }
  /** Generate the edges of a PWM drive or a held output up to `now` (at most `cap` of them; the count stays exact for PWM). */
  fill(now: number, cap = 4000) {
    if (now <= this.genT) return;
    if (this.pwm && this.pwm.freq > 0) {
      const per = 1e6 / this.pwm.freq, hi = this.pwm.duty * per, t0 = this.pwm.t0;
      let k = Math.max(0, Math.floor((this.genT - t0) / per));
      const kEnd = Math.floor((now - t0) / per);
      if (kEnd - k > cap / 2) { this.rises += kEnd - k - Math.floor(cap / 2); k = kEnd - Math.floor(cap / 2); }
      for (; k <= kEnd; k++) {
        const r = t0 + k * per, f = r + hi;
        if (r > this.genT && r <= now) this.push(r, 1);
        if (f > this.genT && f <= now) this.push(f, 0);
      }
    } else if (this.held) {
      let t = this.genT, n = 0;
      if (this.level < 0) this.push(t, this.held.levelAt(t));
      for (;;) {
        const nx = this.held.nextEdge(t);
        if (!(nx <= now) || ++n > cap) break;
        this.push(nx, this.held.levelAt(nx + 1e-6));
        t = nx;
      }
    }
    this.genT = now;
  }
  /** Level at time t (from the recorded edges; −1 when unknown). */
  levelAt(t: number): number {
    const e = this.edges;
    for (let i = e.length - 2; i >= 0; i -= 2) if (e[i] <= t) return e[i + 1];
    return e.length ? 1 - e[1] : this.level;
  }
}

/** Logic analyser screen for a window ending now. */
export function logicView(chs: Channel[], now: number, span: number): LogicView {
  const t0 = now - span;
  return {
    t1: now, span,
    ch: chs.map((c) => {
      const e: number[] = [];
      const ed = c.edges;
      let i = ed.length - 2;
      while (i >= 0 && ed[i] > t0) i -= 2;
      const l0 = i >= 0 ? ed[i + 1] : c.used ? (ed.length ? 1 - ed[1] : Math.max(0, c.level)) : 0;
      for (let j = Math.max(0, i + 2); j < ed.length; j += 2) e.push(ed[j], ed[j + 1]);
      return { l0, e, used: c.used };
    }),
  };
}

/** Frequency counter: rising edges inside the gate give the frequency, the last two the period. */
export function counterView(c: Channel, now: number, gateS: number, countFrom: number): CounterView {
  const count = c.rises - countFrom;
  if (c.pwm && c.pwm.freq > 0) return { freq: c.pwm.freq, period: 1 / c.pwm.freq, count, duty: c.pwm.duty };
  const gate = gateS * 1e6, rises: number[] = [];
  const e = c.edges;
  for (let i = e.length - 2; i >= 0; i -= 2) {
    if (e[i] < now - gate) break;
    if (e[i + 1] === 1) rises.push(e[i]);
  }
  if (rises.length < 2) return { freq: 0, period: 0, count, duty: c.level === 1 ? 1 : 0 };
  const span = rises[0] - rises[rises.length - 1];
  const freq = ((rises.length - 1) / span) * 1e6;
  // Stale: no edge for more than two periods means the signal stopped.
  if (now - rises[0] > 2.5 * (span / (rises.length - 1)) && now - rises[0] > 1000) return { freq: 0, period: 0, count, duty: c.level === 1 ? 1 : 0 };
  const per = span / (rises.length - 1);
  // Duty from the last complete cycle: rise → fall → rise.
  let duty = 0.5;
  const lr = rises[0], pr = rises[1];
  for (let i = e.length - 2; i >= 0; i -= 2) if (e[i + 1] === 0 && e[i] > pr && e[i] < lr) { duty = (e[i] - pr) / (lr - pr); break; }
  return { freq, period: per / 1e6, count, duty };
}

/** SPI decoder fed with the edges of its four probes (in time order). */
export class SpiDecoder {
  frames: SpiFrame[] = [];
  private bits = 0; private mo = 0; private mi = 0; private cur: SpiFrame | null = null; private lastT = -Infinity;
  constructor(sck: Channel, private mosi: Channel, private miso: Channel, private cs: Channel | null, private mode: number, private msb = true) {
    sck.listeners.push((t, lv) => this.clock(t, lv));
    cs?.listeners.push((t, lv) => { if (lv === 0) this.open(t); else this.close(); });
  }
  private open(t: number) { this.close(); this.cur = { t, mosi: [], miso: [] }; this.bits = 0; this.mo = 0; this.mi = 0; }
  private close() {
    if (this.cur && this.cur.mosi.length) { this.frames.push(this.cur); if (this.frames.length > MAX_RECORDS) this.frames.shift(); }
    this.cur = null; this.bits = 0;
  }
  private clock(t: number, lv: number) {
    if (this.cs && this.cs.level !== 0) return;
    const cpol = this.mode >> 1 & 1, cpha = this.mode & 1;
    // Sampling edge: leading edge when CPHA = 0, trailing edge when CPHA = 1.
    const leading = lv !== cpol;
    if (leading !== (cpha === 0)) return;
    if (!this.cs && (t - this.lastT > 100 || !this.cur)) this.open(t);
    this.lastT = t;
    const b = this.msb ? 7 - this.bits : this.bits;
    this.mo |= (Math.max(0, this.mosi.level) & 1) << b;
    this.mi |= (Math.max(0, this.miso.level) & 1) << b;
    if (++this.bits === 8) {
      this.cur!.mosi.push(this.mo); this.cur!.miso.push(this.mi);
      this.bits = 0; this.mo = 0; this.mi = 0;
      if (!this.cs && this.cur!.mosi.length >= 16) this.close();
    }
  }
  /** Frames so far, including the one still open. */
  view(): SpiFrame[] {
    const out = this.frames.slice(-50);
    if (this.cur && this.cur.mosi.length) out.push({ ...this.cur, mosi: [...this.cur.mosi], miso: [...this.cur.miso] });
    return out;
  }
  /** Gap framing (no CS): close the frame after a pause. */
  tick(now: number) { if (!this.cs && this.cur && now - this.lastT > 100) this.close(); }
}

/**
 * Quadrature encoder on the motor shaft: `ppr` pulses per revolution on each channel, B lagging A by a quarter
 * cycle when the motor turns forward. Position is counted in quarter cycles: A changes on odd counts, B on even ones.
 */
export class EncoderPeriph {
  private q0 = 0; private t0 = 0; private rate = 0;
  readonly a: Held; readonly b: Held;
  constructor(readonly part: CPart, readonly ppr: number) {
    this.a = { levelAt: (t) => this.lv(t, 1), nextEdge: (t) => this.next(t, 1) };
    this.b = { levelAt: (t) => this.lv(t, 0), nextEdge: (t) => this.next(t, 0) };
  }
  pos(t: number) { return this.q0 + this.rate * (t - this.t0); }
  /** New motor shaft speed (rpm, signed) from time t on. */
  setRpm(t: number, rpm: number) {
    const r = (rpm / 60e6) * this.ppr * 4;
    if (r === this.rate) return;
    this.q0 = this.pos(t); this.t0 = t; this.rate = r;
  }
  /** Quarter-cycle phase k mod 4 → A = phase 1 or 2, B = phase 2 or 3. */
  private lv(t: number, odd: number) {
    const k = Math.floor(this.pos(t) + 1e-9), ph = ((k % 4) + 4) % 4;
    return odd ? (ph === 1 || ph === 2 ? 1 : 0) : (ph === 2 || ph === 3 ? 1 : 0);
  }
  private next(t: number, odd: number) {
    if (this.rate === 0) return Infinity;
    const q = this.pos(t);
    let n: number;
    if (this.rate > 0) { n = Math.floor(q + 1e-9) + 1; if (((n % 2) + 2) % 2 !== odd) n++; }
    else { n = Math.ceil(q - 1e-9) - 1; if (((n % 2) + 2) % 2 !== odd) n--; }
    return this.t0 + (n - this.q0) / this.rate;
  }
}

/** A device on the I2C bus. */
export interface I2cDevice {
  readonly part: CPart;
  address(): number;
  powered(): boolean;
  /** One data byte from the master; returns the acknowledge. */
  write(b: number): boolean;
  /** One byte for the master. */
  read(): number;
}

/** Port expander: an output latch written by the master; a read returns the level of the eight pins. */
export class ExpanderDev implements I2cDevice {
  latch = 0xff;
  /** Pin levels at the last read or write: INT goes low when an input differs from them. */
  seen = 0xff;
  int = false;
  constructor(readonly part: CPart, private addr: number, private pins: () => number, private vcc: () => number, private changed: () => void) {}
  address() { return this.addr; }
  powered() { return this.vcc() >= 2.5; }
  private busy = false;
  write(b: number) {
    this.busy = true;
    try { this.latch = b & 0xff; this.int = false; this.changed(); this.seen = this.pins(); } finally { this.busy = false; }
    return true;
  }
  read() {
    this.busy = true;
    try { const v = this.pins(); this.seen = v; if (this.int) { this.int = false; this.changed(); } return v; } finally { this.busy = false; }
  }
  /** After each circuit solve: an input that changed pulls INT low. */
  check() { if (!this.busy && !this.int && this.powered() && this.pins() !== this.seen) { this.int = true; this.changed(); } }
}

/** Character LCD behind an expander: P0 = RS, P1 = R/W, P2 = E (data latched on its falling edge), P3 = backlight, P4–P7 = D4–D7. */
export class LcdI2cDev implements I2cDevice {
  readonly ctrl: Hd44780;
  latch = 0;
  private on = false;
  constructor(readonly part: CPart, private addr: number, private vcc: () => number, private backlight: (on: boolean) => void) { this.ctrl = new Hd44780(lcdSize(part.props.size)); }
  address() { return this.addr; }
  powered() {
    const on = this.vcc() >= 4.5;
    if (!on && this.on) { this.ctrl.reset(); this.latch = 0; this.backlight(false); }
    this.on = on;
    return on;
  }
  write(b: number) {
    const prev = this.latch;
    this.latch = b & 0xff;
    if ((prev & 0x08) !== (b & 0x08)) this.backlight(!!(b & 0x08));
    if (prev & 0x04 && !(b & 0x04)) this.ctrl.strobe(b & 1, (b >> 1) & 1, b & 0xf0);
    return true;
  }
  read() { return this.latch | 0xf0; }
  view(): LcdView { this.powered(); return this.ctrl.view(); }
}

/** Bit times of an I2C transfer for drawing SDA and SCL on the probes: [t, sda, scl] steps from `t0` at `hz`. */
export function i2cWave(t0: number, addr: number, read: boolean, bytes: number[], acks: boolean[], hz: number): [number, number, number][] {
  const q = 1e6 / hz / 4, out: [number, number, number][] = [];
  let t = t0;
  out.push([t, 1, 1]); t += q; out.push([t, 0, 1]); t += q; out.push([t, 0, 0]);
  const bit = (sda: number) => { t += q; out.push([t, sda, 0]); t += q; out.push([t, sda, 1]); t += 2 * q; out.push([t, sda, 0]); };
  const frame = [((addr << 1) | (read ? 1 : 0)) & 0xff, ...bytes];
  frame.forEach((b, i) => {
    for (let k = 7; k >= 0; k--) bit((b >> k) & 1);
    bit(acks[i] === false ? 1 : 0);
    if (acks[i] === false) return;
  });
  t += q; out.push([t, 0, 0]); t += q; out.push([t, 0, 1]); t += q; out.push([t, 1, 1]);
  return out;
}
