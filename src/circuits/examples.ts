/** Own starter examples (layouts and code written for this project). */
import { portsOf } from './subckt';
import { CATALOG, pinsOf, pinWorld } from './catalog';
import type { CircuitDoc, CPart, CWire, PartType, Pt, Rot, SubcktDef } from './model';
import { newId } from './model';
import type { CKey } from './i18n';
import { getLang } from '../core/lang';
import { withExamplePcb } from './pcb/example';
import { withAdvancedPcb } from './pcb/example110';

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
  shift595: `// Registro de desplazamiento: cuenta en binario de 0 a 255 en 8 LED con solo 3 pines.
// SER en el pin 11, SRCLK en el 12 y RCLK (latch) en el 8.
const int DATOS = 11;
const int RELOJ = 12;
const int LATCH = 8;
int n = 0;

void setup() {
  pinMode(DATOS, OUTPUT);
  pinMode(RELOJ, OUTPUT);
  pinMode(LATCH, OUTPUT);
}

void loop() {
  digitalWrite(LATCH, LOW);
  shiftOut(DATOS, RELOJ, MSBFIRST, n);
  digitalWrite(LATCH, HIGH);
  n = (n + 1) % 256;
  delay(250);
}
`,
  seg7: `// Contador de 0 a 9 en un display de 7 segmentos de cátodo común.
// Segmentos a…g en los pines 2…8, cada uno con su resistencia.
const byte DIGITOS[10] = { 0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110,
                           0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111 };

void setup() {
  for (int pin = 2; pin <= 8; pin++) pinMode(pin, OUTPUT);
}

void loop() {
  for (int d = 0; d < 10; d++) {
    for (int s = 0; s < 7; s++) digitalWrite(2 + s, bitRead(DIGITOS[d], s));
    delay(700);
  }
}
`,
  relay: `// Relé: el pin 7 activa el transistor, el transistor la bobina y el contacto enciende el LED.
// El diodo protege el transistor del pico de tensión al soltar la bobina.
void setup() {
  pinMode(7, OUTPUT);
}

void loop() {
  digitalWrite(7, HIGH);
  delay(1500);
  digitalWrite(7, LOW);
  delay(1500);
}
`,
  lcd: `// Pantalla LCD 16×2 en modo de 4 bits: RS=12, E=11, D4–D7 = 5, 4, 3, 2.
#include <LiquidCrystal.h>

LiquidCrystal lcd(12, 11, 5, 4, 3, 2);

void setup() {
  lcd.begin(16, 2);
  lcd.print("Hola, Elecvocad");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("Segundos: ");
  lcd.print(millis() / 1000);
  delay(250);
}
`,
  sonar: `// Sensor ultrasónico: TRIG en el pin 10, ECHO en el 9. El LED del pin 13 se enciende a menos de 20 cm.
const int TRIG = 10;
const int ECO = 9;

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECO, INPUT);
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECO, HIGH, 30000);
  float cm = us * 0.0343 / 2;
  Serial.print("cm:");
  Serial.println(cm);
  digitalWrite(13, cm < 20 ? HIGH : LOW);
  delay(100);
}
`,
  boardTx: `// Placa emisora: envía '1' y '0' por el puerto serie (TX, pin 1) cada medio segundo.
void setup() {
  Serial.begin(9600);
}

void loop() {
  Serial.print('1');
  delay(500);
  Serial.print('0');
  delay(500);
}
`,
  boardRx: `// Placa receptora: lee el puerto serie (RX, pin 0) y enciende su LED del pin 13 con '1'.
void setup() {
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  if (Serial.available() > 0) {
    char c = Serial.read();
    digitalWrite(13, c == '1' ? HIGH : LOW);
    Serial.print("recibido ");
    Serial.println(c);
  }
}
`,
  plotter: `// Trazador serie: dos series con nombre, separadas por coma. Abre la pestaña Trazador.
float angulo = 0;

void setup() {
  Serial.begin(9600);
}

void loop() {
  Serial.print("seno:");
  Serial.print(sin(angulo));
  Serial.print(",coseno:");
  Serial.println(cos(angulo));
  angulo = angulo + 0.1;
  delay(20);
}
`,
  empty: `void setup() {
  // se ejecuta una vez al iniciar
}

void loop() {
  // se repite sin parar
}
`,
  pir: `// Alarma de movimiento: el sensor PIR (pin 2) hace sonar el zumbador del pin 8 y enciende el LED de la placa (pin 13).
const int SENSOR = 2;
const int ZUMBADOR = 8;

void setup() {
  pinMode(SENSOR, INPUT);
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  if (digitalRead(SENSOR) == HIGH) {
    digitalWrite(13, HIGH);
    tone(ZUMBADOR, 880);
    Serial.println("Movimiento detectado");
    delay(500);
  } else {
    digitalWrite(13, LOW);
    noTone(ZUMBADOR);
  }
  delay(50);
}
`,
  keypad: `// Cerradura con teclado 4x4: teclea 1 2 3 4 para abrir (LED de la placa, pin 13, durante 3 s).
// Filas R1…R4 en los pines 9…6 (salidas), columnas C1…C4 en los pines 5…2 (entradas con pull-up).
const int FILAS[4] = {9, 8, 7, 6};
const int COLUMNAS[4] = {5, 4, 3, 2};
// Valor de cada tecla: cifras 0…9; A = 10, B = 11, C = 12, D = 13, * = 14, # = 15.
const int TECLAS[16] = {1, 2, 3, 10, 4, 5, 6, 11, 7, 8, 9, 12, 14, 0, 15, 13};
const int CLAVE[4] = {1, 2, 3, 4};
int acertadas = 0;

int leerTecla() {
  for (int f = 0; f < 4; f++) {
    digitalWrite(FILAS[f], LOW);
    for (int c = 0; c < 4; c++) {
      if (digitalRead(COLUMNAS[c]) == LOW) {
        digitalWrite(FILAS[f], HIGH);
        return TECLAS[f * 4 + c];
      }
    }
    digitalWrite(FILAS[f], HIGH);
  }
  return -1;
}

void setup() {
  for (int i = 0; i < 4; i++) {
    pinMode(FILAS[i], OUTPUT);
    digitalWrite(FILAS[i], HIGH);
    pinMode(COLUMNAS[i], INPUT_PULLUP);
  }
  pinMode(13, OUTPUT);
  Serial.begin(9600);
  Serial.println("Clave: 1234");
}

void loop() {
  int tecla = leerTecla();
  if (tecla >= 0) {
    Serial.print("Tecla ");
    Serial.println(tecla);
    if (tecla == CLAVE[acertadas]) {
      acertadas = acertadas + 1;
    } else {
      acertadas = 0;
    }
    if (acertadas == 4) {
      Serial.println("Abierto");
      digitalWrite(13, HIGH);
      delay(3000);
      digitalWrite(13, LOW);
      acertadas = 0;
    }
    while (leerTecla() >= 0) delay(10); // espera a que se suelte la tecla
  }
  delay(20);
}
`,
  bcd: `// Decodificador BCD a 7 segmentos: la placa cuenta de 0 a 9 en binario
// (pines 2, 3, 4 y 5 = entradas A, B, C y D del chip) y el chip enciende los segmentos.
void setup() {
  for (int pin = 2; pin <= 5; pin++) pinMode(pin, OUTPUT);
}

void loop() {
  for (int n = 0; n < 10; n++) {
    for (int b = 0; b < 4; b++) digitalWrite(2 + b, bitRead(n, b));
    delay(1000);
  }
}
`,
  ring: `// Arcoíris en un anillo de 12 LEDs direccionables (datos en el pin 6).
#include <LedStrip.h>

LedStrip anillo(12, 6);
int paso = 0;

// Rueda de color: tono 0…255 → rojo, verde y azul.
long rueda(int tono) {
  tono = tono % 256;
  if (tono < 85) return anillo.Color(255 - tono * 3, tono * 3, 0);
  if (tono < 170) {
    tono = tono - 85;
    return anillo.Color(0, 255 - tono * 3, tono * 3);
  }
  tono = tono - 170;
  return anillo.Color(tono * 3, 0, 255 - tono * 3);
}

void setup() {
  anillo.begin();
  anillo.setBrightness(80);
}

void loop() {
  for (int i = 0; i < anillo.numPixels(); i++) {
    anillo.setPixelColor(i, rueda(i * 256 / anillo.numPixels() + paso));
  }
  anillo.show();
  paso = (paso + 8) % 256;
  delay(50);
}
`,
  ir: `// Receptor de infrarrojos en el pin 11: pulsa las teclas del mando en el inspector
// (con la simulación en marcha) y el monitor serie muestra el código de cada tecla.
const int IR = 11;

void setup() {
  pinMode(IR, INPUT);
  Serial.begin(9600);
  Serial.println("Pulsa una tecla del mando");
}

void loop() {
  // En reposo la salida está en alto. El primer pulso alto medido es el espacio de 4,5 ms tras la cabecera.
  long espacio = pulseIn(IR, HIGH, 200000);
  if (espacio > 4000 && espacio < 5000) {
    int orden = 0;
    // 32 bits, el menos significativo primero: dirección, dirección invertida, orden, orden invertida.
    // Un espacio largo (unos 1,7 ms) es un 1; uno corto (0,56 ms), un 0.
    for (int i = 0; i < 32; i++) {
      long t = pulseIn(IR, HIGH, 5000);
      if (t > 1000 && i >= 16 && i < 24) orden = orden + (1 << (i - 16));
    }
    Serial.print("Codigo de la tecla: ");
    Serial.println(orden);
  }
}
`,
  seg4: `// Contador en un display de 4 dígitos multiplexado (cátodo común).
// Segmentos a…g en los pines 2…8 (con resistencia); dígitos 1…4 en los pines 9…12, activos en bajo.
const byte FORMAS[10] = { 0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110,
                          0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111 };
const int DIGITOS[4] = {9, 10, 11, 12};
int cuenta = 0;
unsigned long ultimo = 0;

void mostrar(int numero) {
  for (int d = 3; d >= 0; d--) {
    int cifra = numero % 10;
    numero = numero / 10;
    for (int s = 0; s < 7; s++) digitalWrite(2 + s, bitRead(FORMAS[cifra], s));
    digitalWrite(DIGITOS[d], LOW);
    delay(4);
    digitalWrite(DIGITOS[d], HIGH);
  }
}

void setup() {
  for (int pin = 2; pin <= 12; pin++) pinMode(pin, OUTPUT);
  for (int d = 0; d < 4; d++) digitalWrite(DIGITOS[d], HIGH);
}

void loop() {
  mostrar(cuenta);
  if (millis() - ultimo >= 1000) {
    ultimo = ultimo + 1000;
    cuenta = (cuenta + 1) % 10000;
  }
}
`,
  interrupt: `// Interrupción: el pulsador del pin 2 cuenta cada pulsación sin que loop() lo vigile.
// attachInterrupt ejecuta contar() en cuanto el pin baja (flanco de bajada).
const int BOTON = 2;
volatile int pulsaciones = 0;

void contar() {
  pulsaciones++;
  digitalWrite(LED_BUILTIN, !digitalRead(LED_BUILTIN));
}

void setup() {
  Serial.begin(9600);
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(BOTON, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(BOTON), contar, FALLING);
}

void loop() {
  // loop() está ocupado en otra cosa (un retardo largo) y aun así no se pierde ninguna pulsación.
  Serial.print("Pulsaciones: ");
  Serial.println(pulsaciones);
  delay(1000);
}
`,
  encoder: `// Motor con encoder: el potenciómetro (A0) fija la velocidad por PWM en el pin 9 (transistor MOSFET).
// La salida A del encoder entra por el pin 2 (interrupción) y la B por el pin 4 da el sentido.
const int PWM = 9;
const int ENC_A = 2;
const int ENC_B = 4;
const long PULSOS = 11;     // pulsos por vuelta del motor
const long REDUCTORA = 30;  // vueltas del motor por vuelta de la rueda
volatile long cuenta = 0;
unsigned long antes = 0;

void pulso() {
  if (digitalRead(ENC_B)) cuenta--; else cuenta++;
}

void setup() {
  Serial.begin(9600);
  pinMode(PWM, OUTPUT);
  pinMode(ENC_B, INPUT);
  attachInterrupt(digitalPinToInterrupt(ENC_A), pulso, RISING);
}

void loop() {
  analogWrite(PWM, analogRead(A0) / 4);
  if (millis() - antes >= 500) {
    antes = antes + 500;
    noInterrupts();
    long n = cuenta;
    cuenta = 0;
    interrupts();
    // n pulsos en 0,5 s → vueltas por minuto de la rueda.
    long rpm = n * 120 / (PULSOS * REDUCTORA);
    Serial.print("rpm: ");
    Serial.println(rpm);
  }
}
`,
  lcdi2c: `// LCD de caracteres con adaptador I2C: solo dos cables de datos, SDA (A4) y SCL (A5).
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Hola por I2C");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("Segundos: ");
  lcd.print(millis() / 1000);
  delay(250);
}
`,
  expander: `// Expansor I2C de 8 bits (dirección 0x20): 4 LED en P0–P3 y un pulsador en P7.
// Los LED se encienden con un 0 (el pin absorbe corriente desde 5 V). INT avisa por el pin 2.
#include <Wire.h>

const byte EXPANSOR = 0x20;
volatile bool cambio = false;
byte paso = 0;

void aviso() { cambio = true; }

void escribir(byte v) {
  Wire.beginTransmission(EXPANSOR);
  Wire.write(v);
  Wire.endTransmission();
}

void setup() {
  Serial.begin(9600);
  Wire.begin();
  pinMode(2, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(2), aviso, FALLING);
}

void loop() {
  // P7 a 1 para poder leerlo como entrada; un 0 en el bit del LED que toca.
  escribir(0x80 | (0x0F & ~(1 << paso)) | 0x70);
  paso = (paso + 1) % 4;
  if (cambio) {
    cambio = false;
    Wire.requestFrom(EXPANSOR, 1);
    byte v = Wire.read();
    Serial.print("Pulsador: ");
    Serial.println((v & 0x80) ? "suelto" : "pulsado");
  }
  delay(200);
}
`,
  spi595: `// SPI: el registro de desplazamiento recibe cada byte por el bus SPI (SCK pin 13, MOSI pin 11);
// el pin 10 es el latch (RCLK). Cuenta en binario en los 8 LED.
#include <SPI.h>

const int LATCH = 10;
byte n = 0;

void setup() {
  pinMode(LATCH, OUTPUT);
  SPI.begin();
}

void loop() {
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  digitalWrite(LATCH, LOW);
  SPI.transfer(n);
  digitalWrite(LATCH, HIGH);
  SPI.endTransaction();
  n++;
  delay(250);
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
  shift595: `// Shift register: counts in binary from 0 to 255 on 8 LEDs using only 3 pins.
// SER on pin 11, SRCLK on pin 12 and RCLK (latch) on pin 8.
const int DATA = 11;
const int CLOCK = 12;
const int LATCH = 8;
int n = 0;

void setup() {
  pinMode(DATA, OUTPUT);
  pinMode(CLOCK, OUTPUT);
  pinMode(LATCH, OUTPUT);
}

void loop() {
  digitalWrite(LATCH, LOW);
  shiftOut(DATA, CLOCK, MSBFIRST, n);
  digitalWrite(LATCH, HIGH);
  n = (n + 1) % 256;
  delay(250);
}
`,
  seg7: `// Counter from 0 to 9 on a common-cathode seven-segment display.
// Segments a…g on pins 2…8, each with its own resistor.
const byte DIGITS[10] = { 0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110,
                          0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111 };

void setup() {
  for (int pin = 2; pin <= 8; pin++) pinMode(pin, OUTPUT);
}

void loop() {
  for (int d = 0; d < 10; d++) {
    for (int s = 0; s < 7; s++) digitalWrite(2 + s, bitRead(DIGITS[d], s));
    delay(700);
  }
}
`,
  relay: `// Relay: pin 7 turns the transistor on, the transistor drives the coil and the contact lights the LED.
// The diode protects the transistor from the voltage spike when the coil is released.
void setup() {
  pinMode(7, OUTPUT);
}

void loop() {
  digitalWrite(7, HIGH);
  delay(1500);
  digitalWrite(7, LOW);
  delay(1500);
}
`,
  lcd: `// 16×2 LCD in 4-bit mode: RS=12, E=11, D4–D7 = 5, 4, 3, 2.
#include <LiquidCrystal.h>

LiquidCrystal lcd(12, 11, 5, 4, 3, 2);

void setup() {
  lcd.begin(16, 2);
  lcd.print("Hello, Elecvocad");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("Seconds: ");
  lcd.print(millis() / 1000);
  delay(250);
}
`,
  sonar: `// Ultrasonic sensor: TRIG on pin 10, ECHO on pin 9. The LED on pin 13 lights below 20 cm.
const int TRIG = 10;
const int ECHO_PIN = 9;

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO_PIN, HIGH, 30000);
  float cm = us * 0.0343 / 2;
  Serial.print("cm:");
  Serial.println(cm);
  digitalWrite(13, cm < 20 ? HIGH : LOW);
  delay(100);
}
`,
  boardTx: `// Sender board: sends '1' and '0' over serial (TX, pin 1) every half second.
void setup() {
  Serial.begin(9600);
}

void loop() {
  Serial.print('1');
  delay(500);
  Serial.print('0');
  delay(500);
}
`,
  boardRx: `// Receiver board: reads serial (RX, pin 0) and lights its LED on pin 13 with '1'.
void setup() {
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  if (Serial.available() > 0) {
    char c = Serial.read();
    digitalWrite(13, c == '1' ? HIGH : LOW);
    Serial.print("received ");
    Serial.println(c);
  }
}
`,
  plotter: `// Serial plotter: two named series separated by a comma. Open the Plotter tab.
float angle = 0;

void setup() {
  Serial.begin(9600);
}

void loop() {
  Serial.print("sine:");
  Serial.print(sin(angle));
  Serial.print(",cosine:");
  Serial.println(cos(angle));
  angle = angle + 0.1;
  delay(20);
}
`,
  empty: `void setup() {
  // runs once at start
}

void loop() {
  // runs over and over
}
`,
  pir: `// Motion alarm: the PIR sensor (pin 2) sounds the buzzer on pin 8 and lights the board LED (pin 13).
const int SENSOR = 2;
const int BUZZER = 8;

void setup() {
  pinMode(SENSOR, INPUT);
  pinMode(13, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  if (digitalRead(SENSOR) == HIGH) {
    digitalWrite(13, HIGH);
    tone(BUZZER, 880);
    Serial.println("Motion detected");
    delay(500);
  } else {
    digitalWrite(13, LOW);
    noTone(BUZZER);
  }
  delay(50);
}
`,
  keypad: `// Keypad lock: type 1 2 3 4 on the 4x4 keypad to open (board LED, pin 13, for 3 s).
// Rows R1…R4 on pins 9…6 (outputs), columns C1…C4 on pins 5…2 (inputs with pull-up).
const int ROWS[4] = {9, 8, 7, 6};
const int COLS[4] = {5, 4, 3, 2};
// Value of each key: digits 0…9; A = 10, B = 11, C = 12, D = 13, * = 14, # = 15.
const int KEYS[16] = {1, 2, 3, 10, 4, 5, 6, 11, 7, 8, 9, 12, 14, 0, 15, 13};
const int CODE[4] = {1, 2, 3, 4};
int matched = 0;

int readKey() {
  for (int r = 0; r < 4; r++) {
    digitalWrite(ROWS[r], LOW);
    for (int c = 0; c < 4; c++) {
      if (digitalRead(COLS[c]) == LOW) {
        digitalWrite(ROWS[r], HIGH);
        return KEYS[r * 4 + c];
      }
    }
    digitalWrite(ROWS[r], HIGH);
  }
  return -1;
}

void setup() {
  for (int i = 0; i < 4; i++) {
    pinMode(ROWS[i], OUTPUT);
    digitalWrite(ROWS[i], HIGH);
    pinMode(COLS[i], INPUT_PULLUP);
  }
  pinMode(13, OUTPUT);
  Serial.begin(9600);
  Serial.println("Code: 1234");
}

void loop() {
  int key = readKey();
  if (key >= 0) {
    Serial.print("Key ");
    Serial.println(key);
    if (key == CODE[matched]) {
      matched = matched + 1;
    } else {
      matched = 0;
    }
    if (matched == 4) {
      Serial.println("Open");
      digitalWrite(13, HIGH);
      delay(3000);
      digitalWrite(13, LOW);
      matched = 0;
    }
    while (readKey() >= 0) delay(10); // wait until the key is released
  }
  delay(20);
}
`,
  bcd: `// BCD to seven-segment decoder: the board counts from 0 to 9 in binary
// (pins 2, 3, 4 and 5 = chip inputs A, B, C and D) and the chip lights the segments.
void setup() {
  for (int pin = 2; pin <= 5; pin++) pinMode(pin, OUTPUT);
}

void loop() {
  for (int n = 0; n < 10; n++) {
    for (int b = 0; b < 4; b++) digitalWrite(2 + b, bitRead(n, b));
    delay(1000);
  }
}
`,
  ring: `// Rainbow on a ring of 12 addressable LEDs (data on pin 6).
#include <LedStrip.h>

LedStrip ring(12, 6);
int step = 0;

// Colour wheel: hue 0…255 → red, green and blue.
long wheel(int hue) {
  hue = hue % 256;
  if (hue < 85) return ring.Color(255 - hue * 3, hue * 3, 0);
  if (hue < 170) {
    hue = hue - 85;
    return ring.Color(0, 255 - hue * 3, hue * 3);
  }
  hue = hue - 170;
  return ring.Color(hue * 3, 0, 255 - hue * 3);
}

void setup() {
  ring.begin();
  ring.setBrightness(80);
}

void loop() {
  for (int i = 0; i < ring.numPixels(); i++) {
    ring.setPixelColor(i, wheel(i * 256 / ring.numPixels() + step));
  }
  ring.show();
  step = (step + 8) % 256;
  delay(50);
}
`,
  ir: `// Infrared receiver on pin 11: press the remote keys in the inspector
// (while the simulation runs) and the serial monitor shows the code of each key.
const int IR = 11;

void setup() {
  pinMode(IR, INPUT);
  Serial.begin(9600);
  Serial.println("Press a key on the remote");
}

void loop() {
  // The output is high at rest. The first high pulse measured is the 4.5 ms space after the leader.
  long space = pulseIn(IR, HIGH, 200000);
  if (space > 4000 && space < 5000) {
    int command = 0;
    // 32 bits, least significant first: address, inverted address, command, inverted command.
    // A long space (about 1.7 ms) is a 1; a short one (0.56 ms) is a 0.
    for (int i = 0; i < 32; i++) {
      long t = pulseIn(IR, HIGH, 5000);
      if (t > 1000 && i >= 16 && i < 24) command = command + (1 << (i - 16));
    }
    Serial.print("Key code: ");
    Serial.println(command);
  }
}
`,
  seg4: `// Counter on a multiplexed four-digit display (common cathode).
// Segments a…g on pins 2…8 (with resistors); digits 1…4 on pins 9…12, active low.
const byte SHAPES[10] = { 0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110,
                          0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111 };
const int DIGITS[4] = {9, 10, 11, 12};
int count = 0;
unsigned long last = 0;

void show(int number) {
  for (int d = 3; d >= 0; d--) {
    int digit = number % 10;
    number = number / 10;
    for (int s = 0; s < 7; s++) digitalWrite(2 + s, bitRead(SHAPES[digit], s));
    digitalWrite(DIGITS[d], LOW);
    delay(4);
    digitalWrite(DIGITS[d], HIGH);
  }
}

void setup() {
  for (int pin = 2; pin <= 12; pin++) pinMode(pin, OUTPUT);
  for (int d = 0; d < 4; d++) digitalWrite(DIGITS[d], HIGH);
}

void loop() {
  show(count);
  if (millis() - last >= 1000) {
    last = last + 1000;
    count = (count + 1) % 10000;
  }
}
`,
  interrupt: `// Interrupt: the push-button on pin 2 counts every press without loop() watching it.
// attachInterrupt runs count() as soon as the pin goes low (falling edge).
const int BUTTON = 2;
volatile int presses = 0;

void count() {
  presses++;
  digitalWrite(LED_BUILTIN, !digitalRead(LED_BUILTIN));
}

void setup() {
  Serial.begin(9600);
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(BUTTON), count, FALLING);
}

void loop() {
  // loop() is busy with something else (a long delay) and still no press is lost.
  Serial.print("Presses: ");
  Serial.println(presses);
  delay(1000);
}
`,
  encoder: `// Encoder motor: the potentiometer (A0) sets the speed by PWM on pin 9 (MOSFET transistor).
// Encoder output A goes to pin 2 (interrupt) and B on pin 4 gives the direction.
const int PWM = 9;
const int ENC_A = 2;
const int ENC_B = 4;
const long PULSES = 11;     // pulses per motor turn
const long GEARBOX = 30;    // motor turns per wheel turn
volatile long count = 0;
unsigned long before = 0;

void pulse() {
  if (digitalRead(ENC_B)) count--; else count++;
}

void setup() {
  Serial.begin(9600);
  pinMode(PWM, OUTPUT);
  pinMode(ENC_B, INPUT);
  attachInterrupt(digitalPinToInterrupt(ENC_A), pulse, RISING);
}

void loop() {
  analogWrite(PWM, analogRead(A0) / 4);
  if (millis() - before >= 500) {
    before = before + 500;
    noInterrupts();
    long n = count;
    count = 0;
    interrupts();
    // n pulses in 0.5 s → wheel turns per minute.
    long rpm = n * 120 / (PULSES * GEARBOX);
    Serial.print("rpm: ");
    Serial.println(rpm);
  }
}
`,
  lcdi2c: `// Character LCD with an I2C adapter: only two data wires, SDA (A4) and SCL (A5).
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Hello over I2C");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("Seconds: ");
  lcd.print(millis() / 1000);
  delay(250);
}
`,
  expander: `// 8-bit I2C expander (address 0x20): 4 LEDs on P0–P3 and a push-button on P7.
// The LEDs light with a 0 (the pin sinks current from 5 V). INT signals on pin 2.
#include <Wire.h>

const byte EXPANDER = 0x20;
volatile bool changed = false;
byte step = 0;

void notice() { changed = true; }

void writeByte(byte v) {
  Wire.beginTransmission(EXPANDER);
  Wire.write(v);
  Wire.endTransmission();
}

void setup() {
  Serial.begin(9600);
  Wire.begin();
  pinMode(2, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(2), notice, FALLING);
}

void loop() {
  // P7 at 1 so it can be read as an input; a 0 on the bit of the LED in turn.
  writeByte(0x80 | (0x0F & ~(1 << step)) | 0x70);
  step = (step + 1) % 4;
  if (changed) {
    changed = false;
    Wire.requestFrom(EXPANDER, 1);
    byte v = Wire.read();
    Serial.print("Button: ");
    Serial.println((v & 0x80) ? "released" : "pressed");
  }
  delay(200);
}
`,
  spi595: `// SPI: the shift register receives each byte over the SPI bus (SCK pin 13, MOSI pin 11);
// pin 10 is the latch (RCLK). Counts in binary on the 8 LEDs.
#include <SPI.h>

const int LATCH = 10;
byte n = 0;

void setup() {
  pinMode(LATCH, OUTPUT);
  SPI.begin();
}

void loop() {
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  digitalWrite(LATCH, LOW);
  SPI.transfer(n);
  digitalWrite(LATCH, HIGH);
  SPI.endTransaction();
  n++;
  delay(250);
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
  pin(p: CPart, id: string): Pt { return pinWorld(p, pinsOf(p).find((x) => x.id === id)!); }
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
  { id: 'timer555', name: 'ex_555', build: () => {
    // Astable: R1 = 10 kΩ, R2 = 68 kΩ, C = 10 µF → f = 1.44 / ((R1 + 2·R2)·C) ≈ 1 Hz.
    const b = new B();
    const t = b.add('timer555', 10, 12);
    const bat = b.add('battery9v', 0, 24);
    const r1 = b.add('resistor', 18, 4, { ohms: 10000 }, 90), r2 = b.add('resistor', 20, 4, { ohms: 68000 }, 90);
    const c = b.add('capacitor', 22, 12, { farads: 10e-6 }, 90), cc = b.add('capacitor', 26, 12, { farads: 10e-9 }, 90);
    const led = b.add('led', 14, 18, { color: 'red' }), rl = b.add('resistor', 15, 18, { ohms: 470 }, 90);
    const pos = b.pin(bat, 'pos'), neg = b.pin(bat, 'neg');
    b.wire(pos, b.pin(t, 'vcc'), 1, [[0, 2], [10, 2]]);
    b.wire(b.pin(t, 'vcc'), b.pin(r1, 'p1'), 1, [[10, 3], [18, 3]]);
    b.wire(b.pin(t, 'reset'), b.pin(t, 'vcc'), 1, [[13, 14], [9, 14], [9, 10]]);
    b.wire(b.pin(r1, 'p2'), b.pin(t, 'dis'), 6, [[18, 9], [11, 9]]);
    b.wire(b.pin(r1, 'p2'), b.pin(r2, 'p1'), 6, [[19, 8], [19, 4]]);
    b.wire(b.pin(r2, 'p2'), b.pin(t, 'thr'), 3, [[20, 9.5], [12, 9.5]]);
    b.wire(b.pin(t, 'thr'), b.pin(c, 'p1'), 3, [[12, 9.5], [22, 9.5]]);
    b.wire(b.pin(t, 'trig'), b.pin(t, 'thr'), 3, [[11, 13], [12.5, 13], [12.5, 10]]);
    b.wire(b.pin(t, 'ctrl'), b.pin(cc, 'p1'), 7, [[13, 9], [26, 9]]);
    b.wire(b.pin(t, 'out'), b.pin(led, 'a'), 2, [[12, 15], [14, 15]]);
    b.wire(b.pin(led, 'k'), b.pin(rl, 'p1'), 9);
    b.wire(neg, b.pin(t, 'gnd'), 0, [[2, 21], [10, 21]]);
    for (const q of [b.pin(c, 'p2'), b.pin(cc, 'p2'), b.pin(rl, 'p2')]) b.wire(q, neg, 0, [[q[0], 26], [2, 26]]);
    return b.doc();
  } },
  { id: 'opamp', name: 'ex_opamp', build: () => {
    // Non-inverting amplifier, gain 1 + Rf/Rg = 2, on a single 9 V supply; the generator adds a 2 V offset.
    const b = new B();
    const oa = b.add('opamp', 12, 12);
    const bat = b.add('battery9v', 0, 30);
    const g = b.add('funcgen', -12, 22, { wave: 'sine', freq: 500, amp: 1, offset: 2 });
    const rf = b.add('resistor', 11, 4, { ohms: 10000 }), rg = b.add('resistor', 7, 16, { ohms: 10000 }, 90);
    const sc = b.add('scope', 22, 22, { tdiv: 500e-6 });
    const pos = b.pin(bat, 'pos'), neg = b.pin(bat, 'neg');
    b.wire(pos, b.pin(oa, 'vpos'), 1, [[0, 6], [13, 6]]);
    b.wire(neg, b.pin(oa, 'vneg'), 0, [[2, 27], [15, 27], [15, 14]]);
    b.wire(b.pin(g, 'pos'), b.pin(oa, 'inp'), 2, [[-9, 18], [14, 18]]);
    b.wire(b.pin(g, 'neg'), neg, 0, [[-12, 28], [2, 28]]);
    b.wire(b.pin(oa, 'out'), b.pin(rf, 'p2'), 4, [[14, 4]]);
    b.wire(b.pin(rf, 'p1'), b.pin(oa, 'inn'), 6, [[11, 9], [13, 9]]);
    b.wire(b.pin(oa, 'inn'), b.pin(rg, 'p1'), 6, [[13, 15], [7, 15]]);
    b.wire(b.pin(rg, 'p2'), neg, 0, [[7, 28]]);
    b.wire(b.pin(sc, 'ch1'), b.pin(oa, 'inp'), 5, [[22, 19], [14, 19]]);
    b.wire(b.pin(sc, 'ch2'), b.pin(oa, 'out'), 3, [[26, 4], [14, 4]]);
    b.wire(b.pin(sc, 'gnd'), neg, 0, [[30, 29], [2, 29]]);
    return b.doc();
  } },
  { id: 'shift595', name: 'ex_595', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().shift595, program: 'code' });
    const sr = b.add('shift595', 30, 12);
    const vcc = b.pin(u, '5V'), gnd = b.pin(u, 'GND');
    b.wire(vcc, b.pin(sr, 'vcc'), 1, [[13, 46], [44, 46], [44, 7], [30, 7]]);
    b.wire(b.pin(sr, 'vcc'), b.pin(sr, 'srclr'), 1, [[30, 7], [36, 7]]);
    b.wire(gnd, b.pin(sr, 'gnd'), 0, [[11, 17], [37, 17]]);
    b.wire(b.pin(sr, 'gnd'), b.pin(sr, 'oe'), 0, [[38.5, 12], [38.5, 9], [33, 9]]);
    b.wire(b.pin(u, 'D11'), b.pin(sr, 'ser'), 2, [[14, 16], [32, 16], [32, 10]]);
    b.wire(b.pin(u, 'D12'), b.pin(sr, 'srclk'), 3, [[13, 15], [35, 15], [35, 10]]);
    b.wire(b.pin(u, 'D8'), b.pin(sr, 'rclk'), 6, [[17, 14], [34, 14], [34, 10]]);
    // Eight LEDs right of the chip, each with its resistor; the resistor ends are chained to GND.
    const q = ['qa', 'qb', 'qc', 'qd', 'qe', 'qf', 'qg', 'qh'];
    const ends: Pt[] = [];
    q.forEach((id, i) => {
      const x = 46 + 3 * i;
      const led = b.add('led', x, 4, { color: i < 4 ? 'green' : 'red' });
      const r = b.add('resistor', x + 1, 0, { ohms: 330 }, 270);
      const qp = b.pin(sr, id), y = qp[1] > 11 ? 13.5 + 0.4 * i : 8.5; // bottom-row outputs leave downwards
      b.wire(qp, b.pin(led, 'a'), 4, [[qp[0], y], [x, y]]);
      b.wire(b.pin(led, 'k'), b.pin(r, 'p1'), 9);
      const e = b.pin(r, 'p2');
      if (ends.length) b.wire(ends[ends.length - 1], e, 0);
      ends.push(e);
    });
    b.wire(ends[0], b.pin(sr, 'gnd'), 0, [[42, ends[0][1]], [42, 13], [37, 13]]);
    return b.doc();
  } },
  { id: 'seg7', name: 'ex_seg7', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().seg7, program: 'code' });
    const d = b.add('seg7', 22, 6, { common: 'cathode', color: 'red' });
    const segs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    segs.forEach((sg, i) => {
      const pinId = `D${2 + i}`, p = b.pin(u, pinId);
      const r = b.add('resistor', 32 + 2 * i, 14, { ohms: 330 }, 270);
      b.wire(p, b.pin(r, 'p1'), 2 + (i % 6), [[p[0], 18 - 0.5 * i], [32 + 2 * i, 18 - 0.5 * i]]);
      const sp = b.pin(d, sg);
      const y = (sp[1] < 3 ? 2 : 8) - 0.5 * i; // top-row pins are reached from above, bottom-row pins from below
      b.wire(b.pin(r, 'p2'), sp, 2 + (i % 6), [[32 + 2 * i, y], [sp[0], y]]);
    });
    b.wire(b.pin(u, 'GND'), b.pin(d, 'com1'), 0, [[11, 20], [20, 20], [20, 8], [24, 8]]);
    return b.doc();
  } },
  { id: 'relay', name: 'ex_relay', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().relay, program: 'code' });
    const rb = b.add('resistor', 20, 16, { ohms: 1000 });
    const q = b.add('npn', 26, 16);
    const rl = b.add('relay', 26, 8);
    const dio = b.add('diode', 26, 3);
    const bat = b.add('battery9v', 40, 16);
    const led = b.add('led', 36, 8, { color: 'yellow' }), rled = b.add('resistor', 37, 12, { ohms: 1000 }, 90);
    const v5 = b.pin(u, '5V'), gnd = b.pin(u, 'GND');
    b.wire(b.pin(u, 'D7'), b.pin(rb, 'p1'), 4, [[17, 17], [20, 17]]);
    b.wire(b.pin(rb, 'p2'), b.pin(q, 'b'), 4);
    b.wire(b.pin(q, 'e'), gnd, 0, [[b.pin(q, 'e')[0], 19], [11, 19]]);
    b.wire(b.pin(q, 'c'), b.pin(rl, 'c2'), 6, [[b.pin(q, 'c')[0], 12], [27, 12]]);
    b.wire(v5, b.pin(rl, 'c1'), 1, [[13, 46], [24, 46], [24, 10], [26, 10]]);
    b.wire(b.pin(dio, 'k'), b.pin(rl, 'c1'), 1, [[29, 1], [25, 1], [25, 8]]);
    b.wire(b.pin(dio, 'a'), b.pin(rl, 'c2'), 6, [[26, 5], [27.5, 5], [27.5, 8]]);
    b.wire(b.pin(bat, 'pos'), b.pin(rl, 'com'), 1, [[40, 11], [29, 11]]);
    b.wire(b.pin(rl, 'no'), b.pin(led, 'a'), 2, [[31, 6], [36, 6]]);
    b.wire(b.pin(led, 'k'), b.pin(rled, 'p1'), 9);
    b.wire(b.pin(rled, 'p2'), b.pin(bat, 'neg'), 0, [[37, 18], [42, 18]]);
    b.wire(b.pin(bat, 'neg'), gnd, 0, [[42, 20], [11, 20]]);
    return b.doc();
  } },
  { id: 'lcd', name: 'ex_lcd', build: () => {
    // LCD on the board's top header: RS → D12, E → D11, D4…D7 → D5…D2; VSS, R/W, V0 and K to GND; VDD and A to 5 V.
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().lcd, program: 'code' });
    const l = b.add('lcd', 4, 17, { size: '16x2', backlight: 'blue' });
    const P = (id: string) => b.pin(l, id), U = (id: string) => b.pin(u, id);
    b.wire(P('rs'), U('D12'), 2, [[P('rs')[0], 19.5], [U('D12')[0], 19.5]]);
    b.wire(P('e'), U('D11'), 3, [[P('e')[0], 20.2], [U('D11')[0], 20.2]]);
    (['d4', 'd5', 'd6', 'd7'] as const).forEach((d, i) => { const q = U(`D${5 - i}`); b.wire(P(d), q, 4 + i, [[P(d)[0], 18 + 0.6 * i], [q[0], 18 + 0.6 * i]]); });
    b.wire(P('vss'), U('GND'), 0, [[P('vss')[0], 21.4], [U('GND')[0], 21.4]]);
    b.wire(P('rw'), P('vss'), 0, [[P('rw')[0], 18.2], [P('vss')[0], 18.2]]);
    b.wire(P('v0'), P('vss'), 0, [[P('v0')[0], 17.6], [P('vss')[0], 17.6]]);
    b.wire(P('blk'), U('GND'), 0, [[P('blk')[0], 21], [U('GND')[0] + 0.5, 21], [U('GND')[0] + 0.5, 21.4]]);
    b.wire(P('vdd'), U('5V'), 1, [[P('vdd')[0], 16.2 + 0.4], [0.6, 16.6], [0.6, 44], [U('5V')[0], 44]]);
    b.wire(P('bla'), P('vdd'), 1, [[P('bla')[0], 17.2], [P('bla')[0] + 0.6, 17.2], [P('bla')[0] + 0.6, 16.6], [P('vdd')[0], 16.6]]);
    return b.doc();
  } },
  { id: 'sonar', name: 'ex_sonar', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().sonar, program: 'code' });
    const so = b.add('ultrasonic', 14, 14, { dist: 30 });
    const P = (id: string) => b.pin(so, id), U = (id: string) => b.pin(u, id);
    b.wire(P('trig'), U('D10'), 4, [[P('trig')[0], 18], [U('D10')[0], 18]]);
    b.wire(P('echo'), U('D9'), 6, [[P('echo')[0], 19], [U('D9')[0], 19]]);
    b.wire(P('gnd'), U('GND'), 0, [[P('gnd')[0], 20.5], [U('GND')[0], 20.5]]);
    b.wire(P('vcc'), U('5V'), 1, [[P('vcc')[0], 16], [0.6, 16], [0.6, 44], [U('5V')[0], 44]]);
    return b.doc();
  } },
  { id: 'boards', name: 'ex_boards', build: () => {
    // Two boards: TX (D1) of the first to RX (D0) of the second, grounds joined.
    const b = new B();
    const a = b.add('ev1', UNO_X, UNO_Y, { code: sketches().boardTx, program: 'code' });
    const r = b.add('ev1', UNO_X + 32, UNO_Y, { code: sketches().boardRx, program: 'code' });
    b.wire(b.pin(a, 'D1'), b.pin(r, 'D0'), 2, [[b.pin(a, 'D1')[0], 18], [b.pin(r, 'D0')[0], 18]]);
    b.wire(b.pin(a, 'GND'), b.pin(r, 'GND'), 0, [[b.pin(a, 'GND')[0], 19.5], [b.pin(r, 'GND')[0], 19.5]]);
    return b.doc();
  } },
  { id: 'plotter', name: 'ex_plotter', build: () => {
    const b = new B();
    b.add('ev1', UNO_X, UNO_Y, { code: sketches().plotter, program: 'code' });
    return b.doc();
  } },
  { id: 'gates', name: 'ex_gates', build: () => {
    // Truth table of an AND gate: two switches set the inputs, the LED shows the output.
    const b = new B();
    const ic = b.add('gate_and', 10, 10);
    const bat = b.add('battery_aa', 0, 24, { count: 3 });
    const s1 = b.add('switch_slide', 2, 4), s2 = b.add('switch_slide', 6, 4, { pos: 'r' });
    const led = b.add('led', 14, 18, { color: 'green' }), r = b.add('resistor', 15, 18, { ohms: 330 }, 90);
    const pos = b.pin(bat, 'pos'), neg = b.pin(bat, 'neg');
    b.wire(pos, b.pin(ic, 'vcc'), 1, [[0, 1], [16, 1], [16, 8]]);
    b.wire(neg, b.pin(ic, 'gnd'), 0, [[3, 22], [16, 22], [16, 12]]);
    for (const sw of [s1, s2]) {
      b.wire(b.pin(sw, 'l'), pos, 1, [[b.pin(sw, 'l')[0], 1]]);
      b.wire(b.pin(sw, 'r'), neg, 0, [[b.pin(sw, 'r')[0], 21], [3, 21]]);
    }
    b.wire(b.pin(s1, 'c'), b.pin(ic, '1a'), 5, [[3, 13], [10, 13]]);
    b.wire(b.pin(s2, 'c'), b.pin(ic, '1b'), 3, [[7, 14], [11, 14]]);
    b.wire(b.pin(ic, '1y'), b.pin(led, 'a'), 2, [[12, 15], [14, 15]]);
    b.wire(b.pin(led, 'k'), b.pin(r, 'p1'), 9);
    b.wire(b.pin(r, 'p2'), neg, 0, [[15, 23], [3, 23]]);
    return b.doc();
  } },
  // 1.6.0: sensors, keypad, regulator, logic, addressable LEDs, IR and a four-digit display.
  { id: 'pir', name: 'ex_pir', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().pir, program: 'code' });
    const s = b.add('pir', 24, 12), z = b.add('piezo', 34, 14);
    const P = (id: string) => b.pin(s, id), U = (id: string) => b.pin(u, id);
    b.wire(P('out'), U('D2'), 4, [[P('out')[0], 17], [U('D2')[0], 17]]);
    b.wire(P('gnd'), U('GND'), 0, [[P('gnd')[0], 18], [U('GND')[0], 18]]);
    b.wire(P('vcc'), U('5V'), 1, [[P('vcc')[0], 16], [0.6, 16], [0.6, 44], [U('5V')[0], 44]]);
    b.wire(b.pin(z, 'pos'), U('D8'), 2, [[34, 19], [U('D8')[0], 19]]);
    b.wire(b.pin(z, 'neg'), U('GND'), 0, [[36, 20.5], [U('GND')[0], 20.5]]);
    return b.doc();
  } },
  { id: 'keypad', name: 'ex_keypad', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().keypad, program: 'code' });
    const k = b.add('keypad', 16, 8);
    const to = ['D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2'];
    ['r1', 'r2', 'r3', 'r4', 'c1', 'c2', 'c3', 'c4'].forEach((id, i) => {
      const a = b.pin(k, id), q = b.pin(u, to[i]), y = 11 + 0.8 * i;
      b.wire(a, q, i < 4 ? 4 : 6, [[a[0], y], [q[0], y]]);
    });
    return b.doc();
  } },
  { id: 'regulator', name: 'ex_reg', build: () => {
    // 9 V battery → 5 V regulator (IN GND OUT) → 330 Ω + LED; the multimeter reads the regulated output.
    const b = new B();
    const bat = b.add('battery9v', 0, 10), reg = b.add('regulator', 8, 10, { vout: 5 });
    const r = b.add('resistor', 14, 10, { ohms: 330 }), led = b.add('led', 20, 10, { color: 'green' });
    const m = b.add('multimeter', 12, 20, { mode: 'V' });
    const R = (id: string) => b.pin(reg, id);
    b.wire(b.pin(bat, 'pos'), R('in'), 1, [[0, 12], [8, 12]]);
    b.wire(b.pin(bat, 'neg'), R('gnd'), 0, [[2, 14], [9, 14]]);
    b.wire(R('out'), b.pin(r, 'p1'), 1);
    b.wire(b.pin(r, 'p2'), b.pin(led, 'a'), 2);
    b.wire(b.pin(led, 'k'), R('gnd'), 0, [[21, 15], [9, 15]]);
    b.wire(b.pin(m, 'pos'), R('out'), 1, [[12, 17], [10, 17]]);
    b.wire(b.pin(m, 'com'), b.pin(bat, 'neg'), 0, [[17, 18], [2, 18]]);
    return b.doc();
  } },
  { id: 'chaser4017', name: 'ex_4017', build: () => {
    // 555 astable (about 1 Hz) clocks a decade counter; Q5 resets it, so five LEDs light in turn.
    const b = new B();
    const t = b.add('timer555', 10, 12);
    const bat = b.add('battery9v', 0, 24);
    const r1 = b.add('resistor', 18, 4, { ohms: 10000 }, 90), r2 = b.add('resistor', 20, 4, { ohms: 68000 }, 90);
    const c = b.add('capacitor', 22, 12, { farads: 10e-6 }, 90), cc = b.add('capacitor', 26, 12, { farads: 10e-9 }, 90);
    const j = b.add('johnson4017', 32, 14);
    const pos = b.pin(bat, 'pos'), neg = b.pin(bat, 'neg'), J = (id: string) => b.pin(j, id);
    b.wire(pos, b.pin(t, 'vcc'), 1, [[0, 2], [10, 2]]);
    b.wire(b.pin(t, 'vcc'), b.pin(r1, 'p1'), 1, [[10, 3], [18, 3]]);
    b.wire(b.pin(t, 'reset'), b.pin(t, 'vcc'), 1, [[13, 14], [9, 14], [9, 10]]);
    b.wire(b.pin(r1, 'p2'), b.pin(t, 'dis'), 6, [[18, 9], [11, 9]]);
    b.wire(b.pin(r1, 'p2'), b.pin(r2, 'p1'), 6, [[19, 8], [19, 4]]);
    b.wire(b.pin(r2, 'p2'), b.pin(t, 'thr'), 3, [[20, 9.5], [12, 9.5]]);
    b.wire(b.pin(t, 'thr'), b.pin(c, 'p1'), 3, [[12, 9.5], [22, 9.5]]);
    b.wire(b.pin(t, 'trig'), b.pin(t, 'thr'), 3, [[11, 13], [12.5, 13], [12.5, 10]]);
    b.wire(b.pin(t, 'ctrl'), b.pin(cc, 'p1'), 7, [[13, 9], [26, 9]]);
    b.wire(neg, b.pin(t, 'gnd'), 0, [[2, 21], [10, 21]]);
    for (const q of [b.pin(c, 'p2'), b.pin(cc, 'p2')]) b.wire(q, neg, 0, [[q[0], 26], [2, 26]]);
    // Counter: VDD to +9 V, VSS and INH to −, CLK from the 555 output, Q5 back to RST.
    b.wire(J('vdd'), b.pin(t, 'vcc'), 1, [[32, 2], [10, 2]]);
    b.wire(J('vss'), neg, 0, [[39, 27], [2, 27]]);
    b.wire(J('inh'), J('vss'), 0, [[35, 11], [40, 11], [40, 14]]);
    b.wire(J('clk'), b.pin(t, 'out'), 2, [[34, 10.5], [28, 10.5], [28, 16], [12, 16]]);
    b.wire(J('q5'), J('rst'), 5, [[32, 16], [31, 16], [31, 11.5], [33, 11.5]]);
    // Five LEDs on Q0…Q4, each with its own resistor (a shared cathode resistor would reverse-bias the dark LEDs by about 6 V).
    ['q0', 'q1', 'q2', 'q3', 'q4'].forEach((id, i) => {
      const x = 44 + 3 * i, led = b.add('led', x, 6, { color: 'red' }), r = b.add('resistor', x + 1, 8, { ohms: 680 }, 90), q = J(id), y = 17 + 0.6 * i;
      b.wire(q, b.pin(led, 'a'), 4, q[1] > 13 ? [[q[0], y], [x - 1, y], [x - 1, 6]] : [[q[0], 8.5], [x - 1, 8.5], [x - 1, 6]]);
      b.wire(b.pin(led, 'k'), b.pin(r, 'p1'), 9);
      b.wire(b.pin(r, 'p2'), neg, 0, [[x + 1, 28 + 0.3 * i], [2, 28 + 0.3 * i]]);
    });
    return b.doc();
  } },
  { id: 'bcd', name: 'ex_bcd', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().bcd, program: 'code' });
    const ic = b.add('bcd7seg', 28, 10), d = b.add('seg7', 44, 6, { common: 'cathode', color: 'red' });
    const I = (id: string) => b.pin(ic, id), U = (id: string) => b.pin(u, id);
    (['ia', 'ib', 'ic', 'id'] as const).forEach((id, i) => { const q = U(`D${2 + i}`); b.wire(q, I(id), 4 + i, [[q[0], 19 - 0.6 * i], [I(id)[0], 19 - 0.6 * i]]); });
    b.wire(I('vdd'), U('5V'), 1, [[28, 6.5], [0.6, 6.5], [0.6, 44], [U('5V')[0], 44]]);
    b.wire(I('lt'), I('vdd'), 1, [[30, 12], [27, 12], [27, 8], [28, 8]]);
    b.wire(I('bl'), I('lt'), 1, [[31, 12.5], [30, 12.5]]);
    b.wire(I('vss'), U('GND'), 0, [[35, 20.5], [U('GND')[0], 20.5]]);
    b.wire(I('le'), I('vss'), 0, [[32, 13.5], [35, 13.5]]);
    b.wire(b.pin(d, 'com1'), I('vss'), 0, [[46, 9], [36, 9], [36, 10], [35, 10]]);
    (['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const).forEach((sg, i) => {
      const r = b.add('resistor', 38, -2 - 1.2 * i, { ohms: 330 }), o = I(sg), sp = b.pin(d, sg);
      b.wire(o, b.pin(r, 'p1'), 2 + (i % 6), [[o[0], 7 - 0.5 * i], [37, 7 - 0.5 * i], [37, -2 - 1.2 * i]]);
      const y = sp[1] < 3 ? sp[1] - 1 - 0.4 * i : sp[1] + 1 + 0.4 * i;
      b.wire(b.pin(r, 'p2'), sp, 2 + (i % 6), [[43 - 0.3 * i, -2 - 1.2 * i], [43 - 0.3 * i, y], [sp[0], y]]);
    });
    return b.doc();
  } },
  { id: 'ring', name: 'ex_ring', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().ring, program: 'code' });
    const s = b.add('ledstrip', 30, 14, { n: 12 });
    const P = (id: string) => b.pin(s, id), U = (id: string) => b.pin(u, id);
    b.wire(P('din'), U('D6'), 4, [[30, 18], [U('D6')[0], 18]]);
    b.wire(P('gnd'), U('GND'), 0, [[32, 19.5], [U('GND')[0], 19.5]]);
    b.wire(P('vcc'), U('5V'), 1, [[31, 16], [44, 16], [44, 44], [U('5V')[0], 44]]);
    return b.doc();
  } },
  { id: 'ir', name: 'ex_ir', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().ir, program: 'code' });
    const s = b.add('ir_receiver', 20, 14);
    const P = (id: string) => b.pin(s, id), U = (id: string) => b.pin(u, id);
    b.wire(P('out'), U('D11'), 4, [[20, 18], [U('D11')[0], 18]]);
    b.wire(P('gnd'), U('GND'), 0, [[21, 19.5], [U('GND')[0], 19.5]]);
    b.wire(P('vcc'), U('5V'), 1, [[22, 16], [32, 16], [32, 44], [U('5V')[0], 44]]);
    return b.doc();
  } },
  { id: 'seg4', name: 'ex_seg4', build: () => {
    // Segments a…g from D2…D8 through 680 Ω (at most 7 × 4.4 mA into one digit pin); digits D1…D4 from D9…D12.
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().seg4, program: 'code' });
    const d = b.add('seg7x4', 40, 8, { common: 'cathode', color: 'red' });
    const U = (id: string) => b.pin(u, id);
    (['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const).forEach((sg, i) => {
      const q = U(`D${2 + i}`), r = b.add('resistor', 26, 10 + i, { ohms: 680 }), sp = b.pin(d, sg);
      b.wire(q, b.pin(r, 'p1'), 2 + (i % 6), [[q[0], 18 - 0.3 * i], [25 - 0.4 * i, 18 - 0.3 * i], [25 - 0.4 * i, 10 + i]]);
      const x = 31 + 0.3 * i, y = sp[1] < 5 ? 0.5 - 0.3 * i : 9.5 + 0.0 * i;
      b.wire(b.pin(r, 'p2'), sp, 2 + (i % 6), [[x, 10 + i], [x, sp[1] < 5 ? y : sp[1] + 1 + 0.3 * i], [sp[0], sp[1] < 5 ? y : sp[1] + 1 + 0.3 * i]]);
    });
    ['d1', 'd2', 'd3', 'd4'].forEach((id, i) => {
      const q = U(`D${9 + i}`), dp = b.pin(d, id), y = dp[1] < 5 ? -0.8 - 0.4 * i : 17.5 + 0.3 * i;
      b.wire(q, dp, 0, [[q[0], 20.5 - 0.3 * i], [54 + 0.4 * i, 20.5 - 0.3 * i], [54 + 0.4 * i, y], [dp[0], y]]);
    });
    return b.doc();
  } },
  // 1.7.0: interrupts, I2C and SPI buses, encoder motor and the digital instruments.
  { id: 'interrupt', name: 'ex_interrupt', build: () => {
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().interrupt, program: 'code' });
    const k = b.add('button', 20, 14);
    b.wire(b.pin(u, 'D2'), b.pin(k, '2a'), 4, [[24, 14]]);
    b.wire(b.pin(k, '1a'), b.pin(u, 'GND'), 0, [[20, 12], [11, 12]]);
    return b.doc();
  } },
  { id: 'encoder', name: 'ex_encoder', build: () => {
    // Low-side MOSFET from D9 (220 Ω gate resistor), flyback diode across the motor, encoder A → D2 and B → D4, pot on A0.
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().encoder, program: 'code' });
    const m = b.add('motor_encoder', 34, 14);
    const q = b.add('nmos', 46, 20);
    const rg = b.add('resistor', 40, 25, { ohms: 220 });
    const dd = b.add('diode', 46, 9, {}, 180);
    const pot = b.add('pot', 22, 47, { ohms: 10000 }, 180);
    const U = (id: string) => b.pin(u, id), M = (id: string) => b.pin(m, id), Q = (id: string) => b.pin(q, id);
    b.wire(M('m1'), U('5V'), 1, [[34, 16.4], [31, 16.4], [31, 44], [13, 44]]);
    b.wire(M('vcc'), M('m1'), 1, [[38, 15.6], [34, 15.6]]);
    b.wire(M('gnd'), U('GND'), 0, [[35, 17.2], [11, 17.2]]);
    b.wire(M('a'), U('D2'), 4, [[36, 19.4], [24, 19.4]]);
    b.wire(M('b'), U('D4'), 5, [[37, 18.6], [22, 18.6]]);
    b.wire(M('m2'), Q('d'), 6, [[39, 21.6], [47, 21.6]]);
    b.wire(U('D9'), b.pin(rg, 'p1'), 3, [[16, 20.4], [33, 20.4], [33, 25]]);
    b.wire(b.pin(rg, 'p2'), Q('g'), 3, [[46, 25]]);
    b.wire(Q('s'), U('GND2'), 0, [[48, 26.5], [48, 45.2], [14, 45.2]]);
    b.wire(b.pin(dd, 'a'), Q('d'), 6, [[46, 13], [49.5, 13], [49.5, 22.4], [47, 22.4]]);
    b.wire(b.pin(dd, 'k'), M('m1'), 1, [[43, 3], [32.6, 3], [32.6, 14.8], [34, 14.8]]);
    b.wire(b.pin(pot, 'w'), U('A0'), 2, [[21, 44.6], [19, 44.6]]);
    b.wire(b.pin(pot, 'l'), U('GND3'), 0, [[22, 45.8], [15, 45.8]]);
    b.wire(b.pin(pot, 'r'), U('5V'), 1, [[20, 49.6], [13, 49.6]]);
    return b.doc();
  } },
  { id: 'lcdi2c', name: 'ex_lcdi2c', build: () => {
    // Four wires to the display; an I2C analyser on the same two lines shows each transfer.
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().lcdi2c, program: 'code' });
    const l = b.add('lcd_i2c', 6, 18);
    const a = b.add('i2c_analyzer', 40, 30);
    const U = (id: string) => b.pin(u, id), L = (id: string) => b.pin(l, id), A = (id: string) => b.pin(a, id);
    b.wire(L('gnd'), U('GND'), 0, [[6, 20], [11, 20]]);
    b.wire(L('vcc'), U('5V'), 1, [[7, 19], [0.5, 19], [0.5, 44], [13, 44]]);
    b.wire(L('sda'), U('A4'), 2, [[8, 19.4], [37, 19.4], [37, 45], [23, 45]]);
    b.wire(L('scl'), U('A5'), 3, [[9, 19.8], [36.4, 19.8], [36.4, 44.4], [24, 44.4]]);
    b.wire(U('A4'), A('sda'), 2, [[23, 46.4], [40, 46.4]]);
    b.wire(U('A5'), A('scl'), 3, [[24, 47.2], [41, 47.2]]);
    b.wire(U('GND2'), A('gnd'), 0, [[14, 48], [42, 48]]);
    return b.doc();
  } },
  { id: 'expander', name: 'ex_expander', build: () => {
    // LEDs from 5 V through 330 Ω into P0…P3 (the expander sinks); push-button from P7 to GND; INT → D2.
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().expander, program: 'code' });
    const x = b.add('i2c_expander', 26, 12, {}, 180);
    const k = b.add('button', 6, 10);
    const U = (id: string) => b.pin(u, id), X = (id: string) => b.pin(x, id);
    b.wire(X('gnd'), U('GND'), 0, [[26, 11.6], [28, 11.6], [28, 20.5], [11, 20.5]]);
    b.wire(X('vcc'), U('5V'), 1, [[25, 11.2], [29, 11.2], [29, 45.6], [13, 45.6]]);
    b.wire(X('sda'), U('A4'), 2, [[24, 10.8], [30, 10.8], [30, 45], [23, 45]]);
    b.wire(X('scl'), U('A5'), 3, [[23, 10.4], [31, 10.4], [31, 44.4], [24, 44.4]]);
    b.wire(X('int'), U('D2'), 4, [[22, 10], [32, 10], [32, 21.2], [24, 21.2]]);
    const rail: Pt[] = [];
    ['p0', 'p1', 'p2', 'p3'].forEach((p, i) => {
      const a = 21 - 3 * i, led = b.add('led', a, 8, { color: ['red', 'yellow', 'green', 'blue'][i] });
      const r = b.add('resistor', a, 5.5, { ohms: 330 }, 270);
      b.wire(b.pin(r, 'p1'), b.pin(led, 'a'), 9);
      const xp = X(p), y = 9 + 0.6 * i;
      b.wire(b.pin(led, 'k'), xp, 6, [[a + 1, y], [xp[0], y]]);
      rail.push(b.pin(r, 'p2'));
    });
    for (let i = 1; i < rail.length; i++) b.wire(rail[i - 1], rail[i], 1);
    b.wire(rail[rail.length - 1], U('5V'), 1, [[0.6, 1.5], [0.6, 46.2], [13, 46.2]]);
    b.wire(X('p7'), b.pin(k, '2b'), 5);
    b.wire(b.pin(k, '1b'), U('GND'), 0, [[6, 21], [11, 21]]);
    return b.doc();
  } },
  { id: 'spi595', name: 'ex_spi595', build: () => {
    // The 74HC595 on the SPI pins: SCK (D13) → SRCLK, MOSI (D11) → SER, D10 → RCLK; an SPI analyser decodes the bytes.
    const b = new B();
    const u = b.add('ev1', UNO_X, UNO_Y, { code: sketches().spi595, program: 'code' });
    const sr = b.add('shift595', 30, 12);
    const sa = b.add('spi_analyzer', 18, 8);
    const vcc = b.pin(u, '5V'), gnd = b.pin(u, 'GND');
    b.wire(vcc, b.pin(sr, 'vcc'), 1, [[13, 46], [44, 46], [44, 7], [30, 7]]);
    b.wire(b.pin(sr, 'vcc'), b.pin(sr, 'srclr'), 1, [[30, 7], [36, 7]]);
    b.wire(gnd, b.pin(sr, 'gnd'), 0, [[11, 17], [37, 17]]);
    b.wire(b.pin(sr, 'gnd'), b.pin(sr, 'oe'), 0, [[38.5, 12], [38.5, 9], [33, 9]]);
    b.wire(b.pin(u, 'D11'), b.pin(sr, 'ser'), 2, [[14, 16], [32, 16], [32, 10]]);
    b.wire(b.pin(u, 'D13'), b.pin(sr, 'srclk'), 3, [[12, 15], [35, 15], [35, 10]]);
    b.wire(b.pin(u, 'D10'), b.pin(sr, 'rclk'), 6, [[15, 14], [34, 14], [34, 10]]);
    b.wire(b.pin(u, 'D13'), b.pin(sa, 'sck'), 3, [[12, 10.5], [18, 10.5]]);
    b.wire(b.pin(u, 'D11'), b.pin(sa, 'mosi'), 2, [[14, 11.5], [19, 11.5]]);
    b.wire(b.pin(u, 'D12'), b.pin(sa, 'miso'), 5, [[13, 11], [20, 11]]);
    b.wire(b.pin(u, 'D10'), b.pin(sa, 'cs'), 6, [[15, 12.5], [21, 12.5]]);
    b.wire(b.pin(sa, 'gnd'), gnd, 0, [[22, 13.5], [10.4, 13.5], [10.4, 21], [11, 21]]);
    const q = ['qa', 'qb', 'qc', 'qd', 'qe', 'qf', 'qg', 'qh'];
    const ends: Pt[] = [];
    q.forEach((id, i) => {
      const x = 46 + 3 * i;
      const led = b.add('led', x, 4, { color: i < 4 ? 'green' : 'red' });
      const r = b.add('resistor', x + 1, 0, { ohms: 330 }, 270);
      const qp = b.pin(sr, id), y = qp[1] > 11 ? 13.5 + 0.4 * i : 8.5;
      b.wire(qp, b.pin(led, 'a'), 4, [[qp[0], y], [x, y]]);
      b.wire(b.pin(led, 'k'), b.pin(r, 'p1'), 9);
      const e = b.pin(r, 'p2');
      if (ends.length) b.wire(ends[ends.length - 1], e, 0);
      ends.push(e);
    });
    b.wire(ends[0], b.pin(sr, 'gnd'), 0, [[42, ends[0][1]], [42, 13], [37, 13]]);
    return b.doc();
  } },
  { id: 'logic', name: 'ex_logic', build: () => {
    // No board: a 4-bit binary count at 1 kHz into the logic analyser; the counter on D0 reads 500 Hz.
    // D3 also lights an LED through 330 Ω, with an ammeter in series and a voltmeter across the LED.
    const b = new B();
    const g = b.add('pattern_gen', 4, 20, { pattern: '00 01 02 03 04 05 06 07 08 09 0A 0B 0C 0D 0E 0F', rate: 1000 });
    const la = b.add('logic_analyzer', 24, 10, { tdiv: 1e-3 });
    const fc = b.add('freq_counter', 24, 24, { gate: 0.1 });
    const am = b.add('ammeter', 4, 32);
    const r = b.add('resistor', 10, 32, { ohms: 330 });
    const led = b.add('led', 16, 32, { color: 'green' });
    const vm = b.add('voltmeter', 15, 42);
    const G = (id: string) => b.pin(g, id), A = (id: string) => b.pin(la, id);
    b.wire(G('gnd'), A('gnd'), 0, [[4, 22.6], [22.6, 22.6], [22.6, 12], [24, 12]]);
    (['d0', 'd1', 'd2', 'd3'] as const).forEach((d, i) => b.wire(G(d), A(d), 2 + i, [[5 + i, 21.6 - 0.6 * i], [20 + 0.6 * i, 21.6 - 0.6 * i], [20 + 0.6 * i, 11 + 0.3 * i + 0.4 * i], [25 + i, 11 + 0.7 * i]]));
    b.wire(G('d0'), b.pin(fc, 'in'), 2, [[5, 26], [24, 26]]);
    b.wire(b.pin(fc, 'gnd'), G('gnd'), 0, [[28, 27], [3, 27], [3, 20], [4, 20]]);
    b.wire(G('d3'), b.pin(am, 'pos'), 5, [[8, 23.4], [2, 23.4], [2, 32]]);
    b.wire(b.pin(am, 'neg'), b.pin(r, 'p1'), 5, [[9, 32]]);
    b.wire(b.pin(r, 'p2'), b.pin(led, 'a'), 5);
    b.wire(b.pin(led, 'k'), G('gnd'), 0, [[17, 34], [1, 34], [1, 21], [4, 21]]);
    b.wire(b.pin(vm, 'pos'), b.pin(led, 'a'), 5, [[15, 43], [13, 43], [13, 36], [16, 36]]);
    b.wire(b.pin(vm, 'neg'), b.pin(led, 'k'), 0, [[18, 43], [20, 43], [20, 35.2], [17, 35.2]]);
    return b.doc();
  } },
  // 1.8.0: analyses and subcircuits. Open «Análisis» to plot them.
  { id: 'bode', name: 'ex_bode', build: () => bodeDoc() },
  { id: 'ivsweep', name: 'ex_ivsweep', build: () => {
    // Bench supply → ammeter → 220 Ω → red LED, voltmeter across the LED: sweep the supply from 0 to 5 V.
    const b = new B();
    const ps = b.add('psu', 0, 10, { volts: 5 });
    const am = b.add('ammeter', 8, 4);
    const r = b.add('resistor', 10, 11, { ohms: 220 });
    const led = b.add('led', 16, 11, { color: 'red' });
    const vm = b.add('voltmeter', 16, 4);
    b.wire(b.pin(ps, 'pos'), b.pin(am, 'pos'), 1, [[6.5, 10], [6.5, 4]]);
    b.wire(b.pin(am, 'neg'), b.pin(r, 'p1'), 1, [[11, 7], [10, 7]]);
    b.wire(b.pin(r, 'p2'), b.pin(led, 'a'), 1);
    b.wire(b.pin(led, 'k'), b.pin(ps, 'neg'), 0, [[17, 16], [0, 16]]);
    b.wire(b.pin(vm, 'pos'), b.pin(led, 'a'), 5);
    b.wire(b.pin(vm, 'neg'), b.pin(led, 'k'), 0, [[19, 13], [17, 13]]);
    return b.doc();
  } },
  { id: 'subckt', name: 'ex_subckt', build: () => subcktDoc() },
  // 1.5.0: the first example laid out on a printed circuit board (PCB view).
  { id: 'pcb', name: 'ex_pcb', build: () => withExamplePcb(EXAMPLES[0].build()) },
  // 1.10.0: SMD parts, a part on the bottom side, ground pour, keep-out, teardrops, mounting holes and autorouted tracks.
  { id: 'pcbsmd', name: 'ex_pcbsmd', build: () => withAdvancedPcb(EXAMPLES.find((e) => e.id === 'timer555')!.build()) },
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

/** 1.8.0: generator → 1 kΩ → 100 nF to COM, voltmeter across the capacitor (corner 1/(2πRC) ≈ 1.59 kHz). */
function bodeDoc(): CircuitDoc {
  const b = new B();
  const g = b.add('funcgen', 0, 10, { wave: 'sine', freq: 1000, amp: 1, offset: 0 });
  const r = b.add('resistor', 10, 11, { ohms: 1000 });
  const c = b.add('capacitor', 16, 11, { farads: 100e-9 }, 90);
  const vm = b.add('voltmeter', 20, 8);
  b.wire(b.pin(g, 'pos'), b.pin(r, 'p1'), 1, [[3, 11]]);
  b.wire(b.pin(r, 'p2'), b.pin(c, 'p1'), 1);
  b.wire(b.pin(g, 'neg'), b.pin(c, 'p2'), 0, [[0, 16], [16, 16]]);
  b.wire(b.pin(vm, 'pos'), b.pin(c, 'p1'), 5, [[20, 9.5], [16, 9.5]]);
  b.wire(b.pin(vm, 'neg'), b.pin(g, 'neg'), 0, [[23, 18], [-2, 18], [-2, 10]]);
  return b.doc();
}

/** 1.8.0: an RC block (ports IN, OUT, GND) used twice in cascade; the voltmeter reads the second output. */
function subcktDoc(): CircuitDoc {
  const d = new B();
  // IN and GND are turned around so their flags point away from the wires.
  const pin = d.add('port', 2, 10, { name: 'IN' }, 180), pout = d.add('port', 16, 10, { name: 'OUT' }), pg = d.add('port', 2, 14, { name: 'GND' }, 180);
  const r = d.add('resistor', 6, 10, { ohms: 1000 }), c = d.add('capacitor', 12, 10, { farads: 100e-9 }, 90);
  d.wire(d.pin(pin, 'p'), d.pin(r, 'p1'), 1);
  d.wire(d.pin(r, 'p2'), d.pin(c, 'p1'), 1);
  d.wire(d.pin(c, 'p1'), d.pin(pout, 'p'), 1, [[12, 8], [16, 8]]);
  d.wire(d.pin(c, 'p2'), d.pin(pg, 'p'), 0, [[12, 14]]);
  const def: SubcktDef = { id: 'rc', name: 'RC', parts: d.parts, wires: d.wires };
  const b = new B();
  const props = { def: def.id, name: def.name, ports: portsOf(def).join(',') };
  const g = b.add('funcgen', 0, 10, { wave: 'sine', freq: 500, amp: 1, offset: 0 });
  const u1 = b.add('subckt', 8, 12, props), u2 = b.add('subckt', 18, 12, props);
  const vm = b.add('voltmeter', 26, 12);
  b.wire(b.pin(g, 'pos'), b.pin(u1, 'IN'), 1, [[3, 13], [8, 13]]);
  b.wire(b.pin(u1, 'OUT'), b.pin(u2, 'IN'), 1, [[10, 14], [18, 14]]);
  b.wire(b.pin(u1, 'GND'), b.pin(g, 'neg'), 0, [[12, 16], [0, 16]]);
  b.wire(b.pin(u2, 'GND'), b.pin(g, 'neg'), 0, [[22, 17], [-1, 17], [-1, 10]]);
  b.wire(b.pin(vm, 'pos'), b.pin(u2, 'OUT'), 5, [[26, 15], [20, 15]]);
  b.wire(b.pin(vm, 'neg'), b.pin(g, 'neg'), 0, [[29, 18], [-2, 18], [-2, 10]]);
  return { ...b.doc(), subckts: [def] };
}
