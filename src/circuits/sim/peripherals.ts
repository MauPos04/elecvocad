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

export class SonarPeriph {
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
