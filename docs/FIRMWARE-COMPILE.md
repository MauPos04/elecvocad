# Compilar sketches Arduino sin servidor: decisión

> Estado: **aprobada** (2026-12-07). Decisión técnica de los mantenedores tras un spike corto. Criterios de producto: spec de circuitos (F2-US-14, 15, 23.3; ver `specs/002-circuits/spec.md` y ADR 0005).

## Decisión
**Para la 1.0: (b) intérprete propio de un subconjunto de Arduino C/C++ que corre 100 % en el navegador + (c) cargar un `.hex` compilado fuera (Arduino IDE / arduino-cli del usuario) y ejecutarlo con avr8js (MIT).** La opción **(a) avr-gcc en WebAssembly** es técnicamente viable y queda **planificada como complemento opcional, distribuido aparte y descargado bajo demanda** (fase 2.2), no dentro del repo Apache-2.0. La (d) (arduino-cli local) queda cubierta por (c): el usuario compila en su equipo y carga el `.hex`.

## Estado de la decisión (2026-12-07)
- **1.0:** intérprete propio (b) + «Cargar firmware (.hex)» con avr8js (c), implementados en `src/circuits/mcu/`. Sin servidor, sin coste, sin enviar código fuera.
- **C++ completo:** queda para **2.2** con avr-gcc WASM como **paquete aparte y opcional** (GPL, revisión de licencia antes; ver «Plan para (a)»). Si en 1.1 se quisiera adelantar, solo con esa misma separación.
- La placa simulada es la **EV-1** propia (ATmega328P a 16 MHz). En la UI no aparece la marca de terceros; en documentación se declara: la EV-1 es compatible a nivel de pines y de sketches con Arduino Uno (ATmega328P). *Arduino es una marca registrada de Arduino SA. Elecvocad no está afiliado, asociado, autorizado ni respaldado por Arduino SA.*
- En la UI la acción (c) se llama «Cargar firmware (.hex)»; la ayuda indica compilar en el equipo para ATmega328P a 16 MHz (p. ej. Arduino IDE o arduino-cli, mención solo en documentación).
- Bloques (F2-US-18): Blockly 13.5 (Apache-2.0) genera C++ del mismo subconjunto, que ejecuta el intérprete.

## Qué se probó en el spike (≈ 30 min)
| Opción | Hallazgo | Veredicto hoy |
|---|---|---|
| (a) avr-gcc/binutils en WASM | Existen builds públicos: `@horang-corp/avr-gcc-wasm` 0.2.0 (11 MB comprimido, **55 MB** desempaquetado, prueba de concepto con flags de un firmware concreto; GCC/binutils **GPL-3.0+**, núcleo Arduino precompilado con licencias de sus autores), `@silinx/avr-gcc` (32 MB, AGPL/GPL/LGPL), `begeistert/wasm-toolchains` (~200 MB, GCC 15) y `arduino-web` (carga el compilador desde un CDN). Todos funcionan en un Worker y producen `.hex` reales. | Viable, pero pesado, de terceros poco maduros y con obligaciones GPL (publicar fuente correspondiente, scripts de build). No cabe en el repo Apache sin separarlo. |
| (b) intérprete propio | Escrito desde cero en TypeScript, Apache-2.0, pocos KB, errores en español con línea. Cubre los ejemplos y los sketches de principiante. | **Elegida** como ruta por defecto. |
| (c) `.hex` + avr8js | avr8js 0.21.1 (MIT, 400 KB) emula CPU, timers/PWM, GPIO, ADC y USART del ATmega328P. Probado con un Blink y un lector ADC→serie ensamblados en las pruebas. | **Elegida** como vía avanzada (fidelidad real del AVR). |
| (d) arduino-cli local | Requiere instalación del usuario; no hay forma segura de invocarlo desde una web estática. | Se documenta como "compila en tu equipo y carga el `.hex`" (= c). |
| Builder remoto (p. ej. servicios en la nube de terceros) | Requiere servidor y envía el código del usuario fuera. | **Descartado** (sin backend, privacidad, posible coste). |

## Trade-offs de la ruta elegida
- **Pro:** 0 MB extra, arranque < 100 ms, sin red, sin GPL, mensajes de error en español con la línea exacta (F2-US-15), funciona igual en Vitest y en el navegador.
- **Contra:** no es C++ completo. Lista cerrada de lo soportado (F2-US-14.6) en la ayuda y abajo; lo no soportado da error "no soportado" con la línea, nunca un fallo silencioso. Las librerías de terceros no corren en el intérprete (sí en un `.hex`).
- **Fidelidad de tiempo:** `delay`, `millis`, `micros` usan el reloj simulado exacto; cada sentencia cuesta 1 µs simulado (un bucle sin `delay` no congela la UI: la ejecución se trocea por fotograma). Tipos con semántica AVR: `int` de 16 bits con desbordamiento, `long` 32 bits, `unsigned`, `float`.

### Subconjunto soportado por el intérprete (1.0)
- Estructura: `setup()`, `loop()`, funciones propias con parámetros y retorno, variables globales/locales, `const`, `#define` simple, arrays de 1 dimensión con inicializador, `sizeof`.
- Tipos: `void bool boolean char byte int unsigned short long word float double` y `uint8_t int8_t uint16_t int16_t uint32_t int32_t`.
- Control: `if/else`, `for`, `while`, `do…while`, `switch/case/default`, `break`, `continue`, `return`; operadores aritméticos, lógicos, de bits, comparación, ternario, `++/--`, asignación compuesta, *casts*.
- API: `pinMode`, `digitalWrite`, `digitalRead`, `analogRead`, `analogWrite` (pines PWM 3, 5, 6, 9, 10, 11), `delay`, `delayMicroseconds`, `millis`, `micros`, `map`, `constrain`, `min`, `max`, `abs`, `pow`, `sqrt`, `sin`, `cos`, `random`, `randomSeed`, `tone`, `noTone`, `pulseIn`, `Serial.begin/print/println/available/read/write`, `Servo` (`#include <Servo.h>`, `attach`, `write`, `read`, `detach`), constantes `HIGH LOW INPUT OUTPUT INPUT_PULLUP LED_BUILTIN A0–A5 true false DEC HEX BIN`.
- No soportado (error claro): `attachInterrupt`, punteros, clases propias, `String`, `struct`, plantillas, librerías distintas de `Servo.h`.

## Licencias
- Intérprete: código propio Apache-2.0. avr8js: MIT (en `THIRD_PARTY_LICENSES`/`NOTICE`). CodeMirror 6 y `@codemirror/lang-cpp`: MIT.
- `.hex` del usuario: es su programa; la app no lo distribuye, solo lo ejecuta en su navegador. Si el usuario lo compiló con el núcleo Arduino (LGPL-2.1) las obligaciones de esa licencia son del usuario al distribuir su binario, no nuestras.
- Los programas de prueba AVR de este repo están escritos en ensamblador propio y se ensamblan con el ensamblador incluido en avr8js (MIT): no contienen código de avr-libc, libgcc ni del núcleo Arduino.

## Plan para (a) (fase 2.2, requiere aprobación)
1. Paquete aparte `elecvocad-avr-toolchain` (repo propio, licencia GPL-3.0 de GCC/binutils + avr-libc BSD + núcleo Arduino LGPL-2.1), con fuente correspondiente, parches y scripts de build reproducibles.
2. La app lo descarga **solo si el usuario lo pide** (botón "Compilador completo", ~10–15 MB comprimidos, barra de progreso y tamaño — F2-US-23.3), lo guarda en Cache Storage y lo ejecuta en un Worker. La app Apache-2.0 solo habla con él por mensajes (argv + sistema de archivos virtual): no se enlaza ni se copia código GPL en el bundle.
3. libgcc tiene la excepción de runtime de GCC: el binario del usuario no queda bajo GPL. avr-libc es BSD. El núcleo Arduino (LGPL-2.1) se enlaza en el `.hex` del usuario: como el `.hex` no sale de su navegador no hay distribución; si lo distribuye, aplica LGPL (aviso en la ayuda).
4. Antes de publicar: revisión de licencias independiente y prueba de tamaño/tiempo (≤ 3 s compilando Blink con caché).
