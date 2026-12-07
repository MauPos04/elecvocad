# Fase 2 (Circuitos): plan de hitos y estado

> Estado: plan de ingeniería de los mantenedores, actualizado 2026-12-07. Manda la spec de circuitos **cerrada** (25 historias, 104 criterios; resumen vivo en `specs/002-circuits/spec.md`). **Entregado en la 1.0** (merge `1c60a53`). Lo diferido a 1.1 se lista también en `ROADMAP.md`.

## Decisiones aplicadas
- **Placa EV-1** propia (SVG original): en la UI solo «EV-1» / «Placa EV-1»; ningún nombre ni logo de terceros (F2-US-25, verificado por `npm run check:brand`). En docs/README: compatible con Arduino Uno, con la nota de no afiliación de §4.3.
- **Compilador 1.0:** intérprete propio + «Cargar firmware (.hex)» con avr8js. C++ completo (avr-gcc WASM, paquete aparte y opcional) en 2.2. Ver `FIRMWARE-COMPILE.md`.
- **Multímetro (V/A/Ω) y bloques en la 1.0.** Bloques con Blockly (Apache-2.0).
- **Misma app** con selector [Diseño 3D | Circuito]; un solo archivo de proyecto guarda 3D y circuito.
- **1.1:** osciloscopio, trazador serie, esquemático, LCD 16×2. micro:bit después. Fuera de 1.0 los «bloques de código de fase 3» de la v2 de diseño.
- Umbrales: aviso LED > 20 mA, LED dañado ≥ 100 mA, aviso de pin > 40 mA. Blink `delay(1000)` = 0,5 Hz; `delay(500)` = 1 Hz.
- Recorte si hay atraso: primero sensor de temperatura y motor DC (hoy ambos implementados).
- Hilo de simulación: principal troceado por fotograma (presupuesto 8 ms); cumple F2-US-23.2 (medido 1,00× y ≈ 15 ms de respuesta). Worker solo si deja de cumplirse.

## Hitos
| Hito | Contenido | Criterios | Estado |
|---|---|---|---|
| **H2.0** Spike compilador | Decisión (b)+(c) | 14.6, 23.3 | ✅ `FIRMWARE-COMPILE.md` |
| **H2.1** Núcleo eléctrico | Netlist por geometría, solver MNA DC con diodo por tramos, avisos | 03, 06–09 | ✅ pruebas unitarias |
| **H2.2** Editor de punta a punta | Selector 3D/Circuito, lienzo SVG, paleta, colocar/mover/rotar/borrar/duplicar, cables con colores y codos, inspector, deshacer/rehacer, guardado en el proyecto, i18n es/en | 01, 02, 04, 05, 19, 24 | ✅ e2e LED + R + pila |
| **H2.3** Placa EV-1 | **Placa EV-1** (SVG propio, cabezales D0–D13/A0–A5/5V/3V3/GND/VIN/RST/AREF/IOREF/SDA/SCL, LED L/TX/RX/ON, USB-C, jack, RESET), intérprete, «Cargar firmware (.hex)» con avr8js, CodeMirror, monitor serie, errores con línea, ejemplos | 14–17, 21, 25 | ✅ e2e Blink 0,5 Hz, pulsador, potenciómetro → serie, marca |
| **H2.4** Catálogo e instrumentos | Pulsador, deslizante, potenciómetro, LDR, temperatura, servo, zumbador, LED RGB, diodo, motor DC, pilas 9 V / AA×1–4 / botón 3 V, multímetro V/A/Ω, lista de componentes + CSV, `.ino` | 10–12, 20 | ✅ (motor y RGB sin prueba dedicada) |
| **H2.5** Bloques | Bloques / Bloques + Texto / Texto, generador C++ → intérprete, una vía con aviso | 18 | ✅ e2e + equivalencia de trazas |
| **H2.6** Diseño v2 (P1 circuitos) | Protoboard realista con `boardEdge` #8C7F70 ✅, placa EV-1 ✅, cables con doble borde (casing + halo) ✅, panel «Comprobación» antes de simular ✅, vista previa de cable con tooltip de red 🟡 (hoy: cable fantasma + resaltado de tira), componentes con más detalle 🟡 | 02–04, 06, 09, 24 | parcial |
| **H2.7** QA | e2e completos, capturas, `ACCEPTANCE-PHASE2.md`, `npm run check`, revisión de QA independiente | todos | ✅ entregado |
| 1.1 | Osciloscopio, trazador serie, esquemático, LCD 16×2, 2 placas simultáneas (14.5), notas en el lienzo (22.1) | 13, 14.5, 16.6, 20.3, 22.1 | — |
| 2.2 | avr-gcc WASM opcional (paquete aparte), HC-SR04, Worker si hace falta | — | — |

## Riesgos abiertos
1. **Intérprete ≠ C++ completo:** lista cerrada + error claro + vía `.hex`.
2. **Hilo principal:** cumple hoy; vigilar con circuitos grandes (> 50 piezas con placa).
3. **Tema:** los colores de circuitos salen de `ThemeCircuits` en `src/theme/` (tema «Taller de cobre» por defecto, con esquema noche); `src/circuits/colors.ts` los lee y se refresca al cambiar de tema (`npm run check:theme`).
4. **Marca:** `check:brand` en `npm run check`; revisar con cada texto nuevo.
