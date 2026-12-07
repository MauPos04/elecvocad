import { describe, expect, it } from 'vitest';
import { SimEngine } from '../../src/circuits/sim/engine';
import { parseIntelHex, toIntelHex } from '../../src/circuits/mcu/hex';
import { AvrBoard } from '../../src/circuits/mcu/avr-board';
import { ADC_SERIAL_ASM, BLINK_ASM, hexOf } from '../fixtures/avr-programs';
import { doc, part, pin, wire } from './circuit-helpers';

function ledOn13(program: Record<string, string>) {
  const u = part('ev1', 0, 30, { ...program }), r = part('resistor', 0, 10, { ohms: 220 }), l = part('led', 10, 10);
  return { u, l, d: doc([u, r, l], [wire(pin(u, 'D13'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(l, 'a')), wire(pin(l, 'k'), pin(u, 'GND'))]) };
}
/** Run the engine in 16 ms frames and sample the LED brightness per frame. */
function runFrames(e: SimEngine, ms: number, onFrame?: (f: ReturnType<SimEngine['frame']>) => void) {
  for (let t = 0; t < ms; t += 16) { const f = e.frame(16, 1e9); onFrame?.(f); }
}

describe('simulation engine (interpreter path)', () => {
  it('Blink (delay 1000): LED on D13 lights for 1 s and is off for 1 s; 0.5 Hz', () => {
    const { l, d } = ledOn13({ code: 'void setup(){ pinMode(13, OUTPUT); }\nvoid loop(){ digitalWrite(13, HIGH); delay(1000); digitalWrite(13, LOW); delay(1000); }' });
    const e = new SimEngine(d);
    e.traceEnabled = true;
    expect(e.start()).toEqual([]);
    const samples: number[] = [];
    runFrames(e, 4000, (f) => samples.push(f.parts.get(l.id)!.brightness!));
    expect(samples[10]).toBeGreaterThan(0.6); // ~0.16 s: on
    expect(samples[90]).toBeLessThan(0.01); // ~1.45 s: off
    const rises = e.trace.filter(([, p, v]) => p === 13 && v === 1).map(([t]) => t);
    expect(rises.length).toBe(2);
    expect((rises[1] - rises[0]) / 1e6).toBeCloseTo(2, 2);
  });
  it('F2-US-14.4 + 16.2: pot at the centre → analogRead 510–514, ~10 lines per simulated second', () => {
    const u = part('ev1', 0, 30, { code: 'void setup(){ Serial.begin(9600); }\nvoid loop(){ Serial.println(analogRead(A0)); delay(100); }' }), pot = part('pot', 0, 10);
    const d = doc([u, pot], [wire(pin(u, '5V'), pin(pot, 'r')), wire(pin(pot, 'l'), pin(u, 'GND')), wire(pin(pot, 'w'), pin(u, 'A0'))]);
    const e = new SimEngine(d);
    let out = '';
    e.onSerial = (_id, t) => { out += t; };
    e.start();
    runFrames(e, 1000);
    const lines = out.split('\r\n').filter(Boolean).map(Number);
    expect(lines.length).toBeGreaterThanOrEqual(9);
    expect(lines.length).toBeLessThanOrEqual(11);
    for (const v of lines) { expect(v).toBeGreaterThanOrEqual(510); expect(v).toBeLessThanOrEqual(514); }
    e.setLive(pot.id, 'pos', 1);
    out = '';
    runFrames(e, 300);
    expect(out.split('\r\n').filter(Boolean).map(Number).at(-1)).toBe(1023);
    e.setLive(pot.id, 'pos', 0);
    out = '';
    runFrames(e, 300);
    expect(out.split('\r\n').filter(Boolean).map(Number).at(-1)).toBe(0);
  });
  it('F2-US-17.1/17.2: floating INPUT reads LOW with a warning; INPUT_PULLUP + button to GND', () => {
    const u = part('ev1', 0, 30, { code: 'void setup(){ Serial.begin(9600); pinMode(2, INPUT_PULLUP); pinMode(3, INPUT); }\nvoid loop(){ Serial.print(digitalRead(2)); Serial.println(digitalRead(3)); delay(100); }' });
    const b = part('button', 0, 10);
    const d = doc([u, b], [wire(pin(u, 'D2'), pin(b, '1a')), wire(pin(b, '2a'), pin(u, 'GND'))]);
    const e = new SimEngine(d);
    let out = '';
    e.onSerial = (_id, t) => { out += t; };
    e.start();
    runFrames(e, 150);
    expect(out.split('\r\n')[0]).toBe('10');
    expect([...e.runtimeAlerts.values()].some((a) => a.kind === 'floating' && a.pins?.[0] === 'D3')).toBe(true);
    e.press(b.id, true);
    out = '';
    runFrames(e, 250);
    expect(out.split('\r\n').filter(Boolean).at(-1)).toBe('00');
  });
  it('F2-US-11.2/11.3: servo angle and tone frequency reach the parts', () => {
    const u = part('ev1', 0, 30, { code: '#include <Servo.h>\nServo s;\nvoid setup(){ s.attach(9); s.write(90); tone(8, 440); }\nvoid loop(){}' });
    const sv = part('servo', 40, 10), pz = part('piezo', 0, 10);
    const d = doc([u, sv, pz], [wire(pin(sv, 'gnd'), pin(u, 'GND')), wire(pin(sv, 'v'), pin(u, '5V')), wire(pin(sv, 'sig'), pin(u, 'D9')), wire(pin(pz, 'pos'), pin(u, 'D8')), wire(pin(pz, 'neg'), pin(u, 'GND2'))]);
    const e = new SimEngine(d);
    e.start();
    const f = e.frame(50, 1e9);
    expect(f.parts.get(sv.id)!.angle).toBeCloseTo(90, 0);
    expect(f.parts.get(pz.id)!.freq).toBe(440);
  });
  it('F2-US-07.1/.3: LED without resistor on 5 V is damaged for the run, healthy after restart with 220 Ω', () => {
    const u = part('ev1', 0, 30, { code: 'void setup(){} void loop(){}' }), l = part('led', 10, 10);
    const e = new SimEngine(doc([u, l], [wire(pin(u, '5V'), pin(l, 'a')), wire(pin(l, 'k'), pin(u, 'GND'))]));
    e.start();
    const f = e.frame(16, 1e9);
    expect(f.parts.get(l.id)!.damaged).toBe(true);
    expect(f.alerts.some((a) => a.kind === 'ledDamaged')).toBe(true);
    const { l: l2, d } = ledOn13({ code: 'void setup(){ pinMode(13, OUTPUT); digitalWrite(13, HIGH); } void loop(){}' });
    const e2 = new SimEngine(d);
    e2.start();
    expect(e2.frame(16, 1e9).parts.get(l2.id)!.damaged).toBeFalsy();
  });
  it('PWM analogWrite(9,127) averages to ~50 % LED brightness', () => {
    const u = part('ev1', 0, 30, { code: 'void setup(){ analogWrite(9, 127); } void loop(){}' }), r = part('resistor', 0, 10, { ohms: 150 }), l = part('led', 10, 10);
    const e = new SimEngine(doc([u, r, l], [wire(pin(u, 'D9'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(l, 'a')), wire(pin(l, 'k'), pin(u, 'GND'))]));
    e.start();
    const f = e.frame(16, 1e9);
    const full = 3 / 152 / 0.02; // brightness at 100 % duty
    expect(f.parts.get(l.id)!.brightness!).toBeCloseTo((127 / 255) * Math.min(1, full), 2);
  });
  it('compile errors are returned by start() and the simulation does not run', () => {
    const { d } = ledOn13({ code: 'void setup(){\n  pinMode(13, OUTPUT)\n}\nvoid loop(){}' });
    const errs = new SimEngine(d).start();
    expect(errs[0]).toMatchObject({ kind: 'compile', key: 'expected', line: 2 });
  });
});

describe('avr8js path (.hex)', () => {
  it('Intel HEX round-trip and checksum validation', () => {
    const bytes = new Uint8Array([1, 2, 3, 250, 251, 252, 253, 254, 255, 0, 9, 8, 7, 6, 5, 4, 3]);
    expect(parseIntelHex(toIntelHex(bytes)).slice(0, bytes.length)).toEqual(bytes);
    expect(() => parseIntelHex(':0300000001020304\n')).toThrow();
  });
  it('runs an assembled Blink and toggles pin 13 every ~0.49 s', () => {
    const board = new AvrBoard(hexOf(BLINK_ASM));
    const changes: number[] = [];
    let last = -1;
    board.onChunk = () => { const lv = board.drives[13].level; if (board.drives[13].mode === 'out' && lv !== last) { changes.push(board.nowUs); last = lv; } };
    board.run(2.1e6, Infinity);
    expect(changes.length).toBeGreaterThanOrEqual(4);
    const half = (changes[3] - changes[1]) / 2 / 1e6;
    expect(half).toBeGreaterThan(0.48);
    expect(half).toBeLessThan(0.5);
  });
  it('drives the circuit: LED on D13 lights from the .hex program', () => {
    const { l, d } = ledOn13({ program: 'hex', hex: hexOf(BLINK_ASM) });
    const e = new SimEngine(d);
    expect(e.start()).toEqual([]);
    const s: number[] = [];
    runFrames(e, 1200, (f) => s.push(f.parts.get(l.id)!.brightness!));
    expect(Math.max(...s)).toBeGreaterThan(0.6);
    expect(Math.min(...s)).toBeLessThan(0.01);
  });
  it('ADC and USART: pot voltage on A0 comes back over serial', () => {
    const u = part('ev1', 0, 30, { program: 'hex', hex: hexOf(ADC_SERIAL_ASM) }), pot = part('pot', 0, 10);
    const d = doc([u, pot], [wire(pin(u, '5V'), pin(pot, 'r')), wire(pin(pot, 'l'), pin(u, 'GND')), wire(pin(pot, 'w'), pin(u, 'A0'))]);
    const e = new SimEngine(d);
    const bytes: number[] = [];
    e.onSerial = (_id, t) => { for (const c of t) bytes.push(c.charCodeAt(0)); };
    expect(e.start()).toEqual([]);
    runFrames(e, 100);
    expect(bytes.length).toBeGreaterThan(5);
    expect(Math.abs(bytes.at(-1)! - 128)).toBeLessThanOrEqual(1);
  });
  it('rejects an invalid .hex with an error instead of crashing', () => {
    const { d } = ledOn13({ program: 'hex', hex: 'not a hex file' });
    expect(new SimEngine(d).start()[0].kind).toBe('hex');
  });
});
