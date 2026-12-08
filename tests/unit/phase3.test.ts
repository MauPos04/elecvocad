import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../../src/circuits/examples';
import { SimEngine, MAX_BOARDS } from '../../src/circuits/sim/engine';
import { Hd44780, glyphRows, LCD_SIZES } from '../../src/circuits/sim/hd44780';
import { echoWidthUs, soundSpeed } from '../../src/circuits/sim/peripherals';
import { compileSketch } from '../../src/circuits/mcu/interp';
import { AvrBoard } from '../../src/circuits/mcu/avr-board';
import { TUTORIALS } from '../../src/circuits/tutorials';
import { parsePlotLine, SerialPlotter, PLOT_POINTS } from '../../src/circuits/ui/plotter';
import { hexOf } from '../fixtures/avr-programs';
import { doc, part, pin, wire } from './circuit-helpers';
import type { CircuitDoc, CPart } from '../../src/circuits/model';

const exampleDoc = (id: string) => EXAMPLES.find((x) => x.id === id)!.build();
function run(d: CircuitDoc, ms: number) {
  const e = new SimEngine(d);
  const serial = new Map<string, string>();
  e.onSerial = (id, t) => serial.set(id, (serial.get(id) ?? '') + t);
  const errs = e.start();
  let last = e.frame(0, 1e9);
  for (let t = 0; t < ms; t += 16) last = e.frame(16, 1e9);
  return { e, errs, serial, last };
}
const lcdText = (e: SimEngine, i = 0) => e.lcds[i].ctrl.text();

/** Send a byte to the controller as two 4-bit transfers (high nibble first). */
function send4(c: Hd44780, rs: number, v: number) { c.strobe(rs, 0, v & 0xf0); c.strobe(rs, 0, (v << 4) & 0xf0); }

describe('F2-US-29.1 character LCD controller (own model of the HD44780-type instruction set)', () => {
  it('4-bit initialisation, text on two lines, cursor addressing, clear', () => {
    const c = new Hd44780(LCD_SIZES['16x2']);
    for (const n of [0x30, 0x30, 0x30, 0x20]) c.strobe(0, 0, n); // 8-bit mode: three wake-ups, then 4-bit
    expect(c.bus8).toBe(false);
    for (const cmd of [0x28, 0x0c, 0x01, 0x06]) send4(c, 0, cmd);
    expect(c.twoLine).toBe(true);
    expect(c.dispOn).toBe(true);
    for (const ch of 'Hola') send4(c, 1, ch.charCodeAt(0));
    send4(c, 0, 0x80 | 0x40 | 3); // line 2, column 3
    for (const ch of '42') send4(c, 1, ch.charCodeAt(0));
    expect(c.text()).toEqual(['Hola            ', '   42           ']);
    send4(c, 0, 0x01);
    expect(c.text()).toEqual([' '.repeat(16), ' '.repeat(16)]);
  });
  it('display shift, right-to-left entry, custom glyphs in CGRAM, R/W high ignored', () => {
    const c = new Hd44780(LCD_SIZES['16x2']);
    c.strobe(0, 0, 0x38); // 8-bit, two lines
    c.strobe(0, 0, 0x0c);
    for (const ch of 'ABC') c.strobe(1, 0, ch.charCodeAt(0));
    c.strobe(0, 0, 0x18); // shift display left: contents move left
    expect(c.text()[0].startsWith('BC')).toBe(true);
    c.strobe(0, 0, 0x02); // home: no shift
    c.strobe(0, 0, 0x40 | (1 << 3)); // CGRAM glyph 1
    const heart = [0, 10, 31, 31, 14, 4, 0, 0];
    for (const r of heart) c.strobe(1, 0, r);
    c.strobe(0, 0, 0x80 | 5);
    c.strobe(1, 0, 1);
    expect(glyphRows(1, c.cgram)).toEqual(heart);
    expect(c.view().codes[5]).toBe(1);
    c.strobe(1, 1, 0x41); // R/W high: a read, ignored
    expect(c.view().codes[6]).toBe(0x20);
    c.strobe(0, 0, 0x04); // decrement
    c.strobe(0, 0, 0x80 | 10);
    for (const ch of 'xy') c.strobe(1, 0, ch.charCodeAt(0));
    expect(c.text()[0].slice(9, 11)).toBe('yx');
  });
  it('20×4 panel: rows 3 and 4 continue lines 1 and 2 (addresses 0x14 and 0x54)', () => {
    const c = new Hd44780(LCD_SIZES['20x4']);
    c.strobe(0, 0, 0x38); c.strobe(0, 0, 0x0c);
    c.strobe(0, 0, 0x80 | 0x14); c.strobe(1, 0, 0x33);
    c.strobe(0, 0, 0x80 | 0x54); c.strobe(1, 0, 0x34);
    const t = c.text();
    expect(t.length).toBe(4);
    expect(t[2][0]).toBe('3');
    expect(t[3][0]).toBe('4');
  });
  it('own font: every printable ASCII glyph is 5 columns wide and distinct', () => {
    const seen = new Set<string>();
    for (let code = 0x21; code <= 0x7e; code++) {
      const g = glyphRows(code, new Uint8Array(64));
      expect(g.length).toBe(8);
      expect(g.every((r) => r >= 0 && r < 32)).toBe(true);
      seen.add(g.join(','));
    }
    expect(seen.size).toBe(0x7e - 0x21 + 1);
  });
});

describe('F2-US-29.2 LiquidCrystal in the interpreter drives the pins', () => {
  it('the LCD example shows the greeting and counts seconds', () => {
    const { e, errs, last } = run(exampleDoc('lcd'), 2600);
    expect(errs).toEqual([]);
    const [l1, l2] = lcdText(e);
    expect(l1.trim()).toBe('Hola, Elecvocad');
    expect(l2.trim()).toMatch(/^Segundos: 2$/);
    const lcd = [...last.parts.values()].find((s) => s.lcd);
    expect(lcd?.lcd?.powered).toBe(true);
    expect(lcd?.lcd?.contrast).toBe(1);
    expect(lcd?.brightness).toBeGreaterThan(0.5); // backlight from 5 V through its 100 Ω
    expect(lcd?.lcd?.view?.on).toBe(true);
  });
  it('the panel only shows text if E is wired; without supply it stays blank', () => {
    const d = exampleDoc('lcd');
    const lcd = d.parts.find((p) => p.type === 'lcd')!;
    const ePin = pin(lcd, 'e');
    const noE = { ...d, wires: d.wires.filter((w) => !(w.a[0] === ePin[0] && w.a[1] === ePin[1])) };
    expect(lcdText(run(noE, 300).e)[0].trim()).toBe('');
    const vdd = pin(lcd, 'vdd');
    const noVdd = { ...d, wires: d.wires.filter((w) => !(w.a[0] === vdd[0] && w.a[1] === vdd[1]) && !(w.b[0] === vdd[0] && w.b[1] === vdd[1])) };
    const r = run(noVdd, 300);
    expect(lcdText(r.e)[0].trim()).toBe('');
    expect(r.last.parts.get(lcd.id)?.lcd?.powered).toBe(false);
  });
  it('createChar, setCursor, write and the 8-bit constructor compile; wrong argument counts are errors', () => {
    expect(() => compileSketch('#include <LiquidCrystal.h>\nLiquidCrystal lcd(1, 2, 3, 4, 5, 6, 7, 8, 9, 10);\nbyte h[8] = {0,10,31,31,14,4,0,0};\nvoid setup(){ lcd.begin(16,2); lcd.createChar(0, h); lcd.setCursor(2,1); lcd.write(0); lcd.blink(); lcd.scrollDisplayLeft(); }\nvoid loop(){}')).not.toThrow();
    expect(() => compileSketch('#include <LiquidCrystal.h>\nLiquidCrystal lcd(1, 2, 3);\nvoid setup(){}\nvoid loop(){}')).toThrow(/argCount/);
    expect(() => compileSketch('LiquidCrystal lcd(12, 11, 5, 4, 3, 2);\nvoid setup(){}\nvoid loop(){}')).toThrow(/needInclude/);
  });
});

describe('F2-US-30 ultrasonic sensor and pulseIn', () => {
  it('echo width is the round trip of sound: about 58 µs per cm at 20 °C', () => {
    expect(soundSpeed(20)).toBeCloseTo(343.4, 1);
    expect(echoWidthUs(10)).toBeCloseTo(582.4, 0);
    expect(echoWidthUs(100, 0) / echoWidthUs(100, 30)).toBeCloseTo(soundSpeed(30) / soundSpeed(0), 6);
  });
  it('the example measures the set distance (±1 cm) and follows a change during the run', () => {
    const d = exampleDoc('sonar');
    const so = d.parts.find((p) => p.type === 'ultrasonic')!;
    const { e, errs, serial } = run(d, 600);
    expect(errs).toEqual([]);
    const board = d.parts.find((p) => p.type === 'ev1')!.id;
    const cms = (txt: string) => [...txt.matchAll(/cm:([\d.]+)/g)].map((m) => Number(m[1]));
    const first = cms(serial.get(board) ?? '');
    expect(first.length).toBeGreaterThanOrEqual(4);
    for (const v of first) expect(Math.abs(v - 30)).toBeLessThan(1);
    e.setLive(so.id, 'dist', 12);
    serial.set(board, '');
    for (let t = 0; t < 500; t += 16) e.frame(16, 1e9);
    const after = cms(serial.get(board) ?? '');
    expect(Math.abs(after[after.length - 1] - 12)).toBeLessThan(1);
    // Closer than 20 cm: the sketch lights the board LED on pin 13.
    expect(e.current.pinVoltage(board, 'D13')).toBeGreaterThan(4);
  });
  it('without trigger wiring pulseIn times out and returns 0; out of range gives the long time-out pulse', () => {
    const d = exampleDoc('sonar');
    const so = d.parts.find((p) => p.type === 'ultrasonic')!;
    const t = pin(so, 'trig');
    const cut = { ...d, wires: d.wires.filter((w) => !(w.a[0] === t[0] && w.a[1] === t[1])) };
    const r = run(cut, 300);
    expect(r.serial.get(d.parts.find((p) => p.type === 'ev1')!.id)).toMatch(/cm:0\.00/);
    const far = { ...d, parts: d.parts.map((p) => (p.id === so.id ? { ...p, props: { ...p.props, dist: 500 } } : p)) };
    const r2 = run(far, 300);
    expect(r2.serial.get(d.parts.find((p) => p.type === 'ev1')!.id)).toMatch(/cm:0\.00/); // 38 ms pulse > 30 ms time-out
  });
});

describe('F2-US-14.5 several boards at once', () => {
  it('two boards run their own code; TX of one reaches RX of the other at 9600 baud', () => {
    const d = exampleDoc('boards');
    const [a, b] = d.parts.filter((p) => p.type === 'ev1');
    const e = new SimEngine(d);
    const serial = new Map<string, string>();
    e.onSerial = (id, t) => serial.set(id, (serial.get(id) ?? '') + t);
    expect(e.start()).toEqual([]);
    expect(e.boardIds).toEqual([a.id, b.id]);
    const d13: number[] = [];
    for (let t = 0; t < 2100; t += 16) { e.frame(16, 1e9); d13.push(e.current.pinVoltage(b.id, 'D13')); }
    expect(serial.get(a.id)).toMatch(/^(10)+1?$/);
    expect(serial.get(b.id)).toContain('recibido 1');
    expect(serial.get(b.id)).toContain('recibido 0');
    // The receiver's LED follows the sender: high around 0.25 s, low around 0.75 s.
    expect(d13[16]).toBeGreaterThan(4);
    expect(d13[47]).toBeLessThan(1);
  });
  it('a serial line that is not wired carries nothing; more than MAX_BOARDS boards give a notice', () => {
    const d = exampleDoc('boards');
    const cut = { ...d, wires: d.wires.slice(1) };
    const r = run(cut, 700);
    const rx = d.parts.filter((p) => p.type === 'ev1')[1].id;
    expect(r.serial.get(rx) ?? '').toBe('');
    const boards: CPart[] = Array.from({ length: MAX_BOARDS + 1 }, (_, i) => part('ev1', i * 40, 30, { code: 'void setup(){}\nvoid loop(){}', program: 'code' }));
    const errs = new SimEngine(doc(boards, [])).start();
    expect(errs.map((x) => x.kind)).toEqual(['extraBoard']);
    expect(errs[0].partId).toBe(boards[MAX_BOARDS].id);
  });
  it('each board keeps its own clock: two blinkers at 1 Hz and 2.5 Hz', () => {
    const blink = (ms: number) => `void setup(){ pinMode(13, OUTPUT); }\nvoid loop(){ digitalWrite(13, HIGH); delay(${ms}); digitalWrite(13, LOW); delay(${ms}); }`;
    const a = part('ev1', 0, 30, { code: blink(500), program: 'code' }), b = part('ev1', 40, 30, { code: blink(200), program: 'code' });
    const e = new SimEngine(doc([a, b], []));
    e.traceEnabled = true;
    expect(e.start()).toEqual([]);
    for (let t = 0; t < 2000; t += 16) e.frame(16, 1e9);
    expect(e.timeUs).toBeGreaterThan(1.99e6);
    // Rising edges of pin 13 of both boards in the trace: 2 + 5 in 2 s (± the edge at t = 0).
    const rises = e.trace.filter(([, p, v]) => p === 13 && v === 1).length;
    expect(rises).toBeGreaterThanOrEqual(2 + 5);
    expect(rises).toBeLessThanOrEqual(2 + 5 + 2);
  });
});

describe('F2-US-16.6 serial plotter', () => {
  it('parses plain numbers, labelled values and mixed separators', () => {
    expect(parsePlotLine('1 2.5 -3')).toEqual([['1', 1], ['2', 2.5], ['3', -3]]);
    expect(parsePlotLine('temp:23.5,hum=40')).toEqual([['temp', 23.5], ['hum', 40]]);
    expect(parsePlotLine('hola mundo')).toEqual([]);
    expect(parsePlotLine('x:1e3;y:.5')).toEqual([['x', 1000], ['y', 0.5]]);
  });
  it('keeps the last PLOT_POINTS lines per series; a missing series leaves a gap', () => {
    const p = new SerialPlotter();
    p.feed('a:1,b:2\r\na:2\n');
    expect(p.series.get('a')).toEqual([1, 2]);
    expect(p.series.get('b')![1]).toBeNaN();
    for (let i = 0; i < PLOT_POINTS + 50; i++) p.feed(`a:${i}\n`);
    expect(p.series.get('a')!.length).toBe(PLOT_POINTS);
    expect(p.series.get('a')![PLOT_POINTS - 1]).toBe(PLOT_POINTS + 49);
  });
  it('the plotter example prints sine and cosine in range', () => {
    const d = exampleDoc('plotter');
    const { serial } = run(d, 500);
    const p = new SerialPlotter();
    p.feed(serial.get(d.parts[0].id) ?? '');
    expect([...p.series.keys()]).toEqual(['seno', 'coseno']);
    expect(p.count).toBeGreaterThan(15);
    for (const v of p.series.get('seno')!) expect(Math.abs(v)).toBeLessThanOrEqual(1);
  });
});

describe('avr8js path: exact pin edges for peripherals', () => {
  it('an assembly program writes "AVR" to the LCD through the 4-bit bus', () => {
    const asm = `
  ldi r16, 0xF0
  out 0x0A, r16      ; DDRD: PD4–PD7 data
  ldi r16, 0x03
  out 0x04, r16      ; DDRB: PB0 = E, PB1 = RS
  ldi r17, 0x30
  rcall nib
  rcall nib
  rcall nib
  ldi r17, 0x20
  rcall nib
  ldi r18, 0x28
  rcall cmd
  ldi r18, 0x0C
  rcall cmd
  ldi r18, 0x01
  rcall cmd
  ldi r18, 0x06
  rcall cmd
  sbi 0x05, 1        ; RS = 1: data
  ldi r18, 0x41
  rcall cmd
  ldi r18, 0x56
  rcall cmd
  ldi r18, 0x52
  rcall cmd
done:
  rjmp done
cmd:
  mov r17, r18
  andi r17, 0xF0
  rcall nib
  mov r17, r18
  swap r17
  andi r17, 0xF0
  rcall nib
  ret
nib:
  out 0x0B, r17      ; PORTD high nibble
  sbi 0x05, 0        ; E high
  nop
  cbi 0x05, 0        ; E low: the controller latches
  ret
`;
    const u = part('ev1', 0, 30, { program: 'hex', hex: hexOf(asm) });
    const l = part('lcd', 0, 10, { size: '16x2' });
    const w = (a: string, b: string) => wire(pin(l, a), pin(u, b));
    const d = doc([u, l], [w('e', 'D8'), w('rs', 'D9'), w('d4', 'D4'), w('d5', 'D5'), w('d6', 'D6'), w('d7', 'D7'), w('vss', 'GND'), w('rw', 'GND2'), w('vdd', '5V')]);
    const { e, errs } = run(d, 50);
    expect(errs).toEqual([]);
    expect(lcdText(e)[0].trim()).toBe('AVR');
  });
  it('scheduled inputs land at their exact cycle; held pins ignore the per-chunk solve', () => {
    const avr = new AvrBoard(hexOf('loop:\n  rjmp loop\n'));
    avr.held.add(8);
    avr.scheduleInput(100, 8, 1);
    avr.run(99, 1e12);
    avr.setInputs(() => 0);
    expect(avr.cpu.data[0x23] & 1).toBe(0); // PINB0 low just before
    avr.run(101, 1e12);
    avr.setInputs(() => 0); // held: not overwritten
    expect(avr.cpu.data[0x23] & 1).toBe(1);
  });
});

describe('F2-US-31 starter tutorials', () => {
  const sim = (d: CircuitDoc, ms: number, during?: (e: SimEngine, t: number) => void) => {
    const e = new SimEngine(d);
    let serial = '';
    e.onSerial = (_id, t) => { serial += t; };
    const errs = e.start();
    const mem: Record<string, boolean> = {};
    let done = false;
    const tut = (id: string) => TUTORIALS.find((x) => x.id === id)!;
    const frames: ReturnType<SimEngine['frame']>[] = [];
    for (let t = 0; t < ms; t += 16) { during?.(e, t); frames.push(e.frame(16, 1e9)); }
    return { errs, frames, check: (id: string) => { for (const f of frames) done = tut(id).check({ doc: d, parts: f.parts, serial }, mem) || done; return done; } };
  };
  it('five tutorials with title, goal and the same number of steps in Spanish and English', () => {
    expect(TUTORIALS.length).toBe(5);
    for (const t of TUTORIALS) {
      expect(t.title.es && t.title.en && t.goal.es && t.goal.en).toBeTruthy();
      expect(t.steps.es.length).toBeGreaterThanOrEqual(4);
      expect(t.steps.en.length).toBe(t.steps.es.length);
    }
  });
  it('1. first LED: dark until the missing wire is drawn, then the goal is reached', () => {
    const d = TUTORIALS[0].build();
    expect(sim(d, 200).check('first-led')).toBe(false);
    const led = d.parts.find((p) => p.type === 'led')!, bat = d.parts.find((p) => p.type === 'battery9v')!;
    const fixed = { ...d, wires: [...d.wires, wire(pin(led, 'k'), pin(bat, 'neg'))] };
    const r = sim(fixed, 200);
    expect(r.errs).toEqual([]);
    expect(r.check('first-led')).toBe(true);
    expect(r.frames.at(-1)!.alerts).toEqual([]);
  });
  it('2. push button: LED only while pressed', () => {
    const d = TUTORIALS[1].build();
    const btn = d.parts.find((p) => p.type === 'button')!;
    expect(sim(d, 200).check('push-button')).toBe(false);
    expect(sim(d, 300, (e, t) => { if (t === 96) e.press(btn.id, true); }).check('push-button')).toBe(true);
  });
  it('3. multimeter reads 6 V across the 2 kΩ resistor', () => {
    const r = sim(TUTORIALS[2].build(), 100);
    expect(r.check('multimeter')).toBe(true);
  });
  it('4. first program: the LED is seen on and off', () => {
    const r = sim(TUTORIALS[3].build(), 2300);
    expect(r.errs).toEqual([]);
    expect(r.check('first-program')).toBe(true);
  });
  it('5. read a button: «pulsado» only after pressing', () => {
    const d = TUTORIALS[4].build();
    const btn = d.parts.find((p) => p.type === 'button')!;
    const idle = sim(d, 300);
    expect(idle.errs).toEqual([]);
    expect(idle.check('read-button')).toBe(false);
    expect(sim(d, 400, (e, t) => { if (t === 160) e.press(btn.id, true); }).check('read-button')).toBe(true);
  });
});
