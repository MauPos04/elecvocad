/**
 * Simulation engine: owns the simulated clock, runs the board program (interpreter or avr8js),
 * re-solves the circuit when a pin or an input changes and averages what is shown over each frame.
 */
import { flattenDoc } from '../subckt';
import { CATALOG, unoPinNumber } from '../catalog';
import { buildNetlist } from './netlist';
import type { CircuitDoc, CPart } from '../model';
import { AvrBoard } from '../mcu/avr-board';
import { compileSketch, CompileError, PWM_PINS, RuntimeError, type Debugger, type McuHost, type SketchRunner } from '../mcu/interp';
import { evaluateCircuit, needsAnalog, type Alert, type CircuitInputs, type CircuitResult, type PartState, type PinDrive } from './circuit';
import { TransientCircuit } from './transient';
import { IrPeriph, LcdPeriph, mapPins, SonarPeriph, StripPeriph, type BoardPin, type Held, type PeriphHost } from './peripherals';
import { counterGate, ENC_MOTOR_RPM, encPpr, expanderAddr, lcdI2cAddr, LOGIC_THRESHOLD, logicTdiv, patternRate, stripN } from '../variants';
import { Channel, counterView, EncoderPeriph, ExpanderDev, i2cWave, LcdI2cDev, logicView, SpiDecoder, type I2cDevice, type I2cRecord } from './instruments';

/** Probe pins of each digital instrument. */
const PROBES: Partial<Record<string, string[]>> = {
  logic_analyzer: ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'], freq_counter: ['in'], spi_analyzer: ['sck', 'mosi', 'miso', 'cs'],
};
/** I2C bus of one board (SDA = A4, SCL = A5): devices on those nets, the transfer log and the probes watching them. */
interface Bus { sda: number; scl: number; devs: I2cDevice[]; log: I2cRecord[]; sdaCh: Channel[]; sclCh: Channel[] }

/** Boards simulated at once; more show the `extraBoard` notice. */
export const MAX_BOARDS = 4;
/** Time slice (µs) in which several boards run one after the other (1 ms when a `.hex` board is present). */
export const SLICE_US = 50;
const outLevel = (d: PinDrive | undefined) => (d && (d.mode === 'out' ? d.level : d.mode === 'pullup' ? 1 : 0)) || 0;

export interface BoardError { partId: string; kind: 'compile' | 'runtime' | 'hex' | 'extraBoard'; key: string; line: number; args: string[] }
export interface FrameView { timeUs: number; parts: Map<string, PartState>; alerts: Alert[]; result: CircuitResult; realtime: number }

interface Board {
  idx: number;
  part: CPart;
  drives: PinDrive[];
  runner?: SketchRunner;
  avr?: AvrBoard;
  serialOpen: boolean;
  baud: number;
  /** Received bytes with their arrival time (µs); the serial monitor sends with time 0. */
  rx: { at: number; b: number }[];
  /** Boards whose RX (D0) is wired to this board's TX (D1). */
  peers: Board[];
  /** Time the transmitter is free again (µs). */
  txFree: number;
  /** Time Serial.begin ran (µs): bytes that arrived earlier are lost, as on a real UART. */
  openAt: number;
  /** Own clock when several boards run (µs). */
  t: number;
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
  /** More than one board: each runs on its own clock in slices of SLICE_US. */
  private multi = false;
  private events: { at: number; fn: () => void }[] = [];
  private edgeMap = new Map<string, ((level: number, t: number) => void)[]>();
  /** Board pins driven by a peripheral output (read exactly from its schedule). */
  private held = new Map<string, Held>();
  /** Board pins whose net only reaches peripheral logic inputs: a level change there needs no new circuit solve. */
  private quiet = new Set<string>();
  readonly lcds: LcdPeriph[] = [];
  readonly sonars: SonarPeriph[] = [];
  readonly irs: IrPeriph[] = [];
  readonly strips: StripPeriph[] = [];
  readonly encoders: EncoderPeriph[] = [];
  private expanders: ExpanderDev[] = [];
  private lcdI2cs: LcdI2cDev[] = [];
  private buses: (Bus | null)[] = [];
  /** Instrument probes by part, by board pin on their net ("board:pin"), and the SPI decoders. */
  private probes = new Map<string, Channel[]>();
  private probeByPin = new Map<string, Channel[]>();
  private chPins = new Map<Channel, [number, number][]>();
  private spiDecs = new Map<string, SpiDecoder>();
  private i2cWatch = new Map<string, number>();
  private countFrom = new Map<string, number>();
  private lastView: FrameView | null = null;
  private inPost = false;
  private result!: CircuitResult;
  private dirty = true;
  private lastInt = 0;
  private acc = new Map<string, { b: number; rgb: [number, number, number]; r: number; s: number; w: number; sg?: number[] }>();
  private accT = 0;
  /** Time-domain solver, when the circuit has capacitors, inductors, transistors, a generator or an oscilloscope. */
  analog: TransientCircuit | null = null;
  /** The network itself changed (button, switch, part value, damage): rebuild instead of only updating pin sources. */
  private topoDirty = true;

  /** The simulated document: subcircuit instances are flattened (1.8.0); inner parts get ids `instance/part`. */
  readonly doc: CircuitDoc;
  constructor(doc: CircuitDoc) { this.doc = flattenDoc(doc); }

  /** Compile every board and solve the initial state. Returns compile errors (simulation does not start). */
  start(opts: { debug?: boolean } = {}): BoardError[] {
    const errors: BoardError[] = [];
    const unos = this.doc.parts.filter((p) => p.type === 'ev1');
    unos.forEach((part, i) => {
      if (i >= MAX_BOARDS) { errors.push({ partId: part.id, kind: 'extraBoard', key: 'extraBoard', line: 0, args: [String(MAX_BOARDS)] }); return; }
      const b: Board = { idx: this.boards.length, part, drives: Array.from({ length: 20 }, () => ({ mode: 'in' as const, level: 0 })), serialOpen: false, baud: 9600, rx: [], peers: [], txFree: 0, openAt: Infinity, t: 0, toneEnd: new Map() };
      try {
        if (part.props.program === 'hex' && typeof part.props.hex === 'string' && part.props.hex) {
          const avr = new AvrBoard(part.props.hex);
          avr.onSerial = (t) => { this.onSerial?.(part.id, t); this.sendToPeers(b, t, avr.nowUs); };
          avr.onEdge = (pin, level) => { this.pinEdge(b, pin, level, avr.nowUs); this.probeEdge(b, pin, level, avr.nowUs); };
          avr.onChunk = (changed) => {
            if (!this.multi) this.setTime(avr.nowUs);
            if (changed) { b.drives = avr.drives.map((d) => ({ ...d })); this.markDirty(); this.traceDrives(b); }
            this.ensureSolved();
            avr.setInputs((pin) => this.pinVolts(b, pin));
            this.deliverAvr(b);
            this.feedEncoders(b, avr.nowUs);
          };
          b.avr = avr;
          b.serialOpen = true;
          b.openAt = 0;
        } else {
          const prog = compileSketch(String(part.props.code ?? ''), { debug: opts.debug });
          b.runner = prog.start(this.host(b));
        }
      } catch (e) {
        if (e instanceof CompileError) errors.push({ partId: part.id, kind: 'compile', key: e.key, line: e.line, args: e.args });
        else errors.push({ partId: part.id, kind: 'hex', key: 'hexError', line: 0, args: [e instanceof Error ? e.message : String(e)] });
      }
      this.boards.push(b);
    });
    this.multi = this.boards.length > 1;
    this.linkSerial();
    this.buildPeripherals();
    this.buildBuses();
    this.buildProbes();
    this.startPatterns();
    this.findQuietPins();
    if (needsAnalog(this.doc)) {
      this.analog = new TransientCircuit(this.doc, this.inputs());
      if (this.probes.size) this.analog.onStep = (t) => this.sampleProbes(t * 1e6);
    }
    this.markDirty();
    this.ensureSolved();
    return errors;
  }

  /** TX (D1) of one board wired to RX (D0) of another: bytes travel at the sender's baud rate. */
  private linkSerial() {
    if (this.boards.length < 2) return;
    const net = this.boardNet();
    for (const a of this.boards) for (const b of this.boards) {
      if (a === b) continue;
      const tx = net.pinNet(a.part.id, 'D1');
      if (tx >= 0 && tx === net.pinNet(b.part.id, 'D0')) a.peers.push(b);
    }
  }
  private boardNet() { return buildNetlist(this.doc, { pressed: this.pressed, live: this.live }); }
  private sendToPeers(b: Board, text: string, now: number) {
    if (!b.peers.length) return;
    b.txFree = Math.max(b.txFree, now);
    for (const ch of text) {
      b.txFree += 10e6 / Math.max(300, b.baud);
      for (const p of b.peers) {
        const item = { at: b.txFree, b: ch.charCodeAt(0) & 0xff };
        let i = p.rx.length;
        while (i > 0 && p.rx[i - 1].at > item.at) i--;
        p.rx.splice(i, 0, item);
      }
    }
  }
  private deliverAvr(b: Board) {
    if (!b.avr) return;
    while (b.rx.length && b.rx[0].at <= b.avr.nowUs) { if (b.avr.usart.writeByte(b.rx[0].b) === false) break; b.rx.shift(); }
  }

  /** Peripherals with exact pin timing (LCD, ultrasonic sensor): which board pins they listen to and drive. */
  private buildPeripherals() {
    const boardParts = this.boards.map((b) => b.part);
    const host = this.periphHost();
    const listen = (ref: BoardPin | undefined, fn: (level: number, t: number) => void) => {
      if (!ref) return;
      const k = `${ref.board}:${ref.pin}`;
      this.edgeMap.set(k, [...(this.edgeMap.get(k) ?? []), fn]);
    };
    for (const p of this.doc.parts) {
      if (p.type === 'lcd') {
        const lcd = new LcdPeriph(p, mapPins(this.doc, p, ['rs', 'rw', 'e', 'd0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'], boardParts, pinId, this.pressed));
        this.lcds.push(lcd);
        listen(lcd.enable, (level) => lcd.onEdge(host, level));
      } else if (p.type === 'ultrasonic') {
        const so = new SonarPeriph(p, mapPins(this.doc, p, ['trig', 'echo'], boardParts, pinId, this.pressed), () => this.live.get(p.id));
        this.sonars.push(so);
        const echo = so.echoPin;
        if (echo) { this.held.set(`${echo.board}:${echo.pin}`, so); this.boards[echo.board]?.avr?.held.add(echo.pin); }
        listen(so.trigger, (level, t) => {
          const before = so.pulse;
          so.onEdge(host, level, t);
          const avr = echo && this.boards[echo.board]?.avr;
          if (avr && so.pulse && so.pulse !== before) { avr.scheduleInput(so.pulse[0], echo.pin, 1); avr.scheduleInput(so.pulse[1], echo.pin, 0); }
        });
      } else if (p.type === 'ir_receiver') {
        const ir = new IrPeriph(p, mapPins(this.doc, p, ['out'], boardParts, pinId, this.pressed));
        this.irs.push(ir);
        const out = ir.outPin;
        if (out) { this.held.set(`${out.board}:${out.pin}`, ir); this.boards[out.board]?.avr?.held.add(out.pin); this.boards[out.board]?.avr?.scheduleInput(0, out.pin, 1); }
      } else if (p.type === 'motor_encoder') {
        // Encoder outputs read by a board are exact (edge times from the shaft speed), like the other timed outputs.
        const enc = new EncoderPeriph(p, encPpr(p.props.ppr));
        this.encoders.push(enc);
        const m = mapPins(this.doc, p, ['a', 'b'], boardParts, pinId, this.pressed);
        for (const [k, h] of [['a', enc.a], ['b', enc.b]] as const) {
          const ref = m.get(k);
          if (ref) { this.held.set(`${ref.board}:${ref.pin}`, h); this.boards[ref.board]?.avr?.held.add(ref.pin); }
        }
      } else if (p.type === 'ledstrip') {
        const st = new StripPeriph(p, stripN(p.props.n), mapPins(this.doc, p, ['din'], boardParts, pinId, this.pressed).get('din'));
        this.strips.push(st);
        listen(st.din, (level, t) => st.onEdge(level, t));
      }
    }
    if (this.strips.length > 1) {
      // Chain: a strip whose DIN shares a net with another strip's DOUT receives the bytes left over.
      const net = this.boardNet();
      for (const a of this.strips) {
        const dout = net.pinNet(a.part.id, 'dout');
        a.next = dout < 0 ? null : this.strips.find((b) => b !== a && net.pinNet(b.part.id, 'din') === dout) ?? null;
      }
    }
  }
  /** Remote key pressed in the inspector: the receiver outputs one NEC frame from 1 ms later. */
  irSend(partId: string, command: number) {
    const ir = this.irs.find((x) => x.part.id === partId);
    if (!ir) return;
    // Start 1 ms after the latest board clock: a sketch may already be ahead of the engine inside a pulseIn time-out.
    const t0 = Math.max(this.timeUs, ...this.boards.map((b) => b.t)) + 1000;
    const lows = ir.send(this.periphHost(), t0, command);
    const out = ir.outPin, avr = out && this.boards[out.board]?.avr;
    if (avr) for (const [a, b] of lows) { avr.scheduleInput(a, out.pin, 0); avr.scheduleInput(b, out.pin, 1); }
  }
  /** Mark board pins that only drive LCD bus inputs or a sensor trigger (no other part sees their voltage). */
  private findQuietPins() {
    if (!this.lcds.length && !this.sonars.length && !this.strips.length) return;
    const net = this.boardNet();
    const sig: Partial<Record<string, Set<string>>> = { lcd: new Set(['rs', 'rw', 'e', 'd0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7']), ultrasonic: new Set(['trig']), ledstrip: new Set(['din']) };
    const members = new Map<number, { part: string; pin: string; ok: boolean }[]>();
    for (const p of this.doc.parts) {
      if (p.type === 'breadboard_full' || p.type === 'breadboard_half') continue;
      for (const q of CATALOG[p.type].pins) {
        const n = net.pinNet(p.id, q.id);
        if (n < 0) continue;
        members.set(n, [...(members.get(n) ?? []), { part: p.id, pin: q.id, ok: !!sig[p.type]?.has(q.id) }]);
      }
    }
    this.boards.forEach((b) => {
      for (let pin = 0; pin < 20; pin++) {
        const n = net.pinNet(b.part.id, pinId(pin));
        const m = n >= 0 ? members.get(n) ?? [] : [];
        const others = m.filter((x) => !(x.part === b.part.id && x.pin === pinId(pin)));
        if (others.length && others.every((x) => x.ok)) this.quiet.add(`${b.idx}:${pin}`);
      }
    });
  }
  private periphHost(): PeriphHost {
    return {
      level: (ref) => { const b = this.boards[ref.board]; if (!b) return 0; return b.avr ? b.avr.levelOf(ref.pin) : outLevel(b.drives[ref.pin]); },
      volts: (partId, pin) => (this.result ? this.result.pinVoltage(partId, pin) : 0),
      schedule: (at, fn) => this.schedule(at, fn),
      setOut: (partId, key, v) => { this.live.set(partId, { ...(this.live.get(partId) ?? {}), [key]: v }); this.topoDirty = true; this.markDirty(); },
    };
  }
  private schedule(at: number, fn: () => void) {
    let i = this.events.length;
    while (i > 0 && this.events[i - 1].at > at) i--;
    this.events.splice(i, 0, { at, fn });
  }
  private pinEdge(b: Board, pin: number, level: number, t: number) {
    const hs = this.edgeMap.get(`${b.idx}:${pin}`);
    if (hs) for (const h of hs) h(level, t);
  }

  // ---------- 1.7.0: I2C buses, instrument probes, pattern generators, encoders ----------
  private buildBuses() {
    const net = this.boardNet(), host = this.periphHost();
    const lit = (id: string, k: string, v: number) => { this.live.set(id, { ...(this.live.get(id) ?? {}), [k]: v }); this.topoDirty = true; this.markDirty(); };
    const devs: { sda: number; scl: number; d: I2cDevice }[] = [];
    for (const p of this.doc.parts) {
      const vcc = () => host.volts(p.id, 'vcc') - host.volts(p.id, 'gnd');
      if (p.type === 'i2c_expander') {
        const ex: ExpanderDev = new ExpanderDev(p, expanderAddr(p.props.chip, p.props.a), () => {
          this.ensureSolved();
          const g = host.volts(p.id, 'gnd'), half = vcc() / 2;
          let v = 0;
          for (let i = 0; i < 8; i++) if (host.volts(p.id, `p${i}`) - g > half) v |= 1 << i;
          return v;
        }, vcc, () => { lit(p.id, 'out', ex.latch); lit(p.id, 'int', ex.int ? 1 : 0); });
        this.expanders.push(ex);
        devs.push({ sda: net.pinNet(p.id, 'sda'), scl: net.pinNet(p.id, 'scl'), d: ex });
      } else if (p.type === 'lcd_i2c') {
        const l = new LcdI2cDev(p, lcdI2cAddr(p.props.addr), vcc, (on) => lit(p.id, 'bl', on ? 1 : 0));
        this.lcdI2cs.push(l);
        devs.push({ sda: net.pinNet(p.id, 'sda'), scl: net.pinNet(p.id, 'scl'), d: l });
      }
    }
    this.buses = this.boards.map((b) => {
      const sda = net.pinNet(b.part.id, 'A4'), scl = net.pinNet(b.part.id, 'A5');
      const bus: Bus = { sda, scl, devs: devs.filter((x) => x.sda >= 0 && x.sda === sda && x.scl === scl).map((x) => x.d), log: [], sdaCh: [], sclCh: [] };
      if (b.avr) this.attachTwi(b, bus);
      return bus;
    });
    for (const p of this.doc.parts) if (p.type === 'i2c_analyzer') {
      const k = net.pinNet(p.id, 'sda');
      const i = this.buses.findIndex((bus) => bus && k >= 0 && bus.sda === k);
      if (i >= 0) this.i2cWatch.set(p.id, i);
    }
  }
  /** `.hex` boards: the two-wire interface talks to the same devices (transfers are logged; probes show no waveform). */
  private attachTwi(b: Board, bus: Bus) {
    const avr = b.avr!, twi = avr.twi;
    let dev: I2cDevice | null = null, rec: I2cRecord | null = null;
    const flush = () => { if (rec) this.logI2c(bus, rec); rec = null; };
    twi.eventHandler = {
      start: () => twi.completeStart(),
      stop: () => { flush(); dev = null; twi.completeStop(); },
      connectToSlave: (addr, write) => {
        flush();
        dev = bus.devs.find((d) => d.address() === addr && d.powered()) ?? null;
        rec = { t: avr.nowUs, addr, read: !write, bytes: [], ack: !!dev };
        twi.completeConnect(!!dev);
      },
      writeByte: (v) => { const a = dev ? dev.write(v) : false; if (rec) { rec.bytes.push(v); if (!a) rec.nackAt ??= rec.bytes.length - 1; } twi.completeWrite(a); },
      readByte: () => { const v = dev ? dev.read() : 0xff; rec?.bytes.push(v); twi.completeRead(v); },
    };
  }
  private logI2c(bus: Bus, rec: I2cRecord) { bus.log.push(rec); if (bus.log.length > 200) bus.log.shift(); }
  /** One transfer from the interpreter's Wire or LCD library: devices answer at once, time advances by the bus time. */
  private i2c(b: Board, read: boolean, addr: number, bytes: number[], n: number, hz: number, t0: number): { status: number; data: number[]; us: number } {
    const bus = this.buses[b.idx];
    const dev = bus?.devs.find((d) => d.address() === addr && d.powered()) ?? null;
    const rec: I2cRecord = { t: t0, addr, read, bytes: [], ack: !!dev };
    const acks: boolean[] = [!!dev];
    let status = dev ? 0 : 2;
    if (dev && read) for (let i = 0; i < n; i++) { rec.bytes.push(dev.read()); acks.push(i < n - 1); }
    else if (dev) for (let i = 0; i < bytes.length; i++) {
      rec.bytes.push(bytes[i]);
      const a = dev.write(bytes[i]);
      acks.push(a);
      if (!a) { status = 3; rec.nackAt = i; break; }
    }
    const bit = 1e6 / hz, us = ((1 + rec.bytes.length) * 9 + 3) * bit;
    if (bus) {
      this.logI2c(bus, rec);
      if (bus.sdaCh.length || bus.sclCh.length) for (const [t, sda, scl] of i2cWave(t0, addr, read, rec.bytes, acks, hz)) {
        for (const c of bus.sdaCh) c.push(t, sda);
        for (const c of bus.sclCh) c.push(t, scl);
      }
    }
    return { status, data: rec.bytes, us };
  }
  private buildProbes() {
    const net = this.boardNet();
    const heldOn = new Map<number, Held>();
    for (const e of this.encoders) { heldOn.set(net.pinNet(e.part.id, 'a'), e.a); heldOn.set(net.pinNet(e.part.id, 'b'), e.b); }
    for (const ir of this.irs) heldOn.set(net.pinNet(ir.part.id, 'out'), ir);
    for (const so of this.sonars) heldOn.set(net.pinNet(so.part.id, 'echo'), so);
    for (const p of this.doc.parts) {
      const pins = PROBES[p.type];
      if (!pins) continue;
      const chs = pins.map((id) => {
        const k = net.pinNet(p.id, id);
        const c = new Channel(p.id, id, k >= 0 && net.componentPins[k] >= 2);
        if (k >= 0) {
          c.held = heldOn.get(k) ?? null;
          const bp: [number, number][] = [];
          this.boards.forEach((b) => { for (let pin = 0; pin < 20; pin++) if (net.pinNet(b.part.id, pinId(pin)) === k) { const key = `${b.idx}:${pin}`; this.probeByPin.set(key, [...(this.probeByPin.get(key) ?? []), c]); bp.push([b.idx, pin]); } });
          this.chPins.set(c, bp);
          for (const bus of this.buses) if (bus) { if (bus.sda === k) bus.sdaCh.push(c); if (bus.scl === k) bus.sclCh.push(c); }
        }
        return c;
      });
      this.probes.set(p.id, chs);
      if (p.type === 'spi_analyzer') {
        const [sck, mosi, miso, cs] = chs;
        this.spiDecs.set(p.id, new SpiDecoder(sck, mosi, miso, cs.used ? cs : null, Math.max(0, Math.min(3, Math.round(Number(p.props.mode) || 0)))));
      }
    }
  }
  /** Level of every probe from the circuit (solver voltage), or from a PWM drive / timed output on its net. */
  private sampleProbes(t: number) {
    if (!this.probes.size) return;
    for (const [id, chs] of this.probes) {
      const g = this.analog ? this.analog.pinVoltage(id, 'gnd') : this.result?.pinVoltage(id, 'gnd') ?? 0;
      for (const c of chs) {
        if (c.held) continue;
        // A board pin driving PWM or a tone on this net: the solver sees the average, the probe sees the square wave.
        let pwm: { freq: number; duty: number } | null = null;
        for (const [bi, pin] of this.chPins.get(c) ?? []) {
          const d = this.boards[bi]?.drives[pin];
          if (d && d.mode === 'out' && d.freq && d.duty !== undefined && d.duty > 0 && d.duty < 1) pwm = { freq: d.freq, duty: d.duty };
        }
        if (pwm) {
          if (!c.pwm || c.pwm.freq !== pwm.freq || c.pwm.duty !== pwm.duty) { c.fill(t); c.pwm = { ...pwm, t0: t }; c.genT = t; }
          continue;
        }
        if (c.pwm) { c.fill(t); c.pwm = null; }
        if (!c.used) continue;
        const v = (this.analog ? this.analog.pinVoltage(c.part, c.pin) : this.result?.pinVoltage(c.part, c.pin) ?? 0) - g;
        c.push(t, v > LOGIC_THRESHOLD ? 1 : 0);
      }
    }
  }
  /** A board pin changed: probes on its net see the edge at its exact time. */
  private probeEdge(b: Board, pin: number, level: number, t: number) {
    const list = this.probeByPin.get(`${b.idx}:${pin}`);
    if (list) for (const c of list) if (!c.pwm && !c.held) c.push(t, level);
  }
  private startPatterns() {
    for (const p of this.doc.parts) {
      if (p.type !== 'pattern_gen') continue;
      const per = 1e6 / patternRate(p.props.rate);
      let k = 0;
      const tick = () => { k++; this.live.set(p.id, { ...(this.live.get(p.id) ?? {}), step: k }); this.topoDirty = true; this.markDirty(); this.schedule(this.timeUs + per, tick); };
      this.schedule(per, tick);
    }
  }
  /** `.hex` boards: encoder edges of the next millisecond go to the pins as scheduled inputs. */
  private feedEncoders(b: Board, now: number) {
    const avr = b.avr;
    if (!avr || !this.encoders.length) return;
    for (let pin = 0; pin < 20; pin++) {
      const h = this.held.get(`${b.idx}:${pin}`);
      if (!h || !this.encoders.some((e) => e.a === h || e.b === h)) continue;
      let t = now, n = 0;
      while ((t = h.nextEdge(t)) <= now + 1000 && n++ < 2000) avr.scheduleInput(t, pin, h.levelAt(t + 1e-6));
    }
  }
  /** After a circuit solve: encoder speeds follow the motors, expander inputs may raise INT, probes sample. */
  private afterSolve() {
    if (this.inPost) return;
    this.inPost = true;
    try {
      if (!this.analog) for (const e of this.encoders) e.setRpm(this.timeUs, (this.result.parts.get(e.part.id)?.speed ?? 0) * ENC_MOTOR_RPM);
      for (const ex of this.expanders) ex.check();
      this.sampleProbes(this.timeUs);
    } finally { this.inPost = false; }
  }
  /** Debuggers of the boards that run interpreted sketches compiled for debugging. */
  get debuggers(): { partId: string; dbg: Debugger }[] {
    return this.boards.filter((b) => b.runner?.dbg).map((b) => ({ partId: b.part.id, dbg: b.runner!.dbg! }));
  }
  get paused(): boolean { return this.boards.some((b) => b.runner?.dbg?.paused); }
  /** Frequency counter: start counting edges again from now. */
  resetCounter(partId: string) { const c = this.probes.get(partId)?.[0]; if (c) this.countFrom.set(partId, c.rises); }
  /** Decoded transfers on the bus an I2C analyser is clipped to. */
  i2cLog(partId: string): I2cRecord[] { const i = this.i2cWatch.get(partId); return i === undefined ? [] : this.buses[i]?.log ?? []; }

  // ---------- interaction ----------
  press(id: string, down: boolean) { if (down) this.pressed.add(id); else this.pressed.delete(id); this.topoDirty = true; this.markDirty(); this.ensureSolved(); }
  setLive(id: string, key: string, v: number | string) { this.live.set(id, { ...(this.live.get(id) ?? {}), [key]: v }); this.topoDirty = true; this.markDirty(); this.ensureSolved(); }
  serialSend(partId: string, text: string) {
    const b = this.boards.find((x) => x.part.id === partId) ?? this.boards[0];
    if (!b) return;
    if (b.avr) b.avr.serialSend(text); else for (const ch of text) b.rx.push({ at: 0, b: ch.charCodeAt(0) & 0xff });
  }
  /** Ids of the boards that run (at most MAX_BOARDS). */
  get boardIds(): string[] { return this.boards.map((b) => b.part.id); }

  /** Advance the simulation by `realMs` of wall time (capped) and return the averaged view. */
  frame(realMs: number, budgetMs = 12): FrameView {
    // Debugger stopped: the whole circuit waits with the program.
    if (this.paused && this.lastView) return { ...this.lastView, realtime: 0 };
    const t0 = performance.now();
    const start = this.timeUs;
    this.acc.clear(); this.accT = 0; this.lastInt = this.timeUs;
    let target = this.timeUs + Math.min(Math.max(realMs, 0), 100) * 1000;
    const deadline = t0 + budgetMs;
    const an = this.analog;
    // Time domain: never ask for more steps than the budget allows (the simulation runs slower than real time instead).
    if (an) target = Math.min(target, this.timeUs + Math.max(1, Math.floor((budgetMs * 0.8) / Math.max(an.stepMs, 1e-4))) * an.h * 1e6);
    const active = this.boards.find((b) => b.runner || b.avr);
    if (this.multi) this.runMulti(target, deadline);
    else try {
      if (active?.runner) active.runner.run(target, deadline);
      else if (active?.avr) active.avr.run(target, deadline);
      else if (an && !this.events.length) { this.ensureSolved(); this.timeUs = Math.max(this.timeUs, an.advanceTo(target / 1e6, deadline) * 1e6); }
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
    // Time domain: encoders follow the speed averaged over the frame (PWM makes the instantaneous one flicker).
    if (an) for (const e of this.encoders) e.setRpm(this.timeUs, (view.parts.get(e.part.id)?.speed ?? 0) * ENC_MOTOR_RPM);
    for (const chs of this.probes.values()) for (const c of chs) if (c.pwm || c.held) c.fill(this.timeUs);
    for (const d of this.spiDecs.values()) d.tick(this.timeUs);
    const out = { ...this.withPeripherals(view), realtime: realMs > 0 ? simMs / realMs : 1 };
    this.lastView = out;
    return out;
  }

  /** Several boards: each runs up to the end of a slice on its own clock, then shared time moves on. */
  private runMulti(target: number, deadline: number) {
    const anyAvr = this.boards.some((b) => b.avr);
    const q = anyAvr ? 1000 : SLICE_US;
    while (this.timeUs < target) {
      let end = Math.min(target, this.timeUs + q);
      if (!anyAvr) {
        // Every board asleep in delay() past the slice: jump to the first wake-up or event.
        let wake = this.events.length ? this.events[0].at : Infinity;
        for (const b of this.boards) if (b.runner) wake = Math.min(wake, Math.max(b.t, b.runner.wakeAt));
        for (const b of this.boards) for (const t of b.toneEnd.values()) wake = Math.min(wake, t);
        if (wake > end) end = Math.min(target, Math.max(end, Math.ceil(wake)));
      }
      for (const b of this.boards) {
        try {
          if (b.runner) b.runner.run(end, Infinity);
          else if (b.avr) b.avr.run(end, Infinity);
        } catch (e) {
          if (e instanceof RuntimeError) { this.onError?.({ partId: b.part.id, kind: 'runtime', key: e.key, line: e.line, args: e.args }); b.runner = undefined; } else throw e;
        }
        if (!b.runner && !b.avr) b.t = end;
      }
      this.setTime(end);
      if (this.paused || performance.now() > deadline) break;
    }
  }

  /** Add what the LCD controllers show and the sensors' state to the frame. */
  private withPeripherals<T extends { parts: Map<string, PartState> }>(view: T): T {
    if (!this.lcds.length && !this.sonars.length && !this.strips.length && !this.lcdI2cs.length && !this.probes.size && !this.i2cWatch.size) return view;
    const parts = new Map(view.parts);
    const host = this.periphHost();
    const put = (id: string, x: Partial<PartState>) => parts.set(id, { ...(parts.get(id) ?? {}), ...x });
    for (const l of this.lcdI2cs) { const s = parts.get(l.part.id) ?? {}; put(l.part.id, { lcd: { contrast: 1, powered: l.powered(), view: l.view() }, on: s.on }); }
    for (const p of this.doc.parts) {
      const chs = this.probes.get(p.id);
      if (p.type === 'logic_analyzer' && chs) put(p.id, { trace: logicView(chs, this.timeUs, logicTdiv(p.props.tdiv) * 10 * 1e6) });
      else if (p.type === 'freq_counter' && chs) put(p.id, { counter: counterView(chs[0], this.timeUs, counterGate(p.props.gate), this.countFrom.get(p.id) ?? 0) });
      else if (p.type === 'spi_analyzer') put(p.id, { spi: this.spiDecs.get(p.id)?.view() ?? [] });
      else if (p.type === 'i2c_analyzer') put(p.id, { i2c: this.i2cLog(p.id).slice(-50) });
    }
    for (const st of this.strips) {
      st.flush(this.timeUs);
      const s = parts.get(st.part.id) ?? {};
      const on = host.volts(st.part.id, 'vcc') - host.volts(st.part.id, 'gnd') >= 3.5;
      parts.set(st.part.id, { ...s, pixels: on ? st.pixels.map((x) => [...x] as [number, number, number]) : st.pixels.map(() => [0, 0, 0] as [number, number, number]) });
    }
    for (const l of this.lcds) { const s = parts.get(l.part.id) ?? {}; parts.set(l.part.id, { ...s, lcd: { contrast: s.lcd?.contrast ?? 1, powered: s.lcd?.powered ?? false, view: l.view(host) } }); }
    for (const so of this.sonars) { const s = parts.get(so.part.id) ?? {}; parts.set(so.part.id, { ...s, dist: so.distance(), echo: so.levelAt(this.timeUs) === 1 }); }
    return { ...view, parts };
  }

  get current(): CircuitResult { return this.result; }
  serialOpen(partId: string): boolean { return !!this.boards.find((b) => b.part.id === partId)?.serialOpen; }

  // ---------- internals ----------
  private setTime(us: number) {
    if (us <= this.timeUs) return;
    if (this.dirty && this.result) this.ensureSolved(); // pin changes take effect at the instant they happen
    // Scheduled peripheral events (echo edges) happen at their own instant.
    while (this.events.length && this.events[0].at <= us) {
      const ev = this.events.shift()!;
      if (ev.at > this.timeUs) this.moveTo(ev.at);
      ev.fn();
      this.ensureSolved();
    }
    this.moveTo(us);
  }
  private moveTo(us: number) {
    if (us <= this.timeUs) return;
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
      this.afterSolve();
      if (this.dirty) this.ensureSolved();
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
    this.afterSolve();
    // An expander output or INT that changed after the solve needs one more.
    if (this.dirty && !this.inPost) this.ensureSolved();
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
      // Seven-segment displays: average every segment, so a multiplexed display looks steady (persistence of vision).
      if (s.segs) { a.sg ??= s.segs.map(() => 0); s.segs.forEach((x, i) => { a!.sg![i] += x * dt; }); }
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
      if (s.segs && a.sg) out.segs = a.sg.map((x) => x / a.w);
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
    const now = () => (eng.multi ? b.t : eng.timeUs);
    const advance = (us: number) => { if (!(us > 0)) return; if (eng.multi) b.t += us; else eng.setTime(eng.timeUs + us); };
    const set = (pin: number, d: PinDrive) => {
      if (pin < 0 || pin > 19) return;
      const o = b.drives[pin];
      if (o.mode === d.mode && o.level === d.level && o.duty === d.duty && o.freq === d.freq && o.pulseUs === d.pulseUs) return;
      b.drives[pin] = d;
      if (!eng.quiet.has(`${b.idx}:${pin}`)) eng.markDirty();
      if (eng.traceEnabled) eng.trace.push([now(), pin, d.mode === 'out' ? d.duty ?? d.level : -1]);
      const lv = outLevel(d);
      if (lv !== outLevel(o)) eng.pinEdge(b, pin, lv, now());
      if (d.mode === 'out' && !(d.duty !== undefined && d.duty > 0 && d.duty < 1)) eng.probeEdge(b, pin, d.level, now());
    };
    const floating = (pin: number) => {
      const net = eng.result.netlist.pinNet(b.part.id, pinId(pin));
      return net < 0 || eng.result.netlist.componentPins[net] < 2;
    };
    const heldBy = (pin: number) => eng.held.get(`${b.idx}:${pin}`);
    const level = (pin: number) => { const h = heldBy(pin); if (h) return h.levelAt(now()); eng.ensureSolved(); return eng.pinVolts(b, pin) > 2.5 ? 1 : 0; };
    const due = () => {
      const t = now();
      while (b.rx.length && b.rx[0].at > 0 && b.rx[0].at < b.openAt) b.rx.shift();
      let n = 0;
      for (const x of b.rx) { if (x.at > t) break; n++; }
      return n;
    };
    return {
      now,
      advance,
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
        if (heldBy(pin)) return level(pin);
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
        if (dur) b.toneEnd.set(pin, now() + dur * 1000); else b.toneEnd.delete(pin);
      },
      noTone(pin) { b.toneEnd.delete(pin); set(pin, { mode: 'out', level: 0 }); },
      servo(pin, angle) {
        if (angle === null) set(pin, { mode: 'out', level: 0 });
        else { const us = 544 + (angle / 180) * (2400 - 544); set(pin, { mode: 'out', level: 0, duty: us / 20000, freq: 50, pulseUs: us }); }
      },
      pulseIn(pin, lvl, timeoutUs) {
        const t0 = now(), end = t0 + timeoutUs, want = lvl ? 1 : 0;
        const h = heldBy(pin);
        if (h) {
          // Peripheral output (sensor echo, IR frame): edges are known exactly. Like the library, a pulse already under way is skipped.
          let t = t0;
          const out = () => { advance(end - t0); return 0; };
          while (h.levelAt(t) === want) { t = h.nextEdge(t); if (t >= end) return out(); }
          while (h.levelAt(t) !== want) { t = h.nextEdge(t); if (t >= end) return out(); }
          const s0 = t, e = h.nextEdge(t);
          if (e >= end) return out();
          advance(e - t0);
          return Math.round(e - s0);
        }
        // Other sources: follow the circuit in small steps (to the next event when nothing else changes in between).
        const step = () => {
          const t = now();
          if (eng.multi || eng.analog) { advance(Math.max(2, (eng.analog?.h ?? 0) * 1e6)); return; }
          let nx = end;
          if (eng.events.length) nx = Math.min(nx, eng.events[0].at);
          for (const te of b.toneEnd.values()) nx = Math.min(nx, te);
          advance(Math.max(1, nx - t));
        };
        while (level(pin) === want) { if (now() >= end) return 0; step(); }
        while (level(pin) !== want) { if (now() >= end) return 0; step(); }
        const s0 = now();
        while (level(pin) === want) { if (now() >= end) return 0; step(); }
        return Math.round(now() - s0);
      },
      serialBegin(baud) { if (!b.serialOpen) b.openAt = now(); b.serialOpen = true; b.baud = baud || 9600; },
      serialWrite(text) { if (b.serialOpen) { eng.onSerial?.(b.part.id, text); eng.sendToPeers(b, text, now()); } },
      serialAvailable: () => (b.serialOpen ? due() : 0),
      serialRead: () => (b.serialOpen && due() ? b.rx.shift()!.b : -1),
      serialPeek: () => (b.serialOpen && due() ? b.rx[0].b : -1),
      level(pin) {
        const h = heldBy(pin);
        if (h) return h.levelAt(now());
        const o = b.drives[pin];
        if (!o) return 0;
        if (o.mode === 'out') return o.level;
        eng.ensureSolved();
        return eng.pinVolts(b, pin) > 2.5 ? 1 : 0;
      },
      nextChange(pins, until) {
        const t = now();
        let nx = until;
        for (const p of pins) { const h = heldBy(p); if (h) nx = Math.min(nx, h.nextEdge(t)); }
        // The time-domain solver and other boards change levels between any two steps or slices.
        if (eng.analog) return Math.min(nx, t + Math.max(2, eng.analog.h * 1e6));
        if (eng.multi) return Math.min(nx, t + SLICE_US);
        if (eng.events.length) nx = Math.min(nx, eng.events[0].at);
        for (const te of b.toneEnd.values()) nx = Math.min(nx, te);
        return nx;
      },
      i2cWrite(addr, bytes, hz) { const r = eng.i2c(b, false, addr, bytes, 0, hz, now()); advance(r.us); return r.status; },
      i2cRead(addr, n, hz) { const r = eng.i2c(b, true, addr, [], n, hz, now()); advance(r.us); return r.data; },
      stripShow(pin, bytes) {
        // About 30 µs per LED on the wire, then the 50 µs latch.
        const heads = eng.strips.filter((st) => st.din && st.din.board === b.idx && st.din.pin === pin);
        for (const st of heads) st.load(bytes);
        advance((bytes.length / 3) * 30 + 50);
      },
    };
  }
}

export function pinId(pin: number): string { return pin >= 14 ? `A${pin - 14}` : `D${pin}`; }
export { unoPinNumber, CATALOG };
