# Elecvocad

[English](README.md) · **Español**

![Elecvocad](public/brand/logo.svg)

**Simulador de circuitos con placa EV-1 y vista 3D.** · *Circuit simulator with the EV-1 board and a 3D view.*

Simulador open source que funciona 100 % en el navegador, pensado para principiantes, aulas y makers: monta circuitos en una protoboard, programa la placa EV-1 con bloques o código, mide con el multímetro y comprueba el resultado en tiempo real. La app abre directamente en **Circuitos**, con un ejemplo listo (Blink en la EV-1). El 3D está al servicio de los circuitos: una vista 3D del propio circuito, una caja imprimible para la EV-1 y cajas a medida (caja, huecos cilíndricos y texto, exportables a STL). Sin cuenta, sin servidor y sin enviar datos a ningún sitio: todo se guarda en tu navegador.

> **Aviso de no afiliación (ES).** Elecvocad es un proyecto independiente inspirado en la forma de trabajar de editores educativos de 3D y electrónica como Tinkercad. No está afiliado, patrocinado ni respaldado por Autodesk, Inc. Tinkercad y Autodesk son marcas comerciales de Autodesk, Inc. Elecvocad no usa código, recursos, iconos, fuentes, textos ni servicios de ese producto.
>
> **Non-affiliation notice (EN).** Elecvocad is an independent project inspired by the way educational 3D and electronics editors such as Tinkercad work. It is not affiliated with, sponsored by, or endorsed by Autodesk, Inc. Tinkercad and Autodesk are trademarks of Autodesk, Inc. Elecvocad does not use any code, assets, icons, fonts, text, or services from that product.
>
> **Nota de marca (ES).** Arduino es una marca registrada de Arduino SA. Elecvocad no está afiliado, asociado, autorizado ni respaldado por Arduino SA. La placa EV-1 es un diseño propio de Elecvocad, compatible a nivel de pines y de sketches con Arduino Uno (ATmega328P).
>
> **Trademark note (EN).** Arduino is a trademark of Arduino SA. Elecvocad is not affiliated with, associated with, authorized by, or endorsed by Arduino SA. The EV-1 board is an original Elecvocad design that is pin- and sketch-compatible with Arduino Uno (ATmega328P).

![Un circuito RLC oscila en el osciloscopio junto a la placa EV-1 y una protoboard con Blink: el generador de funciones excita la bobina y el capacitor, y la pantalla muestra la onda amortiguada](docs/img/readme/es/oscilloscope.webp)

![Vista 3D isométrica del mismo banco: la placa EV-1, la protoboard con Blink, el generador de funciones, el osciloscopio y un intermitente con 555 con su pila y sus cables](docs/img/readme/es/circuit-3d.webp)

![Multímetro midiendo un circuito en serie](docs/img/multimeter.png)

![Editor de bloques de la EV-1](docs/img/blocks.png)

Capturas con el tema claro por defecto «Taller de cobre» y la interfaz en español. Las de la PCB y del editor 3D están en sus secciones, más abajo.

**Idioma.** La interfaz está en español por defecto y completa en inglés. El idioma se elige con el selector del globo arriba a la derecha (*Idioma / Language*, tanto en Circuito como en Diseño 3D) y el navegador lo recuerda. Agentes y colaboradores: empiecen por [AGENTS.md](AGENTS.md) y [STATUS.md](STATUS.md).

## Circuitos (el centro de la app)
La app abre en **Circuito**, con el ejemplo Blink funcionando en la EV-1. Cambia a **Diseño 3D** con el selector [Diseño 3D | Circuito] de arriba. El circuito se guarda en el mismo proyecto que el diseño 3D.

- Protoboards de 830 y 400 puntos con tiras y rieles que conectan como en una real; resaltado de la tira al pasar el ratón.
- Piezas: resistencia (valor editable y bandas de color), capacitor (cerámico o electrolítico), bobina, transistores NPN, PNP y Darlington, MOSFET canal N y canal P, LED de colores (3, 5 o 10 mm) y RGB, diodo, zener, pilas de 9 V, AA ×1–4 y de botón, pulsador, interruptor deslizante, interruptor DIP, teclado 4×4, tira de pines, potenciómetro, fotorresistencia, sensor de temperatura, sensor ultrasónico de distancia, zumbador, servo, motores DC, reductor y de vibración, bombilla, multímetro (V, A, Ω), generador de señales, osciloscopio de dos canales, fuente de laboratorio, celda solar, pila de fruta, chips de puertas lógicas (AND, OR, NAND, NOR, XOR, NOT), temporizadores 555 y 556, amplificador operacional, registro de desplazamiento tipo 595, displays de 7 segmentos (de uno o cuatro dígitos), relés (conmutado o doble), pantalla LCD de caracteres (16×2 o 20×4) y la **placa EV-1** (ATmega328P).
- Cables por clic o arrastre, 10 colores (teclas 0–9), codos, mover, rotar (R), duplicar (Ctrl+D), borrar (Supr), deshacer/rehacer.
- Simulación DC en tiempo real (Ctrl+Enter): LED que se enciende, avisa (> 20 mA) o se daña (≥ 100 mA), cortocircuitos, patas sin conectar, polaridad, sobrecorriente de pines (> 40 mA). Panel «Comprobación» antes de simular.
- **Simulación en el tiempo** (desde 1.1.0) cuando el circuito tiene capacitor, bobina, transistor, generador u osciloscopio: los capacitores se cargan, los RLC oscilan, los transistores conmutan cargas y el **osciloscopio** muestra dos canales con escala vertical automática y la base de tiempo que elijas (10 µs/div a 1 s/div). Es un modelo educativo con parámetros genéricos y paso fijo, no un motor SPICE.
- **Vista de esquema** (desde 1.2.0): el mismo circuito dibujado como esquema con símbolos propios, masa y alimentación con sus símbolos y las conexiones reales (sin las protoboards); se actualiza con el circuito y se exporta en SVG. Los chips lógicos, el 555, el registro de desplazamiento (`shiftOut()`) y el relé reaccionan a cada flanco de los pines de la placa.
- **Vista PCB** (desde 1.5.0): un editor básico de placa de circuito impreso hecho a partir del mismo circuito. Huellas propias de inserción que siguen la variante de la pieza (paso de la resistencia por potencia, orden de patas del transistor, tamaño del capacitor, filas del DIP), las redes de la EV-1 como una tira de pines, arrastre en rejilla de 1,27 mm y rotación, pistas en el cobre superior e inferior, líneas de las conexiones que faltan por rutear y una comprobación de reglas sencilla (separación, ancho, borde, fuera de la placa, solapes, sin rutear, extremos sueltos). **Exporta Gerber y taladros** en un ZIP (cobre, máscara, serigrafía, contorno, Excellon). Las pruebas leen los archivos con un lector independiente, pero **ningún fabricante los ha verificado**: revisa la placa antes de pedirla. Las vías, los planos de cobre, el SMD y el autorruteo llegaron en la 1.10.0 (abajo).
- **PCB avanzada** (desde 1.10.0): **vías** (V, o L mientras ruteas para cambiar de capa), **planos de cobre** de una red con separación y aviso de islas, **zonas prohibidas**, **gotas**, **agujeros de montaje M3**, una propiedad «Montaje en la PCB» por pieza (**SMD** 0805, 1206, SOD-123, SOIC-8; DIP ancho; transistores en TO-126 y SOT-23), **piezas en la cara inferior** (B), un **autorruteo** propio para las conexiones que faltan (un solo paso de deshacer; sin deshacer y reintentar, así que una placa densa puede dejar alguna), una **vista 3D de la placa** con un cuerpo genérico por pieza, una **caja** STL desde el contorno de la placa y los archivos de **posiciones para montaje (CSV)** e **IPC-D-356** junto al ZIP Gerber (que ahora lleva pasta, serigrafía inferior y taladro sin metalizar). Ningún fabricante, ensamblador ni laboratorio de pruebas ha verificado estos archivos. La exportación STEP se evaluó y no se ofrece (no hay un núcleo STEP para el navegador con licencia permitida). Ejemplo «PCB avanzada: 555 en SMD».


  ![El ejemplo «PCB avanzada: 555 en SMD» en una placa de 46 × 32 mm, ruteada en las dos capas de cobre con vías, agujeros de montaje y una zona prohibida: sin conexiones pendientes y con la comprobación de reglas sin errores](docs/img/readme/es/pcb-2d.webp)

  ![La misma placa en la vista 3D, con un cuerpo genérico por pieza](docs/img/readme/es/pcb-3d.webp)

- **LCD, sensores y varias placas** (desde 1.3.0): la pantalla LCD de caracteres con `LiquidCrystal` (modelo de controlador y fuente propios), el sensor ultrasónico con `pulseIn()`, hasta cuatro placas EV-1 a la vez, cada una con su programa, que se comunican por un cable TX → RX, un monitor serie por placa y un **trazador serie** que grafica los números que imprime el programa.
- **Tutoriales para empezar** (desde 1.3.0): cinco circuitos guiados y cortos para quien empieza (primer LED, pulsador, multímetro, primer programa, leer un botón), cada uno con cinco pasos y un objetivo que comprueba la simulación.
- **Más componentes** (desde 1.6.0, 37 piezas nuevas): sensores con control en vivo en el inspector (fotodiodo, luz ambiente, flexión, fuerza, movimiento PIR, humedad del suelo, inclinación, gas), un **receptor infrarrojo con mando** que envía tramas NEC de temporización exacta, zener, MOSFET canal P, Darlington, comparador, optoacoplador, puente H, reguladores de 5 V y 3,3 V, lógica tipo 74HC (inversores Schmitt, biestables D y JK, cerrojo, contadores, sumador, decodificador BCD a 7 segmentos), **LED RGB direccionables** (uno, barra de 8, anillos de 12 o 16, con una clase `LedStrip` propia en el sketch y los tiempos de bit decodificados desde un `.hex`), bombilla, motores reductor y de vibración, un display de cuatro dígitos, una fuente de laboratorio con límite de corriente, una celda solar y una pila de limón o papa. Cada una trae su dibujo 2D, modelo 3D, huella de PCB y símbolo de esquema.
- **Depuración e instrumentos** (desde 1.7.0): un **depurador** para los sketches (el botón «Depurar» de la barra) con puntos de ruptura desde el margen del editor o por número de línea, condiciones opcionales escritas en C, Continuar, Pausa y Paso, y una tabla de variables globales y locales; todo el circuito se congela mientras el programa está detenido. El intérprete de sketches suma **interrupciones** (`attachInterrupt` en D2 y D3 con LOW, CHANGE, RISING y FALLING), **I2C** (`Wire`), **SPI** y `LiquidCrystal_I2C`. Instrumentos nuevos: un **analizador lógico** (8 canales), un **generador de patrones**, un **frecuencímetro**, **analizadores I2C y SPI**, un voltímetro y un amperímetro. Diez piezas nuevas: un expansor de puertos I2C de 8 bits, una LCD de caracteres con mochila I2C y un **motor con encoder** (más los siete instrumentos), cada una con su dibujo 2D, modelo 3D y símbolo de esquema (las piezas de placa traen también huella de PCB). La depuración funciona con sketches del intérprete, no con un `.hex`; el SPI por hardware de un `.hex` no está modelado.
- **Análisis e intercambio** (desde 1.8.0): el diálogo **Análisis** (botón de la barra) hace un **barrido DC** de una fuente o del valor de un componente, una **respuesta en frecuencia (Bode)** de pequeña señal con ganancia en dB, fase y la frecuencia de corte de −3 dB, y un **barrido de parámetro** (una familia de curvas); dibuja las gráficas en SVG con los colores del tema y guarda los datos en CSV y la gráfica en SVG. Usan el solucionador propio del simulador, no un motor SPICE. Un **netlist SPICE** (`.cir`) se exporta e importa desde el menú Exportar, solo con modelos genéricos; las líneas que el importador no conoce (`.subckt`, MOSFET de canal P, fuentes controladas, tarjetas de comandos) se enumeran con su número de línea y se omiten. **Subcircuitos y hojas jerárquicas**: selecciona piezas y puertos, «Crear subcircuito», abre su hoja con historial propio y migas de pan; todas las copias la siguen, los bloques se anidan hasta cuatro niveles y se pueden guardar en una biblioteca que queda en el navegador. La **lista de componentes** ahora es configurable (designadores, valor, encapsulado, cantidad, agrupación, columnas, CSV). No hay análisis de ruido ni de distorsión.
- **Variantes reales de las piezas:** resistencias por potencia (⅛–2 W, con su tamaño), capacitores por tensión nominal y tipo, LED por tamaño, transistores por encapsulado (TO-92 o TO-220) y orden de patas, con avisos cuando una pieza supera su valor nominal.
- **Vista 3D del circuito** (selector 2D/3D o tecla V): se genera desde el mismo circuito, con modelos procedurales de la EV-1, la protoboard, el LED (brilla en 3D cuando está encendido en la simulación), la resistencia con sus bandas, el pulsador, el potenciómetro, el servo, las pilas, el diodo, el LED RGB, el capacitor, la bobina, los transistores, el generador, el osciloscopio, los chips DIP, el display de 7 segmentos (con sus segmentos encendidos), el relé, la pantalla LCD (muestra su texto), el sensor ultrasónico y los cables; las demás piezas se ven como bloques simples. Cámaras en planta, isométrica y alzado. Se edita en 2D.
- **Generar caja** para la EV-1 (panel de piezas, «Cajas / accesorios»): caja imprimible con postes para tornillos M3, recortes para USB-C y alimentación y tapa opcional; pared y holgura ajustables, vista previa 3D en vivo y exportación STL (base y tapa). Se imprime sin soportes.
- Programación de la EV-1: **Texto** (subconjunto de C/C++ para sketches `.ino`, errores en español con línea), **Bloques** y **Bloques + Texto** (Blockly), o **Cargar firmware (.hex)** compilado fuera y ejecutado con avr8js. Monitor serie con envío. Exportar `.ino` y lista de componentes (CSV).
- 12 ejemplos propios: LED con pila, serie y paralelo, parpadeo, semáforo, pulsador, potenciómetro → LED, servo, melodía, carga de un capacitor (RC), transistor como interruptor, filtro RC con señal alterna y oscilación RLC; y más para los circuitos integrados, la LCD, los sensores, la PCB y las piezas de la 1.6.0, la 1.7.0 y la 1.8.0 y los análisis (alarma de movimiento, cerradura con teclado, 7805 desde una pila de 9 V, 555 con 4017, BCD a 7 segmentos, anillo de LED, decodificador del mando IR, contador de cuatro dígitos, contador con pulsador por interrupción, rpm de un motor con encoder, LCD I2C, expansor I2C, registro de desplazamiento por SPI, analizador lógico con generador de patrones, Bode de un filtro RC paso bajo, barrido DC de un LED, dos etapas RC como subcircuitos). Con inglés elegido, los sketches de ejemplo traen comentarios y nombres en inglés.

Detalles: [docs/PHASE2-CIRCUITS.md](docs/PHASE2-CIRCUITS.md) (qué hay implementado), [docs/FIRMWARE-COMPILE.md](docs/FIRMWARE-COMPILE.md), [docs/PHASE2-MILESTONES.md](docs/PHASE2-MILESTONES.md), [docs/ACCEPTANCE-PHASE2.md](docs/ACCEPTANCE-PHASE2.md). Lo que queda para 1.1 está en [ROADMAP.md](ROADMAP.md).

La placa EV-1 es compatible a nivel de pines y de sketches con Arduino Uno (ATmega328P); ver la nota de marca al principio de este documento.

## Diseño 3D (cajas para tus circuitos)

El catálogo empieza por lo útil para una caja: **caja** (con bisel) y **cilindro** (también como hueco, para agujeros de LED, cables o tornillos). Desde 1.4.0 vuelve a ofrecer las dieciséis formas: esfera, cono, pirámide, cuña, techo, media esfera, toroide, tubo, paraboloide, polígono, estrella, corazón, **engranaje** paramétrico y **texto** (fuente 5×7 hecha para el proyecto, siguiendo la convención habitual de mapas de bits 5×7); la 1.9.0 suma una cápsula, una tuerca hexagonal, una flecha y una cruz (20 formas). Seis **ejemplos 3D** bajo las formas (casa, cohete, llavero, par de engranajes, muñeco de nieve y una mesa de taller) insertan escenas editables que las usan.

- **Plano de trabajo** con rejilla configurable (libre, 0,1–10 mm), tamaño de plano 10–1000 mm, unidades mm o pulgadas; **plano de trabajo alternativo** sobre cualquier cara (W) y botón para volver al plano base.
- **Regla** (R) con desfases X/Y/Z editables y modo simétrico.
- **Selección** por clic, Shift+clic, recuadro y Ctrl+A.
- **Mover, rotar y escalar** con manijas (ajuste a la rejilla, 15°/45°), arrastrando el cuerpo de la forma sobre el plano (con ajuste a la rejilla; Alt copia), flechas y valores exactos en el inspector.
- **Sólido / hueco**, **agrupar** (unión con recorte de huecos, haz sin fusión, intersección) y **desagrupar**, con CSG robusto (manifold-3d).
- **Alinear**, **reflejar**, **duplicar y repetir** (patrones lineales y circulares), copiar/cortar/pegar, Alt+arrastrar para copiar, bajar al plano, bloquear, ocultar, transparencia, color y **notas** (N) ancladas a un punto.
- **Deshacer/rehacer** (200 pasos).
- **Herramientas de dibujo** (desde 1.9.0): **dibuja** a mano alzada, con líneas rectas o con una curva suave sobre el plano de trabajo (tecla P o menú Dibujar) y **extruye** el contorno (o da grosor a una línea abierta) o **revolucionalo** alrededor de su borde izquierdo (10–360°) desde el inspector; el dibujo sigue siendo una forma editable. **Medir** (K) entre dos puntos de las caras o del plano, con la distancia y ΔX ΔY ΔZ. **Poner sobre una cara** (O) apoya la selección en una cara elegida; la casilla «Sobre caras» de la barra de estado hace lo mismo con las formas nuevas (desactivada por defecto). **Edición rápida de grupos** (doble clic en un grupo o E): abre sus piezas en su sitio y las vuelve a juntar al pulsar Terminar.
- **Historial de versiones** (desde 1.9.0, botón «Versiones»): versiones automáticas como mucho cada 5 minutos mientras editas y manuales con nombre, 30 por proyecto, que se restauran como un solo paso de deshacer; solo se guardan en este navegador.
- **Vistas de bloques y de ladrillos** (desde 1.9.0, barra de vista): mira el modelo como vóxeles o como ladrillos (diseño propio del proyecto, sin tetones); solo es una vista, las formas siguen siendo editables.
- **Bloques de código 3D** (desde 1.9.0, botón «Bloques 3D»): crea formas con bloques de Blockly (añadir una forma en x y z con un tamaño y un giro, bucles, matemáticas, variables); el programa se interpreta desde su JSON guardado, no se genera código, y se guarda en el proyecto. Aún sin bloques «si».
- **Laboratorio de física** (desde 1.11.0, botón «Laboratorio de física» de la barra de herramientas): gravedad, suelo, cinco materiales genéricos (madera, plástico, metal, goma, hielo), formas móviles y fijas, velocidad inicial, bisagras con motor opcional (rpm y par máximo), uniones fijas y muelles. «Simular» graba la ejecución con el motor Rapier (Apache-2.0, cargado solo al usarlo); se reproduce en una línea de tiempo con trayectorias, cualquier instante se aplica al diseño como un paso de deshacer y los datos se exportan en CSV. Un ejemplo con rampa, bolas, péndulo, plataforma giratoria y muelle está a un clic. La configuración se guarda en el proyecto.
- **Proyectos locales**: guardado automático, lista de proyectos (crear, abrir, renombrar, duplicar, borrar) en IndexedDB, y guardar/abrir archivo `.elecvocad.json`.
- **Importar** STL (binario/ASCII), OBJ y SVG (extruido), con elección de unidades. **Exportar** STL binario/ASCII, OBJ, glTF (.glb), SVG (vista superior), **SVG para corte láser** (desde 1.9.0: silueta vista desde arriba o corte a una altura, piezas en fila o en su sitio, trazo rojo fino, milímetros reales) y **3MF** (desde 1.9.0: un objeto por pieza con su color, escrito con un escritor ZIP propio a partir de la especificación publicada de 3MF; sin compresión ni ajustes de impresión). Los huecos y las formas ocultas no se exportan; los sólidos se funden en una malla estanca.
- Interfaz en **español** (por defecto) e **inglés**. Tema visual por defecto **Taller de cobre** en claro (papel y cobre), con variante oscura; se puede cambiar a Clásico, Plano de ingeniería o Caja de bloques (`?theme=`, `?scheme=` o los selectores de la barra de estado). La apariencia sigue `prefers-color-scheme` salvo elección manual. Fuentes Inter e IBM Plex Mono autoalojadas (OFL-1.1), sin peticiones externas. Logo y favicon (variante «Muesca») en `public/brand/` (ver [docs/BRANDING.md](docs/BRANDING.md)).

![El editor 3D con el panel de formas (20 formas básicas) y el ejemplo «Mesa de taller» sobre el plano de trabajo](docs/img/readme/es/editor-3d.webp)

Estado detallado de cada criterio de aceptación: [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md).

## Cómo correrlo

Requisitos: Node.js 20+ y npm.

```bash
npm install
```

```bash
npm run dev
```

El servidor de desarrollo queda en http://localhost:5173.

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas unitarias (Vitest) |
| `npx playwright install chromium` y luego `npm run test:e2e` | Pruebas de extremo a extremo en Chromium (Playwright) |
| `npm run build` | Comprobación de tipos y build de producción en `dist/` (sitio estático) |
| `npm run preview` | Sirve el build |
| `npm run licenses` | Regenera `THIRD_PARTY_LICENSES` y falla ante licencias no permitidas |
| `npm run check:compliance` | Busca marcas ajenas fuera de los README (`README.md`, `README.es.md`), secretos y datos personales (archivos e historial git) |
| `npm run check:brand` | Falla si el nombre de una marca de placas de terceros aparece en las fuentes de la UI o en el bundle (`scripts/check-brand-ui.mjs`) |
| `npm run check:theme` | Falla si hay colores hex/rgb/hsl fuera de `src/theme/` (UI 3D y de circuitos) |
| `npm run check` | Tipos + unitarias + licencias + cumplimiento + marca + tema |
| `npm run perf:csg` | Prueba rápida de rendimiento del CSG (placa con 36 huecos, umbral generoso) |

El build es un sitio estático: se puede servir desde cualquier hosting de archivos. Por defecto usa rutas relativas; para servirlo bajo una subruta fija (por ejemplo GitHub Pages en `https://<usuario>.github.io/elecvocad/`) usa `BASE_PATH=/elecvocad/ npm run build`. `scripts/smoke-preview.mjs` comprueba un build de producción servido con `vite preview` (WASM, fuentes, medios de Blockly, simulador, CSP).

**Integración continua.** `.github/workflows/ci.yml` ejecuta `npm run check`, la prueba de rendimiento del CSG, el build y las e2e de Playwright (Chromium) en cada push a `main`, en cada pull request y al lanzarlo a mano. `.github/workflows/pages.yml` publica la demo en GitHub Pages desde `main` cuando Pages está activado en el repositorio (fuente: GitHub Actions).

## Atajos de teclado

Ctrl = Cmd en Mac. Los atajos no se activan mientras escribes en un campo. También están en la ayuda (botón ?).

| Acción | Atajo |
|---|---|
| Deshacer / Rehacer | Ctrl+Z / Ctrl+Y (o Ctrl+Shift+Z) |
| Copiar / Cortar / Pegar | Ctrl+C / Ctrl+X / Ctrl+V |
| Duplicar y repetir | Ctrl+D |
| Borrar | Supr / Retroceso |
| Seleccionar todo / nada | Ctrl+A / Esc |
| Añadir o quitar de la selección | Shift+clic o recuadro |
| Unir / Haz / Separar | Ctrl+G / Ctrl+B / Ctrl+Shift+G |
| Hueco / Sólido / Transparente | H / S / T |
| Bloquear / Ocultar / Mostrar todo | Ctrl+L / Ctrl+H / Ctrl+Shift+H |
| Alinear / Reflejar | L / M |
| Bajar al plano | D |
| Plano de trabajo / sobre la selección | W (Shift al hacer clic lo invierte) / Shift+W |
| Regla | R |
| Nota | N |
| Dibujar a mano alzada (3D) / Medir / Poner sobre una cara / Editar grupo | P / K / O / E |
| Encuadrar / Vista inicial | F / Inicio |
| Manijas mover / rotar / escalar | 1 / 2 / 3 |
| Mover 1 paso / 10 pasos / en Z | Flechas / Shift+flechas / Ctrl+↑↓ |
| Rotar de 45° en 45° | Shift al rotar |
| Copiar al arrastrar | Alt+arrastrar |
| Guardar archivo / Abrir archivo | Ctrl+S / Ctrl+O |
| Orbitar / Desplazar / Zoom | Arrastre con botón derecho / central (o Shift+derecho) / rueda o + − |
| Iniciar o detener la simulación (circuitos) | Ctrl+Enter |
| Vista 2D / 3D del circuito (circuitos) | V |
| Color del cable seleccionado (circuitos) | 0–9 |

## Documentación

- [STATUS.md](STATUS.md): estado actual y problemas conocidos · [ROADMAP.md](ROADMAP.md): lo que viene · [AGENTS.md](AGENTS.md): reglas para contribuir (personas y agentes) · [specs/](specs/README.md): especificaciones vivas · [docs/decisions/](docs/decisions/README.md): decisiones de arquitectura (ADR).
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): arquitectura implementada (3D y circuitos).
- [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md): criterios de aceptación de la fase 1 y su estado.
- [docs/COMPLIANCE.md](docs/COMPLIANCE.md): licencias, marcas y chequeos automáticos.
- [docs/PHASE2-CIRCUITS.md](docs/PHASE2-CIRCUITS.md): qué hace de verdad el editor de circuitos en la 1.0.
- [docs/PHASE2-MILESTONES.md](docs/PHASE2-MILESTONES.md): hitos y estado de la fase 2.
- [docs/ACCEPTANCE-PHASE2.md](docs/ACCEPTANCE-PHASE2.md): los criterios de circuitos (104 de la 1.0 y los añadidos después) y sus pruebas.
- [docs/FIRMWARE-COMPILE.md](docs/FIRMWARE-COMPILE.md): compilador de la EV-1 y subconjunto soportado.
- [docs/THEMING.md](docs/THEMING.md): cómo registrar y aplicar un tema de color · [docs/BRANDING.md](docs/BRANDING.md): logo y archivos de marca.
- [ROADMAP.md](ROADMAP.md): el plan por fases 1.1.0–1.11.0 (la simulación en el tiempo y el osciloscopio están en 1.1.0; la vista de esquema, la lógica y los circuitos integrados en 1.2.0; LCD, varias placas, trazador serie y tutoriales en 1.3.0; todas las formas 3D de vuelta en 1.4.0; editor de PCB básico con exportación Gerber en 1.5.0; 37 componentes más, LED direccionables y mando infrarrojo en 1.6.0; depurador, interrupciones, I2C, SPI e instrumentos digitales en 1.7.0; análisis, netlists SPICE, subcircuitos y lista de componentes configurable en 1.8.0; herramientas del editor 3D (dibujo, medir, caras, versiones, SVG láser, 3MF, vistas de bloques y ladrillos, bloques de código 3D) en 1.9.0; PCB avanzada (vías, planos, zonas prohibidas, gotas, SMD, cara inferior, autorruteo, placa 3D, caja, posiciones para montaje, IPC-D-356) en 1.10.0; laboratorio de física con gravedad, materiales, colisiones, bisagras con motor, muelles, línea de tiempo y trayectorias en 1.11.0, donde se evaluaron y quedaron fuera las placas tipo micro:bit y con Wi-Fi por falta de un emulador con licencia permitida).
- [CHANGELOG.md](CHANGELOG.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · [SECURITY.md](SECURITY.md) (cómo reportar una vulnerabilidad).

## Licencia

Apache License 2.0: ver [LICENSE](LICENSE) y [NOTICE](NOTICE). Las licencias de terceros están en [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES); el motor CSG manifold-3d (Apache-2.0) se incluye sin modificar en `vendor/manifold-3d/`.
