/**
 * Simulation engine: owns the simulated clock, runs the board program (interpreter or avr8js),
 * re-solves the circuit when a pin or an input changes and averages what is shown over each frame.
 */
import { CATALOG, unoPinNumber } from '../catalog';
import type { CircuitDoc, CPart } from '../model';
import { AvrBoard } from '../mcu/avr-board';
import { compileSketch, CompileError, PWM_PINS, RuntimeError, type McuHost, type SketchRunner } from '../mcu/interp';
import { evaluateCircuit, needsAnalog, type Alert, type CircuitInputs, type CircuitResult, type PartState, type PinDrive } from './circuit';
import { TransientCircuit } from './transient';

export interface BoardError { partId: string; kind: 'compile' | 'runtime' | 'hex' | 'extraBoard'; key: string; line: number; args: string[] }
export interface FrameView { timeUs: number; parts: Map<string, PartState>; alerts: Alert[]; result: CircuitResult; realtime: number }

interface Board {
  part: CPart;
  drives: PinDrive[];
  runner?: SketchRunner;
  avr?: AvrBoard;
  serialOpen: boolean;
  rx: number[];
  toneEnd: Map<number, number>;
}

export class SimEngine {
  timeUs = 0;
  readonly pressed = new Set<string>();
  readonly damaged = new Set<string>();
  readonly live = new Map<string, Record<string, number | string>>();
  readonly runtimeAlerts = new Map<string, Alert>();
  /** Pin transitions of every board pin: [timeUs, pin, level] (tests, oscilloscope later). */
  readonly trace: [number, number, number][] = [];
  traceEnabled = false;
  onSerial: ((partId: string, text: string) => void) | null = null;
  onError: ((e: BoardError) => void) | null = null;
  private boards: Board[] = [];
  private result!: CircuitResult;
  private dirty = true;
  private lastInt = 0;
  private acc = new Map<string, { b: number; rgb: [number, number, number]; r: number; s: number; w: number }>();
  private accT = 0;
  /** Time-domain solver, when the circuit has capacitors, inductors, transistors, a generator or an oscilloscope. */
  analog: TransientCircuit | null = null;
  /** The network itself changed (button, switch, part value, damage): rebuild instead of only updating pin sources. */
  private topoDirty = true;

  constructor(readonly doc: CircuitDoc) {}

  /** Compile every board and solve the initial state. Returns compile errors (simulation does not start). */
  start(): BoardError[] {
    const errors: BoardError[] = [];
    const unos = this.doc.parts.filter((p) => p.type === 'ev1');
    unos.forEach((part, i) => {
      const b: Board = { part, drives: Array.from({ length: 20 }, () => ({ mode: 'in' as const, level: 0 })), serialOpen: false, rx: [], toneEnd: new Map() };
      if (i > 0) { errors.push({ partId: part.id, kind: 'extraBoard', key: 'extraBoard', line: 0, args: [] }); return; }
      try {
        if (part.props.program === 'hex' && typeof part.props.hex === 'string' && part.props.hex) {
          const avr = new AvrBoard(part.props.hex);
          avr.onSerial = (t) => this.onSerial?.(part.id, t);
          avr.onChunk = (changed) => {
            this.setTime(avr.nowUs);
            if (changed) { b.drives = avr.drives.map((d) => ({ ...d })); this.markDirty(); this.traceDrives(b); }
            this.ensureSolved();
            avr.setInputs((pin) => this.pinVolts(b, pin));
          };
          b.avr = avr;
          b.serialOpen = true;
        } else {
          const prog = compileSketch(String(part.props.code ?? ''));
          b.runner = prog.start(this.host(b));
        }
      } catch (e) {
        if (e instanceof CompileError) errors.push({ partId: part.id, kind: 'compile', key: e.key, line: e.line, args: e.args });
        else errors.push({ partId: part.id, kind: 'hex', key: 'hexError', line: 0, args: [e instanceof Error ? e.message : String(e)] });
      }
      this.boards.push(b);
    });
    if (needsAnalog(this.doc)) this.analog = new TransientCircuit(this.doc, this.inputs());
    this.markDirty();
    this.ensureSolved();
    return errors.filter((e) => e.kind !== 'extraBoard').length ? errors : errors;
  }

  // ---------- interaction ----------
  press(id: string, down: boolean) { if (down) this.pressed.add(id); else this.pressed.delete(id); this.topoDirty = true; this.markDirty(); this.ensureSolved(); }
  setLive(id: string, key: string, v: number | string) { this.live.set(id, { ...(this.live.get(id) ?? {}), [key]: v }); this.topoDirty = true; this.markDirty(); this.ensureSolved(); }
  serialSend(partId: string, text: string) {
    const b = this.boards.find((x) => x.part.id === partId) ?? this.boards[0];
    if (!b) return;
    if (b.avr) b.avr.serialSend(text); else for (const ch of text) b.rx.push(ch.charCodeAt(0) & 0xff);
  }

  /** Advance the simulation by `realMs` of wall time (capped) and return the averaged view. */
  frame(realMs: number, budgetMs = 12): FrameView {
    const t0 = performance.now();
    const start = this.timeUs;
    this.acc.clear(); this.accT = 0; this.lastInt = this.timeUs;
    let target = this.timeUs + Math.min(Math.max(realMs, 0), 100) * 1000;
    const deadline = t0 + budgetMs;
    const an = this.analog;
    // Time domain: never ask for more steps than the budget allows (the simulation runs slower than real time instead).
    if (an) target = Math.min(target, this.timeUs + Math.max(1, Math.floor((budgetMs * 0.8) / Math.max(an.stepMs, 1e-4))) * an.h * 1e6);
    const active = this.boards.find((b) => b.runner || b.avr);
    try {
      if (active?.runner) active.runner.run(target, deadline);
      else if (active?.avr) active.avr.run(target, deadline);
      else if (an) { this.ensureSolved(); this.timeUs = Math.max(this.timeUs, an.advanceTo(target / 1e6, deadline) * 1e6); }
      else this.setTime(target);
    } catch (e) {
      if (e instanceof RuntimeError && active) this.onError?.({ partId: active.part.id, kind: 'runtime', key: e.key, line: e.line, args: e.args });
      else throw e;
      if (active) active.runner = undefined;
    }
    this.ensureSolved();
    let view: Omit<FrameView, 'realtime'>;
    if (an) {
      let r = an.frame();
      if (r.newlyDamaged.length) {
        for (const id of r.newlyDamaged) this.damaged.add(id);
        for (const a of r.alerts) if (a.kind === 'ledDamaged') this.runtimeAlerts.set(`dmg:${a.partId}`, a);
        this.topoDirty = true; this.markDirty(); this.ensureSolved();
        r = { ...r, parts: new Map([...r.parts].map(([id, s]) => [id, this.damaged.has(id) ? { ...s, damaged: true, brightness: 0, rgb: s.rgb ? [0, 0, 0] : undefined } : s])) };
      }
      this.result = an.current();
      view = { timeUs: this.timeUs, parts: r.parts, alerts: [...r.alerts.filter((a) => a.kind !== 'ledDamaged'), ...this.runtimeAlerts.values()], result: r };
    } else {
      this.integrate();
      view = this.view();
    }
    const simMs = (this.timeUs - start) / 1000;
    return { ...view, realtime: realMs > 0 ? simMs / realMs : 1 };
  }

  get current(): CircuitResult { return this.result; }
  serialOpen(partId: string): boolean { return !!this.boards.find((b) => b.part.id === partId)?.serialOpen; }

  // ---------- internals ----------
  private setTime(us: number) {
    if (us <= this.timeUs) return;
    if (this.dirty && this.result) this.ensureSolved(); // pin changes take effect at the instant they happen
    this.timeUs = us;
    if (this.analog) this.analog.advanceTo(us / 1e6);
    for (const b of this.boards) for (const [pin, end] of b.toneEnd) if (end <= us) { b.toneEnd.delete(pin); b.drives[pin] = { mode: 'out', level: 0 }; this.markDirty(); }
  }
  private markDirty() { this.dirty = true; }
  private inputs(): CircuitInputs {
    return { pressed: this.pressed, damaged: this.damaged, drives: new Map(this.boards.map((b) => [b.part.id, b.drives] as const)), live: this.live };
  }
  private ensureSolved() {
    if (!this.dirty) return;
    if (this.analog) {
      this.dirty = false;
      if (this.topoDirty) this.analog.rebuild(this.inputs()); else this.analog.setDrives(this.inputs());
      this.topoDirty = false;
      this.result = this.analog.current();
      return;
    }
    this.integrate();
    this.dirty = false;
    const drives = new Map(this.boards.map((b) => [b.part.id, b.drives] as const));
    let r = evaluateCircuit(this.doc, { pressed: this.pressed, damaged: this.damaged, drives, live: this.live });
    if (r.newlyDamaged.length) {
      for (const id of r.newlyDamaged) this.damaged.add(id);
      const keep = r.alerts.filter((a) => a.kind === 'ledDamaged');
      r = evaluateCircuit(this.doc, { pressed: this.pressed, damaged: this.damaged, drives, live: this.live });
      r.alerts.push(...keep);
    }
    // Keep "damaged" alerts for the whole run.
    for (const a of r.alerts) if (a.kind === 'ledDamaged') this.runtimeAlerts.set(`dmg:${a.partId}`, a);
    this.result = r;
  }
  private integrate() {
    const dt = this.timeUs - this.lastInt;
    this.lastInt = this.timeUs;
    if (dt <= 0 || !this.result) return;
    this.accT += dt;
    for (const [id, s] of this.result.parts) {
      let a = this.acc.get(id);
      if (!a) { a = { b: 0, rgb: [0, 0, 0], r: 0, s: 0, w: 0 }; this.acc.set(id, a); }
      a.b += (s.brightness ?? 0) * dt;
      if (s.rgb) for (let i = 0; i < 3; i++) a.rgb[i] += s.rgb[i] * dt;
      a.r += (s.reading && Number.isFinite(s.reading.value) ? s.reading.value : 0) * dt;
      a.s += (s.speed ?? 0) * dt;
      a.w += dt;
    }
  }
  private view(): Omit<FrameView, 'realtime'> {
    const parts = new Map<string, PartState>();
    for (const [id, s] of this.result.parts) {
      const a = this.acc.get(id);
      if (!a || a.w <= 0 || s.damaged) { parts.set(id, s); continue; }
      const out: PartState = { ...s, brightness: s.brightness === undefined ? undefined : a.b / a.w, speed: s.speed === undefined ? undefined : a.s / a.w };
      if (s.rgb) out.rgb = a.rgb.map((x) => x / a.w) as [number, number, number];
      if (s.reading && Number.isFinite(s.reading.value) && !s.reading.ol) out.reading = { ...s.reading, value: a.r / a.w };
      parts.set(id, out);
    }
    const alerts = [...this.result.alerts.filter((a) => a.kind !== 'ledDamaged'), ...this.runtimeAlerts.values()];
    return { timeUs: this.timeUs, parts, alerts, result: this.result };
  }
  private pinVolts(b: Board, pin: number): number {
    const id = pinId(pin);
    if (this.analog) return this.analog.pinVoltage(b.part.id, id);
    return this.result.pinVoltage(b.part.id, id);
  }
  private traceDrives(b: Board) {
    if (!this.traceEnabled) return;
    b.drives.forEach((d, pin) => {
      const last = [...this.trace].reverse().find((t) => t[1] === pin);
      const lvl = d.mode === 'out' ? (d.duty !== undefined && d.duty > 0 && d.duty < 1 ? d.duty : d.level) : -1;
      if (!last || last[2] !== lvl) this.trace.push([this.timeUs, pin, lvl]);
    });
  }

  private host(b: Board): McuHost {
    const eng = this;
    const set = (pin: number, d: PinDrive) => {
      if (pin < 0 || pin > 19) return;
      const o = b.drives[pin];
      if (o.mode === d.mode && o.level === d.level && o.duty === d.duty && o.freq === d.freq && o.pulseUs === d.pulseUs) return;
      b.drives[pin] = d;
      eng.markDirty();
      if (eng.traceEnabled) eng.trace.push([eng.timeUs, pin, d.mode === 'out' ? d.duty ?? d.level : -1]);
    };
    const floating = (pin: number) => {
      const net = eng.result.netlist.pinNet(b.part.id, pinId(pin));
      return net < 0 || eng.result.netlist.componentPins[net] < 2;
    };
    return {
      now: () => eng.timeUs,
      advance: (us) => { if (us > 0) eng.setTime(eng.timeUs + us); },
      pinMode(pin, mode) {
        const o = b.drives[pin];
        if (!o) return;
        if (mode === 1) set(pin, { mode: 'out', level: o.mode === 'out' ? o.level : 0 });
        else if (mode === 2) set(pin, { mode: 'pullup', level: 1 });
        else set(pin, { mode: 'in', level: 0 });
      },
      digitalWrite(pin, v) {
        const o = b.drives[pin];
        if (!o) return;
        if (o.mode === 'out') set(pin, { mode: 'out', level: v });
        else set(pin, v ? { mode: 'pullup', level: 1 } : { mode: 'in', level: 0 });
      },
      digitalRead(pin) {
        const o = b.drives[pin];
        if (!o) return 0;
        if (o.mode === 'out') return o.level;
        eng.ensureSolved();
        if (o.mode === 'in' && floating(pin)) { eng.runtimeAlerts.set(`float:${b.part.id}:${pin}`, { kind: 'floating', partId: b.part.id, pins: [pinId(pin)] }); return 0; }
        return eng.pinVolts(b, pin) > 2.5 ? 1 : 0;
      },
      analogRead(pin) {
        eng.ensureSolved();
        const v = eng.pinVolts(b, pin);
        return Math.max(0, Math.min(1023, Math.floor((v / 5) * 1024)));
      },
      analogWrite(pin, v) {
        if (!PWM_PINS.has(pin) || v === 0 || v === 255) set(pin, { mode: 'out', level: v >= 128 ? 1 : 0 });
        else set(pin, { mode: 'out', level: 1, duty: v / 255, freq: pin === 5 || pin === 6 ? 980 : 490 });
      },
      tone(pin, freq, dur) {
        set(pin, { mode: 'out', level: 1, duty: 0.5, freq });
        if (dur) b.toneEnd.set(pin, eng.timeUs + dur * 1000); else b.toneEnd.delete(pin);
      },
      noTone(pin) { b.toneEnd.delete(pin); set(pin, { mode: 'out', level: 0 }); },
      servo(pin, angle) {
        if (angle === null) set(pin, { mode: 'out', level: 0 });
        else { const us = 544 + (angle / 180) * (2400 - 544); set(pin, { mode: 'out', level: 0, duty: us / 20000, freq: 50, pulseUs: us }); }
      },
      pulseIn(_pin, _level, timeoutUs) { eng.setTime(eng.timeUs + timeoutUs); return 0; },
      serialBegin() { b.serialOpen = true; },
      serialWrite(text) { if (b.serialOpen) eng.onSerial?.(b.part.id, text); },
      serialAvailable: () => (b.serialOpen ? b.rx.length : 0),
      serialRead: () => (b.serialOpen && b.rx.length ? b.rx.shift()! : -1),
      serialPeek: () => (b.serialOpen && b.rx.length ? b.rx[0] : -1),
    };
  }
}

export function pinId(pin: number): string { return pin >= 14 ? `A${pin - 14}` : `D${pin}`; }
export { unoPinNumber, CATALOG };
