# Fase 2 (Circuitos): criterios de aceptación → pruebas

> Mapa de los **104 criterios** de la spec de circuitos cerrada (25 historias; resumen vivo en `specs/002-circuits/spec.md`) a su estado en la **1.0**, más los criterios añadidos en la 1.1 (F2-US-26 y F2-US-27, simulación en el tiempo y variantes: `specs/004-transient-analysis/spec.md`) en la 1.2 (F2-US-20.3 y F2-US-28, esquema y circuitos integrados: `specs/005-schematic-and-ics/spec.md`) en la 1.3 (F2-US-29 a F2-US-31, LCD, sensor ultrasónico y tutoriales; F2-US-14.5 y F2-US-16.6 pasan a ✅: `specs/006-lcd-boards-plotter/spec.md`) en la 1.5 (F2-US-32, editor de PCB básico: `specs/008-pcb-editor/spec.md`) en la 1.6 (F2-US-33, componentes que faltaban: `specs/009-more-components/spec.md`) en la 1.7 (F2-US-34 a F2-US-38, interrupciones, I2C y SPI, depurador, instrumentos digitales y piezas nuevas: `specs/010-debug-instruments/spec.md`) en la 1.8 (F2-US-39 a F2-US-43, análisis, netlist SPICE, subcircuitos y hojas, lista de componentes: `specs/011-analysis-spice/spec.md`) y en la 1.10 (F2-US-44 a F2-US-51, PCB avanzada: vías, planos de cobre, zonas prohibidas, gotas, agujeros de montaje, autorruteo, SMD y cara inferior, archivos de fabricación, placa 3D y caja: `specs/013-pcb-advanced/spec.md`). Fecha: 2026-12-07 (hora de Bogotá). El ❌ de prioridad S que queda está detallado en `ROADMAP.md` (1.1).

**Resumen (190 criterios en 1.8.0):** ✅ cubierto por prueba automática: **152** · 🟡 implementado, verificación manual o parcial: **37** · ⏭ pendiente (no bloquea): **0** · ❌ pendiente (prioridad S): **1**.

## Leyenda de pruebas
- **U-trans** `tests/unit/transient.test.ts` · **U-teng** `tests/unit/transient-engine.test.ts` · **U-3d** `tests/unit/circuit3d.test.ts` · **U-var** `tests/unit/variants.test.ts` · **E-analog** `e2e/analog.spec.ts` (1.1.0) · **U-ics** `tests/unit/ics.test.ts` · **U-opamp** `tests/unit/opamp.test.ts` · **E-ics** `e2e/ics.spec.ts` (1.2.0) · **U-p3** `tests/unit/phase3.test.ts` · **U-tiny** `tests/unit/attiny85-spike.test.ts` · **E-p3** `e2e/phase3.spec.ts` (1.3.0) · **U-pcb** `tests/unit/pcb.test.ts` · **E-pcb** `e2e/pcb.spec.ts` (1.5.0). · **U-c16** `tests/unit/components16.test.ts` · **E-c16** `e2e/components16.spec.ts` (1.6.0). · **U-d17** `tests/unit/debug17.test.ts` · **E-d17** `e2e/debug17.spec.ts` (1.7.0). · **U-a18** `tests/unit/analysis18.test.ts` · **E-a18** `e2e/analysis18.spec.ts` (1.8.0). · **U-p10** `tests/unit/pcb110.test.ts` · **E-p10** `e2e/pcb110.spec.ts` (1.10.0).
- **U-solver** `tests/unit/circuit-solver.test.ts` · **U-interp** `tests/unit/arduino-interp.test.ts` · **U-engine** `tests/unit/circuit-engine.test.ts` · **U-examples** `tests/unit/circuit-examples.test.ts`.
- **E-…** `e2e/circuits.spec.ts`: E-led «LED + resistencia + pila 9 V construido a mano…», E-danado «sin resistencia el LED se daña…», E-blink «Blink… 0,5 Hz», E-pulsador, E-pot «potenciómetro… monitor serie», E-error «error de compilación…», E-guardar «guardar y reabrir…», E-instr «servo, LDR/TMP36 y multímetro», E-bloques «programa de bloques por defecto…», E-marca «F2-US-25…», E-rend «F2-US-23.2 / 15.4…».
- **check:brand** `scripts/check-brand-ui.mjs` (parte de `npm run check`).
- Capturas: `../screenshots-qa-circuits/` (fuera del repo) (c01–c11; p01–p04 de la PCB; m01–m15 de la 1.7.0, en claro y noche: 2D, esquema, 3D y PCB; n01–n11 de la 1.8.0: análisis, importación SPICE, subcircuitos, hoja, esquema, 3D y lista de componentes; p10-01 a p10-04 de la 1.10.0: PCB avanzada en claro, herramientas de noche, placa 3D en inglés y capa inferior).

## Tabla
| Criterio | Estado | Qué se comprueba / nota | Prueba |
|---|---|---|---|
| F2-US-01.1 | 🟡 | Selector [Diseño 3D · Circuito] + «Circuito nuevo» y lienzo vacío con mensaje propio; falta la entrada «Nuevo → Circuito» en el diálogo de proyectos de F1 | manual |
| F2-US-01.2 | ✅ | Mismo archivo de proyecto (sección `circuit`), cambio de vista sin pérdida | E-guardar |
| F2-US-01.3 | 🟡 | Zoom 10–800 %, F encuadra con margen, F en vacío = 100 % centrado | manual |
| F2-US-02.1 | ✅ | Colocar por clic o arrastre desde el panel; resistencia 1 kΩ seleccionada e inspector editable | E-led |
| F2-US-02.2 | ✅ | 220 Ω / 4,7 kΩ con unidad; fuera de 1 Ω–10 MΩ se rechaza con mensaje | U-solver «parses resistances» |
| F2-US-02.3 | 🟡 | Búsqueda por nombre y etiquetas (LED y LED RGB) | manual |
| F2-US-02.4 | 🟡 | R rota (E-led rota 2 veces), Supr, Ctrl+D, Ctrl+Z/Y (200 pasos) | E-led, E-guardar; resto manual |
| F2-US-02.5 | 🟡 | Borrar pieza borra sus cables; Ctrl+Z restaura ambos | manual |
| F2-US-03.1 | 🟡 | Hover resalta la tira de 5 y muestra «12c» | manual |
| F2-US-03.2 | ✅ | Netlist 10a–15a + cable 10e–20e; canal central separa e/f | U-solver «F2-US-03.2» |
| F2-US-03.3 | ✅ | Riel continuo de 50 puntos, separado de − y de los inferiores | U-solver «columns a–e connect…» |
| F2-US-03.4 | 🟡 | Ajuste a rejilla de 0,1 in; patas fuera de agujero → alerta «sin conectar» | U-solver 09.2 + manual |
| F2-US-03.5 | 🟡 | Mover la protoboard arrastra las piezas insertadas y sus cables | manual |
| F2-US-04.1 | ✅ | Cable entre dos terminales (clic-clic o arrastre); color automático (rojo a +/5V, negro a GND/−, resto rotando: D-propia) | E-led |
| F2-US-04.2 | 🟡 | Teclas 0–9 y muestrario con nombre en el inspector; sin menú contextual | manual |
| F2-US-04.3 | 🟡 | Doble clic añade codo; los codos se arrastran y se guardan; arrastrar un tramo aún no crea codo | manual |
| F2-US-04.4 | 🟡 | Extremo libre al soltar en vacío, Esc cancela, alerta al simular | manual |
| F2-US-04.5 | 🟡 | Reconectar arrastrando el extremo; cable a sí mismo no se crea | manual |
| F2-US-04.6 | 🟡 | Tooltip con el nombre del pin (D13, GND, A0) | manual |
| F2-US-05.1 | ✅ | Iniciar → Detener, contador mm:ss,d; Detener vuelve a reposo y 00:00,0 | E-blink, E-led |
| F2-US-05.2 | 🟡 | Interacción en simulación (pulsador, sliders) ✅; ediciones bloqueadas con «Detén la simulación para editar» | E-pulsador, E-pot; bloqueo manual |
| F2-US-05.3 | 🟡 | Lienzo vacío o sin fuente: sin error ni alertas falsas | manual |
| F2-US-06.1 | ✅ | LED rojo + 220 Ω a 5 V: 13,5 mA sin aviso (amperímetro en serie) | U-solver «F2-US-06.1–.4» |
| F2-US-06.2 | ✅ | 1 kΩ: 3,0 mA y brillo menor | U-solver |
| F2-US-06.3 | ✅ | 100 Ω: ≈29 mA con aviso de sobrecorriente (> 20 mA) | U-solver |
| F2-US-06.4 | ✅ | LED verde + 220 Ω: 12,6 mA | U-solver |
| F2-US-06.5 | ✅ | LED invertido: < 1 µA, sin daño, alerta de polaridad | U-solver «F2-US-06.5», E-led |
| F2-US-07.1 | ✅ | LED directo a 5 V: dañado (≥ 100 mA) para el resto de la simulación | U-engine «F2-US-07.1/.3» |
| F2-US-07.2 | ✅ | LED directo a 9 V: dañado + alerta | U-solver «F2-US-07», E-danado |
| F2-US-07.3 | ✅ | El daño no persiste al reiniciar | U-engine |
| F2-US-08.1 | ✅ | 9 V + 1 k + 2 k: 3,00 mA, 6,00 V / 3,00 V | U-solver «F2-US-08.1», E-instr (6 V en el multímetro) |
| F2-US-08.2 | ✅ | Paralelo 1 k ∥ 1 k a 5 V | U-solver «F2-US-08.2/.3» |
| F2-US-08.3 | ✅ | Mixto 6 V (4 AA) | U-solver |
| F2-US-08.4 | 🟡 | Dos ramas LED + 220 Ω (el solver lo cubre; sin prueba dedicada) | manual |
| F2-US-08.5 | ✅ | Pata al aire: 0 en la rama | U-solver «F2-US-09.2/08.5» |
| F2-US-09.1 | ✅ | Corto sobre la pila: alerta, cables resaltados, lecturas finitas | U-solver «F2-US-09.1» |
| F2-US-09.2 | ✅ | Patas sin conectar señaladas | U-solver |
| F2-US-09.3 | ✅ | Pin a GND por 100 Ω en HIGH: 50 mA → alerta en la placa con el pin | U-solver «F2-US-09.3 / 12.4» |
| F2-US-09.4 | 🟡 | Alerta clicable con texto propio; desaparece al corregir | E-danado (marcador) + manual |
| F2-US-10.1 | ✅ | Pulsador de 4 terminales: encendido solo mientras se pulsa | U-solver «F2-US-10.1», E-pulsador |
| F2-US-10.2 | ✅ | Potenciómetro 10 kΩ: 2,5 V en el centro, 0 y 5 V | U-solver «F2-US-10.2» |
| F2-US-10.3 | ✅ | LDR monótona y TMP36 0,75 V a 25 °C; sliders en el inspector | U-solver «F2-US-10.3», E-pot (slider) |
| F2-US-10.4 | ✅ | Interruptor deslizante | U-solver «F2-US-10.4» |
| F2-US-11.1 | 🟡 | Motor DC: velocidad ∝ tensión y sentido con la polaridad (pieza recortable) | manual |
| F2-US-11.2 | ✅ | Servo 0/90/180°, > 180 recorta | U-engine «F2-US-11.2/11.3», U-interp, E-instr |
| F2-US-11.3 | ✅ | `tone(8, 440)` = 440 Hz en el estado; `noTone`; botón de silencio global (🔊/🔇) | U-engine, U-interp |
| F2-US-11.4 | 🟡 | LED RGB cátodo común con PWM por canal (implementado, sin prueba dedicada) | manual |
| F2-US-12.1 | ✅ | Modo V: 6,00 V y −6,00 V invertido | U-solver «F2-US-08.1» |
| F2-US-12.2 | ✅ | Modo A en serie (ideal); en paralelo a la fuente → cortocircuito | U-solver «F2-US-06.1–.4», «F2-US-09.1» |
| F2-US-12.3 | ✅ | Modo Ω: 500 Ω en 1 k ∥ 1 k, OL abierto; aviso si está alimentado | U-solver «F2-US-12.3» |
| F2-US-12.4 | ✅ | PWM 127: valor medio 2,5 V | U-solver «F2-US-09.3 / 12.4» |
| F2-US-12.5 | 🟡 | 3 cifras significativas con prefijo ✅ (U-solver «formats»); refresco por fotograma (≤ 16 ms) | U-solver + manual |
| F2-US-13.1 | ✅ | Osciloscopio de 2 canales (1.1.0): 500 puntos por traza, escala vertical automática 1-2-5 por canal, disparo en flanco de subida de CH1 | U-teng «signal generator + 2-channel oscilloscope», E-analog «F2-US-13.1/13.2» |
| F2-US-13.2 | ✅ | Base de tiempo manual 10 µs/div … 1 s/div, cambia en vivo durante la simulación | E-analog «F2-US-13.1/13.2» |
| F2-US-14.1 | ✅ | Panel de código con Blink propio por defecto y resaltado C++ (CodeMirror 6) | E-error, E-marca |
| F2-US-14.2 | ✅ | Blink `delay(500)` = 1,00 Hz y `delay(1000)` = 0,50 Hz (±2 %, 10 ciclos); LED L de la placa | U-interp «F2-US-14.2», U-engine, E-blink |
| F2-US-14.3 | ✅ | `millis()` a 10 s = 10 000 ± 50; digitalRead HIGH/LOW | U-interp «F2-US-14.3», U-engine 17.2 |
| F2-US-14.4 | ✅ | analogRead A0 en el centro 510–514; extremos 0 y 1023 | U-engine «F2-US-14.4 + 16.2», E-pot |
| F2-US-14.5 | ✅ | (S) Hasta 4 EV-1 a la vez (1.3.0), cada una con su programa y su reloj; TX de una → RX de otra a la velocidad configurada; con más de 4, aviso con el límite; monitor serie por placa | U-p3 «F2-US-14.5», E-p3 «F2-US-14.5 + F2-US-16.6» |
| F2-US-14.6 | ✅ | Lista de funciones soportadas en la ayuda del panel; lo no soportado da error con línea | U-interp «F2-US-14.6» |
| F2-US-15.1 | ✅ | Falta `;` en la línea 5 → error en la línea 5, la simulación no arranca, consola abierta y línea resaltada | U-interp «F2-US-15.1», E-error |
| F2-US-15.2 | ✅ | `digitalWrit` en la línea 7 | U-interp «F2-US-15.2» |
| F2-US-15.3 | 🟡 | Clic en el error lleva a la línea; corregir y reiniciar funciona | manual |
| F2-US-15.4 | ✅ | Bucle infinito sin `delay` no congela; Detener < 1 s | U-interp «F2-US-15.4», E-rend |
| F2-US-16.1 | ✅ | Una sola línea «Hola Elecvocad» | U-interp «F2-US-16.1/16.5» |
| F2-US-16.2 | ✅ | ≈ 10 líneas por segundo simulado, en orden; autoscroll desactivable | U-engine «F2-US-14.4 + 16.2», E-pot |
| F2-US-16.3 | ✅ | Enviar «a» y eco con `Serial.read()` | U-interp «F2-US-16.3» |
| F2-US-16.4 | 🟡 | (S) Monitor con 1000 líneas y Limpiar ✅; el tiempo por carácter a 9600 baudios solo se respeta en la vía `.hex` (USART de avr8js) | manual |
| F2-US-16.5 | ✅ | Sin `Serial.begin` no se imprime y el monitor dice «Sin puerto abierto (falta Serial.begin)» | U-interp «F2-US-16.1/16.5» |
| F2-US-16.6 | ✅ | Trazador serie (1.3.0): valores simples o con etiqueta, hasta 6 series, últimas 300 líneas, hueco si falta una serie | U-p3 «F2-US-16.6», E-p3 «F2-US-30», «F2-US-14.5 + F2-US-16.6» |
| F2-US-17.1 | ✅ | `INPUT` flotante lee LOW con aviso | U-engine «F2-US-17.1/17.2» |
| F2-US-17.2 | ✅ | `INPUT_PULLUP` lee HIGH; con pulsador a GND, LOW | U-engine, E-pulsador |
| F2-US-17.3 | 🟡 | Escribir en entrada activa el pull-up (como el AVR); leer salida devuelve su nivel | manual |
| F2-US-18.1 | ✅ | Modos Bloques / Bloques + Texto (C++ de solo lectura en vivo) / Texto | E-bloques |
| F2-US-18.2 | ✅ | Programa de bloques por defecto (pin 13 alto, 0,5 s, bajo, 0,5 s) → 1,00 Hz ±2 %, C++ compila | U-examples «default block program…», E-bloques |
| F2-US-18.3 | ✅ | Regeneración del texto ≤ 300 ms (debounce 120 ms) | E-bloques (poll) |
| F2-US-18.4 | ✅ | Traza de pines idéntica bloques vs C++ en 10 s | U-examples «trace of the generated C++…» |
| F2-US-18.5 | ✅ | Categorías Salida, Entrada, Control, Matemáticas, Variables, Notas | U-examples «generates servo, serial…» |
| F2-US-18.6 | ✅ | Bloques → Texto con aviso de una vía; volver a Bloques avisa y regenera | E-bloques |
| F2-US-18.7 | 🟡 | Exportar `.ino` desde bloques = C++ mostrado (mismo `props.code`) | manual |
| F2-US-19.1 | ✅ | Guardado automático ≤ 2 s con el mecanismo de F1 (indicador de F1) | E-guardar, E-bloques |
| F2-US-19.2 | 🟡 | Reabrir restaura piezas, cables, código, bloques y modo; comparación profunda pendiente | E-guardar, E-bloques (parcial) |
| F2-US-19.3 | 🟡 | Exportar/importar el archivo de F1 incluye la sección `circuit`; prueba entre navegadores pendiente | manual |
| F2-US-19.4 | 🟡 | Archivo corrupto o circuito inválido → `ProjectFormatError`, el proyecto actual se conserva | manual |
| F2-US-20.1 | 🟡 | Exportar `.ino` con el código actual | manual |
| F2-US-20.2 | ✅ | Lista agrupada por tipo y valor, sin cables ni instrumentos; CSV Nombre, Cantidad, Componente, Valor | E-marca |
| F2-US-20.3 | ✅ | Vista «Esquema» generada desde la lista de conexiones (1.2.0): un símbolo por pieza (sin protoboards), masa y alimentación con símbolos, demás redes unidas; se actualiza con el circuito; exportar SVG | E-ics «F2-US-28.2 + F2-US-20.3» |
| F2-US-21.1 | ✅ | 8 ejemplos propios (6 con placa, 2 sin código) simulan sin alertas | U-examples «own examples» |
| F2-US-21.2 | ✅ | Insertar ejemplo = piezas editables; Ctrl+Z lo quita entero | E-guardar |
| F2-US-21.3 | 🟡 | Ejemplos, textos y disposiciones propios (revisión de QA independiente) | revisión |
| F2-US-22.1 | ❌ | (S) Notas en el lienzo: el modelo tiene `notes`, falta la UI | — |
| F2-US-23.1 | 🟡 | 50 piezas + 80 cables: re-solución DC ≤ 100 ms ✅; fps al arrastrar sin medir | U-examples «performance» |
| F2-US-23.2 | ✅ | ≥ 0,9× tiempo real (medido 1,00×) y pulsador ≤ 100 ms (medido ≈ 15 ms) en hilo principal troceado | E-rend |
| F2-US-23.3 | ✅ | Iniciar < 100 ms (sin descarga: intérprete) | E-blink |
| F2-US-23.4 | 🟡 | Abrir 50 piezas ≤ 2 s (sin prueba dedicada) | manual |
| F2-US-24.1 | 🟡 | Español por defecto, inglés opcional; errores en español | U-interp + manual |
| F2-US-24.2 | 🟡 | Nombres accesibles en botones/campos; Ctrl+Enter inicia/detiene; recorrido con Tab sin auditar | manual |
| F2-US-24.3 | ✅ | Estados con icono o texto (✕ dañado/corto, ! aviso, `data-state`) | E-danado |
| F2-US-25.1 | ✅ | «Placa EV-1 (ATmega328P)» en catálogo, inspector y lista | E-marca |
| F2-US-25.2 | 🟡 | SVG propio EV-1: D0–D13, A0–A5, 5V, 3V3, GND, VIN, RST, AREF, IOREF, SDA, SCL, LED L/TX/RX/ON, USB-C, jack, RESET, ATmega328P (revisión visual) | captura c11 |
| F2-US-25.3 | ✅ | Blink estándar, `LED_BUILTIN` = 13, `Serial`; `.ino` sin menciones de marca | U-interp, E-blink |
| F2-US-25.4 | ✅ | Lista de componentes y CSV con «Placa EV-1» | E-marca |
| F2-US-25.5 | ✅ | 0 apariciones en fuentes de UI y bundle (`npm run check:brand`) y en el DOM renderizado | check:brand, E-marca |
| F2-US-25.6 | ✅ | README con los textos de no afiliación ES/EN de §4.3 | README |
| F2-US-26.1 | ✅ | Carga RC (5 V, 1 kΩ, 1 µF): v(τ), v(3τ), v(5τ) a ±0,5 % de la teoría | U-trans «RC charge» |
| F2-US-26.2 | ✅ | RL (5 V, 100 Ω, 10 mH): i(τ), i(4τ) a ±0,5 % | U-trans «RL rise» |
| F2-US-26.3 | ✅ | RLC serie: periodo de oscilación ±1 %, decaimiento entre picos ±3 % | U-trans «series RLC», U-teng «series RLC ringing» (±2 % en el osciloscopio) |
| F2-US-26.4 | ✅ | Filtro RC con seno en la frecuencia de corte: ganancia 0,707 ± 2 %, fase −45° ± 2° | U-trans «RC low-pass» |
| F2-US-26.5 | ✅ | NPN como interruptor (Vce < 0,2 V, corte < 1 µA), región activa Ic/Ib = β ± 5 %, PNP en el lado alto, MOSFET N | U-trans, U-teng «transistor switch», E-analog «F2-US-26: transistor-switch» |
| F2-US-26.6 | ✅ | Circuitos sin piezas en el tiempo siguen por la vía DC de la 1.0 con los mismos resultados | U-trans «operating point matches», U-teng «keep the DC path», resto de U-solver/U-engine sin cambios |
| F2-US-27.1 | ✅ | Resistencia por encima de su potencia nominal: aviso (9 V en 100 Ω avisa como ¼ W y no como 1 W) | U-var «resistor over its power rating» |
| F2-US-27.2 | ✅ | Capacitor por encima de su tensión nominal: aviso | U-var «capacitor over its voltage rating» |
| F2-US-27.3 | ✅ | Límites por encapsulado: 1 A avisa en TO-92 y no en TO-220; MOSFET TO-92 conduce menos | U-var «package limits», «small-signal MOSFET» |
| F2-US-27.4 | ✅ | Potencia, tensión, encapsulado y orden de patas desde el inspector: tamaño 2D/3D, patas movidas, guardado; proyectos anteriores sin cambios | U-var, E-analog «F2-US-27» |
| F2-US-28.1 | ✅ | Puertas AND, OR, NAND, NOR, XOR (×4) y NOT (×6) en DIP-14: tabla de verdad completa; sin alimentación no fuerzan la salida; una cadena de 6 inversores se asienta en el mismo instante | U-ics «F2-US-28.1», E-ics «F2-US-28.1» |
| F2-US-28.2 | ✅ | 555 astable (1 kΩ, 10 kΩ, 1 µF): frecuencia 1,44/((R1 + 2R2)C) y ciclo de trabajo dentro del 5 %; RESET a masa lo detiene | U-ics «F2-US-28.2», E-ics «555» |
| F2-US-28.3 | ✅ | Amplificador operacional: inversor −10 y seguidor dentro del 1 %, recorte 0,1 V dentro de las alimentaciones, comparador, sin alimentación no fuerza la salida; ejemplo no inversor con ganancia 2 | U-opamp, U-ics «op-amp amplifier», E-ics «F2-US-28.6 + F2-US-28.3» |
| F2-US-28.4 | ✅ | Registro 595: `shiftOut(MSBFIRST, 0b10110001)` + pulso de latch da el patrón en QA…QH y QH' lleva el bit alto; `LSBFIRST` y `shiftIn` | U-ics «F2-US-28.4», E-ics «F2-US-28.4» |
| F2-US-28.5 | ✅ | Display de 7 segmentos: cátodo común enciende los segmentos con el ánodo en alto; ánodo común los que están en bajo; contador 0 → 1 en 2D y 3D | U-ics «F2-US-28.5», E-ics «F2-US-28.5» |
| F2-US-28.6 | ✅ | Relé: el contacto cierra tras subir la corriente de la bobina (L/R) y vuelve a reposo al cortarla; bobina directa a un pin → aviso de sobrecorriente del pin | U-ics «F2-US-28.6», E-ics «relay» |
| F2-US-28.7 | 🟡 | Tiempo real de los ejemplos 1.2.0: ×0,95–1,00; peor fotograma 19 ms en el registro 595 con `shiftOut` (ráfaga de 24 flancos) | medición manual (`npm test` con script de medición; valores en STATUS) |
| F2-US-29.1 | ✅ | LCD de caracteres (controlador tipo HD44780, modelo propio): inicialización a 4 bits, texto en dos líneas, cursor, borrar, desplazamiento, entrada derecha a izquierda, 8 caracteres propios; R/W en alto se ignora; 20×4 continúa las líneas 1 y 2; fuente propia 5×7 | U-p3 «F2-US-29.1» |
| F2-US-29.2 | ✅ | `LiquidCrystal` mueve las patas reales: el ejemplo muestra «Hola, Elecvocad» y cuenta segundos; sin E o sin alimentación queda en blanco; número de argumentos erróneo → error de compilación; programa `.hex` escribe «AVR» por el bus de 4 bits | U-p3 «F2-US-29.2», «avr8js path», E-p3 «F2-US-29» |
| F2-US-29.3 | ✅ | Tamaño 16×2 / 20×4 y retroiluminación azul / verde desde el inspector: dibujo 2D, modelo 3D con el texto y guardado tras recargar | U-3d «F2-US-29/30 3D», E-p3 «F2-US-29» |
| F2-US-29.4 | 🟡 | Tiempo real de los ejemplos 1.3.0: ×1,00–1,03; peor fotograma 2,3 ms (dos placas), 0,3 ms (LCD), 1,2 ms (ultrasónico) | medición manual (script de medición con `SimEngine`; valores en STATUS) |
| F2-US-30.1 | ✅ | Sensor ultrasónico: eco de 2·d/c (≈ 58 µs/cm a 20 °C, c = 331,3 + 0,606·T); `pulseIn` del ejemplo lee la distancia ±1 cm y sigue el deslizador durante la simulación | U-p3 «F2-US-30», E-p3 «F2-US-30» |
| F2-US-30.2 | ✅ | Sin disparo `pulseIn` agota el tiempo y da 0; fuera de rango, pulso de 38 ms | U-p3 «F2-US-30» |
| F2-US-31 | ✅ | Cinco tutoriales de iniciación (primer LED, pulsador, multímetro, primer programa, leer un botón) en español e inglés, 5 pasos cada uno; el objetivo solo se cumple cuando el circuito hace lo pedido (p. ej. tras dibujar el cable que falta) | U-p3 «F2-US-31», E-p3 «F2-US-31» |
| F2-US-32.1 | ✅ | Vista PCB: una huella por pieza que la tiene (protoboards e instrumentos fuera), cabecera J1 con una pista por red que llega a la EV-1 (D13 y GND en Blink); cada pad lleva la red de su pata | U-pcb «F2-US-32.1», E-pcb «F2-US-32.3/32.4» |
| F2-US-32.2 | ✅ | Huellas según variante: paso de la resistencia por potencia (7,62–20,32 mm), orden de patas del transistor por patillaje, capacitor 2,54/5,08 mm por diámetro, DIP con filas a 7,62 mm, pin 1 cuadrado, anillo ≥ 0,6 mm, sin pads solapados | U-pcb «F2-US-32.2» |
| F2-US-32.3 | ✅ | Arrastre en rejilla de 1,27 mm, rotación R a 90°, deshacer con Ctrl+Z, tamaño de placa 10–300 mm, guardado y reabierto en la vista PCB; proyectos sin `pcb` se abren igual | U-pcb «F2-US-32.3», E-pcb «F2-US-32.3/32.4» |
| F2-US-32.4 | ✅ | Pista de pad a pad en la capa activa: une los pads y quita su línea de conexión pendiente; L cambia de capa, ancho 0,25–3 mm, Supr borra; una pista que une dos redes aparece como cortocircuito | U-pcb «F2-US-32.4», E-pcb «F2-US-32.3/32.4», «F2-US-32.7» |
| F2-US-32.5 | ✅ | DRC: separación (0,25 mm), ancho mínimo, borde, fuera de placa, huellas solapadas, sin rutear y extremo suelto, cada uno con posición y marca en la placa; el ejemplo sale limpio | U-pcb «F2-US-32.5», E-pcb «F2-US-32.1/32.5/32.6» |
| F2-US-32.6 | ✅ | Gerber RS-274X (cobre, máscara ×2, serigrafía, contorno) y Excellon leídos por un lector independiente (`@tracespace/parser`, MIT, solo en pruebas): un flash por pad, un trazo por segmento con el ancho de la pista, contorno cerrado del tamaño de la placa, un taladro por pad con su diámetro; ZIP con CRC32 comprobado | U-pcb «F2-US-32.6», E-pcb «F2-US-32.1/32.5/32.6» |
| F2-US-32.7 | ✅ | Textos ES/EN, tema claro y noche; redibujado completo del ejemplo (placa, conectividad, DRC y SVG) por debajo de un fotograma: mediana 1,2–1,4 ms | E-pcb «F2-US-32.7» |
| F2-US-32.8 | ✅ | La interfaz, los archivos exportados (comentario de cabecera), el CHANGELOG, el README y la spec dicen que ningún fabricante ha verificado la exportación y que hay que revisarla antes de pedir la placa | E-pcb «F2-US-32.1/32.5/32.6», U-pcb «F2-US-32.6» |
| F2-US-33.1 | ✅ | Sensores: cada uno cambia su salida con el control del inspector durante la simulación según su ley (fotodiodo hasta 50 µA en inversa, módulo de luz ambiente, flexión 25 kΩ → 100 kΩ, fuerza ≈ 10 kΩ / F con mínimo 200 Ω y abierto por encima de 10 MΩ, PIR, humedad de suelo, inclinación, gas con calentador y umbral) con error menor del 2 %; el receptor IR da un cuadro NEC (9 ms en bajo, 4,5 ms en alto, 32 bits de 562 µs en bajo y 562 / 1687 µs en alto) que `pulseIn` mide con exactitud | U-c16 «F2-US-33.1», E-c16 «F2-US-33.1/33.6» |
| F2-US-33.2 | ✅ | Zener: sujeta a su tensión en inversa y conduce como diodo en directa; el interruptor DIP (4 u 8), el teclado 4 × 4 y el interruptor de inclinación conectan sus contactos como se dibujan; el tipo de capacitor (automático, cerámico, electrolítico) decide la polaridad y el aviso de tensión inversa; el interruptor deslizante sigue su posición durante la simulación | U-c16 «F2-US-33.2», E-c16 «F2-US-33.2/33.5» |
| F2-US-33.3 | ✅ | MOSFET canal P (TO-92 / TO-220, dos órdenes de patas) conmuta una carga desde el positivo con VGS por debajo de −Vth; Darlington con ganancia del orden de β² en zona activa y 1,1–1,7 V base–emisor (dos uniones; las resistencias internas la mantienen apagada con corrientes de base de microamperios, como la real); optoacoplador con ≈ CTR (100 %) de la corriente del LED y sin red común entre entrada y salida | U-c16 «F2-US-33.3» |
| F2-US-33.4 | ✅ | Comparador doble: salida a masa con IN− > IN+ y abierta en otro caso; puente H doble: avance, retroceso y paro del motor desde las entradas y la habilitación; reguladores de 5 V y 3,3 V dentro del 2 % por encima de la caída, siguen a la entrada por debajo y avisan sobre 1,5 W / 1,5 A | U-c16 «F2-US-33.4», E-c16 «F2-US-33.4/33.7/33.8» |
| F2-US-33.5 | ✅ | Inversores Schmitt con histéresis, biestables D y JK, cerrojo octal, contador binario doble, contador Johnson, sumador de 4 bits y decodificador BCD a 7 segmentos siguen sus tablas de verdad y de estados, en el flanco correcto, con preset, clear, reset y habilitación con la prioridad de la familia; el relé DPDT y el 556 se comportan como dos de sus equivalentes de la 1.2.0 | U-c16 «F2-US-33.5», E-c16 «F2-US-33.2/33.5» |
| F2-US-33.6 | ✅ | LED direccionables: `setPixelColor` / `show` del intérprete (`LedStrip`) y el tren de bits con tiempos WS2812 de un `.hex` (alto ≥ 0,6 µs = 1, bajo ≥ 50 µs sujeta) muestran los colores en orden y encadenados por DOUT → DIN; el brillo los escala; brillan en 3D | U-c16 «F2-US-33.6», E-c16 «F2-US-33.1/33.6» |
| F2-US-33.7 | ✅ | Bombilla, motor de vibración y motorreductor responden a su potencia; la fuente de laboratorio pasa de tensión constante a corriente constante en su límite (indicador CV/CC); la celda solar y la pila de fruta dan su tensión en vacío y su corriente de cortocircuito con error menor del 5 % | U-c16 «F2-US-33.7», E-c16 «F2-US-33.4/33.7/33.8» |
| F2-US-33.8 | ✅ | El display de cuatro dígitos multiplexado muestra un número estable (brillo de segmento promediado en el tiempo); el ejemplo del contador de cuatro dígitos cuenta | U-c16 «F2-US-33.8», E-c16 «F2-US-33.4/33.7/33.8» |
| F2-US-33.9 | ✅ | Las 37 piezas nuevas tienen nombres ES/EN, dibujo 2D, modelo 3D, huella (salvo la fuente de laboratorio) y símbolo en el esquema; los proyectos guardados antes de la 1.6.0 se abren igual; los ocho ejemplos arrancan y corren cerca del tiempo real (medido: el más lento, el decodificador BCD, a unos 0,45 × tiempo real) | U-c16 «F2-US-33.9», E-c16 «F2-US-33.9» |
| F2-US-34.1 | ✅ | Interrupciones: `attachInterrupt` en D2 con FALLING cuenta cada pulsación una vez, RISING una vez y CHANGE dos; las cuentas no dependen de lo que haga `loop()` | U-d17 «FALLING counts each press once, RISING once, CHANGE twice…», E-d17 «F2-US-34/36» |
| F2-US-34.2 | ✅ | Una pulsación más corta que el `delay` del bucle se cuenta igual (el manejador corre dentro de `delay`) | U-d17 «a press shorter than the loop delay is still counted…» |
| F2-US-34.3 | ✅ | `detachInterrupt` deja de contar; una pulsación durante `noInterrupts()` se atiende al llamar a `interrupts()` | U-d17 «detachInterrupt stops counting; noInterrupts holds a press until interrupts()» |
| F2-US-34.4 | ✅ | `digitalPinToInterrupt` da 0 para D2 y 1 para D3 (y −1 para D7, que acaba con el error «badInterrupt»); un manejador que no es una función `void` sin parámetros es un error de compilación | U-d17 «digitalPinToInterrupt maps D2 → 0 and D3 → 1; a handler must be a void function without parameters» |
| F2-US-35.1 | ✅ | Expansor I2C de 8 bits: un 0 hunde un LED y un 1 lee el pulsador; `endTransmission` da 0 con ACK; el analizador I2C registra cada transferencia | U-d17 «expander: a 0 bit sinks an LED, a 1 bit reads the button…», E-d17 «F2-US-35/38» |
| F2-US-35.2 | ✅ | Dirección equivocada: `endTransmission` da 2 (NACK en la dirección) y `requestFrom` devuelve 0 bytes | U-d17 «wrong address: endTransmission returns 2…» |
| F2-US-35.3 | ✅ | El chip «A» (8574A) con los pines de dirección 011 responde en 0x3B; la salida INT baja con un cambio en una entrada | U-d17 «the "A" chip with address pins 011 answers at 0x3B…» |
| F2-US-35.4 | ✅ | LCD de caracteres I2C (`LiquidCrystal_I2C`, 0x27 o 0x3F, 16 × 2 y 20 × 4) escribe texto por la mochila (P0 = RS, P1 = RW, P2 = E, P3 = luz, P4–P7 = D4–D7); la luz de fondo, apagada al inicio, sigue a `backlight()` / `noBacklight()` | U-d17 «character LCD on the I2C backpack prints text…», E-d17 «F2-US-35/38» |
| F2-US-35.5 | ✅ | Llamar a `Wire` o a `SPI` antes de `begin()` detiene el programa con un error claro | U-d17 «Wire and SPI calls before begin() stop with a clear error» |
| F2-US-35.6 | ✅ | SPI (`SPISettings`, MSBFIRST / LSBFIRST, modos 0–3) hacia un 74HC595 (SCK → SRCLK, MOSI → SER) desplaza primero el bit alto y primero el bajo; el analizador SPI decodifica MOSI y MISO; el ejemplo del registro cuenta los bytes que ve el analizador | U-d17 «SPI into a 74HC595…», «SPI example: the register counts the bytes the analyser sees», E-d17 «F2-US-35/38» |
| F2-US-36.1 | ✅ | Depurador: un punto de ruptura condicional detiene el programa antes de su línea, muestra las variables globales y locales con su tipo y el paso a paso ejecuta una sola instrucción; mientras está detenido el tiempo simulado se detiene | U-d17 «stops before the line of a conditional breakpoint, shows the variables and steps one statement», E-d17 «F2-US-34/36» |
| F2-US-36.2 | ✅ | Las variables locales se listan con su ámbito; una condición no válida o una línea sin instrucción se avisa en la fila del punto de ruptura y no se arma | U-d17 «locals are listed with their scope; invalid conditions and lines without a statement are reported» |
| F2-US-36.3 | ✅ | Sin depurar, el programa corre a toda velocidad y sin depurador; los puntos de ruptura dentro de un manejador de interrupción se ignoran | U-d17 «without debug the program runs at full speed and has no debugger; breakpoints inside an interrupt handler are ignored» |
| F2-US-36.4 | ✅ | Interfaz: el botón «⏯ Depurar» abre el panel, el punto de ruptura se pone escribiendo la línea (también con un clic en el margen del editor), la línea de estado dice «Detenido en la línea N · punto de ruptura», Continuar, Pausa y Paso funcionan y la condición se respeta; la condición no válida se avisa en su fila | E-d17 «F2-US-34/36: interrupt counts presses; debugger stops at a breakpoint, steps, shows variables and honours a condition» |
| F2-US-37.1 | ✅ | El generador de patrones recorre sus bytes (hasta 64, 1–5000 pasos por segundo, 5 V o 3,3 V, salidas de 50 Ω); el analizador lógico (8 canales, umbral de 2 V, entradas de 1 MΩ) registra los flancos; el frecuencímetro (compuerta de 0,1 / 1 / 10 s) lee la frecuencia | U-d17 «pattern generator steps through its bytes; logic analyser records the edges; counter reads the frequency», E-d17 «F2-US-37» |
| F2-US-37.2 | ✅ | El frecuencímetro lee `tone()` con error menor del 0,1 %; el voltímetro (10 MΩ) y el amperímetro (0,05 Ω) leen un divisor | U-d17 «counter reads tone() within 0.1 %; voltmeter (10 MΩ) and ammeter (0.05 Ω) read a divider», E-d17 «F2-US-37» |
| F2-US-37.3 | ✅ | El analizador I2C del ejemplo de la LCD registra las escrituras a 0x27 con ACK (hora, L/E, dirección, bytes) | U-d17 «I2C analyser on the LCD example logs writes to 0x27 with ACK» |
| F2-US-38.1 | ✅ | Motor con encoder: los pulsos siguen ppr × rpm del motor; el ejemplo lee unas rpm cercanas a la teoría (medido: ≈ 0,43 × tiempo real) | U-d17 «encoder motor: pulses follow ppr × motor rpm; the example reads rpm close to the theory», E-d17 «F2-US-35/38» |
| F2-US-38.2 | ✅ | Los seis ejemplos nuevos compilan y corren sin avisos; los del contador con interrupción, el expansor y el encoder se comportan como se describe (medido: SPI con el 595 ≈ 0,50 × tiempo real, analizador lógico ≈ 0,08 ×) | U-d17 «the six 1.7.0 examples compile and run without alerts…» |
| F2-US-38.3 | ✅ | Las 10 piezas nuevas tienen nombres ES/EN, entrada en el catálogo y modelo 3D; huella en el expansor, la LCD I2C y el motor con encoder, ninguna en los instrumentos de banco | U-d17 «ES/EN names, 3D model, catalogue entry; footprints for the board parts, none for the bench instruments» |
| F2-US-38.4 | ✅ | Un proyecto con las piezas nuevas y sus variantes se guarda y se abre igual; un proyecto guardado con la 1.6.0 se abre sin cambios | U-d17 «a project with the new parts and variants survives save and open; a 1.6.0 project opens unchanged», E-d17 «F2-US-38» |
| F2-US-38.5 | ✅ | Las 10 piezas se ven en 2D, esquema, 3D y PCB (claro y noche) sin errores de consola; variantes (chip 8574A → 0x3B, dirección 0x3F) guardadas y reabiertas; tiempos de dibujo medidos | E-d17 «F2-US-38: the 10 new parts on one sheet…» |
| F2-US-39.1 | ✅ | Respuesta en frecuencia (Bode) del filtro RC paso bajo: la esquina cae en 1/(2πRC) con error menor del 1 %, la fase es −45° allí y la ganancia baja 20 dB por década por encima (medido en la app: 1588 Hz con 40 puntos por década; el análisis tarda ≈ 41 ms) | U-a18 «F2-US-39.1 Bode of the RC low-pass…», E-a18 «F2-US-39» |
| F2-US-39.2 | ✅ | RLC serie: la tensión en el capacitor tiene su máximo en 1/(2π√LC) | U-a18 «F2-US-39.2 series RLC…» |
| F2-US-39.3 | ✅ | El amplificador operacional se linealiza en su punto de operación: el amplificador no inversor da ganancia 2 (6 dB) y ningún desfase | U-a18 «F2-US-39.3 the op-amp is linearised at its operating point…» |
| F2-US-39.4 | ✅ | Barrido DC de la curva del LED (fuente de laboratorio 0–5 V, 220 Ω): sin corriente bajo la rodilla, (5 V − Vf) / 220 Ω arriba (≈ 13,5 mA) y la tensión del LED se aplana (un barrido de 26 puntos tarda ≈ 43 ms) | U-a18 «F2-US-39.4 DC sweep of the LED curve…», E-a18 «F2-US-39» |
| F2-US-39.5 | ✅ | Barrido de parámetro: al duplicar R la esquina se divide por dos (familia de curvas en la interfaz); los barridos logarítmicos quedan igualmente espaciados en décadas | U-a18 «F2-US-39.5 parameter sweep…», E-a18 «F2-US-39» |
| F2-US-39.6 | ✅ | Un circuito sin instrumento de medida o sin generador lo dice (sin sonda / sin generador) y un análisis no modifica el circuito | U-a18 «F2-US-39.6 a circuit without a meter or a generator says so…» |
| F2-US-39.7 | ✅ | Los resultados se guardan como CSV (una columna por instrumento; dB y grados en Bode; una fila por punto) y como SVG autónomo; las gráficas se ven en claro, noche e inglés sin errores de consola | U-a18 «F2-US-39.7 results export as CSV…», E-a18 «F2-US-39» |
| F2-US-40.1 | ✅ | Exportación SPICE: el suelo es el nodo 0, solo modelos genéricos (`.model DLED_RED`…), el generador con `AC 1` y su resistencia de 50 Ω, el amperímetro como fuente de 0 V y el voltímetro de 10 MΩ marcados; de la EV-1 solo salen sus salidas de 5 V y 3,3 V y lo demás se enumera como no exportado; la descarga del `.cir` funciona en la interfaz | U-a18 «F2-US-40.1 export…», E-a18 «F2-US-40» |
| F2-US-40.2 | ✅ | Ida y vuelta: un filtro exportado se importa con las mismas piezas y la misma esquina de Bode | U-a18 «F2-US-40.2 round trip…» |
| F2-US-40.3 | ✅ | Importación de un netlist escrito a mano: sufijos de escala, líneas de continuación, modelos (zener con `BV`, LED con `DLED_<COLOR>`, NPN / PNP con `BF`, MOSFET de canal N), línea de título; `.subckt`, PMOS, K y otras tarjetas se enumeran con su número de línea y se omiten; la importación es un solo paso de deshacer | U-a18 «F2-US-40.3 import of a hand-written netlist…», E-a18 «F2-US-40» |
| F2-US-40.4 | ✅ | Números SPICE: sufijos de escala (`k`, `meg`, `u`, `n`, `p`…) y unidades finales | U-a18 «F2-US-40.4 SPICE numbers…» |
| F2-US-41.1 | ✅ | Dos copias de un bloque RC se simulan como el circuito plano: esquina de dos etapas RC cargadas ≈ 595 Hz (0,374 / 2πRC) | U-a18 «F2-US-41.1 two copies of an RC block…», E-a18 «F2-US-41» |
| F2-US-41.2 | ✅ | «Crear subcircuito» a partir de una selección con puertos: los cables entre las piezas seleccionadas pasan dentro, los de fuera que terminaban en un puerto pasan al pin de la instancia y el circuito se comporta igual | U-a18 «F2-US-41.2 a selection with ports becomes a block…», E-a18 «F2-US-41» |
| F2-US-41.3 | ✅ | Anidamiento: un bloque dentro de un bloque se aplana a las piezas interiores (ids `instancia/pieza`); la recursión se detecta y el aplanado se detiene en la profundidad 4 | U-a18 «F2-US-41.3 nesting…» |
| F2-US-41.4 | ✅ | Hojas: «Abrir hoja» con historial propio y migas de pan (Volver / Circuito principal › nombre); salir es un solo paso de deshacer en el circuito principal, todas las copias se actualizan y un puerto renombrado renombra el terminal de cada copia; la biblioteca de bloques guarda e inserta bloques en el navegador | U-a18 «F2-US-41.4 sheets…», E-a18 «F2-US-41» |
| F2-US-41.5 | ✅ | Guardar y abrir: los subcircuitos sobreviven al JSON, una definición mala se rechaza y un proyecto de la 1.7.0 se abre sin cambios | U-a18 «F2-US-41.5 save and open…», E-a18 «F2-US-41» |
| F2-US-41.6 | ✅ | Las piezas dentro de los bloques tienen sus propias huellas en la PCB; el puerto y el bloque no tienen ninguna; el bloque se ve en 2D, esquema, 3D y PCB (claro y noche) sin errores de consola | U-a18 «F2-US-41.6 parts inside blocks get their own footprints…», E-a18 «F2-US-41» |
| F2-US-42.1 | ✅ | Lista de componentes agrupada por valor con designadores, valor y encapsulado; las piezas dentro de los bloques cuentan; los instrumentos solo si se piden | U-a18 «F2-US-42.1 grouped by value…», E-a18 «F2-US-42» |
| F2-US-42.2 | ✅ | El CSV sigue las columnas elegidas; por defecto conserva la cabecera de la 1.0 (Nombre,Cantidad,Componente,Valor); cabeceras en inglés con el idioma inglés | U-a18 «F2-US-42.2 CSV follows the chosen columns…», E-a18 «F2-US-42» |
| F2-US-42.3 | ✅ | Las opciones se guardan en el navegador; unas opciones guardadas dañadas vuelven a los valores por defecto | U-a18 «F2-US-42.3 the options are saved…» |
| F2-US-43.1 | ✅ | Las piezas `port` y `subckt` tienen nombres ES/EN, entrada en el catálogo, modelo 3D y pines tomados de la lista de puertos (ordenados de arriba abajo y de izquierda a derecha, duplicados con sufijo) | U-a18 «F2-US-43.1 port and subcircuit…» |
| F2-US-43.2 | ✅ | Los tres ejemplos nuevos («Bode: filtro RC paso bajo», «Barrido DC: curva del LED», «Subcircuitos: dos etapas RC») corren sin avisos y tienen nombres ES/EN | U-a18 «F2-US-43.2 the three 1.8.0 examples…» |
| F2-US-44.1 | ✅ | Vías: una pista arriba, una vía y una pista abajo unen dos pads; la vía va metalizada en el taladro PTH y en los dos cobres (tapada, sin abertura de máscara); herramienta «Vía» (V) y cambio de capa con L durante el ruteo, que termina la pista en una vía | U-p10 «F2-US-44 … a top track, a via and a bottom track…», E-p10 «F2-US-44/45/46» |
| F2-US-44.2 | ✅ | Una vía suelta se marca como extremo suelto; una vía que toca otra red es un cortocircuito | U-p10 «F2-US-44 … a lonely via dangles…» |
| F2-US-45.1 | ✅ | Plano de cobre: el plano de tierra del ejemplo une los pads de tierra, guarda 0,4 mm con las demás redes y no deja islas; se dibuja con dos clics y la red se elige en un desplegable (anclada a una pieza y pata) | U-p10 «F2-US-45 … the ground pour of the example…», E-p10 «F2-US-45/47/49», «F2-US-44/45/46» |
| F2-US-45.2 | ✅ | Un plano conecta los pads de su red que toca, aunque no haya pista | U-p10 «F2-US-45 … a pour connects the pads of its net…» |
| F2-US-45.3 | ✅ | Un plano partido en dos informa una isla; un plano cuya pata de red desapareció lo informa en las reglas | U-p10 «F2-US-45 … a pour that is cut in two reports an island…» |
| F2-US-45.4 | ✅ | El plano se recorta al rectángulo de la placa menos la separación al borde (Sutherland–Hodgman) y sale en Gerber como región con recortes en polaridad clara | U-p10 «F2-US-45 … clipRect cuts a polygon to a rectangle», «F2-US-47 … teardrops…» |
| F2-US-46.1 | ✅ | Zona prohibida: una pista o una vía dentro se informa en las reglas y el autorruteo la rodea | U-p10 «F2-US-46 … a track or via inside a keep-out…», E-p10 «F2-US-44/45/46» |
| F2-US-47.1 | ✅ | Gotas: unen las pistas a los pads redondos y a las vías, no rompen las reglas y salen en el Gerber de cobre como regiones | U-p10 «F2-US-47 … teardrops join tracks…», E-p10 «F2-US-45/47/49» |
| F2-US-47.2 | ✅ | Agujeros de montaje: cuatro M3 sin metalizar a 4 mm de las esquinas (placa de 14 mm o más por lado), en su propio archivo NPTH; el cobre debe guardar distancia | U-p10 «F2-US-47 … mounting holes…», E-p10 «F2-US-45/47/49» |
| F2-US-48.1 | ✅ | Autorruteo: los ejemplos LED, transistor, 555, secuenciador 4017, siete segmentos y BCD en una placa de 80 × 60 mm quedan con todas las conexiones ruteadas y sin errores de reglas; el botón es un solo paso de deshacer | U-p10 «F2-US-48 … every connection routed, DRC clean», E-p10 «F2-US-48» |
| F2-US-48.2 | ✅ | Una placa densa (registro 595) puede dejar conexiones: quedan en las líneas de conexión pendientes y lo ruteado no rompe las reglas | U-p10 «F2-US-48 … a dense board may leave connections…» |
| F2-US-48.3 | ✅ | Con una sola capa no se ponen vías | U-p10 «F2-US-48 … one layer only: no vias» |
| F2-US-49.1 | ✅ | «Montaje en la PCB» por tipo de pieza (resistencia y LED tht/0805/1206, capacitor no polarizado tht/0805/1206, diodo y zener tht/SOD-123, DIP dip/dip600/SOIC); el electrolítico sigue radial; un valor desconocido vuelve al de defecto; la lista de componentes muestra el encapsulado elegido | U-p10 «F2-US-49 … mount choices per part type…», E-p10 «F2-US-49» |
| F2-US-49.2 | ✅ | 0805, 1206 y SOD-123: dos pads SMD sin agujero; SOIC-8 con paso 1,27 mm y filas a 5,4 mm | U-p10 «F2-US-49 … 0805, 1206 and SOD-123…» |
| F2-US-49.3 | ✅ | SOT-23: 1 base/puerta, 2 emisor/fuente, 3 colector/drenador; TO-126 con patas a 2,29 mm; DIP ancho con filas a 15,24 mm | U-p10 «F2-US-49 … SOT-23 pins…» |
| F2-US-49.4 | ✅ | Pieza en la cara inferior (tecla B): espejada, sus pads SMD en el cobre y la pasta inferiores y su serigrafía en la leyenda inferior | U-p10 «F2-US-49 … a part on the bottom side is mirrored…», E-p10 «F2-US-45/47/49» |
| F2-US-49.5 | ✅ | Una placa de la 1.9.0 (sin vías, planos, zonas ni caras) se valida, se construye y se guarda igual; los campos nuevos mal formados se rechazan | U-p10 «F2-US-49.5 …» |
| F2-US-50.1 | ✅ | Posiciones para montaje (CSV): una fila por huella con el centro en mm desde la esquina inferior izquierda, rotación, cara y montaje; comillas solo cuando hacen falta | U-p10 «F2-US-50 … pick-and-place…», E-p10 «F2-US-50/51» |
| F2-US-50.2 | ✅ | IPC-D-356: registros fijos de 80 columnas, métrico, uno por pad y por vía, el mismo nombre de red en pads conectados, termina en 999 (comprobado solo con pruebas propias) | U-p10 «F2-US-50 … IPC-D-356…», E-p10 «F2-US-50/51» |
| F2-US-51.1 | ✅ | Placa 3D: sustrato con todos los agujeros, las dos caras pintadas y un cuerpo por huella; las piezas de la cara inferior quedan debajo; el botón 2D / 3D la carga bajo demanda (captura en inglés) | U-p10 «F2-US-51 … the 3D board…», E-p10 «F2-US-51» |
| F2-US-51.2 | ✅ | Caja desde el contorno: contorno más holgura y paredes, postes bajo los agujeros de montaje, sitio para la pieza más alta y ranura para la tira J1; la descarga STL funciona y las opciones se guardan con el proyecto | U-p10 «F2-US-51 … enclosure…», E-p10 «F2-US-50/51» |
| F2-US-26.7 | 🟡 | Tiempo real: un fotograma nunca excede mucho su presupuesto (automático); circuito típico (Blink + NPN + PWM + capacitor + osciloscopio) medido a ×1,0 con 4,3 ms de media por fotograma (manual) | U-teng «F2-US-23.2», medición manual |

## Cómo ejecutar
```bash
npm run check                                  # tipos, unitarias, licencias, cumplimiento y marca
E2E_PORT=5189 SCREENSHOT_DIR_CIRCUITS=../screenshots-qa-circuits npx playwright test e2e/circuits.spec.ts e2e/analog.spec.ts e2e/ics.spec.ts e2e/phase3.spec.ts e2e/pcb.spec.ts e2e/components16.spec.ts e2e/debug17.spec.ts e2e/analysis18.spec.ts e2e/pcb110.spec.ts
```
