/** ATmega328P emulation with avr8js (MIT) for user-supplied .hex programs. */
import { AVRADC, AVRIOPort, AVRTimer, AVRTWI, AVRUSART, CPU, adcConfig, twiConfig, avrInstruction, portBConfig, portCConfig, portDConfig, PinState, timer0Config, timer1Config, timer2Config, usart0Config } from 'avr8js';
import type { PinDrive } from '../sim/circuit';
import { parseIntelHex } from './hex';

export const F_CPU = 16e6;
const CHUNK = 16000; // 1 ms
const WINDOW = 8; // chunks used to measure PWM duty / frequency

interface PinTrack { level: number; since: number; high: number[]; rises: number[]; toggles: number[]; lastRise: number; pulse: number }

export class AvrBoard {
  readonly cpu: CPU;
  readonly ports: AVRIOPort[];
  readonly adc: AVRADC;
  readonly usart: AVRUSART;
  /** Two-wire interface (I2C master); the engine sets its event handler to the devices on the bus. */
  readonly twi: AVRTWI;
  readonly drives: PinDrive[] = Array.from({ length: 20 }, () => ({ mode: 'in' as const, level: 0 }));
  private tracks: PinTrack[] = Array.from({ length: 20 }, () => ({ level: 0, since: 0, high: [0], rises: [0], toggles: [0], lastRise: -1, pulse: 0 }));
  onSerial: ((text: string) => void) | null = null;
  /** Called after each 1 ms chunk with "did the pin drives change?". */
  onChunk: ((changed: boolean) => void) | null = null;
  /** Called at the exact cycle a pin's output level changes (peripherals with pin timing). */
  onEdge: ((pin: number, level: number) => void) | null = null;
  /** Pins whose input level comes only from scheduled inputs (a peripheral output), not from the per-chunk solve. */
  readonly held = new Set<number>();
  private inputs: { cycle: number; pin: number; level: number }[] = [];

  constructor(hex: string) {
    const flash = parseIntelHex(hex);
    this.cpu = new CPU(new Uint16Array(flash.buffer));
    new AVRTimer(this.cpu, timer0Config); new AVRTimer(this.cpu, timer1Config); new AVRTimer(this.cpu, timer2Config);
    // Pin numbering: D0–D7 = PORTD, D8–D13 = PORTB0–5, A0–A5 (D14–D19) = PORTC0–5.
    const portB = new AVRIOPort(this.cpu, portBConfig), portC = new AVRIOPort(this.cpu, portCConfig), portD = new AVRIOPort(this.cpu, portDConfig);
    this.ports = [portB, portC, portD];
    const map: [AVRIOPort, number, number][] = [];
    for (let b = 0; b < 8; b++) map.push([portD, b, b]);
    for (let b = 0; b < 6; b++) map.push([portB, b, 8 + b]);
    for (let b = 0; b < 6; b++) map.push([portC, b, 14 + b]);
    this.pinMap = map;
    for (const port of this.ports) port.addListener(() => this.sample(port));
    this.adc = new AVRADC(this.cpu, adcConfig);
    this.usart = new AVRUSART(this.cpu, usart0Config, F_CPU);
    this.usart.onByteTransmit = (b) => this.onSerial?.(String.fromCharCode(b));
    this.twi = new AVRTWI(this.cpu, twiConfig, F_CPU);
  }
  private pinMap: [AVRIOPort, number, number][];

  get nowUs() { return this.cpu.cycles / (F_CPU / 1e6); }

  private sample(port: AVRIOPort) {
    const t = this.cpu.cycles;
    for (const [p, bit, pin] of this.pinMap) {
      if (p !== port) continue;
      const s = p.pinState(bit);
      const level = s === PinState.High ? 1 : 0;
      const tr = this.tracks[pin];
      if (level !== tr.level) {
        if (tr.level === 1) { tr.high[tr.high.length - 1] += t - tr.since; if (tr.lastRise >= 0) tr.pulse = (t - tr.lastRise) / 16; }
        else { tr.rises[tr.rises.length - 1]++; tr.lastRise = t; }
        tr.toggles[tr.toggles.length - 1]++;
        tr.level = level; tr.since = t;
        this.onEdge?.(pin, level);
      }
    }
  }

  /** Recompute pin drives from the port state and the last WINDOW ms of activity. */
  private refreshDrives(): boolean {
    let changed = false;
    const t = this.cpu.cycles;
    for (const [p, bit, pin] of this.pinMap) {
      const s = p.pinState(bit);
      const tr = this.tracks[pin];
      if (tr.level === 1) { tr.high[tr.high.length - 1] += t - tr.since; tr.since = t; }
      const toggles = tr.toggles.reduce((a, b) => a + b, 0);
      const span = tr.high.length * CHUNK;
      let d: PinDrive;
      if (s === PinState.Input) d = { mode: 'in', level: 0 };
      else if (s === PinState.InputPullUp) d = { mode: 'pullup', level: 1 };
      else if (toggles >= 2) {
        const high = tr.high.reduce((a, b) => a + b, 0);
        const rises = tr.rises.reduce((a, b) => a + b, 0);
        d = { mode: 'out', level: s === PinState.High ? 1 : 0, duty: Math.min(1, high / span), freq: rises / (span / F_CPU), pulseUs: tr.pulse || undefined };
      } else d = { mode: 'out', level: s === PinState.High ? 1 : 0 };
      const o = this.drives[pin];
      const dutyChanged = (o.duty ?? -1) !== (d.duty ?? -1) && Math.abs((o.duty ?? -1) - (d.duty ?? -1)) > 0.01;
      if (o.mode !== d.mode || o.level !== d.level || dutyChanged || (o.duty === undefined) !== (d.duty === undefined)) { this.drives[pin] = d; changed = true; }
      else if (d.pulseUs !== undefined && d.pulseUs !== o.pulseUs) { this.drives[pin] = d; }
      for (const arr of [tr.high, tr.rises, tr.toggles]) { arr.push(0); if (arr.length > WINDOW) arr.shift(); }
    }
    return changed;
  }

  /** Output level of a pin right now (1 = driven high). */
  levelOf(pin: number): number {
    const m = this.pinMap[pin];
    return m && m[0].pinState(m[1]) === PinState.High ? 1 : 0;
  }
  /** Set an input pin to a level at an exact time (µs), applied between instructions. */
  scheduleInput(atUs: number, pin: number, level: number) {
    const cycle = atUs * (F_CPU / 1e6);
    let i = this.inputs.length;
    while (i > 0 && this.inputs[i - 1].cycle > cycle) i--;
    this.inputs.splice(i, 0, { cycle, pin, level });
  }

  /** Feed analog and digital input levels from the circuit solution. */
  setInputs(voltOf: (pin: number) => number) {
    for (const [p, bit, pin] of this.pinMap) {
      if (this.held.has(pin)) continue;
      const v = voltOf(pin);
      p.setPin(bit, v > 2.5);
      if (pin >= 14) this.adc.channelValues[pin - 14] = Math.max(0, Math.min(5, v));
    }
  }

  serialSend(text: string) { for (const ch of text) this.usart.writeByte(ch.charCodeAt(0) & 0xff); }

  run(targetUs: number, deadline: number) {
    const cpu = this.cpu;
    const target = targetUs * (F_CPU / 1e6);
    while (cpu.cycles < target) {
      const end = Math.min(target, cpu.cycles + CHUNK);
      while (cpu.cycles < end) {
        const stop = this.inputs.length ? Math.min(end, this.inputs[0].cycle) : end;
        while (cpu.cycles < stop) { avrInstruction(cpu); cpu.tick(); }
        while (this.inputs.length && this.inputs[0].cycle <= cpu.cycles) { const x = this.inputs.shift()!; const m = this.pinMap[x.pin]; m[0].setPin(m[1], !!x.level); }
      }
      this.onChunk?.(this.refreshDrives());
      if (performance.now() > deadline) return;
    }
  }
}
