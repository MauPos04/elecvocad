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
];
