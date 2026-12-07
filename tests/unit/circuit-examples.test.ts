import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../../src/circuits/examples';
import { SimEngine } from '../../src/circuits/sim/engine';
import { evaluateCircuit } from '../../src/circuits/sim/circuit';
import { defaultBlocks, generateFromState } from '../../src/circuits/ui/blocks';
import { doc, part, pin, wire } from './circuit-helpers';
import type { CircuitDoc } from '../../src/circuits/model';

const run = (d: CircuitDoc, ms: number) => {
  const e = new SimEngine(d);
  e.traceEnabled = true;
  const errs = e.start();
  const kinds = new Set<string>();
  for (let t = 0; t < ms; t += 16) for (const a of e.frame(16, 1e9).alerts) kinds.add(a.kind);
  return { e, errs, kinds };
};

describe('own examples (F2-US-21.1)', () => {
  for (const ex of EXAMPLES) {
    it(`${ex.id}: simulates without compile errors or alerts`, () => {
      const { errs, kinds } = run(ex.build(), 3000);
      expect(errs).toEqual([]);
      expect([...kinds]).toEqual([]);
    });
  }
  it('there are ≥ 6 board examples and ≥ 2 without code', () => {
    const withBoard = EXAMPLES.filter((x) => x.build().parts.some((p) => p.type === 'ev1'));
    expect(withBoard.length).toBeGreaterThanOrEqual(6);
    expect(EXAMPLES.length - withBoard.length).toBeGreaterThanOrEqual(2);
  });
});

describe('blocks (F2-US-18.2 / 18.4)', () => {
  const board = (code: string) => {
    const u = part('ev1', 0, 30, { code, program: 'code' }), r = part('resistor', 0, 10, { ohms: 220 }), l = part('led', 10, 10);
    return doc([u, r, l], [wire(pin(u, 'D13'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(l, 'a')), wire(pin(l, 'k'), pin(u, 'GND'))]);
  };
  it('default block program generates C++ that compiles and blinks pin 13 at 1.00 Hz', () => {
    const code = generateFromState(defaultBlocks());
    expect(code).toContain('pinMode(13, OUTPUT);');
    expect(code).toContain('delay(500);');
    const { e, errs } = run(board(code), 10_500);
    expect(errs).toEqual([]);
    const rises = e.trace.filter(([, p, v]) => p === 13 && v === 1).map(([t]) => t);
    expect(rises.length).toBeGreaterThanOrEqual(10);
    const period = (rises.at(-1)! - rises[0]) / (rises.length - 1) / 1e6;
    expect(Math.abs(period - 1)).toBeLessThan(0.02);
  });
  it('trace of the generated C++ equals the hand-written text program for 10 s', () => {
    const text = 'void setup() {\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(500);\n  digitalWrite(13, LOW);\n  delay(500);\n}\n';
    const a = run(board(generateFromState(defaultBlocks())), 10_000).e.trace;
    const b = run(board(text), 10_000).e.trace;
    expect(a).toEqual(b);
  });
  it('generates servo, serial, analog read, if/else, repeat and variables', () => {
    const blk = (type: string, extra: Record<string, unknown> = {}) => ({ block: { type, ...extra } });
    const n = (v: number) => blk('math_number', { fields: { NUM: v } });
    const vget = () => blk('variables_get', { fields: { VAR: { id: 'v1' } } });
    const print = blk('ev_serial_print', { fields: { NL: true }, inputs: { VALUE: vget() } });
    const repeat = blk('controls_repeat_ext', { inputs: { TIMES: n(3), DO: print } });
    const servo = blk('ev_servo', { fields: { PIN: '9' }, inputs: { ANGLE: n(180) } });
    const cond = blk('logic_compare', { fields: { OP: 'GT' }, inputs: { A: vget(), B: n(512) } });
    const ifElse = blk('controls_if', { extraState: { hasElse: true }, inputs: { IF0: cond, DO0: servo, ELSE: repeat } });
    const set = blk('variables_set', { fields: { VAR: { id: 'v1' } }, inputs: { VALUE: blk('ev_analog_read', { fields: { PIN: 'A0' } }) }, next: ifElse });
    const state = { blocks: { languageVersion: 0, blocks: [{ type: 'ev_program', x: 0, y: 0, inputs: { LOOP: set } }] }, variables: [{ name: 'lectura', id: 'v1' }] };
    const code = generateFromState(state);
    for (const s of ['#include <Servo.h>', 'Servo servo_9;', 'servo_9.attach(9);', 'Serial.begin(9600);', 'long lectura = 0;', 'lectura = analogRead(A0);', 'if (lectura > 512) {', '} else {', 'for (int i = 0; i < 3; i++) {', 'Serial.println(lectura);', 'servo_9.write(180);'])
      expect(code).toContain(s);
    const { errs } = run(board(code), 200);
    expect(errs).toEqual([]);
  });
});

describe('performance (F2-US-23.1 / 23.4)', () => {
  it('50 parts + 80 wires: DC solve ≤ 100 ms', () => {
    const parts = [], wires = [];
    for (let i = 0; i < 25; i++) {
      const r = part('resistor', i * 6, 0, { ohms: 220 + i }), l = part('led', i * 6, 4);
      parts.push(r, l);
    }
    const bat = part('battery9v', -10, 0);
    parts.push(bat);
    for (let i = 0; i < 25; i++) {
      const r = parts[2 * i], l = parts[2 * i + 1];
      wires.push(wire(pin(bat, 'pos'), pin(r, 'p1')), wire(pin(r, 'p2'), pin(l, 'a')), wire(pin(l, 'k'), pin(bat, 'neg')));
      if (wires.length >= 80) break;
    }
    const d = doc(parts, wires);
    evaluateCircuit(d);
    const t0 = performance.now();
    const r = evaluateCircuit(d);
    const dt = performance.now() - t0;
    expect(r.parts.size).toBeGreaterThan(40);
    expect(dt).toBeLessThan(100);
  });
});
