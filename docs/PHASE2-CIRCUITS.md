# Fase 2: Circuitos (estado en master)

> **Vigente en la 1.0.** Ya no es un plan: el editor de circuitos está implementado en la misma app. Este archivo resume lo que el código hace hoy. El detalle de hitos está en `PHASE2-MILESTONES.md`, los 104 criterios en `ACCEPTANCE-PHASE2.md`, el compilador en `FIRMWARE-COMPILE.md` y lo diferido a 1.1 en `ROADMAP.md`.

> El plan inicial que ocupaba este archivo (protoboard + placa de terceros, compilador por decidir, «nada de esto está implementado») quedó sustituido por la spec cerrada y por el merge `1c60a53`.

## Qué hay en la 1.0

Un editor de circuitos 2D en el navegador, sin servidor, en la misma app que el diseño 3D. El selector **[Diseño 3D | Circuito]** (`data-testid=mode-circuit`) cambia de vista; el circuito se guarda en una sección `circuit` del mismo archivo de proyecto.

- Lienzo SVG con protoboards de 830 y 400 puntos (columnas de 5 y rieles ±); resaltado de tira al pasar el ratón.
- Piezas del catálogo (`src/circuits/catalog.ts`): resistencia (valor editable), LED de colores y RGB, diodo, pilas de 9 V, AA ×1–4 y de botón, pulsador, interruptor deslizante, potenciómetro, fotorresistencia, sensor de temperatura, zumbador, servo, motor DC, multímetro (V, A, Ω) y la **placa EV-1** (ATmega328P, SVG propio en `src/circuits/ui/draw.ts`).
- Cables por clic o arrastre, 10 colores (teclas 0–9), codos, mover, rotar (R), duplicar, borrar, deshacer/rehacer.
- Simulación DC en el hilo principal troceado por fotograma: LED que se enciende, avisa si I > 20 mA o se daña si I ≥ 100 mA, cortocircuitos, patas sin conectar, polaridad, sobrecorriente de pin si |I| > 40 mA. Panel «Comprobación» antes de simular. Iniciar/Detener (Ctrl+Enter).
- Programación de la EV-1: **Texto** (intérprete de un subconjunto de C/C++ para sketches `.ino`, errores en español con línea), **Bloques** y **Bloques + Texto** (Blockly, Apache-2.0), o **Cargar firmware (.hex)** ejecutado con avr8js (MIT). Monitor serie con envío. Exportar `.ino` y lista de componentes (CSV).
- 8 ejemplos propios: LED con pila, serie y paralelo, parpadeo, semáforo, pulsador, potenciómetro → LED, servo y melodía.

La palabra de marca de placas de terceros no aparece en la UI (`npm run check:brand`; F2-US-25). La compatibilidad de pines y sketches, y la nota de no afiliación, están solo en el README (y se citan en `COMPLIANCE.md`).

## Qué no está en la 1.0 (no decir lo contrario)

- Osciloscopio, trazador serie, vista esquemática, dos placas EV-1 simultáneas, notas en el lienzo de circuitos y LCD 16×2: ver `ROADMAP.md` (1.1).
- Compilación C++ completa con avr-gcc en WebAssembly: prevista como paquete aparte opcional (2.2), no está en el repo.
- micro:bit, ATtiny, transitorios/AC, depurador con puntos de interrupción, lecciones, cuentas y galería: después de 1.0.

## Stack (el que corre de verdad)

| Pieza | Elección en este árbol | Licencia |
|---|---|---|
| Intérprete de sketches `.ino` | Propio (`src/circuits/mcu/`) | Apache-2.0 |
| Ejecución de `.hex` | `avr8js` | MIT |
| Editor de texto | CodeMirror 6 + `@codemirror/lang-cpp` | MIT |
| Bloques | Blockly 13.5, cargado bajo demanda; media en `public/vendor/blockly-media/` | Apache-2.0 |
| Solver eléctrico | Propio, análisis nodal DC con diodo por tramos (`src/circuits/sim/`) | Apache-2.0 |
| Dibujo | SVG propio; la placa es EV-1, no una silueta de terceros | Apache-2.0 |
| Simulación | Hilo principal troceado (presupuesto 8 ms); no hay Worker de circuitos en este commit | — |

## Pruebas

`docs/ACCEPTANCE-PHASE2.md` mapea los 104 criterios: 64 con prueba automática, 34 de verificación manual o parcial, 4 aplazados a 1.1 y 2 abiertos aceptados para 1.1 (F2-US-14.5 y F2-US-22.1). Las e2e de circuitos están en `e2e/circuits.spec.ts`.
