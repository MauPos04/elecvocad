/**
 * Digital peripherals driven by board pins with exact timing (ADR 0012): a character LCD that latches its bus on the
 * falling edge of E, and an ultrasonic sensor that answers a trigger pulse with an echo pulse whose width is the
 * round trip of sound. Signal pins are resolved to the board pin wired to the same net; the bus is read as the
 * digital level that board pin drives at the instant of the edge (an ideal wire). Pins that reach no board pin are
 * read from the solved circuit voltage.
 */
import { buildNetlist } from './netlist';
import type { CircuitDoc, CPart } from '../model';
import { Hd44780, lcdSize, type LcdView } from './hd44780';
import { LCD_MIN_V, SONAR_MIN_V } from './circuit';

export interface BoardPin { board: number; pin: number }
export interface PeriphHost {
  /** Digital level a board pin drives now (0/1). */
  level(ref: BoardPin): number;
  /** Solved voltage of a part pin (V). */
  volts(partId: string, pinId: string): number;
  /** Run `fn` when simulated time reaches `at` (µs). */
  schedule(at: number, fn: () => void): void;
  /** Change an output of a peripheral in the circuit (e.g. the echo pin). */
  setOut(partId: string, key: string, v: number): void;
}

/** Speed of sound in air (m/s) at a temperature in °C. */
export const soundSpeed = (tempC: number) => 331.3 + 0.606 * tempC;
/** Echo pulse width (µs) for an obstacle at `cm` centimetres. */
export const echoWidthUs = (cm: number, tempC = 20) => ((2 * cm) / 100 / soundSpeed(tempC)) * 1e6;
/** Range of the sensor; outside it the echo is a long time-out pulse. */
export const SONAR_MIN_CM = 2, SONAR_MAX_CM = 400, SONAR_TIMEOUT_US = 38_000, SONAR_DELAY_US = 450, SONAR_MIN_TRIG_US = 10;

type PinMap = Map<string, BoardPin>;

export class LcdPeriph {
  readonly ctrl: Hd44780;
  private powered = false;
  constructor(readonly part: CPart, private map: PinMap) { this.ctrl = new Hd44780(lcdSize(part.props.size)); }
  get enable() { return this.map.get('e'); }
  private bit(host: PeriphHost, pin: string): number {
    const ref = this.map.get(pin);
    if (ref) return host.level(ref);
    return host.volts(this.part.id, pin) - host.volts(this.part.id, 'vss') > 2.5 ? 1 : 0;
  }
  private checkPower(host: PeriphHost): boolean {
    const on = host.volts(this.part.id, 'vdd') - host.volts(this.part.id, 'vss') >= LCD_MIN_V;
    if (!on && this.powered) this.ctrl.reset();
    this.powered = on;
    return on;
  }
  onEdge(host: PeriphHost, level: number) {
    if (level !== 0 || !this.checkPower(host)) return;
    let data = 0;
    for (let i = 0; i < 8; i++) data |= this.bit(host, `d${i}`) << i;
    this.ctrl.strobe(this.bit(host, 'rs'), this.bit(host, 'rw'), data);
  }
  view(host: PeriphHost): LcdView { this.checkPower(host); return this.ctrl.view(); }
}

/** A board input driven only by a peripheral output whose timing is known exactly (echo, IR frame). */
export interface Held {
  levelAt(t: number): number;
  /** First instant after `t` (µs) where the level changes, or Infinity. */
  nextEdge(t: number): number;
}

export class SonarPeriph implements Held {
  private trigRise = -1;
  /** Current or last echo pulse [start, end] in µs. */
  pulse: [number, number] | null = null;
  constructor(readonly part: CPart, private map: PinMap, private live: () => Record<string, number | string> | undefined) {}
  get trigger() { return this.map.get('trig'); }
  get echoPin() { return this.map.get('echo'); }
  distance(): number { return Number(this.live()?.dist ?? this.part.props.dist ?? 50); }
  onEdge(host: PeriphHost, level: number, t: number) {
    if (level) { this.trigRise = t; return; }
    if (this.trigRise < 0 || t - this.trigRise < SONAR_MIN_TRIG_US) return;
    this.trigRise = -1;
    if (this.pulse && t < this.pulse[1]) return; // still measuring
    if (host.volts(this.part.id, 'vcc') - host.volts(this.part.id, 'gnd') < SONAR_MIN_V) return;
    const cm = this.distance(), temp = Number(this.live()?.temp ?? this.part.props.temp ?? 20);
    const w = cm < SONAR_MIN_CM || cm > SONAR_MAX_CM ? SONAR_TIMEOUT_US : echoWidthUs(cm, temp);
    const start = t + SONAR_DELAY_US, end = start + w;
    this.pulse = [start, end];
    host.schedule(start, () => host.setOut(this.part.id, 'echo', 1));
    host.schedule(end, () => host.setOut(this.part.id, 'echo', 0));
  }
  levelAt(t: number): number { return this.pulse && t >= this.pulse[0] && t < this.pulse[1] ? 1 : 0; }
  nextEdge(t: number): number { const p = this.pulse; return !p ? Infinity : t < p[0] ? p[0] : t < p[1] ? p[1] : Infinity; }
}

/** NEC infrared frame timing (µs): leader mark and space, bit mark, space of a 0 and of a 1. */
export const NEC = { lead: 9000, leadSpace: 4500, mark: 562.5, zero: 562.5, one: 1687.5 } as const;
/** Keys of the remote in the inspector and their own command codes (address 0x00). */
export const IR_KEYS: { key: string; code: number }[] = [
  ...'0123456789'.split('').map((key, i) => ({ key, code: i })),
  { key: 'OK', code: 0x0a }, { key: '▲', code: 0x0b }, { key: '▼', code: 0x0c }, { key: '◀', code: 0x0d }, { key: '▶', code: 0x0e }, { key: '✱', code: 0x0f }, { key: '#', code: 0x10 },
];
export const IR_ADDRESS = 0x00;
/** Received NEC frame as intervals where the receiver output is low ([start, end] µs from the frame start): leader, 32 bits LSB first (address, ~address, command, ~command), stop mark. */
export function necLows(address: number, command: number): [number, number][] {
  const bytes = [address & 0xff, ~address & 0xff, command & 0xff, ~command & 0xff];
  const lows: [number, number][] = [[0, NEC.lead]];
  let t = NEC.lead + NEC.leadSpace;
  for (const b of bytes) for (let i = 0; i < 8; i++) { lows.push([t, t + NEC.mark]); t += NEC.mark + ((b >> i) & 1 ? NEC.one : NEC.zero); }
  lows.push([t, t + NEC.mark]);
  return lows;
}

/** IR receiver module: output high at rest, low during each burst of a received frame (active low). */
export class IrPeriph implements Held {
  private lows: [number, number][] = [];
  constructor(readonly part: CPart, private map: PinMap) {}
  get outPin() { return this.map.get('out'); }
  /** Send one frame starting at `t` (or right after the frame in progress); returns the scheduled low intervals. */
  send(host: PeriphHost, t: number, command: number): [number, number][] {
    if (host.volts(this.part.id, 'vcc') - host.volts(this.part.id, 'gnd') < 2.5) return [];
    const busy = this.lows.length ? this.lows[this.lows.length - 1][1] + 10_000 : 0;
    const t0 = Math.max(t, busy);
    const lows = necLows(IR_ADDRESS, command).map(([a, b]): [number, number] => [t0 + a, t0 + b]);
    this.lows = [...this.lows.filter((x) => x[1] > t - 200_000), ...lows];
    for (const [a, b] of lows) { host.schedule(a, () => host.setOut(this.part.id, 'ir', 0)); host.schedule(b, () => host.setOut(this.part.id, 'ir', 1)); }
    return lows;
  }
  levelAt(t: number): number { return this.lows.some(([a, b]) => t >= a && t < b) ? 0 : 1; }
  nextEdge(t: number): number {
    for (const [a, b] of this.lows) { if (t < a) return a; if (t < b) return b; }
    return Infinity;
  }
}

/** WS2812-type bit timing: a high time of 0.6 µs or more is a 1; a low time of 50 µs or more latches the data. */
export const WS_ONE_US = 0.6, WS_RESET_US = 50;
/**
 * Addressable LED strip: takes the first 3·n bytes (green, red, blue per LED) of a frame and passes the rest to the
 * next strip on its DOUT. Frames come from the interpreter (`LedStrip.show`) or are decoded from the DIN pin edges.
 */
export class StripPeriph {
  pixels: [number, number, number][];
  next: StripPeriph | null = null;
  private rise = -1;
  private lastFall = -1;
  private acc = 0;
  private nbits = 0;
  private buf: number[] = [];
  constructor(readonly part: CPart, readonly n: number, readonly din: BoardPin | undefined) { this.pixels = Array.from({ length: n }, () => [0, 0, 0]); }
  load(bytes: number[]) {
    for (let i = 0; i < this.n && 3 * i + 2 < bytes.length; i++) this.pixels[i] = [bytes[3 * i + 1] / 255, bytes[3 * i] / 255, bytes[3 * i + 2] / 255];
    if (bytes.length > 3 * this.n) this.next?.load(bytes.slice(3 * this.n));
  }
  onEdge(level: number, t: number) {
    if (level) { this.flush(t); this.rise = t; return; }
    if (this.rise < 0) return;
    this.acc = (this.acc << 1) | (t - this.rise >= WS_ONE_US ? 1 : 0);
    if (++this.nbits === 8) { this.buf.push(this.acc & 0xff); this.acc = 0; this.nbits = 0; }
    this.rise = -1;
    this.lastFall = t;
  }
  /** Latch a decoded frame once the line has stayed low for the reset time. */
  flush(t: number) {
    if (this.lastFall >= 0 && t - this.lastFall >= WS_RESET_US && this.buf.length) { this.load(this.buf); this.buf = []; this.acc = 0; this.nbits = 0; }
  }
}

/** Board pin wired to each signal pin of a part (first board pin found on the same net). */
export function mapPins(doc: CircuitDoc, part: CPart, pins: string[], boards: CPart[], pinName: (n: number) => string, pressed?: ReadonlySet<string>): PinMap {
  const net = buildNetlist(doc, { pressed });
  const byNet = new Map<number, BoardPin>();
  boards.forEach((b, bi) => { for (let n = 0; n < 20; n++) { const k = net.pinNet(b.id, pinName(n)); if (k >= 0 && !byNet.has(k)) byNet.set(k, { board: bi, pin: n }); } });
  const m: PinMap = new Map();
  for (const id of pins) { const k = net.pinNet(part.id, id); const r = k >= 0 ? byNet.get(k) : undefined; if (r) m.set(id, r); }
  return m;
}
