/**
 * Beginner tutorials (own texts and layouts): each one loads a small circuit, lists a few steps to try and has a
 * goal that the simulation checks (the LED lights, the meter reads 6 V, the board prints «pulsado»…).
 * Tutorial 1 leaves one wire out on purpose: drawing it is the first exercise.
 */
import { CATALOG, pinsOf, pinWorld } from './catalog';
import type { CircuitDoc, CPart, CWire, PartType, Pt } from './model';
import { newId } from './model';
import type { PartState } from './sim/circuit';
import { getLang } from '../core/lang';

type L = { es: string; en: string };
export interface TutorialCtx { doc: CircuitDoc; parts: ReadonlyMap<string, PartState>; serial: string }
export interface Tutorial {
  id: string;
  title: L;
  /** What the learner should achieve; checked on every simulation frame. */
  goal: L;
  steps: { es: string[]; en: string[] };
  build(): CircuitDoc;
  /** `mem` keeps facts seen in earlier frames (e.g. «the LED was on», «the LED was off»). */
  check(ctx: TutorialCtx, mem: Record<string, boolean>): boolean;
}

class T {
  parts: CPart[] = [];
  wires: CWire[] = [];
  add(type: PartType, x: number, y: number, props: CPart['props'] = {}): CPart {
    const p: CPart = { id: newId('p'), type, x, y, rot: 0, props: { ...CATALOG[type].defaults, ...props } };
    this.parts.push(p);
    return p;
  }
  pin(p: CPart, id: string): Pt { return pinWorld(p, pinsOf(p).find((x) => x.id === id)!); }
  wire(a: Pt, b: Pt, color: number, bends: Pt[] = []) { this.wires.push({ id: newId('w'), a, b, bends, color }); }
  doc(): CircuitDoc { return { v: 1, parts: this.parts, wires: this.wires }; }
}

const ledLit = (ctx: TutorialCtx) => ctx.doc.parts.some((p) => p.type === 'led' && (ctx.parts.get(p.id)?.brightness ?? 0) > 0.2);

const BLINK = {
  es: `// Tu primer programa: el LED del pin 13 se enciende y se apaga.
void setup() {
  pinMode(13, OUTPUT);     // el pin 13 será una salida
}

void loop() {
  digitalWrite(13, HIGH);  // enciende el LED
  delay(1000);             // espera 1000 ms (1 segundo)
  digitalWrite(13, LOW);   // apaga el LED
  delay(1000);
}
`,
  en: `// Your first program: the LED on pin 13 turns on and off.
void setup() {
  pinMode(13, OUTPUT);     // pin 13 is an output
}

void loop() {
  digitalWrite(13, HIGH);  // LED on
  delay(1000);             // wait 1000 ms (1 second)
  digitalWrite(13, LOW);   // LED off
  delay(1000);
}
`,
};
const READ_BUTTON = {
  es: `// Lee un pulsador: el pin 2 usa la resistencia interna (INPUT_PULLUP).
// Suelto se lee HIGH; pulsado une el pin con GND y se lee LOW.
int antes = HIGH;

void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(13, OUTPUT);
  Serial.begin(9600);
  Serial.println("Listo");
}

void loop() {
  int ahora = digitalRead(2);
  if (ahora != antes) {
    if (ahora == LOW) Serial.println("pulsado");
    else Serial.println("suelto");
    antes = ahora;
  }
  digitalWrite(13, ahora == LOW ? HIGH : LOW);
  delay(20);
}
`,
  en: `// Read a push button: pin 2 uses the internal resistor (INPUT_PULLUP).
// Released reads HIGH; pressed joins the pin to GND and reads LOW.
int before = HIGH;

void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(13, OUTPUT);
  Serial.begin(9600);
  Serial.println("Ready");
}

void loop() {
  int now = digitalRead(2);
  if (now != before) {
    if (now == LOW) Serial.println("pressed");
    else Serial.println("released");
    before = now;
  }
  digitalWrite(13, now == LOW ? HIGH : LOW);
  delay(20);
}
`,
};
const lang = () => (getLang() === 'en' ? 'en' : 'es');

export const TUTORIALS: Tutorial[] = [
  {
    id: 'first-led',
    title: { es: '1. Tu primer LED', en: '1. Your first LED' },
    goal: { es: 'Que el LED se encienda', en: 'Light the LED' },
    steps: {
      es: [
        'Mira el circuito: una pila de 9 V, una resistencia de 470 Ω y un LED rojo. La corriente sale por el + de la pila y debe volver por el −.',
        'Falta un cable. Haz clic (o toca) en la patita derecha del LED, el cátodo (−), y después en el borne − de la pila: aparece el cable.',
        'Pulsa ▶ Iniciar. Si el LED se enciende, el circuito está cerrado.',
        'Detén la simulación, toca la resistencia y prueba 220 Ω: el LED brilla más. Con 47 Ω verás un aviso: demasiada corriente.',
        'Reto: gira el LED (selecciónalo y pulsa R dos veces). ¿Por qué ya no enciende? Un LED solo conduce en un sentido.',
      ],
      en: [
        'Look at the circuit: a 9 V battery, a 470 Ω resistor and a red LED. Current leaves the + of the battery and must come back to the −.',
        'One wire is missing. Click (or tap) the right leg of the LED, the cathode (−), and then the − terminal of the battery: the wire appears.',
        'Press ▶ Start. If the LED lights, the circuit is closed.',
        'Stop the simulation, touch the resistor and try 220 Ω: the LED gets brighter. With 47 Ω you get a warning: too much current.',
        'Challenge: turn the LED around (select it and press R twice). Why does it stay dark? An LED only conducts one way.',
      ],
    },
    build() {
      const t = new T();
      const bat = t.add('battery9v', 0, 12), r = t.add('resistor', 4, 4, { ohms: 470 }), led = t.add('led', 10, 4, { color: 'red' });
      t.wire(t.pin(bat, 'pos'), t.pin(r, 'p1'), 1, [[0, 4]]);
      t.wire(t.pin(r, 'p2'), t.pin(led, 'a'), 1);
      return t.doc();
    },
    check: ledLit,
  },
  {
    id: 'push-button',
    title: { es: '2. Un pulsador abre y cierra el circuito', en: '2. A push button opens and closes the circuit' },
    goal: { es: 'Encender el LED manteniendo el pulsador', en: 'Light the LED by holding the button' },
    steps: {
      es: [
        'El pulsador está en serie con la resistencia y el LED: si está suelto, el circuito queda abierto.',
        'Pulsa ▶ Iniciar. El LED está apagado: no pasa corriente.',
        'Mantén pulsado el botón con el ratón o el dedo: el circuito se cierra y el LED se enciende.',
        'Suelta: se apaga. Así funciona el timbre de una casa.',
        'Reto: con la simulación detenida, añade un segundo pulsador en serie. ¿Hace falta pulsar los dos? (función Y)',
      ],
      en: [
        'The button is in series with the resistor and the LED: released, the circuit is open.',
        'Press ▶ Start. The LED is off: no current flows.',
        'Hold the button with the mouse or your finger: the circuit closes and the LED lights.',
        'Release it: the LED goes off. That is how a doorbell works.',
        'Challenge: with the simulation stopped, add a second button in series. Do you need to press both? (AND function)',
      ],
    },
    build() {
      const t = new T();
      const bat = t.add('battery9v', 0, 12), btn = t.add('button', 4, 4), r = t.add('resistor', 8, 4, { ohms: 470 }), led = t.add('led', 14, 4, { color: 'green' });
      t.wire(t.pin(bat, 'pos'), t.pin(btn, '1a'), 1, [[0, 4]]);
      t.wire(t.pin(btn, '2a'), t.pin(r, 'p1'), 1);
      t.wire(t.pin(r, 'p2'), t.pin(led, 'a'), 1);
      t.wire(t.pin(led, 'k'), t.pin(bat, 'neg'), 0, [[15, 14], [2, 14]]);
      return t.doc();
    },
    check: ledLit,
  },
  {
    id: 'multimeter',
    title: { es: '3. Mide la tensión con el multímetro', en: '3. Measure voltage with the multimeter' },
    goal: { es: 'Leer unos 6 V en el multímetro', en: 'Read about 6 V on the multimeter' },
    steps: {
      es: [
        'Dos resistencias en serie (1 kΩ y 2 kΩ) reparten los 9 V de la pila: es un divisor de tensión.',
        'El multímetro está en modo V con sus puntas en los extremos de la resistencia de 2 kΩ.',
        'Pulsa ▶ Iniciar y lee la pantalla: unos 6 V, porque 9 V × 2 kΩ / (1 kΩ + 2 kΩ) = 6 V.',
        'Detén, cambia la de 2 kΩ por 1 kΩ y vuelve a medir: ahora la mitad, 4,5 V.',
        'Reto: pon el multímetro en modo A y conéctalo en serie para medir la corriente (unos 3 mA).',
      ],
      en: [
        'Two resistors in series (1 kΩ and 2 kΩ) share the 9 V of the battery: a voltage divider.',
        'The multimeter is in V mode with its probes across the 2 kΩ resistor.',
        'Press ▶ Start and read the display: about 6 V, because 9 V × 2 kΩ / (1 kΩ + 2 kΩ) = 6 V.',
        'Stop, change the 2 kΩ resistor to 1 kΩ and measure again: now half, 4.5 V.',
        'Challenge: set the multimeter to A and wire it in series to measure the current (about 3 mA).',
      ],
    },
    build() {
      const t = new T();
      const bat = t.add('battery9v', 0, 14), r1 = t.add('resistor', 4, 4, { ohms: 1000 }), r2 = t.add('resistor', 10, 4, { ohms: 2000 });
      const m = t.add('multimeter', 18, 16, { mode: 'V' });
      t.wire(t.pin(bat, 'pos'), t.pin(r1, 'p1'), 1, [[0, 4]]);
      t.wire(t.pin(r1, 'p2'), t.pin(r2, 'p1'), 1);
      t.wire(t.pin(r2, 'p2'), t.pin(bat, 'neg'), 0, [[14, 17], [2, 17]]);
      t.wire(t.pin(m, 'pos'), t.pin(r2, 'p1'), 1, [[18, 6], [10, 6]]);
      t.wire(t.pin(m, 'com'), t.pin(r2, 'p2'), 0, [[23, 2.5], [14, 2.5]]);
      return t.doc();
    },
    check: (ctx) => ctx.doc.parts.some((p) => { const r = ctx.parts.get(p.id)?.reading; return p.type === 'multimeter' && !!r && r.unit === 'V' && r.value > 5.5 && r.value < 6.5; }),
  },
  {
    id: 'first-program',
    title: { es: '4. Tu primer programa: parpadeo', en: '4. Your first program: blink' },
    goal: { es: 'Ver el LED encendido y apagado', en: 'See the LED on and off' },
    steps: {
      es: [
        'La placa EV-1 tiene un programa: abre </> Código para leerlo. setup() se ejecuta una vez y loop() se repite.',
        'El pin 13 alimenta el LED a través de la resistencia de 220 Ω; el cátodo vuelve a GND.',
        'Pulsa ▶ Iniciar: el LED se enciende 1 s y se apaga 1 s.',
        'Detén, cambia los dos delay(1000) por delay(200) y vuelve a iniciar: parpadea más rápido.',
        'Reto: mueve el cable del pin 13 al pin 8 y cambia el programa para que siga funcionando.',
      ],
      en: [
        'The EV-1 board runs a program: open </> Code to read it. setup() runs once and loop() repeats.',
        'Pin 13 feeds the LED through the 220 Ω resistor; the cathode goes back to GND.',
        'Press ▶ Start: the LED is on for 1 s and off for 1 s.',
        'Stop, change both delay(1000) to delay(200) and start again: it blinks faster.',
        'Challenge: move the wire from pin 13 to pin 8 and change the program so it still works.',
      ],
    },
    build() {
      const t = new T();
      const u = t.add('ev1', 2, 22, { code: BLINK[lang()], program: 'code' });
      const r = t.add('resistor', 14, 18, { ohms: 220 }), led = t.add('led', 20, 18, { color: 'red' });
      t.wire(t.pin(u, 'D13'), t.pin(r, 'p1'), 4, [[12, 18]]);
      t.wire(t.pin(r, 'p2'), t.pin(led, 'a'), 4);
      t.wire(t.pin(led, 'k'), t.pin(u, 'GND'), 0, [[21, 16], [11, 16]]);
      return t.doc();
    },
    check: (ctx, mem) => {
      const led = ctx.doc.parts.find((p) => p.type === 'led');
      const b = led ? ctx.parts.get(led.id)?.brightness ?? 0 : 0;
      if (b > 0.2) mem.on = true;
      if (b < 0.05) mem.off = true;
      return !!(mem.on && mem.off);
    },
  },
  {
    id: 'read-button',
    title: { es: '5. La placa lee un pulsador', en: '5. The board reads a push button' },
    goal: { es: 'Ver «pulsado» en el monitor serie', en: 'See «pressed» in the serial monitor' },
    steps: {
      es: [
        'Un lado del pulsador va al pin 2 y el otro a GND. El programa activa la resistencia interna del pin (INPUT_PULLUP).',
        'Abre </> Código y mira la pestaña Monitor serie, abajo.',
        'Pulsa ▶ Iniciar: el monitor muestra «Listo».',
        'Mantén pulsado el botón: el monitor escribe «pulsado» y se enciende el LED L de la placa. Al soltar escribe «suelto».',
        'Reto: cuenta las pulsaciones con una variable y muéstrala con Serial.println.',
      ],
      en: [
        'One side of the button goes to pin 2 and the other to GND. The program turns on the pin\'s internal resistor (INPUT_PULLUP).',
        'Open </> Code and look at the Serial monitor tab below.',
        'Press ▶ Start: the monitor shows «Ready».',
        'Hold the button: the monitor writes «pressed» and the board\'s L LED lights. Releasing it writes «released».',
        'Challenge: count the presses in a variable and print it with Serial.println.',
      ],
    },
    build() {
      const t = new T();
      const u = t.add('ev1', 2, 22, { code: READ_BUTTON[lang()], program: 'code' });
      const btn = t.add('button', 20, 14);
      t.wire(t.pin(u, 'D2'), t.pin(btn, '2b'), 5, [[24, 16]]);
      t.wire(t.pin(u, 'GND'), t.pin(btn, '1b'), 0, [[11, 18], [20, 18]]);
      return t.doc();
    },
    check: (ctx) => /pulsado|pressed/.test(ctx.serial),
  },
];

export const tutorialText = (l: L) => l[lang()];
export const tutorialSteps = (t: Tutorial) => t.steps[lang()];
