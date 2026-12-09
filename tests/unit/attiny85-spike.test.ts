import { describe, expect, it } from 'vitest';
import { AVRIOPort, AVRTimer, CPU, PinState, avrInstruction, timer0Config } from 'avr8js';
import { assemble } from 'avr8js/dist/esm/utils/assembler';

/**
 * ATtiny85 evaluation (ADR 0013): the avr8js core runs 8-pin AVR code once it is given the chip's register map.
 * Data-space addresses are the I/O addresses + 0x20. Interrupt vectors are one word each on this chip.
 */
const TINY_PORTB = { PIN: 0x36, DDR: 0x37, PORT: 0x38, externalInterrupts: [] };
const TINY_TIMER0 = {
  ...timer0Config,
  TCCRA: 0x4a, TCCRB: 0x53, TCNT: 0x52, OCRA: 0x49, OCRB: 0x48, TIMSK: 0x59, TIFR: 0x58,
  ovfInterrupt: 0x05, compAInterrupt: 0x0a, compBInterrupt: 0x0b,
  TOV: 0x02, OCFA: 0x10, OCFB: 0x08, TOIE: 0x02, OCIEA: 0x10, OCIEB: 0x08,
  compPortA: 0x38, compPinA: 0, compPortB: 0x38, compPinB: 1, externalClockPort: 0x38, externalClockPin: 2,
};
const F = 8e6; // internal RC oscillator, the usual setting

function tiny(asm: string) {
  const { bytes, errors } = assemble(asm);
  if (errors.length) throw new Error(errors.join('\n'));
  const flash = new Uint8Array(8192);
  flash.set(bytes);
  const cpu = new CPU(new Uint16Array(flash.buffer), 512 + 0x60);
  const port = new AVRIOPort(cpu, TINY_PORTB as never);
  new AVRTimer(cpu, TINY_TIMER0);
  const edges: number[] = [];
  let last = PinState.Low;
  port.addListener(() => { const s = port.pinState(0); if (s !== last) { last = s; edges.push(cpu.cycles); } });
  const run = (seconds: number) => { const end = cpu.cycles + seconds * F; while (cpu.cycles < end) { avrInstruction(cpu); cpu.tick(); } };
  return { cpu, port, edges, run };
}

describe('ATtiny85 on avr8js (evaluation, ADR 0013)', () => {
  it('GPIO: a busy-loop blink on PB0 toggles with the expected period', () => {
    const t = tiny(`
  sbi 0x17, 0        ; DDRB0 output
loop:
  sbi 0x18, 0
  rcall wait
  cbi 0x18, 0
  rcall wait
  rjmp loop
wait:
  ldi r24, 0
  ldi r25, 0
inner:
  sbiw r24, 1        ; 65536 × 4 cycles
  brne inner
  ret
`);
    t.run(0.3);
    expect(t.edges.length).toBeGreaterThanOrEqual(6);
    const half = (t.edges[3] - t.edges[1]) / 2 / F;
    expect(half).toBeCloseTo((65536 * 4) / F, 3); // ≈ 32.8 ms per half period
  });
  it('Timer0 overflow interrupt with the one-word vector table toggles PB0 every 256 × 64 cycles', () => {
    const t = tiny(`
  rjmp main          ; 0 reset
  reti               ; 1 INT0
  reti               ; 2 PCINT0
  reti               ; 3 TIM1_COMPA
  reti               ; 4 TIM1_OVF
  rjmp isr           ; 5 TIM0_OVF
main:
  sbi 0x17, 0
  ldi r16, 0x03
  out 0x33, r16      ; TCCR0B: clk/64
  ldi r16, 0x02
  out 0x39, r16      ; TIMSK: TOIE0
  sei
idle:
  rjmp idle
isr:
  in r17, 0x18
  ldi r18, 1
  eor r17, r18
  out 0x18, r17
  reti
`);
    t.run(0.05);
    expect(t.edges.length).toBeGreaterThan(20);
    const period = (t.edges[t.edges.length - 1] - t.edges[1]) / (t.edges.length - 2);
    expect(period).toBeCloseTo(256 * 64, -1);
    expect(t.port.pinState(0) === PinState.High || t.port.pinState(0) === PinState.Low).toBe(true);
  });
});
