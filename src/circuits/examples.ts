/** Own starter examples (layouts and code written for this project). */
import { CATALOG, pinWorld } from './catalog';
import type { CircuitDoc, CPart, CWire, PartType, Pt, Rot } from './model';
import { newId } from './model';
import type { CKey } from './i18n';
import { getLang } from '../core/lang';

/** Example sketches in Spanish (default UI language). */
export const SKETCHES_ES = {
  blink: `// Parpadeo: el LED del pin 13 se enciende 1 s y se apaga 1 s.
void setup() {
  pinMode(13, OUTPUT);
}

void loop() {
  digitalWrite(13, HIGH);
  delay(1000);
  digitalWrite(13, LOW);
  delay(1000);
}
`,
  traffic: `// Semáforo: verde, amarillo y rojo en los pines 10, 11 y 12.
const int VERDE = 10;
const int AMARILLO = 11;
const int ROJO = 12;

void encender(int pin, int ms) {
  digitalWrite(pin, HIGH);
  delay(ms);
  digitalWrite(pin, LOW);
}

void setup() {
  pinMode(VERDE, OUTPUT);
  pinMode(AMARILLO, OUTPUT);
  pinMode(ROJO, OUTPUT);
}

void loop() {
  encender(VERDE, 3000);
  encender(AMARILLO, 1000);
  encender(ROJO, 3000);
}
`,
  button: `// Pulsador en el pin 2 (con resistencia interna de pull-up) que enciende el LED del pin 13.
void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int pulsado = digitalRead(2) == LOW;
  digitalWrite(13, pulsado ? HIGH : LOW);
  delay(10);
}
`,
  pot: `// El potenciómetro (A0) regula el brillo del LED del pin 9 y se muestra en el monitor serie.
void setup() {
  Serial.begin(9600);
}

void loop() {
  int lectura = analogRead(A0);
  analogWrite(9, lectura / 4);
  Serial.println(lectura);
  delay(100);
}
`,
  servo: `// El servo del pin 9 barre de 0° a 180° y vuelve.
#include <Servo.h>

Servo brazo;

void setup() {
  brazo.attach(9);
}

void loop() {
  for (int a = 0; a <= 180; a += 10) {
    brazo.write(a);
    delay(60);
  }
  for (int a = 180; a >= 0; a -= 10) {
    brazo.write(a);
    delay(60);
  }
}
`,
  melody: `// Melodía corta en el zumbador del pin 8.
int notas[] = {262, 294, 330, 349, 392, 440, 494, 523};

void setup() {
}

void loop() {
  for (int i = 0; i < 8; i++) {
    tone(8, notas[i], 200);
    delay(250);
  }
  noTone(8);
  delay(1000);
}
`,
  rc: `// Carga y descarga de un capacitor: el pin 9 cambia cada 2,5 s.
// En el osciloscopio, CH1 es el capacitor y CH2 el pin. τ = R·C = 10 kΩ · 100 µF = 1 s.
void setup() {
  pinMode(9, OUTPUT);
}

void loop() {
  digitalWrite(9, HIGH);
  delay(2500);
  digitalWrite(9, LOW);
  delay(2500);
}
`,
  transistor: `// Transistor como interruptor: el pin 13 enciende el transistor NPN a través de 1 kΩ,
// y el transistor deja pasar la corriente del LED, que no sale del pin.
void setup() {
  pinMode(13, OUTPUT);
}

void loop() {
  digitalWrite(13, HIGH);
  delay(1000);
  digitalWrite(13, LOW);
  delay(1000);
}
`,
  empty: `void setup() {
  // se ejecuta una vez al iniciar
}

void loop() {
  // se repite sin parar
}
`,
};

type SketchKey = keyof typeof SKETCHES_ES;

/** The same sketches with English comments and identifiers (same behaviour, line for line). */
export const SKETCHES_EN: Record<SketchKey, string> = {
  blink: `// Blink: the LED on pin 13 turns on for 1 s and off for 1 s.
void setup() {
  pinMode(13, OUTPUT);
}

void loop() {
  digitalWrite(13, HIGH);
  delay(1000);
  digitalWrite(13, LOW);
  delay(1000);
}
`,
  traffic: `// Traffic light: green, yellow and red on pins 10, 11 and 12.
const int GREEN = 10;
const int YELLOW = 11;
const int RED = 12;

void turnOn(int pin, int ms) {
  digitalWrite(pin, HIGH);
  delay(ms);
  digitalWrite(pin, LOW);
}

void setup() {
  pinMode(GREEN, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(RED, OUTPUT);
}

void loop() {
  turnOn(GREEN, 3000);
  turnOn(YELLOW, 1000);
  turnOn(RED, 3000);
}
`,
  button: `// Push button on pin 2 (with the internal pull-up resistor) that turns on the LED on pin 13.
void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int pressed = digitalRead(2) == LOW;
  digitalWrite(13, pressed ? HIGH : LOW);
  delay(10);
}
`,
  pot: `// The potentiometer (A0) sets the brightness of the LED on pin 9 and is shown in the serial monitor.
void setup() {
  Serial.begin(9600);
}

void loop() {
  int reading = analogRead(A0);
  analogWrite(9, reading / 4);
  Serial.println(reading);
  delay(100);
}
`,
  servo: `// The servo on pin 9 sweeps from 0° to 180° and back.
#include <Servo.h>

Servo arm;

void setup() {
  arm.attach(9);
}

void loop() {
  for (int a = 0; a <= 180; a += 10) {
    arm.write(a);
    delay(60);
  }
  for (int a = 180; a >= 0; a -= 10) {
    arm.write(a);
    delay(60);
  }
}
`,
  melody: `// Short melody on the buzzer on pin 8.
int notes[] = {262, 294, 330, 349, 392, 440, 494, 523};

void setup() {
}

void loop() {
  for (int i = 0; i < 8; i++) {
    tone(8, notes[i], 200);
    delay(250);
  }
  noTone(8);
  delay(1000);
}
`,
  rc: `// Capacitor charging and discharging: pin 9 toggles every 2.5 s.
// On the oscilloscope, CH1 is the capacitor and CH2 the pin. τ = R·C = 10 kΩ · 100 µF = 1 s.
void setup() {
  pinMode(9, OUTPUT);
}

void loop() {
  digitalWrite(9, HIGH);
  delay(2500);
  digitalWrite(9, LOW);
  delay(2500);
}
`,
  transistor: `// Transistor as a switch: pin 13 turns the NPN transistor on through 1 kΩ,
// and the transistor carries the LED current, which does not come out of the pin.
void setup() {
  pinMode(13, OUTPUT);
}

void loop() {
  digitalWrite(13, HIGH);
  delay(1000);
  digitalWrite(13, LOW);
  delay(1000);
}
`,
  empty: `void setup() {
  // runs once at start
}

void loop() {
  // runs over and over
}
`,
};

/** Example sketches in the current UI language. */
export function sketches(): Record<SketchKey, string> { return getLang() === 'en' ? SKETCHES_EN : SKETCHES_ES; }

class B {
  parts: CPart[] = [];
  wires: CWire[] = [];
  add(type: PartType, x: number, y: number, props: CPart['props'] = {}, rot: Rot = 0): CPart {
    const p: CPart = { id: newId('p'), type, x, y, rot, props: { ...CATALOG[type].defaults, ...props } };
    this.parts.push(p);
    return p;
  }
  pin(p: CPart, id: string): Pt { return pinWorld(p, CATALOG[p.type].pins.find((x) => x.id === id)!); }
  wire(a: Pt, b: Pt, color: number, bends: Pt[] = []) { this.wires.push({ id: newId('w'), a, b, bends, color }); }
  /** LED with its resistor to the bottom − rail: anode column c (row e), cathode c+1. */
  ledCell(c: number, color: string, ohms: number) {
    this.add('led', c, 7, { color });
    this.wire([c + 1, 6], [c + 1, 9], 9);
    this.add('resistor', c + 1, 12, { ohms }, 90);
  }
  doc(): CircuitDoc { return { v: 1, parts: this.parts, wires: this.wires }; }
}

const UNO_X = 2, UNO_Y = 22;
function withBoard(code: string) {
  const b = new B();
  b.add('breadboard_half', 0, 0);
  const u = b.add('ev1', UNO_X, UNO_Y, { code, program: 'code' });
  b.wire(b.pin(u, 'GND'), [12, 16], 0, [[11, 19]]);
  return { b, u };
}

export const EXAMPLES: { id: string; name: CKey; build: () => CircuitDoc }[] = [
  { id: 'led', name: 'ex_led', build: () => {
    const b = new B();
    b.add('breadboard_half', 0, 0);
    b.ledCell(10, 'red', 470);
    const bat = b.add('battery9v', 36, 10);
    b.wire(b.pin(bat, 'pos'), [10, 5], 1, [[36, 5]]);
    b.wire(b.pin(bat, 'neg'), [18, 16], 0, [[38, 18], [18, 18]]);
    return b.doc();
  } },
  { id: 'series', name: 'ex_series', build: () => {
    const b = new B();
    b.add('breadboard_half', 0, 0);
    b.add('resistor', 5, 3, { ohms: 1000 });
    b.add('resistor', 9, 4, { ohms: 2000 });
    const bat = b.add('battery9v', 36, 10);
    const m = b.add('multimeter', 36, 30, { mode: 'V' });
    b.wire(b.pin(bat, 'pos'), [5, 5], 1, [[36, 2], [5, 2]]);
    b.wire(b.pin(bat, 'neg'), [13, 5], 0, [[38, 16], [14, 16], [14, 8]]);
    b.wire(b.pin(m, 'pos'), [9, 7], 1, [[36, 20], [9, 20]]);
    b.wire(b.pin(m, 'com'), [13, 7], 0, [[41, 21], [13, 21]]);
    return b.doc();
  } },
  { id: 'blink', name: 'ex_blink', build: () => {
    const { b, u } = withBoard(sketches().blink);
    b.ledCell(10, 'red', 220);
    b.wire(b.pin(u, 'D13'), [10, 5], 4, [[12, 18], [10, 18]]);
    return b.doc();
  } },
  { id: 'traffic', name: 'ex_traffic', build: () => {
    const { b, u } = withBoard(sketches().traffic);
    b.ledCell(16, 'green', 220); b.ledCell(20, 'yellow', 220); b.ledCell(26, 'red', 220);
    b.wire(b.pin(u, 'D10'), [16, 5], 4, [[15, 20], [17.5, 20], [17.5, 14.5], [16, 14.5]]);
    b.wire(b.pin(u, 'D11'), [20, 5], 2, [[14, 19], [19.5, 19], [19.5, 14.5], [20, 14.5]]);
    b.wire(b.pin(u, 'D12'), [26, 5], 1, [[13, 18.5], [25.5, 18.5], [25.5, 14.5], [26, 14.5]]);
    return b.doc();
  } },
  { id: 'button', name: 'ex_button', build: () => {
    const { b, u } = withBoard(sketches().button);
    b.ledCell(10, 'red', 220);
    b.add('button', 20, 7);
    b.wire(b.pin(u, 'D13'), [10, 5], 4, [[12, 18], [10, 18]]);
    b.wire(b.pin(u, 'D2'), [20, 4], 5, [[24, 19], [20, 19]]);
    b.wire([22, 11], [22, 16], 0);
    return b.doc();
  } },
  { id: 'pot', name: 'ex_pot', build: () => {
    const { b, u } = withBoard(sketches().pot);
    b.ledCell(10, 'green', 220);
    b.add('pot', 20, 3);
    b.wire(b.pin(u, 'D9'), [10, 5], 4, [[16, 19], [10, 19]]);
    b.wire([20, 5], [20, 16], 0, [[19, 8], [19, 15]]);
    b.wire([22, 5], [22, 0], 1);
    b.wire(b.pin(u, '5V'), [26, 0], 1, [[13, 44], [32, 44], [32, -2], [26, -2]]);
    b.wire(b.pin(u, 'A0'), [21, 6], 3, [[19, 45], [33, 45], [33, 6]]);
    return b.doc();
  } },
  { id: 'servo', name: 'ex_servo', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().servo, program: 'code' });
    const s = b.add('servo', 36, 14);
    b.wire(b.pin(u, 'GND'), b.pin(s, 'gnd'), 0, [[11, 13]]);
    b.wire(b.pin(u, '5V'), b.pin(s, 'v'), 1, [[13, 44], [34, 44], [34, 14]]);
    b.wire(b.pin(u, 'D9'), b.pin(s, 'sig'), 2, [[16, 15]]);
    return b.doc();
  } },
  { id: 'melody', name: 'ex_melody', build: () => {
    const { b, u } = withBoard(sketches().melody);
    b.add('piezo', 20, 7);
    b.wire(b.pin(u, 'D8'), [20, 5], 4, [[17, 19], [19, 19], [19, 8.5], [20, 8.5]]);
    b.wire([22, 6], [22, 16], 0, [[23, 8], [23, 15]]);
    return b.doc();
  } },
  { id: 'rc', name: 'ex_rc', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().rc, program: 'code' });
    const r = b.add('resistor', 16, 19, { ohms: 10000 }, 270);
    const c = b.add('capacitor', 16, 13, { farads: 100e-6 }, 270);
    const sc = b.add('scope', 24, 9, { tdiv: 0.5 });
    b.wire(b.pin(u, 'D9'), b.pin(r, 'p1'), 4);
    b.wire(b.pin(r, 'p2'), b.pin(c, 'p1'), 4);
    b.wire(b.pin(c, 'p2'), b.pin(u, 'GND'), 0, [[16, 9], [11, 9]]);
    b.wire(b.pin(sc, 'ch1'), b.pin(c, 'p1'), 5, [[24, 13]]);
    b.wire(b.pin(sc, 'ch2'), b.pin(r, 'p1'), 3, [[28, 19]]);
    b.wire(b.pin(sc, 'gnd'), b.pin(u, 'GND2'), 0, [[32, 44], [14, 44]]);
    return b.doc();
  } },
  { id: 'transistor', name: 'ex_transistor', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().transistor, program: 'code' });
    const rb = b.add('resistor', 12, 20, { ohms: 1000 }, 270);
    const q = b.add('npn', 11, 13);
    const led = b.add('led', 18, 13, { color: 'red' }, 180);
    const rc = b.add('resistor', 18, 7, { ohms: 220 }, 90);
    b.wire(b.pin(u, 'D13'), b.pin(rb, 'p1'), 4);
    b.wire(b.pin(rb, 'p2'), b.pin(q, 'b'), 4);
    b.wire(b.pin(q, 'e'), b.pin(u, 'GND'), 0);
    b.wire(b.pin(q, 'c'), b.pin(led, 'k'), 6);
    b.wire(b.pin(rc, 'p2'), b.pin(led, 'a'), 1);
    b.wire(b.pin(rc, 'p1'), b.pin(u, '5V'), 1, [[18, 5], [31, 5], [31, 44], [13, 44]]);
    return b.doc();
  } },
  { id: 'filter', name: 'ex_filter', build: () => signalLoop('resistor', { ohms: 1000 }, { farads: 100e-9 }, { wave: 'sine', freq: 1000, amp: 2, offset: 0 }, 200e-6) },
  { id: 'rlc', name: 'ex_rlc', build: () => signalLoop('inductor', { henries: 0.1 }, { farads: 100e-9 }, { wave: 'square', freq: 50, amp: 2.5, offset: 2.5 }, 1e-3) },
];

/** Generator → series part → capacitor to COM, with a 2-channel oscilloscope on the input and on the capacitor. */
function signalLoop(series: PartType, sProps: CPart['props'], cProps: CPart['props'], gen: CPart['props'], tdiv: number): CircuitDoc {
  const b = new B();
  const g = b.add('funcgen', 0, 10, gen);
  const r = b.add(series, 10, 11, sProps);
  const c = b.add('capacitor', 16, 11, cProps, 90);
  const sc = b.add('scope', 24, 8, { tdiv });
  b.wire(b.pin(g, 'pos'), b.pin(r, 'p1'), 1, [[3, 11]]);
  b.wire(b.pin(r, 'p2'), b.pin(c, 'p1'), 1);
  b.wire(b.pin(g, 'neg'), b.pin(c, 'p2'), 0, [[0, 16], [16, 16]]);
  b.wire(b.pin(sc, 'ch1'), b.pin(r, 'p1'), 5, [[24, 8.5], [10, 8.5]]);
  b.wire(b.pin(sc, 'ch2'), b.pin(c, 'p1'), 3, [[28, 9.5], [16, 9.5]]);
  b.wire(b.pin(sc, 'gnd'), b.pin(g, 'neg'), 0, [[32, 18], [-2, 18], [-2, 10]]);
  return b.doc();
}
