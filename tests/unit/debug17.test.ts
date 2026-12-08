/** 1.7.0 (F2-US-34 … F2-US-38): interrupts, I2C and SPI, the debugger, the digital instruments and the bus parts. */
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/circuits/catalog';
import { EXAMPLES } from '../../src/circuits/examples';
import { validateCircuit, type CircuitDoc, type CPart, type CWire, type PartType } from '../../src/circuits/model';
import { SimEngine, type BoardError } from '../../src/circuits/sim/engine';
import { footprintOf } from '../../src/circuits/pcb/footprints';
import { MODELS } from '../../src/circuit3d/models';
import { partName } from '../../src/circuits/i18n';
import { setLang } from '../../src/core/lang';
import { encPpr, encRatio, ENC_MOTOR_RPM, ENC_VOLTS, expanderAddr, lcdI2cAddr, parsePattern } from '../../src/circuits/variants';
import { doc, part, pin, wire } from './circuit-helpers';

const NEW_TYPES: PartType[] = ['i2c_expander', 'lcd_i2c', 'motor_encoder', 'logic_analyzer', 'pattern_gen', 'freq_counter', 'i2c_analyzer', 'spi_analyzer', 'voltmeter', 'ammeter'];
const INSTRUMENTS: PartType[] = ['logic_analyzer', 'pattern_gen', 'freq_counter', 'i2c_analyzer', 'spi_analyzer', 'voltmeter', 'ammeter'];
/** Tests that simulate several seconds: a CI runner takes up to three times longer than a desktop. */
const SIM_TIMEOUT = 30_000;

const engine = (d: CircuitDoc, debug = false) => {
  const e = new SimEngine(d), out: string[] = [], errors: BoardError[] = [];
  e.onSerial = (_id, t) => out.push(t);
  e.onError = (x) => errors.push(x);
  const errs = e.start({ debug });
  const run = (ms: number) => { let f = e.frame(16, 1e9); for (let t = 16; t < ms; t += 16) f = e.frame(16, 1e9); return f; };
  return { e, out, errs, errors, run, text: () => out.join('') };
};
const board = (code: string) => part('ev1', 0, 20, { code, program: 'code' });
/** Board 5 V and GND to a part's supply pins. */
const power = (b: CPart, p: CPart, vcc = 'vcc', gnd = 'gnd'): CWire[] => [wire(pin(b, '5V'), pin(p, vcc)), wire(pin(b, 'GND'), pin(p, gnd))];
const example = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();
const lines = (s: string) => s.split(/\r?\n/).filter(Boolean);

describe('F2-US-34 interrupts', () => {
  const counter = (mode: string, extra = '') => {
    const code = `volatile int n = 0;
void isr() { n++; }
void setup() { Serial.begin(9600); pinMode(2, INPUT_PULLUP); attachInterrupt(digitalPinToInterrupt(2), isr, ${mode}); }
void loop() { ${extra} Serial.println(n); delay(100); }`;
    const b = board(code), k = part('button', 40, 0);
    return { k, ...engine(doc([b, k], [wire(pin(b, 'D2'), pin(k, '1a')), wire(pin(k, '2a'), pin(b, 'GND'))])) };
  };
  const presses = (h: ReturnType<typeof counter>, n: number) => { for (let i = 0; i < n; i++) { h.e.press(h.k.id, true); h.run(50); h.e.press(h.k.id, false); h.run(50); } h.run(250); };

  it('FALLING counts each press once, RISING once, CHANGE twice; the counts do not depend on loop()', () => {
    for (const [mode, per] of [['FALLING', 1], ['RISING', 1], ['CHANGE', 2]] as const) {
      const h = counter(mode);
      expect(h.errs).toEqual([]);
      h.run(200);
      presses(h, 3);
      expect(lines(h.text()).pop(), mode).toBe(String(3 * per));
    }
  });
  it('a press shorter than the loop delay is still counted (the handler runs during delay)', () => {
    const h = counter('FALLING', 'delay(900);');
    h.run(200);
    h.e.press(h.k.id, true); h.run(20); h.e.press(h.k.id, false);
    h.run(2200);
    expect(lines(h.text()).pop()).toBe('1');
  });
  it('detachInterrupt stops counting; noInterrupts holds a press until interrupts()', () => {
    const code = `volatile int n = 0;
void isr() { n++; }
void setup() { Serial.begin(9600); pinMode(2, INPUT_PULLUP); attachInterrupt(0, isr, FALLING); }
void loop() {
  if (Serial.available()) {
    char c = Serial.read();
    if (c == 'd') detachInterrupt(0);
    if (c == 'n') noInterrupts();
    if (c == 'i') interrupts();
  }
  Serial.println(n); delay(50);
}`;
    const b = board(code), k = part('button', 40, 0);
    const h = engine(doc([b, k], [wire(pin(b, 'D2'), pin(k, '1a')), wire(pin(k, '2a'), pin(b, 'GND'))]));
    const press = () => { h.e.press(k.id, true); h.run(30); h.e.press(k.id, false); h.run(150); };
    h.run(100);
    h.e.serialSend(b.id, 'n'); h.run(100);
    press();
    expect(lines(h.text()).pop()).toBe('0');
    h.e.serialSend(b.id, 'i'); h.run(150);
    expect(lines(h.text()).pop()).toBe('1');
    h.e.serialSend(b.id, 'd'); h.run(100);
    press(); press();
    expect(lines(h.text()).pop()).toBe('1');
  });
  it('digitalPinToInterrupt maps D2 → 0 and D3 → 1; a handler must be a void function without parameters', () => {
    const b = board(`void setup() { Serial.begin(9600); Serial.println(digitalPinToInterrupt(2)); Serial.println(digitalPinToInterrupt(3)); Serial.println(digitalPinToInterrupt(7)); }
void loop() {}`);
    const h = engine(doc([b]));
    h.run(50);
    expect(lines(h.text())).toEqual(['0', '1', '-1']);
    const bad = engine(doc([board(`int f(int x) { return x; }
void setup() { attachInterrupt(0, f, RISING); }
void loop() {}`)]));
    expect(bad.errs.map((x) => x.key)).toEqual(['isrFunction']);
    const pin7 = engine(doc([board(`void isr() {}
void setup() { attachInterrupt(digitalPinToInterrupt(7), isr, RISING); }
void loop() {}`)]));
    pin7.run(50);
    expect(pin7.errors.map((x) => x.key)).toEqual(['badInterrupt']);
  });
});

describe('F2-US-35 I2C (Wire) and SPI', () => {
  const expanderRig = (code: string, props: CPart['props'] = {}) => {
    const b = board(`#include <Wire.h>\n${code}`), x = part('i2c_expander', 40, 0, props), r = part('resistor', 40, -10, { ohms: 330 }), led = part('led', 50, -10), k = part('button', 60, 0);
    const a = part('i2c_analyzer', 80, 0);
    const w = [...power(b, x), wire(pin(b, 'A4'), pin(x, 'sda')), wire(pin(b, 'A5'), pin(x, 'scl')),
      wire(pin(b, '5V'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(led, 'a')), wire(pin(led, 'k'), pin(x, 'p0')),
      wire(pin(x, 'p7'), pin(k, '1a')), wire(pin(k, '2a'), pin(b, 'GND')),
      wire(pin(b, 'A4'), pin(a, 'sda')), wire(pin(b, 'A5'), pin(a, 'scl')), wire(pin(b, 'GND'), pin(a, 'gnd'))];
    return { b, x, led, k, a, ...engine(doc([b, x, r, led, k, a], w)) };
  };
  it('expander: a 0 bit sinks an LED, a 1 bit reads the button; status 0 on ACK; the analyser logs each transfer', () => {
    const h = expanderRig(`void setup() { Serial.begin(9600); Wire.begin(); }
void loop() {
  Wire.beginTransmission(0x20); Wire.write(0xFE); byte st = Wire.endTransmission();
  Wire.requestFrom(0x20, 1); int v = Wire.read();
  Serial.print(st); Serial.print(' '); Serial.println(v, HEX); delay(100);
}`);
    expect(h.errs).toEqual([]);
    let f = h.run(300);
    expect(lines(h.text()).pop()).toBe('0 FE');
    expect(f.parts.get(h.led.id)!.brightness).toBeGreaterThan(0.2);
    expect(f.parts.get(h.x.id)!.bits).toBe(0xfe);
    h.e.press(h.k.id, true);
    f = h.run(300);
    expect(lines(h.text()).pop()).toBe('0 7E');
    const log = f.parts.get(h.a.id)!.i2c!;
    expect(log.length).toBeGreaterThanOrEqual(4);
    expect(log.slice(-2).map((r) => [r.addr, r.read, r.ack, r.bytes])).toEqual([[0x20, false, true, [0xfe]], [0x20, true, true, [0x7e]]]);
  });
  it('wrong address: endTransmission returns 2 (NACK on address), requestFrom returns 0 bytes', () => {
    const h = expanderRig(`void setup() { Serial.begin(9600); Wire.begin();
  Wire.beginTransmission(0x21); Wire.write(1); Serial.println(Wire.endTransmission());
  Serial.println(Wire.requestFrom(0x21, 1)); }
void loop() {}`);
    h.run(100);
    expect(lines(h.text())).toEqual(['2', '0']);
  });
  it('the "A" chip with address pins 011 answers at 0x3B; the INT output goes low on an input change', () => {
    expect(expanderAddr('8574', 0)).toBe(0x20);
    expect(expanderAddr('8574A', 3)).toBe(0x3b);
    expect(lcdI2cAddr('0x3F')).toBe(0x3f);
    expect(lcdI2cAddr('nonsense')).toBe(0x27);
    const h = expanderRig(`void setup() { Serial.begin(9600); Wire.begin();
  Wire.beginTransmission(0x3B); Wire.write(0xFF); Serial.println(Wire.endTransmission());
  Wire.beginTransmission(0x20); Wire.write(0xFF); Serial.println(Wire.endTransmission()); }
void loop() {}`, { chip: '8574A', a: 3 });
    expect(h.errs).toEqual([]);
    h.run(100);
    expect(lines(h.text())).toEqual(['0', '2']);
    const h2 = (() => {
      const b = board(`#include <Wire.h>
volatile bool hit = false;
void ch() { hit = true; }
void setup() { Serial.begin(9600); Wire.begin(); pinMode(2, INPUT_PULLUP); attachInterrupt(0, ch, FALLING); Wire.requestFrom(0x20, 1); Wire.read(); }
void loop() { if (hit) { hit = false; Wire.requestFrom(0x20, 1); Serial.println(Wire.read(), HEX); } delay(20); }`);
      const x = part('i2c_expander', 40, 0), k = part('button', 60, 0);
      return { k, ...engine(doc([b, x, k], [...power(b, x), wire(pin(b, 'A4'), pin(x, 'sda')), wire(pin(b, 'A5'), pin(x, 'scl')), wire(pin(x, 'int'), pin(b, 'D2')),
        wire(pin(x, 'p7'), pin(k, '1a')), wire(pin(k, '2a'), pin(b, 'GND'))])) };
    })();
    h2.run(100);
    expect(h2.text()).toBe('');
    h2.e.press(h2.k.id, true); h2.run(200);
    expect(lines(h2.text())).toEqual(['7F']);
  });
  it('character LCD on the I2C backpack prints text; backlight follows backlight()/noBacklight()', () => {
    const code = `#include <Wire.h>
#include <LiquidCrystal_I2C.h>
LiquidCrystal_I2C lcd(0x27, 16, 2);
void setup() { Serial.begin(9600); lcd.init(); lcd.backlight(); lcd.setCursor(0, 0); lcd.print("Hola I2C"); lcd.setCursor(3, 1); lcd.print(42); }
void loop() { if (Serial.available()) { Serial.read(); lcd.noBacklight(); } }`;
    const b = board(code), l = part('lcd_i2c', 40, 0);
    const h = engine(doc([b, l], [...power(b, l), wire(pin(b, 'A4'), pin(l, 'sda')), wire(pin(b, 'A5'), pin(l, 'scl'))]));
    expect(h.errs).toEqual([]);
    let st = h.run(300).parts.get(l.id)!;
    const text = (st.lcd!.view!.codes).map((c) => String.fromCharCode(c)).join('');
    expect(text.slice(0, 16)).toBe('Hola I2C        ');
    expect(text.slice(16, 32)).toBe('   42           ');
    expect(st.on).toBe(true);
    h.e.serialSend(b.id, 'x');
    st = h.run(100).parts.get(l.id)!;
    expect(st.on).toBe(false);
    // Wrong address: nothing on the display.
    const b2 = board(code.replace('0x27', '0x3F')), l2 = part('lcd_i2c', 40, 0);
    const h2 = engine(doc([b2, l2], [...power(b2, l2), wire(pin(b2, 'A4'), pin(l2, 'sda')), wire(pin(b2, 'A5'), pin(l2, 'scl'))]));
    expect(h2.run(300).parts.get(l2.id)!.lcd!.view!.codes.slice(0, 4).every((c) => c === 0x20)).toBe(true);
  });
  it('Wire and SPI calls before begin() stop with a clear error', () => {
    const w = engine(doc([board(`#include <Wire.h>
void setup() { Wire.beginTransmission(0x20); }
void loop() {}`)]));
    w.run(50);
    expect(w.errors.map((x) => x.key)).toEqual(['wireBegin']);
    const s = engine(doc([board(`#include <SPI.h>
void setup() { SPI.transfer(1); }
void loop() {}`)]));
    s.run(50);
    expect(s.errors.map((x) => x.key)).toEqual(['spiBegin']);
  });
  it('SPI into a 74HC595 (SCK → SRCLK, MOSI → SER): MSB first and LSB first; the analyser decodes MOSI and MISO', () => {
    const rig = (order: string) => {
      const b = board(`#include <SPI.h>
void setup() { pinMode(10, OUTPUT); SPI.begin(); SPI.beginTransaction(SPISettings(1000000, ${order}, SPI_MODE0));
  digitalWrite(10, LOW); SPI.transfer(0x01); digitalWrite(10, HIGH); SPI.endTransaction(); }
void loop() {}`);
      const sr = part('shift595', 40, 10), sa = part('spi_analyzer', 60, 0);
      const w = [...power(b, sr), wire(pin(b, 'D11'), pin(sr, 'ser')), wire(pin(b, 'D13'), pin(sr, 'srclk')), wire(pin(b, 'D10'), pin(sr, 'rclk')),
        wire(pin(b, '5V'), pin(sr, 'srclr')), wire(pin(b, 'GND'), pin(sr, 'oe')),
        wire(pin(b, 'D13'), pin(sa, 'sck')), wire(pin(b, 'D11'), pin(sa, 'mosi')), wire(pin(b, 'D12'), pin(sa, 'miso')), wire(pin(b, 'D10'), pin(sa, 'cs')), wire(pin(b, 'GND'), pin(sa, 'gnd'))];
      const h = engine(doc([b, sr, sa], w));
      expect(h.errs).toEqual([]);
      const f = h.run(100);
      return { bits: f.parts.get(sr.id)!.bits, spi: f.parts.get(sa.id)!.spi! };
    };
    const msb = rig('MSBFIRST'), lsb = rig('LSBFIRST');
    expect(msb.bits).toBe(0x01);
    expect(lsb.bits).toBe(0x80);
    // The analyser decodes in its own mode (0, MSB first): the LSB-first byte reads reversed.
    expect(msb.spi.map((x) => x.mosi)).toEqual([[0x01]]);
    expect(lsb.spi.map((x) => x.mosi)).toEqual([[0x80]]);
    expect(msb.spi[0].miso).toEqual([0]);
  });
  it('SPI example: the register counts the bytes the analyser sees', () => {
    const d = example('spi595');
    const h2 = engine(d);
    const f = h2.run(1500);
    const bits = f.parts.get(d.parts.find((p) => p.type === 'shift595')!.id)!.bits!;
    const spi = f.parts.get(d.parts.find((p) => p.type === 'spi_analyzer')!.id)!.spi!;
    expect(spi.length).toBeGreaterThanOrEqual(5);
    expect(spi[spi.length - 1].mosi[0]).toBe(bits);
  }, SIM_TIMEOUT);
});

describe('F2-US-36 debugger', () => {
  const loopCode = `int k = 0;
void setup() { Serial.begin(9600); }
void loop() {
  k = k + 1;
  delay(10);
}`;
  it('stops before the line of a conditional breakpoint, shows the variables and steps one statement', () => {
    const b = board(loopCode);
    const { e, run } = engine(doc([b]), true);
    expect(e.debuggers.length).toBe(1);
    const dbg = e.debuggers[0].dbg;
    expect(dbg.setBreakpoints([{ line: 4, cond: 'k == 3' }])).toEqual(['']);
    run(300);
    expect([dbg.paused, dbg.line, dbg.reason]).toEqual([true, 4, 'break']);
    expect(dbg.vars()).toEqual([{ name: 'k', type: 'int', value: '3', local: false }]);
    // The whole circuit waits while stopped.
    const t = run(16).timeUs;
    expect(run(200).timeUs).toBe(t);
    dbg.step(); run(16);
    expect([dbg.paused, dbg.line, dbg.reason]).toEqual([true, 5, 'step']);
    expect(dbg.vars()[0].value).toBe('4');
    // Remove the breakpoint and resume: the program runs on.
    dbg.setBreakpoints([]); dbg.resume();
    run(200);
    expect(dbg.paused).toBe(false);
    expect(Number(dbg.vars()[0].value)).toBeGreaterThan(10);
    dbg.pause(); run(16);
    expect([dbg.paused, dbg.reason]).toEqual([true, 'pause']);
  });
  it('locals are listed with their scope; invalid conditions and lines without a statement are reported', () => {
    const b = board(`void setup() { Serial.begin(9600); }
void loop() {
  for (int i = 0; i < 3; i++) {
    int sq = i * i;
    Serial.println(sq);
  }
  delay(1000);
}`);
    const { e, run } = engine(doc([b]), true);
    const dbg = e.debuggers[0].dbg;
    expect(dbg.setBreakpoints([{ line: 5, cond: 'i == 2' }, { line: 8 }, { line: 4, cond: 'i >' }, { line: 3, cond: 'nope == 1' }])).toEqual(['', 'noStatement', 'unexpected', 'undeclared']);
    run(100);
    expect([dbg.paused, dbg.line]).toEqual([true, 5]);
    expect(dbg.vars().map((v) => `${v.name}=${v.value}${v.local ? ' local' : ''}`)).toEqual(['i=2 local', 'sq=4 local']);
  });
  it('without debug the program runs at full speed and has no debugger; breakpoints inside an interrupt handler are ignored', () => {
    const { e } = engine(doc([board(loopCode)]));
    expect(e.debuggers).toEqual([]);
    const code = `volatile int n = 0;
void isr() {
  n++;
}
void setup() { pinMode(2, INPUT_PULLUP); attachInterrupt(0, isr, FALLING); }
void loop() { delay(10); }`;
    const b = board(code), k = part('button', 40, 0);
    const h = engine(doc([b, k], [wire(pin(b, 'D2'), pin(k, '1a')), wire(pin(k, '2a'), pin(b, 'GND'))]), true);
    const dbg = h.e.debuggers[0].dbg;
    dbg.setBreakpoints([{ line: 3 }]);
    h.run(50); h.e.press(k.id, true); h.run(50);
    expect(dbg.paused).toBe(false);
    expect(dbg.vars()[0].value).toBe('1');
  });
});

describe('F2-US-37 digital instruments', () => {
  it('pattern generator steps through its bytes; logic analyser records the edges; counter reads the frequency', () => {
    expect(parsePattern('0x1, 2;ff zz')).toEqual([1, 2, 0xff]);
    expect(parsePattern('')).toEqual([0]);
    const d = example('logic');
    const id = (t: PartType) => d.parts.find((p) => p.type === t)!.id;
    const h = engine(d);
    expect(h.errs).toEqual([]);
    const f = h.run(400);
    const tr = f.parts.get(id('logic_analyzer'))!.trace!;
    expect(tr.ch.map((c) => c.used)).toEqual([true, true, true, true, false, false, false, false]);
    // In a 10 ms window at 1000 steps/s: D0 toggles every step, D1 every 2, D2 every 4, D3 every 8.
    const edges = tr.ch.slice(0, 4).map((c) => c.e.length / 2);
    for (const [i, n] of edges.entries()) expect(Math.abs(n - 10 / 2 ** i), `D${i}: ${n}`).toBeLessThanOrEqual(1);
    const c = f.parts.get(id('freq_counter'))!.counter!;
    expect(c.freq).toBe(500);
    expect(c.duty).toBeCloseTo(0.5, 2);
    h.e.resetCounter(id('freq_counter'));
    expect(h.run(16).parts.get(id('freq_counter'))!.counter!.count).toBeLessThan(20);
  });
  it('counter reads tone() within 0.1 %; voltmeter (10 MΩ) and ammeter (0.05 Ω) read a divider', () => {
    const b = board('void setup() { tone(8, 1234); }\nvoid loop() {}');
    const fc = part('freq_counter', 40, 0, { gate: 1 }), r1 = part('resistor', 40, 10, { ohms: 1000 }), r2 = part('resistor', 50, 10, { ohms: 1000 });
    const vm = part('voltmeter', 60, 0), am = part('ammeter', 70, 0);
    const h = engine(doc([b, fc, r1, r2, vm, am], [wire(pin(b, 'D8'), pin(fc, 'in')), wire(pin(b, 'GND'), pin(fc, 'gnd')),
      wire(pin(b, '5V'), pin(am, 'pos')), wire(pin(am, 'neg'), pin(r1, 'p1')), wire(pin(r1, 'p2'), pin(r2, 'p1')), wire(pin(r2, 'p2'), pin(b, 'GND')),
      wire(pin(r1, 'p2'), pin(vm, 'pos')), wire(pin(b, 'GND'), pin(vm, 'neg'))]));
    const f = h.run(1300);
    expect(Math.abs(f.parts.get(fc.id)!.counter!.freq - 1234)).toBeLessThanOrEqual(1.5);
    expect(f.parts.get(vm.id)!.reading!.value).toBeCloseTo(2.5, 2);
    expect(f.parts.get(am.id)!.reading!.value).toBeCloseTo(2.5e-3, 5);
  });
  it('I2C analyser on the LCD example logs writes to 0x27 with ACK', () => {
    const d = example('lcdi2c');
    const h = engine(d);
    const log = h.run(300).parts.get(d.parts.find((p) => p.type === 'i2c_analyzer')!.id)!.i2c!;
    expect(log.length).toBeGreaterThan(10);
    expect(log.every((r) => r.addr === 0x27 && !r.read && r.ack)).toBe(true);
  });
});

describe('F2-US-38 bus parts and examples', () => {
  it('encoder motor: pulses follow ppr × motor rpm; the example reads rpm close to the theory', () => {
    expect([encRatio(undefined), encPpr(undefined), encRatio(48), encPpr(20)]).toEqual([30, 11, 48, 20]);
    const b = board(`volatile long n = 0;
void isr() { n++; }
void setup() { Serial.begin(9600); attachInterrupt(0, isr, RISING); }
void loop() { delay(1000); noInterrupts(); long c = n; n = 0; interrupts(); Serial.println(c); }`);
    const m = part('motor_encoder', 40, 0), ps = part('psu', 60, 0, { volts: ENC_VOLTS, ilim: 1 });
    const h = engine(doc([b, m, ps], [wire(pin(ps, 'pos'), pin(m, 'm1')), wire(pin(m, 'm2'), pin(ps, 'neg')), wire(pin(ps, 'neg'), pin(b, 'GND')),
      ...power(b, m), wire(pin(m, 'a'), pin(b, 'D2'))]));
    expect(h.errs).toEqual([]);
    const f = h.run(3100);
    const st = f.parts.get(m.id)!;
    const motorRpm = st.rpm! * 30;
    // At its rated voltage the motor turns near its rated speed; the counted pulses per second match ppr × rpm / 60.
    expect(motorRpm / ENC_MOTOR_RPM).toBeGreaterThan(0.8);
    const counted = Number(lines(h.text()).pop());
    expect(Math.abs(counted - (11 * motorRpm) / 60) / counted).toBeLessThan(0.03);
  }, SIM_TIMEOUT);
  it('the six 1.7.0 examples compile and run without alerts; interrupt, expander and encoder examples behave', () => {
    for (const id of ['interrupt', 'encoder', 'lcdi2c', 'expander', 'spi595', 'logic']) {
      const { errs, run } = engine(example(id));
      expect(errs, id).toEqual([]);
      const f = run(500);
      expect(f.alerts.map((a) => `${id}:${a.kind}`)).toEqual([]);
    }
    const d = example('interrupt'), k = d.parts.find((p) => p.type === 'button')!;
    const h = engine(d);
    h.run(200);
    for (let i = 0; i < 2; i++) { h.e.press(k.id, true); h.run(60); h.e.press(k.id, false); h.run(60); }
    h.run(1200);
    expect(h.text()).toContain('Pulsaciones: 2');
    const dx = example('expander'), kx = dx.parts.find((p) => p.type === 'button')!;
    const hx = engine(dx);
    hx.run(300); hx.e.press(kx.id, true); hx.run(400);
    expect(hx.text()).toContain('Pulsador: pulsado');
    const de = example('encoder');
    const he = engine(de);
    he.run(2600);
    const rpm = Number(/rpm: (\d+)\r?\n$/.exec(he.text())![1]);
    expect(Math.abs(rpm - he.run(16).parts.get(de.parts.find((p) => p.type === 'motor_encoder')!.id)!.rpm!) / rpm).toBeLessThan(0.1);
  }, SIM_TIMEOUT);
  it('ES/EN names, 3D model, catalogue entry; footprints for the board parts, none for the bench instruments', () => {
    const names = { es: new Set<string>(), en: new Set<string>() };
    for (const t of NEW_TYPES) {
      expect(CATALOG[t], t).toBeDefined();
      expect(MODELS[t], `${t} 3D model`).toBeDefined();
      const fp = footprintOf({ id: 'x', type: t, x: 0, y: 0, rot: 0, props: { ...CATALOG[t].defaults } });
      if (INSTRUMENTS.includes(t)) expect(fp, t).toBeNull(); else expect(fp, t).not.toBeNull();
      for (const lang of ['es', 'en'] as const) { setLang(lang); const n = partName(t); expect(n, `${lang} ${t}`).not.toBe(t); names[lang].add(n); }
    }
    setLang('es');
    expect(names.es.size).toBe(NEW_TYPES.length);
    expect(names.en.size).toBe(NEW_TYPES.length);
  });
  it('a project with the new parts and variants survives save and open; a 1.6.0 project opens unchanged', () => {
    const d = { v: 1, wires: [], parts: [
      { id: 'a', type: 'i2c_expander', x: 0, y: 10, rot: 0, props: { chip: '8574A', a: 3 } }, { id: 'b', type: 'lcd_i2c', x: 20, y: 20, rot: 0, props: { size: '20x4', addr: '0x3F' } },
      { id: 'c', type: 'motor_encoder', x: 60, y: 10, rot: 0, props: { ratio: 100, ppr: 7 } }, { id: 'd', type: 'pattern_gen', x: 80, y: 10, rot: 0, props: { pattern: '01 FF', rate: 50, vhigh: 3.3 } }] };
    expect(validateCircuit(JSON.parse(JSON.stringify(d)))).toEqual(d);
    const old = { v: 1, parts: [{ id: 'p1', type: 'gearmotor', x: 1, y: 2, rot: 0, props: { ratio: 120 } }, { id: 'p2', type: 'lcd', x: 5, y: 2, rot: 0, props: { size: '16x2' } }], wires: [] };
    expect(validateCircuit(JSON.parse(JSON.stringify(old)))).toEqual(old);
  });
});
