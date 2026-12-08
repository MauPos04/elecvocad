/**
 * Compiler from the parsed sketch subset to JS closures + generators, and its runtime.
 * Integer types follow the ATmega328P (int = 16 bit, long = 32 bit, wrap-around). Time is simulated:
 * every statement costs 1 µs and `delay()` yields to the scheduler, so the UI never freezes.
 */
import { CompileError } from './lexer';
import { parseSketch, type Expr, type FuncDecl, type Stmt, type Ty, type VarDecl } from './parser';

export { CompileError };

export interface McuHost {
  now(): number; // µs
  advance(us: number): void;
  pinMode(pin: number, mode: number): void;
  digitalWrite(pin: number, v: number): void;
  digitalRead(pin: number): number;
  analogRead(pin: number): number;
  analogWrite(pin: number, v: number): void;
  tone(pin: number, freq: number, durMs?: number): void;
  noTone(pin: number): void;
  servo(pin: number, angle: number | null): void;
  pulseIn(pin: number, level: number, timeoutUs: number): number;
  serialBegin(baud: number): void;
  serialWrite(text: string): void;
  serialAvailable(): number;
  serialRead(): number;
  serialPeek(): number;
  /** Addressable LEDs on `pin`: one frame of green, red, blue bytes per LED. */
  stripShow(pin: number, bytes: number[]): void;
}

export class RuntimeError extends Error { constructor(public key: string, public line: number, public args: string[] = []) { super(key); } }

type Y = { until: number } | 0;
type Gen<T> = Generator<Y, T, void>;
interface Frame { L: unknown[]; ret: number }
type Ev = (f: Frame) => number;
interface CE { ty: Ty; ev: Ev; str?: (f: Frame) => string; lv?: { get: Ev; set: (f: Frame, v: number) => void }; arr?: { len: number; get: (f: Frame) => number[] }; servo?: (f: Frame) => ServoObj }
interface ServoObj { pin: number; angle: number }
/** LiquidCrystal object: bus pins and the shadow of the controller registers the library keeps. */
interface LcdObj { rs: number; rw: number; en: number; d: number[]; fn: number; ctl: number; mode: number; offs: number[]; rows: number }
/** LedStrip object (own class for addressable LEDs): data pin, colours as 0xRRGGBB and the brightness 0–255. */
interface StripObj { pin: number; px: number[]; bright: number }
const enum C { Normal = 0, Break = 1, Continue = 2, Return = 3 }
interface CS { sync?: (f: Frame) => C; gen?: (f: Frame) => Gen<C> }

export const PWM_PINS = new Set([3, 5, 6, 9, 10, 11]);

export function wrap(ty: Ty, v: number): number {
  switch (ty) {
    case 'bool': return v ? 1 : 0;
    case 'char': case 'i8': return (v << 24) >> 24;
    case 'u8': return v & 0xff;
    case 'i16': return (v << 16) >> 16;
    case 'u16': return v & 0xffff;
    case 'i32': return v | 0;
    case 'u32': return v >>> 0;
    default: return v;
  }
}
const promote = (t: Ty): Ty => (t === 'u16' || t === 'i32' || t === 'u32' || t === 'f' ? t : 'i16');
function common(a: Ty, b: Ty): Ty {
  if (a === 'f' || b === 'f') return 'f';
  const pa = promote(a), pb = promote(b);
  if (pa === 'u32' || pb === 'u32') return 'u32';
  if (pa === 'i32' || pb === 'i32') return 'i32';
  if (pa === 'u16' || pb === 'u16') return 'u16';
  return 'i16';
}
const sizeOfTy = (t: Ty) => (t === 'bool' || t === 'char' || t === 'i8' || t === 'u8' ? 1 : t === 'i16' || t === 'u16' ? 2 : 4);

const CONSTS: Record<string, [number, Ty]> = {
  HIGH: [1, 'i16'], LOW: [0, 'i16'], INPUT: [0, 'i16'], OUTPUT: [1, 'i16'], INPUT_PULLUP: [2, 'i16'], LED_BUILTIN: [13, 'i16'],
  A0: [14, 'u8'], A1: [15, 'u8'], A2: [16, 'u8'], A3: [17, 'u8'], A4: [18, 'u8'], A5: [19, 'u8'],
  DEC: [10, 'i16'], HEX: [16, 'i16'], OCT: [8, 'i16'], BIN: [2, 'i16'], PI: [Math.PI, 'f'], HALF_PI: [Math.PI / 2, 'f'], TWO_PI: [Math.PI * 2, 'f'],
  DEG_TO_RAD: [Math.PI / 180, 'f'], RAD_TO_DEG: [180 / Math.PI, 'f'], MSBFIRST: [1, 'i16'], LSBFIRST: [0, 'i16'], DEFAULT: [1, 'i16'], CHANGE: [1, 'i16'], RISING: [3, 'i16'], FALLING: [2, 'i16'],
};
export const UNSUPPORTED_CALLS = new Set(['attachInterrupt', 'detachInterrupt', 'interrupts', 'noInterrupts', 'analogReadResolution',
  'analogWriteResolution', 'pulseInLong', 'yield', 'sprintf', 'malloc', 'free', 'strcpy', 'strlen', 'itoa', 'dtostrf']);
export const SUPPORTED_FUNCTIONS = ['pinMode', 'digitalWrite', 'digitalRead', 'analogRead', 'analogWrite', 'delay', 'delayMicroseconds', 'millis', 'micros', 'map', 'constrain',
  'min', 'max', 'abs', 'pow', 'sqrt', 'sq', 'sin', 'cos', 'tan', 'floor', 'ceil', 'round', 'fabs', 'random', 'randomSeed', 'tone', 'noTone', 'pulseIn', 'shiftOut', 'shiftIn', 'bitRead', 'bitSet',
  'bitClear', 'bitWrite', 'lowByte', 'highByte', 'analogReference', 'F', 'Serial.begin', 'Serial.print', 'Serial.println', 'Serial.write', 'Serial.available', 'Serial.read',
  'Serial.peek', 'Serial.flush', 'Serial.end', 'Servo.attach', 'Servo.write', 'Servo.writeMicroseconds', 'Servo.read', 'Servo.attached', 'Servo.detach',
  'LiquidCrystal.begin', 'LiquidCrystal.clear', 'LiquidCrystal.home', 'LiquidCrystal.setCursor', 'LiquidCrystal.print', 'LiquidCrystal.write', 'LiquidCrystal.cursor',
  'LiquidCrystal.noCursor', 'LiquidCrystal.blink', 'LiquidCrystal.noBlink', 'LiquidCrystal.display', 'LiquidCrystal.noDisplay', 'LiquidCrystal.scrollDisplayLeft',
  'LiquidCrystal.scrollDisplayRight', 'LiquidCrystal.leftToRight', 'LiquidCrystal.rightToLeft', 'LiquidCrystal.autoscroll', 'LiquidCrystal.noAutoscroll', 'LiquidCrystal.createChar',
  'LedStrip.begin', 'LedStrip.show', 'LedStrip.clear', 'LedStrip.setPixelColor', 'LedStrip.getPixelColor', 'LedStrip.fill', 'LedStrip.setBrightness', 'LedStrip.getBrightness', 'LedStrip.numPixels', 'LedStrip.Color'];

interface VarInfo { g: boolean; idx: number; ty: Ty; isConst: boolean; arr?: number }
interface FnInfo { decl: FuncDecl; nslots: number; gen?: (args: number[] | unknown[]) => Gen<number> }

export interface CompiledSketch { start(host: McuHost): SketchRunner }
export interface SketchRunner {
  /** Run until simulated time reaches `targetUs` or the real-time `deadline` (performance.now) passes. */
  run(targetUs: number, deadline: number): void;
  wakeAt: number;
  finished: boolean;
}

export function compileSketch(src: string): CompiledSketch {
  const prog = parseSketch(src);
  const funcs = new Map<string, FnInfo>();
  for (const f of prog.funcs) {
    const ex = funcs.get(f.name);
    if (ex) { if (ex.decl.body && f.body) throw new CompileError('redeclared', f.line, [f.name]); if (f.body) ex.decl = f; continue; }
    funcs.set(f.name, { decl: f, nslots: 0 });
  }
  for (const req of ['setup', 'loop']) if (!funcs.get(req)?.decl.body) throw new CompileError(req === 'setup' ? 'noSetup' : 'noLoop', 1);
  for (const f of funcs.values()) if (!f.decl.body) throw new CompileError('noBody', f.decl.line, [f.decl.name]);

  // Runtime state shared by the compiled closures (set on start()).
  const R = { host: null as unknown as McuHost, G: [] as unknown[], ops: 0, sync: 0, syncOps: 0, rnd: 12345 };
  const globals = new Map<string, VarInfo>();
  let scopes: Map<string, VarInfo>[] = [];
  let nslots = 0;
  let curFn: FnInfo | null = null;
  const globalInits: ((f: Frame) => void)[] = [];

  const lookup = (name: string): VarInfo | undefined => {
    for (let i = scopes.length - 1; i >= 0; i--) { const v = scopes[i].get(name); if (v) return v; }
    return globals.get(name);
  };
  const slotGet = (v: VarInfo) => (v.g ? () => R.G[v.idx] : (f: Frame) => f.L[v.idx]);

  function constVal(e: Expr): number {
    const c = compileExpr(e);
    return c.ev({ L: [], ret: 0 });
  }

  // ---------- expressions ----------
  function num(e: CE, line: number): Ev {
    if (e.ty === 'str' || e.ty === 'servo' || e.ty === 'lcd' || e.ty === 'strip' || e.arr) throw new CompileError('badOperand', line);
    if (e.ty === 'void') throw new CompileError('voidValue', line);
    return e.ev;
  }
  function conv(e: CE, to: Ty, line: number): Ev {
    const ev = num(e, line);
    if (to === e.ty || to === 'f') return ev;
    if (e.ty === 'f') return (f) => wrap(to, Math.trunc(ev(f)));
    return (f) => wrap(to, ev(f));
  }

  function compileExpr(e: Expr): CE {
    switch (e.t) {
      case 'num': { const v = e.v; return { ty: e.ty, ev: () => v }; }
      case 'str': { const v = e.v; return { ty: 'str', ev: () => 0, str: () => v }; }
      case 'list': throw new CompileError('unexpected', e.line, ['{']);
      case 'id': {
        const v = lookup(e.name);
        if (v) {
          const get = slotGet(v);
          if (v.ty === 'servo') return { ty: 'servo', ev: () => 0, servo: get as (f: Frame) => ServoObj };
          if (v.ty === 'lcd' || v.ty === 'strip') return { ty: v.ty, ev: () => 0 };
          if (v.arr !== undefined) return { ty: v.ty, ev: () => 0, arr: { len: v.arr, get: get as (f: Frame) => number[] } };
          const set = v.g ? (_f: Frame, x: number) => { R.G[v.idx] = x; } : (f: Frame, x: number) => { f.L[v.idx] = x; };
          return { ty: v.ty, ev: get as Ev, lv: v.isConst ? undefined : { get: get as Ev, set } };
        }
        if (e.name in CONSTS) { const [val, ty] = CONSTS[e.name]; return { ty, ev: () => val }; }
        if (e.name === 'Serial') return { ty: 'bool', ev: () => 1 };
        throw new CompileError('undeclared', e.line, [e.name]);
      }
      case 'index': {
        const a = compileExpr(e.arr);
        if (!a.arr) throw new CompileError('notArray', e.line);
        const idx = conv(compileExpr(e.idx), 'i32', e.line);
        const arr = a.arr.get, len = a.arr.len, ty = a.ty;
        const get: Ev = (f) => { const i = idx(f); return i >= 0 && i < len ? arr(f)[i] : 0; };
        return { ty, ev: get, lv: { get, set: (f, v) => { const i = idx(f); if (i >= 0 && i < len) arr(f)[i] = v; } } };
      }
      case 'cast': { const x = compileExpr(e.e); const to = e.ty; const ev = num(x, e.line); return { ty: to, ev: to === 'f' ? ev : x.ty === 'f' ? (f) => wrap(to, Math.trunc(ev(f))) : (f) => wrap(to, ev(f)) }; }
      case 'sizeof': {
        if (e.ty) { const s = sizeOfTy(e.ty); return { ty: 'u16', ev: () => s }; }
        const x = compileExpr(e.e!);
        const s = x.arr ? x.arr.len * sizeOfTy(x.ty) : sizeOfTy(x.ty);
        return { ty: 'u16', ev: () => s };
      }
      case 'cond': {
        const c = num(compileExpr(e.c), e.line), a = compileExpr(e.a), b = compileExpr(e.b);
        if (a.ty === 'str' || b.ty === 'str') { const sa = a.str ?? ((f: Frame) => String(a.ev(f))), sb = b.str ?? ((f: Frame) => String(b.ev(f))); return { ty: 'str', ev: () => 0, str: (f) => (c(f) ? sa(f) : sb(f)) }; }
        const ty = common(a.ty, b.ty);
        const ea = conv(a, ty, e.line), eb = conv(b, ty, e.line);
        return { ty, ev: (f) => (c(f) ? ea(f) : eb(f)) };
      }
      case 'un': {
        const x = compileExpr(e.e);
        if (e.op === '++' || e.op === '--') {
          if (!x.lv) throw new CompileError('notLvalue', e.line);
          const { get, set } = x.lv, d = e.op === '++' ? 1 : -1, ty = x.ty;
          return { ty, ev: (f) => { const v = wrap(ty, get(f) + d); set(f, v); return v; } };
        }
        const ev = num(x, e.line);
        if (e.op === '!') return { ty: 'bool', ev: (f) => (ev(f) ? 0 : 1) };
        if (e.op === '+') return { ty: promote(x.ty), ev };
        const ty = promote(x.ty);
        if (e.op === '-') return { ty, ev: ty === 'f' ? (f) => -ev(f) : (f) => wrap(ty, -ev(f)) };
        if (ty === 'f') throw new CompileError('badOperand', e.line);
        return { ty, ev: (f) => wrap(ty, ~ev(f)) };
      }
      case 'post': {
        const x = compileExpr(e.e);
        if (!x.lv) throw new CompileError('notLvalue', e.line);
        const { get, set } = x.lv, d = e.op === '++' ? 1 : -1, ty = x.ty;
        return { ty, ev: (f) => { const v = get(f); set(f, wrap(ty, v + d)); return v; } };
      }
      case 'bin': return compileBin(e.op, compileExpr(e.a), compileExpr(e.b), e.line);
      case 'assign': {
        const t = compileExpr(e.target);
        if (!t.lv) throw new CompileError(t.ty === 'servo' || t.ty === 'lcd' || t.ty === 'strip' || t.arr ? 'unsupported' : 'notLvalue', e.line, ['=']);
        const { get, set } = t.lv, ty = t.ty;
        if (e.e.t === 'list') throw new CompileError('unsupported', e.line, ['{…}']);
        const rhs = compileExpr(e.e);
        if (e.op === '=') { const ev = conv(rhs, ty, e.line); return { ty, ev: (f) => { const v = ev(f); set(f, v); return v; } }; }
        const op = e.op.slice(0, -1);
        const b = compileBin(op, { ty, ev: get }, rhs, e.line);
        const ev = conv(b, ty, e.line);
        return { ty, ev: (f) => { const v = ev(f); set(f, v); return v; } };
      }
      case 'call': return compileCall(e);
    }
  }

  function compileBin(op: string, A: CE, B: CE, line: number): CE {
    if (op === ',') { const a = A.ev, b = B.ev; return { ty: B.ty, ev: (f) => (a(f), b(f)) }; }
    const a = num(A, line), b = num(B, line);
    if (op === '&&') return { ty: 'bool', ev: (f) => (a(f) && b(f) ? 1 : 0) };
    if (op === '||') return { ty: 'bool', ev: (f) => (a(f) || b(f) ? 1 : 0) };
    if (op === '<<' || op === '>>') {
      const ty = promote(A.ty);
      if (ty === 'f' || B.ty === 'f') throw new CompileError('badOperand', line);
      if (op === '<<') return { ty, ev: (f) => wrap(ty, a(f) << (b(f) & 31)) };
      return { ty, ev: ty === 'u32' || ty === 'u16' ? (f) => wrap(ty, a(f) >>> (b(f) & 31)) : (f) => wrap(ty, a(f) >> (b(f) & 31)) };
    }
    const ty = common(A.ty, B.ty);
    const ca = conv(A, ty, line), cb = conv(B, ty, line);
    switch (op) {
      case '==': return { ty: 'bool', ev: (f) => (ca(f) === cb(f) ? 1 : 0) };
      case '!=': return { ty: 'bool', ev: (f) => (ca(f) !== cb(f) ? 1 : 0) };
      case '<': return { ty: 'bool', ev: (f) => (ca(f) < cb(f) ? 1 : 0) };
      case '<=': return { ty: 'bool', ev: (f) => (ca(f) <= cb(f) ? 1 : 0) };
      case '>': return { ty: 'bool', ev: (f) => (ca(f) > cb(f) ? 1 : 0) };
      case '>=': return { ty: 'bool', ev: (f) => (ca(f) >= cb(f) ? 1 : 0) };
    }
    if (ty === 'f') {
      switch (op) {
        case '+': return { ty, ev: (f) => ca(f) + cb(f) };
        case '-': return { ty, ev: (f) => ca(f) - cb(f) };
        case '*': return { ty, ev: (f) => ca(f) * cb(f) };
        case '/': return { ty, ev: (f) => ca(f) / cb(f) };
        default: throw new CompileError('badOperand', line, [op]);
      }
    }
    switch (op) {
      case '+': return { ty, ev: (f) => wrap(ty, ca(f) + cb(f)) };
      case '-': return { ty, ev: (f) => wrap(ty, ca(f) - cb(f)) };
      case '*': return { ty, ev: (f) => wrap(ty, Math.imul(ca(f), cb(f))) };
      case '/': return { ty, ev: (f) => { const d = cb(f); return d === 0 ? (ty === 'u16' ? 0xffff : ty === 'u32' ? 0xffffffff : -1) : wrap(ty, Math.trunc(ca(f) / d)); } };
      case '%': return { ty, ev: (f) => { const d = cb(f); return d === 0 ? ca(f) : wrap(ty, ca(f) % d); } };
      case '&': return { ty, ev: (f) => wrap(ty, ca(f) & cb(f)) };
      case '|': return { ty, ev: (f) => wrap(ty, ca(f) | cb(f)) };
      case '^': return { ty, ev: (f) => wrap(ty, ca(f) ^ cb(f)) };
    }
    throw new CompileError('badOperand', line, [op]);
  }

  /** Run a user function synchronously (when called inside an expression). */
  function runSync(gen: Gen<number>, line: number): number {
    R.sync++;
    try {
      for (;;) {
        const r = gen.next();
        if (r.done) return r.value;
        if (r.value && r.value.until > R.host.now()) R.host.advance(r.value.until - R.host.now());
        if (++R.syncOps > 5_000_000) throw new RuntimeError('tooLong', line);
      }
    } finally { if (--R.sync === 0) R.syncOps = 0; }
  }

  function textOf(a: CE, line: number, fmtArg?: CE): (f: Frame) => string {
    if (a.str) return a.str;
    if (a.arr) throw new CompileError('unsupported', line, ['print(array)']);
    const ev = num(a, line);
    const fmt = fmtArg ? num(fmtArg, line) : null;
    if (a.ty === 'f') return fmt ? (f) => ev(f).toFixed(Math.max(0, Math.min(10, fmt(f)))) : (f) => ev(f).toFixed(2);
    if (a.ty === 'char' && !fmt) return (f) => String.fromCharCode(ev(f) & 0xff);
    if (fmt) return (f) => { const base = fmt(f); const v = ev(f); return base === 10 ? String(v) : ((v < 0 ? v >>> 0 : v).toString(base) || '0').toUpperCase(); };
    return (f) => String(ev(f));
  }

  function argc(e: Extract<Expr, { t: 'call' }>, min: number, max = min) {
    if (e.args.length < min || e.args.length > max) throw new CompileError('argCount', e.line, [e.obj ? `${e.obj}.${e.name}` : e.name, String(min === max ? min : `${min}–${max}`)]);
  }

  /**
   * LiquidCrystal on the pins: every call toggles RS, R/W, E and the data pins through the host with the timing of
   * the controller's published initialisation and instruction times, so the panel only works if it is wired.
   */
  function compileLcd(e: Extract<Expr, { t: 'call' }>, lo: (f: Frame) => LcdObj): CE {
    const H = () => R.host;
    const A = (i: number, ty: Ty = 'i32') => conv(compileExpr(e.args[i]), ty, e.line);
    const pulse = (o: LcdObj) => { const h = H(); h.digitalWrite(o.en, 0); h.advance(1); h.digitalWrite(o.en, 1); h.advance(1); h.digitalWrite(o.en, 0); h.advance(100); };
    const bits = (o: LcdObj, v: number, n: number) => { for (let i = 0; i < n; i++) H().digitalWrite(o.d[i], (v >> i) & 1); pulse(o); };
    const send = (o: LcdObj, v: number, rs: number) => {
      const h = H();
      h.digitalWrite(o.rs, rs);
      if (o.rw >= 0) h.digitalWrite(o.rw, 0);
      if (o.d.length === 8) bits(o, v, 8); else { bits(o, v >> 4, 4); bits(o, v & 15, 4); }
    };
    const cmd = (o: LcdObj, v: number) => send(o, v & 0xff, 0);
    const put = (o: LcdObj, v: number) => send(o, v & 0xff, 1);
    // Text goes out as UTF-8 bytes, like a sketch compiled from a UTF-8 source file.
    const bytes = (t: string) => [...new TextEncoder().encode(t)];
    const V = (ty: Ty, ev: Ev): CE => ({ ty, ev });
    switch (e.name) {
      case 'begin': argc(e, 2, 3); {
        const c = A(0), r = A(1), cs = e.args[2] ? A(2) : null;
        return V('void', (f) => {
          const o = lo(f), h = H(), cols = c(f), rows = Math.max(1, Math.min(4, r(f)));
          o.rows = rows; o.offs = [0x00, 0x40, cols, 0x40 + cols];
          o.fn = (o.d.length === 8 ? 0x10 : 0) | (rows > 1 ? 0x08 : 0) | (cs && cs(f) && rows === 1 ? 0x04 : 0);
          for (const p of [o.rs, o.en, ...o.d]) h.pinMode(p, 1);
          if (o.rw >= 0) h.pinMode(o.rw, 1);
          h.advance(50_000);
          h.digitalWrite(o.rs, 0); h.digitalWrite(o.en, 0); if (o.rw >= 0) h.digitalWrite(o.rw, 0);
          if (o.d.length === 4) { bits(o, 3, 4); h.advance(4500); bits(o, 3, 4); h.advance(4500); bits(o, 3, 4); h.advance(150); bits(o, 2, 4); }
          else { cmd(o, 0x20 | o.fn); h.advance(4500); cmd(o, 0x20 | o.fn); h.advance(150); cmd(o, 0x20 | o.fn); }
          cmd(o, 0x20 | o.fn);
          o.ctl = 0x04; cmd(o, 0x08 | o.ctl);
          cmd(o, 0x01); h.advance(2000);
          o.mode = 0x02; cmd(o, 0x04 | o.mode);
          return 0;
        });
      }
      case 'clear': argc(e, 0); return V('void', (f) => { cmd(lo(f), 0x01); H().advance(2000); return 0; });
      case 'home': argc(e, 0); return V('void', (f) => { cmd(lo(f), 0x02); H().advance(2000); return 0; });
      case 'setCursor': argc(e, 2); { const c = A(0), r = A(1); return V('void', (f) => { const o = lo(f); const row = Math.max(0, Math.min(o.rows - 1, 3, r(f))); cmd(o, 0x80 | ((c(f) + o.offs[row]) & 0x7f)); return 0; }); }
      case 'print': case 'println': {
        argc(e, e.name === 'println' ? 0 : 1, 2);
        const nl = e.name === 'println' ? '\r\n' : '';
        const t = e.args.length ? textOf(compileExpr(e.args[0]), e.line, e.args[1] ? compileExpr(e.args[1]) : undefined) : () => '';
        return V('u16', (f) => { const o = lo(f), b = bytes(t(f) + nl); for (const x of b) put(o, x); return b.length; });
      }
      case 'write': argc(e, 1); {
        const x = compileExpr(e.args[0]);
        if (x.str) { const st = x.str; return V('u16', (f) => { const o = lo(f), b = bytes(st(f)); for (const y of b) put(o, y); return b.length; }); }
        const v = num(x, e.line);
        return V('u16', (f) => { put(lo(f), v(f)); return 1; });
      }
      case 'display': case 'noDisplay': case 'cursor': case 'noCursor': case 'blink': case 'noBlink': {
        argc(e, 0);
        const bit = e.name.endsWith('isplay') ? 0x04 : e.name.endsWith('ursor') ? 0x02 : 0x01, on = !e.name.startsWith('no');
        return V('void', (f) => { const o = lo(f); o.ctl = on ? o.ctl | bit : o.ctl & ~bit; cmd(o, 0x08 | o.ctl); return 0; });
      }
      case 'scrollDisplayLeft': argc(e, 0); return V('void', (f) => (cmd(lo(f), 0x18), 0));
      case 'scrollDisplayRight': argc(e, 0); return V('void', (f) => (cmd(lo(f), 0x1c), 0));
      case 'leftToRight': case 'rightToLeft': case 'autoscroll': case 'noAutoscroll': {
        argc(e, 0);
        const bit = e.name.endsWith('oscroll') ? 0x01 : 0x02, on = e.name === 'leftToRight' || e.name === 'autoscroll';
        return V('void', (f) => { const o = lo(f); o.mode = on ? o.mode | bit : o.mode & ~bit; cmd(o, 0x04 | o.mode); return 0; });
      }
      case 'createChar': argc(e, 2); {
        const n = A(0), m = compileExpr(e.args[1]);
        if (!m.arr) throw new CompileError('notArray', e.line);
        const arr = m.arr.get;
        return V('void', (f) => { const o = lo(f), a = arr(f); cmd(o, 0x40 | ((n(f) & 7) << 3)); for (let i = 0; i < 8; i++) put(o, a[i] ?? 0); return 0; });
      }
      default: throw new CompileError('unsupported', e.line, [`${e.obj}.${e.name}`]);
    }
  }

  /** LedStrip: colours are kept as 0xRRGGBB; show() sends green, red, blue bytes per LED, scaled by the brightness. */
  function compileStrip(e: Extract<Expr, { t: 'call' }>, so: (f: Frame) => StripObj): CE {
    const A = (i: number, ty: Ty = 'i32') => conv(compileExpr(e.args[i]), ty, e.line);
    const V = (ty: Ty, ev: Ev): CE => ({ ty, ev });
    const rgb = (r: number, g: number, b: number) => (((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff)) >>> 0;
    switch (e.name) {
      case 'begin': argc(e, 0); return V('void', (f) => { R.host.pinMode(so(f).pin, 1); return 0; });
      case 'show': argc(e, 0); return V('void', (f) => {
        const o = so(f), k = o.bright / 255, bytes: number[] = [];
        for (const c of o.px) bytes.push(Math.round(((c >> 8) & 0xff) * k), Math.round(((c >> 16) & 0xff) * k), Math.round((c & 0xff) * k));
        R.host.stripShow(o.pin, bytes);
        return 0;
      });
      case 'clear': argc(e, 0); return V('void', (f) => { so(f).px.fill(0); return 0; });
      case 'numPixels': argc(e, 0); return V('u16', (f) => so(f).px.length);
      case 'setBrightness': argc(e, 1); { const b = A(0); return V('void', (f) => { so(f).bright = Math.max(0, Math.min(255, b(f))); return 0; }); }
      case 'getBrightness': argc(e, 0); return V('u8', (f) => so(f).bright);
      case 'Color': argc(e, 3); { const r = A(0), g = A(1), b = A(2); return V('u32', (f) => rgb(r(f), g(f), b(f))); }
      case 'getPixelColor': argc(e, 1); { const i = A(0); return V('u32', (f) => so(f).px[i(f)] ?? 0); }
      case 'setPixelColor': {
        argc(e, 2, 4);
        if (e.args.length === 3) throw new CompileError('argCount', e.line, [`${e.obj}.setPixelColor`, '2, 4']);
        const i = A(0), c = e.args.length === 2 ? A(1, 'u32') : null, r = c ? null : A(1), g = c ? null : A(2), b = c ? null : A(3);
        return V('void', (f) => { const o = so(f), k = i(f); if (k >= 0 && k < o.px.length) o.px[k] = c ? c(f) >>> 0 : rgb(r!(f), g!(f), b!(f)); return 0; });
      }
      case 'fill': {
        argc(e, 1, 3);
        const c = A(0, 'u32'), first = e.args[1] ? A(1) : null, cnt = e.args[2] ? A(2) : null;
        return V('void', (f) => { const o = so(f), s0 = first ? Math.max(0, first(f)) : 0, n = cnt ? cnt(f) : o.px.length - s0; for (let k = s0; k < Math.min(o.px.length, s0 + n); k++) o.px[k] = c(f) >>> 0; return 0; });
      }
      default: throw new CompileError('unsupported', e.line, [`${e.obj}.${e.name}`]);
    }
  }

  function compileCall(e: Extract<Expr, { t: 'call' }>): CE & { delay?: (f: Frame) => number } {
    const A = (i: number, ty: Ty = 'i32') => conv(compileExpr(e.args[i]), ty, e.line);
    const H = () => R.host;
    if (e.obj === 'Serial') {
      switch (e.name) {
        case 'begin': argc(e, 1, 2); { const b = A(0); return { ty: 'void', ev: (f) => (H().serialBegin(b(f)), 0) }; }
        case 'end': case 'flush': argc(e, 0); return { ty: 'void', ev: () => 0 };
        case 'print': case 'println': {
          argc(e, e.name === 'println' ? 0 : 1, 2);
          const nl = e.name === 'println' ? '\r\n' : '';
          if (!e.args.length) return { ty: 'void', ev: () => (H().serialWrite(nl), 0) };
          const s = textOf(compileExpr(e.args[0]), e.line, e.args[1] ? compileExpr(e.args[1]) : undefined);
          return { ty: 'u16', ev: (f) => { const t = s(f) + nl; H().serialWrite(t); return t.length; } };
        }
        case 'write': { argc(e, 1); const x = compileExpr(e.args[0]); if (x.str) { const s = x.str; return { ty: 'u16', ev: (f) => { const t = s(f); H().serialWrite(t); return t.length; } }; } const v = num(x, e.line); return { ty: 'u16', ev: (f) => (H().serialWrite(String.fromCharCode(v(f) & 0xff)), 1) }; }
        case 'available': argc(e, 0); return { ty: 'i16', ev: () => H().serialAvailable() };
        case 'read': argc(e, 0); return { ty: 'i16', ev: () => H().serialRead() };
        case 'peek': argc(e, 0); return { ty: 'i16', ev: () => H().serialPeek() };
        default: throw new CompileError('unsupported', e.line, [`Serial.${e.name}`]);
      }
    }
    if (e.obj) {
      const v = lookup(e.obj);
      if (!v) throw new CompileError('undeclared', e.line, [e.obj]);
      if (v.ty === 'lcd') return compileLcd(e, slotGet(v) as (f: Frame) => LcdObj);
      if (v.ty === 'strip') return compileStrip(e, slotGet(v) as (f: Frame) => StripObj);
      if (v.ty !== 'servo') throw new CompileError('unsupported', e.line, [`${e.obj}.${e.name}`]);
      const so = slotGet(v) as (f: Frame) => ServoObj;
      switch (e.name) {
        case 'attach': argc(e, 1, 3); { const p = A(0); return { ty: 'u8', ev: (f) => { const s = so(f); s.pin = p(f); H().servo(s.pin, s.angle); return 1; } }; }
        case 'write': argc(e, 1); { const a = A(0); return { ty: 'void', ev: (f) => { const s = so(f); s.angle = Math.max(0, Math.min(180, a(f))); if (s.pin >= 0) H().servo(s.pin, s.angle); return 0; } }; }
        case 'writeMicroseconds': argc(e, 1); { const a = A(0); return { ty: 'void', ev: (f) => { const s = so(f); s.angle = Math.max(0, Math.min(180, Math.round(((a(f) - 544) / (2400 - 544)) * 180))); if (s.pin >= 0) H().servo(s.pin, s.angle); return 0; } }; }
        case 'read': argc(e, 0); return { ty: 'i16', ev: (f) => so(f).angle };
        case 'attached': argc(e, 0); return { ty: 'bool', ev: (f) => (so(f).pin >= 0 ? 1 : 0) };
        case 'detach': argc(e, 0); return { ty: 'void', ev: (f) => { const s = so(f); if (s.pin >= 0) H().servo(s.pin, null); s.pin = -1; return 0; } };
        default: throw new CompileError('unsupported', e.line, [`${e.obj}.${e.name}`]);
      }
    }
    const user = funcs.get(e.name);
    if (user) {
      const d = user.decl;
      if (e.args.length !== d.params.length) throw new CompileError('argCount', e.line, [e.name, String(d.params.length)]);
      const args = d.params.map((p, i) => {
        if (p.arr) { const x = compileExpr(e.args[i]); if (!x.arr) throw new CompileError('notArray', e.line); return x.arr.get as (f: Frame) => unknown; }
        return conv(compileExpr(e.args[i]), p.ty, e.line) as (f: Frame) => unknown;
      });
      const line = e.line;
      const genOf = (f: Frame) => user.gen!(args.map((a) => a(f)));
      return { ty: d.ret, ev: (f) => runSync(genOf(f), line), userGen: genOf } as CE;
    }
    if (UNSUPPORTED_CALLS.has(e.name)) throw new CompileError('unsupported', e.line, [e.name]);
    const f1 = (fn: (x: number) => number, ty: Ty = 'f'): CE => { argc(e, 1); const a = A(0, 'f'); return { ty, ev: (f) => fn(a(f)) }; };
    switch (e.name) {
      case 'pinMode': argc(e, 2); { const p = A(0), m = A(1); return { ty: 'void', ev: (f) => (H().pinMode(p(f), m(f)), 0) }; }
      case 'digitalWrite': argc(e, 2); { const p = A(0), v = A(1); return { ty: 'void', ev: (f) => (H().digitalWrite(p(f), v(f) ? 1 : 0), 0) }; }
      case 'digitalRead': argc(e, 1); { const p = A(0); return { ty: 'i16', ev: (f) => H().digitalRead(p(f)) }; }
      case 'analogRead': argc(e, 1); { const p = A(0); return { ty: 'i16', ev: (f) => { const x = p(f); return H().analogRead(x < 14 ? x + 14 : x); } }; }
      case 'analogWrite': argc(e, 2); { const p = A(0), v = A(1); return { ty: 'void', ev: (f) => (H().analogWrite(p(f), Math.max(0, Math.min(255, v(f)))), 0) }; }
      case 'analogReference': argc(e, 1); return { ty: 'void', ev: () => 0 };
      case 'delay': argc(e, 1); { const ms = A(0, 'u32'); return { ty: 'void', ev: (f) => (H().advance(ms(f) * 1000), 0), delay: (f) => ms(f) * 1000 }; }
      case 'delayMicroseconds': argc(e, 1); { const us = A(0, 'u32'); return { ty: 'void', ev: (f) => (H().advance(us(f)), 0), delay: (f) => us(f) }; }
      case 'millis': argc(e, 0); return { ty: 'u32', ev: () => Math.floor(H().now() / 1000) >>> 0 };
      case 'micros': argc(e, 0); return { ty: 'u32', ev: () => Math.floor(H().now()) >>> 0 };
      case 'map': argc(e, 5); { const x = A(0), a = A(1), b = A(2), c = A(3), d = A(4); return { ty: 'i32', ev: (f) => { const den = b(f) - a(f); return den === 0 ? c(f) : wrap('i32', Math.trunc(((x(f) - a(f)) * (d(f) - c(f))) / den) + c(f)); } }; }
      case 'constrain': { argc(e, 3); const xs = e.args.map((a) => compileExpr(a)); const ty = common(common(xs[0].ty, xs[1].ty), xs[2].ty); const [x, lo, hi] = xs.map((c) => conv(c, ty, e.line)); return { ty, ev: (f) => { const v = x(f), l = lo(f), h = hi(f); return v < l ? l : v > h ? h : v; } }; }
      case 'min': case 'max': { argc(e, 2); const xa = compileExpr(e.args[0]), xb = compileExpr(e.args[1]); const ty = common(xa.ty, xb.ty); const a = conv(xa, ty, e.line), b = conv(xb, ty, e.line); return { ty, ev: e.name === 'min' ? (f) => Math.min(a(f), b(f)) : (f) => Math.max(a(f), b(f)) }; }
      case 'abs': { argc(e, 1); const x = compileExpr(e.args[0]); const ty = promote(x.ty); const a = conv(x, ty, e.line); return { ty, ev: (f) => wrap(ty, Math.abs(a(f))) }; }
      case 'sq': { argc(e, 1); const x = compileExpr(e.args[0]); const ty = promote(x.ty); const a = conv(x, ty, e.line); return { ty, ev: (f) => wrap(ty, a(f) * a(f)) }; }
      case 'pow': argc(e, 2); { const a = A(0, 'f'), b = A(1, 'f'); return { ty: 'f', ev: (f) => Math.pow(a(f), b(f)) }; }
      case 'sqrt': return f1(Math.sqrt);
      case 'sin': return f1(Math.sin);
      case 'cos': return f1(Math.cos);
      case 'tan': return f1(Math.tan);
      case 'floor': return f1(Math.floor);
      case 'ceil': return f1(Math.ceil);
      case 'fabs': return f1(Math.abs);
      case 'round': return f1((x) => (x < 0 ? -Math.round(-x) : Math.round(x)), 'i32');
      case 'random': {
        argc(e, 1, 2);
        const a = A(0), b = e.args[1] ? A(1) : null;
        const next = () => { R.rnd = (Math.imul(R.rnd, 1103515245) + 12345) >>> 0; return (R.rnd >>> 1); };
        return { ty: 'i32', ev: b ? (f) => { const lo = a(f), hi = b(f); return hi <= lo ? lo : lo + (next() % (hi - lo)); } : (f) => { const hi = a(f); return hi <= 0 ? 0 : next() % hi; } };
      }
      case 'randomSeed': argc(e, 1); { const s = A(0, 'u32'); return { ty: 'void', ev: (f) => { R.rnd = s(f) >>> 0 || 1; return 0; } }; }
      case 'tone': argc(e, 2, 3); { const p = A(0), fr = A(1), du = e.args[2] ? A(2, 'u32') : null; return { ty: 'void', ev: (f) => (H().tone(p(f), fr(f), du ? du(f) : undefined), 0) }; }
      case 'noTone': argc(e, 1); { const p = A(0); return { ty: 'void', ev: (f) => (H().noTone(p(f)), 0) }; }
      case 'pulseIn': argc(e, 2, 3); { const p = A(0), l = A(1), t = e.args[2] ? A(2, 'u32') : null; return { ty: 'u32', ev: (f) => H().pulseIn(p(f), l(f), t ? t(f) : 1_000_000) }; }
      // shiftOut / shiftIn: eight clock pulses, about 12 µs per bit (close to the board's library timing).
      case 'shiftOut': argc(e, 4); {
        const d = A(0), c = A(1), o = A(2), v = A(3);
        return { ty: 'void', ev: (f) => {
          const h = H(), dp = d(f), cp = c(f), msb = o(f) !== 0, x = v(f) & 0xff;
          for (let i = 0; i < 8; i++) {
            h.digitalWrite(dp, (x >> (msb ? 7 - i : i)) & 1); h.advance(4);
            h.digitalWrite(cp, 1); h.advance(4);
            h.digitalWrite(cp, 0); h.advance(4);
          }
          return 0;
        } };
      }
      case 'shiftIn': argc(e, 3); {
        const d = A(0), c = A(1), o = A(2);
        return { ty: 'u8', ev: (f) => {
          const h = H(), dp = d(f), cp = c(f), msb = o(f) !== 0;
          let x = 0;
          for (let i = 0; i < 8; i++) {
            h.digitalWrite(cp, 1); h.advance(4);
            if (h.digitalRead(dp)) x |= 1 << (msb ? 7 - i : i);
            h.digitalWrite(cp, 0); h.advance(4);
          }
          return x;
        } };
      }
      case 'bitRead': argc(e, 2); { const x = A(0, 'u32'), n = A(1); return { ty: 'i16', ev: (f) => (x(f) >>> n(f)) & 1 }; }
      case 'lowByte': argc(e, 1); { const x = A(0); return { ty: 'u8', ev: (f) => x(f) & 0xff }; }
      case 'highByte': argc(e, 1); { const x = A(0); return { ty: 'u8', ev: (f) => (x(f) >> 8) & 0xff }; }
      case 'bitSet': case 'bitClear': case 'bitWrite': {
        argc(e, e.name === 'bitWrite' ? 3 : 2);
        const t = compileExpr(e.args[0]);
        if (!t.lv) throw new CompileError('notLvalue', e.line);
        const n = A(1), val = e.args[2] ? A(2) : null, { get, set } = t.lv, ty = t.ty;
        const name = e.name;
        return { ty, ev: (f) => { const b = 1 << n(f); const on = name === 'bitSet' || (name === 'bitWrite' && val!(f)); const v = wrap(ty, on ? get(f) | b : get(f) & ~b); set(f, v); return v; } };
      }
      case 'F': argc(e, 1); { const x = compileExpr(e.args[0]); if (!x.str) throw new CompileError('badOperand', e.line); return x; }
      default: throw new CompileError('undeclared', e.line, [e.name]);
    }
  }

  // ---------- statements ----------
  function declare(d: VarDecl, global: boolean): (f: Frame) => void {
    const scope = global ? globals : scopes[scopes.length - 1];
    if (scope.has(d.name)) throw new CompileError('redeclared', d.line, [d.name]);
    if (d.ty === 'void') throw new CompileError('badType', d.line, [d.name]);
    const info: VarInfo = { g: global, idx: global ? R.G.length + globalInits.length : nslots++, ty: d.ty, isConst: d.isConst };
    if (global) info.idx = globals.size;
    const store = (f: Frame, v: unknown) => { if (global) R.G[info.idx] = v; else f.L[info.idx] = v; };
    if (d.ty === 'servo') { if (d.arr || d.init) throw new CompileError('unsupported', d.line, ['Servo[]']); scope.set(d.name, info); return (f) => store(f, { pin: -1, angle: 90 }); }
    if (d.ty === 'strip') {
      if (d.arr || d.init) throw new CompileError('unsupported', d.line, ['LedStrip[]']);
      const args = (d.ctor ?? []).map((x) => conv(compileExpr(x), 'i16', d.line));
      if (args.length < 2 || args.length > 3) throw new CompileError('argCount', d.line, ['LedStrip', '2']);
      scope.set(d.name, info);
      return (f) => { const n = Math.max(0, Math.min(256, args[0](f))); store(f, { pin: args[1](f), px: new Array(n).fill(0), bright: 255 } as StripObj); };
    }
    if (d.ty === 'lcd') {
      if (d.arr || d.init) throw new CompileError('unsupported', d.line, ['LiquidCrystal[]']);
      const args = (d.ctor ?? []).map((x) => conv(compileExpr(x), 'i16', d.line));
      // (rs, en, d4…d7) · (rs, rw, en, d4…d7) · (rs, en, d0…d7) · (rs, rw, en, d0…d7)
      if (![6, 7, 10, 11].includes(args.length)) throw new CompileError('argCount', d.line, ['LiquidCrystal', '6, 7, 10, 11']);
      const rw = args.length === 7 || args.length === 11;
      scope.set(d.name, info);
      return (f) => {
        const v = args.map((a) => a(f));
        const o: LcdObj = { rs: v[0], rw: rw ? v[1] : -1, en: v[rw ? 2 : 1], d: v.slice(rw ? 3 : 2), fn: 0, ctl: 0, mode: 0, offs: [0, 0x40, 16, 0x50], rows: 1 };
        store(f, o);
      };
    }
    if (d.arr) {
      let items: Ev[] = [];
      if (d.init) {
        if (d.init.t === 'str' && (d.ty === 'char' || d.ty === 'u8')) { const s = d.init.v; items = [...s, '\0'].map((c) => { const v = c.charCodeAt(0); return () => v; }); }
        else if (d.init.t === 'list') items = d.init.items.map((x) => conv(compileExpr(x), d.ty, d.line));
        else throw new CompileError('unsupported', d.line, ['array =']);
      }
      const len = d.arr.len ? constVal(d.arr.len) : items.length;
      if (!(len > 0 && len <= 2048)) throw new CompileError('badArray', d.line, [d.name]);
      if (items.length > len) throw new CompileError('tooManyInit', d.line, [d.name]);
      info.arr = len;
      scope.set(d.name, info);
      return (f) => { const a = new Array<number>(len).fill(0); for (let i = 0; i < items.length; i++) a[i] = items[i](f); store(f, a); };
    }
    if (d.init?.t === 'list') throw new CompileError('unsupported', d.line, ['{…}']);
    const init = d.init ? conv(compileExpr(d.init), d.ty, d.line) : null;
    scope.set(d.name, info); // after compiling the initialiser (C scoping)
    return init ? (f) => store(f, init(f)) : (f) => store(f, 0);
  }

  const TICK = 0 as const;
  function* exec(s: CS, f: Frame): Gen<C> { if (s.sync) return s.sync(f); return yield* s.gen!(f); }
  const cost = () => { R.host.advance(1); };

  function compileStmt(s: Stmt): CS {
    switch (s.t) {
      case 'empty': return { sync: () => C.Normal };
      case 'expr': {
        const e = s.e;
        if (e.t === 'call' && !e.obj) {
          const c = compileCall(e) as CE & { delay?: (f: Frame) => number; userGen?: (f: Frame) => Gen<number> };
          if (c.delay) { const d = c.delay; return { *gen(f) { cost(); const us = d(f); if (R.sync) R.host.advance(us); else yield { until: R.host.now() + us }; return C.Normal; } }; }
          if (c.userGen) { const g = c.userGen; return { *gen(f) { cost(); yield* g(f); return C.Normal; } }; }
          const ev = c.ev;
          return { sync: (f) => { cost(); ev(f); return C.Normal; } };
        }
        const ev = compileExpr(e).ev;
        return { sync: (f) => { cost(); ev(f); return C.Normal; } };
      }
      case 'decl': {
        const inits = s.vars.map((d) => declare(d, false));
        return { sync: (f) => { cost(); for (const i of inits) i(f); return C.Normal; } };
      }
      case 'block': {
        scopes.push(new Map());
        const body = s.body.map(compileStmt);
        scopes.pop();
        if (body.every((b) => b.sync)) { const fs = body.map((b) => b.sync!); return { sync: (f) => { for (const b of fs) { const r = b(f); if (r) return r; } return C.Normal; } }; }
        return { *gen(f) { for (const b of body) { const r = b.sync ? b.sync(f) : yield* b.gen!(f); if (r) return r; } return C.Normal; } };
      }
      case 'if': {
        const c = num(compileExpr(s.c), s.line);
        scopes.push(new Map()); const a = compileStmt(s.a); scopes.pop();
        scopes.push(new Map()); const b = s.b ? compileStmt(s.b) : null; scopes.pop();
        if (a.sync && (!b || b.sync)) { const as = a.sync, bs = b?.sync; return { sync: (f) => { cost(); return c(f) ? as(f) : bs ? bs(f) : C.Normal; } }; }
        return { *gen(f) { cost(); if (c(f)) return yield* exec(a, f); if (b) return yield* exec(b, f); return C.Normal; } };
      }
      case 'while': case 'do': case 'for': {
        scopes.push(new Map());
        const init = s.t === 'for' && s.init ? compileStmt(s.init) : null;
        const cexpr = s.t === 'for' ? s.c : s.c;
        const c = cexpr ? num(compileExpr(cexpr), s.line) : () => 1;
        const step = s.t === 'for' && s.step ? compileExpr(s.step).ev : null;
        const body = compileStmt(s.body);
        scopes.pop();
        const isDo = s.t === 'do';
        const line = s.line;
        return {
          *gen(f) {
            if (init) yield* exec(init, f);
            let first = true;
            for (;;) {
              cost();
              if (!(isDo && first) && !c(f)) break;
              first = false;
              const r = body.sync ? body.sync(f) : yield* body.gen!(f);
              if (r === C.Break) break;
              if (r === C.Return) return r;
              if (step) step(f);
              if (R.sync) { if (++R.syncOps > 5_000_000) throw new RuntimeError('tooLong', line); } else if (++R.ops % 512 === 0) yield TICK;
            }
            return C.Normal;
          },
        };
      }
      case 'switch': {
        const e = num(compileExpr(s.e), s.line);
        scopes.push(new Map());
        const cases = s.cases.map((cs) => ({ v: cs.v ? constVal(cs.v) : null, body: cs.body.map(compileStmt) }));
        scopes.pop();
        return {
          *gen(f) {
            cost();
            const v = e(f);
            let start = cases.findIndex((cs) => cs.v === v);
            if (start < 0) start = cases.findIndex((cs) => cs.v === null);
            if (start < 0) return C.Normal;
            for (let i = start; i < cases.length; i++) for (const b of cases[i].body) {
              const r = yield* exec(b, f);
              if (r === C.Break) return C.Normal;
              if (r) return r;
            }
            return C.Normal;
          },
        };
      }
      case 'break': return { sync: () => C.Break };
      case 'continue': return { sync: () => C.Continue };
      case 'return': {
        const fn = curFn!;
        if (!s.e) { if (fn.decl.ret !== 'void') throw new CompileError('returnValue', s.line, [fn.decl.name]); return { sync: () => C.Return }; }
        if (fn.decl.ret === 'void') throw new CompileError('returnVoid', s.line, [fn.decl.name]);
        const ev = conv(compileExpr(s.e), fn.decl.ret, s.line);
        return { sync: (f) => { cost(); f.ret = ev(f); return C.Return; } };
      }
    }
  }

  // Globals (in order), then function bodies.
  for (const g of prog.globals) {
    scopes = [];
    globalInits.push(declare(g, true));
  }
  for (const fn of funcs.values()) {
    const d = fn.decl;
    curFn = fn; nslots = 0;
    scopes = [new Map()];
    const params = d.params.map((p) => { const v: VarInfo = { g: false, idx: nslots++, ty: p.ty, isConst: false, arr: p.arr ? 2048 : undefined }; if (scopes[0].has(p.name)) throw new CompileError('redeclared', d.line, [p.name]); scopes[0].set(p.name, v); return v; });
    const body = compileStmt(d.body!);
    scopes = [];
    const size = () => nslots;
    const n = size();
    fn.nslots = n;
    fn.gen = function* (args) {
      const f: Frame = { L: new Array(Math.max(n, params.length)), ret: 0 };
      for (let i = 0; i < params.length; i++) f.L[params[i].idx] = args[i];
      if (body.sync) body.sync(f); else yield* body.gen!(f);
      return f.ret;
    };
  }

  return {
    start(host) {
      R.host = host; R.G = []; R.ops = 0; R.sync = 0; R.syncOps = 0; R.rnd = 12345;
      const g0: Frame = { L: [], ret: 0 };
      for (const init of globalInits) init(g0);
      const setup = funcs.get('setup')!, loop = funcs.get('loop')!;
      const main = (function* (): Gen<number> {
        yield* setup.gen!([]);
        for (;;) { yield* loop.gen!([]); host.advance(1); yield TICK; }
      })();
      const runner: SketchRunner = {
        wakeAt: 0, finished: false,
        run(targetUs, deadline) {
          let n = 0;
          while (host.now() < targetUs) {
            if (runner.wakeAt > host.now()) {
              if (runner.wakeAt <= targetUs) host.advance(runner.wakeAt - host.now());
              else { host.advance(targetUs - host.now()); return; }
            }
            const r = main.next();
            if (r.done) { runner.finished = true; return; }
            if (r.value) runner.wakeAt = r.value.until;
            if ((++n & 63) === 0 && performance.now() > deadline) return;
          }
        },
      };
      return runner;
    },
  };
}
