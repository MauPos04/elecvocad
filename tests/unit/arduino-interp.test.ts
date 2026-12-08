import { describe, expect, it } from 'vitest';
import { compileSketch, CompileError, type McuHost } from '../../src/circuits/mcu/interp';

/** Minimal host: records pin writes and serial output on a simulated clock. */
function host(inputs: Record<number, number> = {}) {
  const h = {
    t: 0, writes: [] as [number, number, number][], serial: '', open: false, rx: [] as number[], modes: new Map<number, number>(), analog: new Map<number, number>(), servo: new Map<number, number | null>(), tones: [] as [number, number][], strips: [] as [number, number[]][],
  };
  const api: McuHost = {
    now: () => h.t, advance: (us) => { h.t += us; },
    pinMode: (p, m) => h.modes.set(p, m), digitalWrite: (p, v) => h.writes.push([h.t, p, v]), digitalRead: (p) => inputs[p] ?? 0,
    analogRead: (p) => inputs[p] ?? 0, analogWrite: (p, v) => h.analog.set(p, v), tone: (p, f) => h.tones.push([p, f]), noTone: (p) => h.tones.push([p, 0]),
    servo: (p, a) => h.servo.set(p, a), pulseIn: () => 0, serialBegin: () => { h.open = true; }, serialWrite: (s) => { if (h.open) h.serial += s; },
    serialAvailable: () => h.rx.length, serialRead: () => (h.rx.length ? h.rx.shift()! : -1), serialPeek: () => (h.rx.length ? h.rx[0] : -1),
    stripShow: (p, b) => { h.strips.push([p, [...b]]); h.t += (b.length / 3) * 30 + 50; },
  };
  return { h, api };
}
function run(src: string, us: number, inputs: Record<number, number> = {}) {
  const { h, api } = host(inputs);
  const r = compileSketch(src).start(api);
  r.run(us, Infinity);
  return h;
}
function compileErr(src: string): CompileError {
  try { compileSketch(src); } catch (e) { if (e instanceof CompileError) return e; throw e; }
  throw new Error('no error');
}
const BLINK = (ms: number) => `void setup() {\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(${ms});\n  digitalWrite(13, LOW);\n  delay(${ms});\n}\n`;

describe('Arduino subset interpreter', () => {
  it('F2-US-14.2: Blink with delay(1000) toggles pin 13 at 0.50 Hz (±2 %, 10 cycles)', () => {
    const h = run(BLINK(1000), 20.5e6);
    const rises = h.writes.filter(([, p, v]) => p === 13 && v === 1).map(([t]) => t);
    expect(rises.length).toBeGreaterThanOrEqual(11);
    const period = (rises[10] - rises[0]) / 10 / 1e6;
    expect(1 / period).toBeGreaterThan(0.49);
    expect(1 / period).toBeLessThan(0.51);
  });
  it('Blink with delay(500) is 1.00 Hz', () => {
    const h = run(BLINK(500), 10.5e6);
    const rises = h.writes.filter(([, p, v]) => p === 13 && v === 1).map(([t]) => t);
    expect(1e6 / ((rises[10] - rises[0]) / 10)).toBeCloseTo(1, 2);
  });
  it('F2-US-14.3: millis() after 10 s is 10000 ±50', () => {
    const h = run('unsigned long t; void setup(){ Serial.begin(9600); } void loop(){ delay(10000); Serial.println(millis()); while(true){ delay(1000); } }', 10.5e6);
    expect(Math.abs(Number(h.serial.trim()) - 10000)).toBeLessThanOrEqual(50);
  });
  it('F2-US-16.1/16.5: one "Hola Elecvocad" line; nothing without Serial.begin', () => {
    expect(run('void setup(){ Serial.begin(9600); Serial.println("Hola Elecvocad"); } void loop(){}', 1e6).serial).toBe('Hola Elecvocad\r\n');
    expect(run('void setup(){ Serial.println("x"); } void loop(){}', 1e6).serial).toBe('');
  });
  it('prints floats with 2 decimals, chars, HEX/BIN and int16 wrap-around', () => {
    const h = run(`void setup(){ Serial.begin(9600); float v = 5.0 * 512 / 1023; Serial.println(v); char c = 'A'; Serial.print(c); Serial.print(255, HEX); Serial.print(' '); Serial.println(5, BIN);
      int big = 32767; big++; Serial.println(big); long l = 300L * 300; Serial.println(l); int m = 300 * 300; Serial.println(m); Serial.println(7 / 2); Serial.println(-7 % 3); unsigned int u = 0; u--; Serial.println(u); }
      void loop(){}`, 1e5);
    expect(h.serial.split('\r\n')).toEqual(['2.50', 'AFF 101', '-32768', '90000', '24464', '3', '-1', '65535', '']);
  });
  it('functions, arrays, for/while/switch, ternary, compound ops, #define and const', () => {
    const h = run(`#define N 4
      const int pins[N] = {2, 3, 4, 5};
      int sum(int a, int b) { return a + b; }
      int fact(int n) { return n <= 1 ? 1 : n * fact(n - 1); }
      void setup() {
        Serial.begin(9600);
        int s = 0;
        for (int i = 0; i < N; i++) s += pins[i];
        int k = 0; while (k < 3) { k++; if (k == 2) continue; }
        switch (s) { case 14: Serial.print("a"); case 15: Serial.print("b"); break; default: Serial.print("c"); }
        Serial.println(sum(s, k)); Serial.println(fact(5)); Serial.println(sizeof(pins) / sizeof(pins[0]));
        int x = 10; x <<= 2; x |= 1; x %= 7; Serial.println(x); Serial.println(map(512, 0, 1023, 0, 255)); Serial.println(constrain(300, 0, 255));
      }
      void loop() {}`, 1e5);
    expect(h.serial).toBe('ab17\r\n120\r\n4\r\n6\r\n127\r\n255\r\n');
  });
  it('reads inputs, PWM, servo and tone through the host', () => {
    const h = run(`#include <Servo.h>
      Servo s;
      void setup(){ Serial.begin(9600); pinMode(2, INPUT_PULLUP); s.attach(9); s.write(200); analogWrite(6, 127); tone(8, 440); }
      void loop(){ Serial.println(analogRead(A0)); Serial.println(digitalRead(2)); delay(100); }`, 250e3, { 14: 512, 2: 1 });
    expect(h.modes.get(2)).toBe(2);
    expect(h.servo.get(9)).toBe(180);
    expect(h.analog.get(6)).toBe(127);
    expect(h.tones).toEqual([[8, 440]]);
    expect(h.serial.split('\r\n').slice(0, 4)).toEqual(['512', '1', '512', '1']);
  });
  it('F2-US-16.3: Serial.read echo', () => {
    const { h, api } = host();
    const r = compileSketch('void setup(){ Serial.begin(9600); } void loop(){ if (Serial.available() > 0) { char c = Serial.read(); Serial.print(c); } }').start(api);
    r.run(1000, Infinity);
    h.rx.push(97);
    r.run(5000, Infinity);
    expect(h.serial).toBe('a');
  });
  it('F2-US-15.4: an infinite loop without delay yields to the scheduler (deadline respected)', () => {
    const { api } = host();
    const r = compileSketch('void setup(){} void loop(){ int x = 0; while (true) { x++; } }').start(api);
    const t0 = performance.now();
    r.run(1e12, t0 + 50);
    expect(performance.now() - t0).toBeLessThan(500);
  });
  it('F2-US-15.1: missing ";" at the end of line 5 is reported on line 5', () => {
    const e = compileErr('void setup() {\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(13, HIGH)\n  delay(1000);\n}\n');
    expect(e.key).toBe('expected');
    expect(e.line).toBe(5);
  });
  it('F2-US-15.2: unknown identifier digitalWrit on line 7', () => {
    const e = compileErr('void setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  delay(10);\n  digitalWrit(13, HIGH);\n}\n');
    expect([e.key, e.line, e.args[0]]).toEqual(['undeclared', 7, 'digitalWrit']);
  });
  it('F2-US-14.6: unsupported features fail clearly with the line', () => {
    // Interrupts, Wire and SPI are supported since 1.7.0; other calls and libraries still fail with the line.
    expect([compileErr('void setup(){\n analogReadResolution(12);\n} void loop(){}').key, compileErr('void setup(){\n analogReadResolution(12);\n} void loop(){}').line]).toEqual(['unsupported', 2]);
    expect(compileErr('#include <EEPROM.h>\nvoid setup(){} void loop(){}').key).toBe('unsupportedInclude');
    expect(compileErr('String s;\nvoid setup(){} void loop(){}').key).toBe('unsupported');
    expect(compileErr('void setup(){}').key).toBe('noLoop');
    expect(compileErr('Servo s; void setup(){} void loop(){}').key).toBe('needInclude');
  });
});
