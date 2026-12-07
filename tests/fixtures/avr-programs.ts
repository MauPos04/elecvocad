/** Test programs for the avr8js path, written in AVR assembly for this project (no third-party code). */
import { assemble } from 'avr8js/dist/esm/utils/assembler';
import { toIntelHex } from '../../src/circuits/mcu/hex';

/** Blink on PB5 (D13): ~0.49 s on / ~0.49 s off at 16 MHz. */
export const BLINK_ASM = `
  ldi r16, 0x20
  out 0x04, r16      ; DDRB: PB5 output
loop:
  sbi 0x05, 5        ; PORTB5 high
  rcall wait
  cbi 0x05, 5        ; PORTB5 low
  rcall wait
  rjmp loop
wait:
  ldi r20, 30
outer:
  ldi r24, 0
  ldi r25, 0
inner:
  sbiw r24, 1
  brne inner
  dec r20
  brne outer
  ret
`;

/** Reads ADC0 (left adjusted) and sends ADCH over USART at 9600 baud, forever. */
export const ADC_SERIAL_ASM = `
  ldi r16, 103
  sts 0xC4, r16      ; UBRR0L
  ldi r16, 0x08
  sts 0xC1, r16      ; UCSR0B: TXEN0
  ldi r16, 0x06
  sts 0xC2, r16      ; UCSR0C: 8N1
  ldi r16, 0x60
  sts 0x7C, r16      ; ADMUX: AVcc, left adjust, channel 0
again:
  ldi r16, 0xC7
  sts 0x7A, r16      ; ADCSRA: enable + start, prescaler 128
busy:
  lds r17, 0x7A
  sbrc r17, 6        ; wait until ADSC clears
  rjmp busy
  lds r18, 0x79      ; ADCH
txwait:
  lds r17, 0xC0
  sbrs r17, 5        ; UDRE0
  rjmp txwait
  sts 0xC6, r18      ; UDR0
  rjmp again
`;

export function hexOf(asm: string): string {
  const { bytes, errors } = assemble(asm);
  if (errors.length) throw new Error(errors.join('\n'));
  return toIntelHex(bytes);
}
