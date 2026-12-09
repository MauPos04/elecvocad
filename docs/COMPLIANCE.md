# Cumplimiento: licencias, marcas, datos y secretos

Documento de cumplimiento del proyecto. Todo lo que aquí se afirma se puede comprobar con
`npm run check` (tipos + pruebas unitarias + `npm run licenses` + `npm run check:compliance` + `npm run check:brand` + `npm run check:theme`).

## 1. Licencia del proyecto
- **Apache License 2.0, definitiva** (decisión del responsable del proyecto, 2026-12-07). Texto canónico de apache.org en `LICENSE`.
- `NOTICE`: "Copyright 2026 The Elecvocad Authors" (titular genérico, sin datos personales) y atribución de
  los componentes de terceros, en particular **manifold-3d (Apache-2.0)**, que se distribuye en `vendor/`.
- `package.json` → `"license": "Apache-2.0"`, `"name": "elecvocad"` (no usa el nombre de la carpeta padre).

## 2. Política de dependencias
| Ámbito | Permitidas | Prohibidas |
|---|---|---|
| Runtime (lo que llega al navegador) | MIT, MIT-0, ISC, BSD-2/3-Clause, Apache-2.0, 0BSD, Unlicense, CC0, OFL-1.1 (fuentes) | GPL, AGPL, LGPL, SSPL, EUPL, sin licencia, cualquier otra |
| Desarrollo (herramientas, no se distribuyen) | Lo anterior + MPL-2.0, CC-BY-4.0, Python-2.0 | GPL, AGPL, LGPL, sin licencia |

- Runtime actual: `three` (MIT), `three-bvh-csg` (MIT), `three-mesh-bvh` (MIT), `lucide` (ISC), manifold-3d vendorizado (Apache-2.0) e Inter + IBM Plex Mono vendorizadas (OFL-1.1).
- **Fase 2 (circuitos):** `avr8js` 0.21.1 (MIT, emulador ATmega328P para la vía `.hex`), `codemirror` 6 + `@codemirror/lang-cpp` y sus `@codemirror/*`/`@lezer/*` (MIT), `blockly` 13.5.0 (Apache-2.0, editor de bloques, cargado bajo demanda). Los archivos de interfaz de Blockly (`media/`) se sirven sin modificar desde `public/vendor/blockly-media/` con su `LICENSE` (sin red ni CDN).
- **1.11.0 (laboratorio de física):** `@dimforge/rapier3d-compat` 0.21.0 (Apache-2.0, sin dependencias propias), motor de física con su WebAssembly incrustado, cargado bajo demanda en un fragmento aparte (ADR 0021). Su `LICENSE` está en `THIRD_PARTY_LICENSES`.
- `jsdom` y su árbol (`@csstools/*` MIT-0, etc.) llegan como *peer* de Blockly solo para Node: **no entran en el bundle** (Blockly usa el DOM del navegador); el script los lista igualmente. MIT-0 es permisiva y compatible con Apache-2.0.
- Sin GCC ni código GPL en el repo: la compilación de C++ completo (avr-gcc WASM) queda para 2.2 como paquete aparte (`FIRMWARE-COMPILE.md`).
- **Fuentes (OFL-1.1):** Inter 4.1 (https://github.com/rsms/inter/releases/tag/v4.1) e IBM Plex Mono 2.5.0 (https://github.com/IBM/plex/releases/tag/@ibm/plex-mono@2.5.0), copiadas sin modificar (solo los pesos usados) en `vendor/fonts/` con su OFL. El OFL-1.1 permite empaquetar e incrustar las fuentes junto a un programa Apache-2.0; no se venden solas ni se republican bajo otra licencia. El script de licencias las cuenta como "vendored" y exige su `LICENSE.txt`.
- **Excepción documentada:** `lightningcss` (MPL-2.0) llega como dependencia transitiva de Vite 8. Es una herramienta de build: no se copia ni se enlaza en el bundle. El script la permite solo como dev y lo avisa con `WARN`.
- **manifold-3d vendorizado:** el paquete npm `manifold-3d` declara como dependencia `sharp`, cuyos binarios opcionales de libvips son LGPL. Para no introducirlos se copiaron *sin modificar* solo `manifold.js`, `manifold.wasm`, `manifold.d.ts`, `LICENSE` y `README.md` de manifold-3d 3.5.5 en `vendor/manifold-3d/`. El script de licencias lo cuenta como "vendored" y lee su `LICENSE`.
- `scripts/licenses.mjs` (`npm run licenses`): recorre `node_modules` (prod + dev) y `vendor/`, clasifica cada licencia, **falla (exit 1)** ante cualquier licencia no permitida o ausente y regenera `THIRD_PARTY_LICENSES` con el texto completo de cada licencia de runtime y la lista de dev. `npm run licenses -- --check` solo verifica.
- Código reutilizado de otros proyectos: **ninguno**. Repositorios de referencia con licencias copyleft se consultaron solo como ideas, sin copiar código.

## 3. Marca y origen del diseño

### 3.0 Placa EV-1 y marca de terceros (F2-US-25)
- La placa del simulador es la **EV-1**, diseño propio (SVG en `src/circuits/ui/draw.ts`), sin logos, siluetas ni nombres de placas de terceros. En la UI se llama «Placa EV-1 (ATmega328P)» / «EV-1».
- La palabra de la marca de placas de terceros **no aparece en la UI**: `npm run check:brand` (`scripts/check-brand-ui.mjs`) busca sin distinguir mayúsculas en `src/`, `public/`, `index.html` y en un build completo del bundle; la e2e «F2-US-25» revisa además el DOM renderizado, la lista de componentes y el CSV. Excepciones permitidas: (1) la extensión `.ino` y la acción «Exportar .ino»; (2) el código que escribe el usuario o generan los bloques, y la cabecera de lenguaje `<NOMBRE.h>` del núcleo que el preprocesador acepta en ese código; (3) identificadores técnicos internos que nunca se muestran (p. ej. `atmega328p`). Las pruebas (`tests/`) y la documentación pueden usarla de forma descriptiva.
- Texto de no afiliación (README y documentación, nunca en la UI): «Arduino es una marca registrada de Arduino SA. Elecvocad no está afiliado, asociado, autorizado ni respaldado por Arduino SA. La placa EV-1 es un diseño propio de Elecvocad, compatible a nivel de pines y de sketches con Arduino Uno (ATmega328P).»
- Ejemplos, textos, dibujos de componentes y sonidos de circuitos: todos propios. Ningún código de simuladores GPL; solo se observa comportamiento documentado.

- El nombre del producto de referencia y el de su empresa **solo aparecen en `README.md` y en su traducción al español `README.es.md`**, como referencia descriptiva y con aviso explícito de no afiliación y de marca registrada (los dos README llevan los avisos en español y en inglés).
- No aparecen en el código, identificadores, comentarios, nombres de archivos o carpetas del repositorio, la UI, los mensajes de commit ni el historial.
- Cero código, recursos, iconos, fuentes, colores distintivos ni textos del producto de referencia; nada de ingeniería inversa de su servicio. El comportamiento se diseñó a partir de una especificación propia basada en documentación pública.
- Recursos propios: logo y favicon propios en `public/brand/` (variante B «Muesca»: wordmark en trazos e icono, de diseño propio); fuente de texto 3D de píxeles 5×7 original (`src/core/font.ts`); iconos de **lucide** (ISC); paleta propia **«Taller de cobre»** por defecto (papel cálido `#f6f3ee`, tinta `#1f1b16`, cobre de acción `#a4502a`, selección azul tinta; esquema noche `#17130f` / `#e08a5c`), definida solo en `src/theme/` (`npm run check:theme`), sin el rojo/azul saturado del original; los temas opcionales (Clásico, Plano, Bloques) también son propios; todos los textos de la interfaz son propios.
- Nombre del producto en una sola constante (`src/config.ts`), más `package.json`, `index.html`, `README.md` y `README.es.md`.

## 4. Datos personales y secretos
- Autor y committer de los commits: la identidad genérica `Factory Dev <dev@example.invalid>` (historial hasta 1.0) o la identidad *noreply* de GitHub del responsable del proyecto (desde 1.0.2). Ninguna expone un correo personal; `check:compliance` acepta solo esas formas.
- Sin archivos `.env` (ignorados en `.gitignore`), sin claves ni tokens. La app no hace peticiones de red con datos del usuario: todo se guarda en `localStorage`/IndexedDB del navegador.
- Publicación: solo se publica la rama `main` (nunca `git push --all`), después de que `npm run check`, las pruebas e2e y el build estén en verde. La demo de GitHub Pages se construye desde `main` con `.github/workflows/pages.yml` (sitio estático, sin backend).
- Escaneo de secretos antes de publicar: `gitleaks` sobre todo el historial y el árbol de trabajo, además de `npm run check:compliance`. Para reportar una vulnerabilidad, ver `SECURITY.md`.
- Endurecimiento del build de producción: CSP sin `'unsafe-eval'` ni `'unsafe-inline'` en `script-src` (solo `'self' 'wasm-unsafe-eval'` para el motor CSG en WebAssembly) y sin `ws:` en `connect-src`; los ganchos de prueba `window.__elecvocad` y `window.__elecvocadCircuits` solo existen en el servidor de desarrollo (e2e) o en builds con `VITE_TEST_HOOKS=1`. Comprobación: `scripts/smoke-preview.mjs`.

## 5. Chequeo automático (`npm run check:compliance`)
`scripts/compliance-check.mjs` falla (exit 1) si encuentra:
1. Las palabras de marca (búsqueda sin distinguir mayúsculas; construidas por partes dentro del script para no contenerlas) fuera de `README.md` y `README.es.md`: en el contenido de los archivos versionados y sin versionar (no ignorados), en sus rutas, y en **todo el historial git** (`git grep` sobre todas las revisiones + mensajes de commit).
2. Patrones de secretos (claves AWS/Google/OpenAI, tokens de GitHub/Slack, bloques de clave privada, contraseñas en código) y archivos `.env*`.
3. Correos fuera de los dominios de ejemplo (exentos: `THIRD_PARTY_LICENSES`, `vendor/`, `package-lock.json`, que contienen avisos de terceros) y commits con autor o committer distinto de la identidad genérica.

El chequeo cubre el árbol de trabajo y todo el historial git; una palabra de marca en cualquier otro archivo (fuera de `README.md` y `README.es.md`) hace fallar la prueba. La excepción es solo por nombre exacto de archivo: no cubre otras traducciones ni carpetas.

## 6. Cómo revisarlo
```bash
npm install
npm run check            # tipos, pruebas unitarias, licencias, cumplimiento, marca y tema
git log --format='%an <%ae> | %cn <%ce>' | sort -u
```

## 7. Registro de recursos por versión (filtro de licencias y derechos)

Cada fase añade aquí toda dependencia, algoritmo, dato o recurso nuevo con su origen y licencia. Reglas del filtro: código desde cero o dependencias permitidas (§2); nada copiado, traducido ni adaptado de código GPL/LGPL/AGPL o de foros y tutoriales sin licencia; modelos eléctricos a partir de ecuaciones publicadas con parámetros genéricos propios (sin archivos SPICE de fabricantes); huellas, símbolos y modelos 3D dibujados a partir de medidas; de las hojas de datos se usan datos, no se copian textos, tablas ni figuras; fuentes, iconos, sonidos e imágenes propios o con licencia permitida; nombres genéricos (referencias estándar como 555 o 74HC595 permitidas); sin logos ni marcas de certificación de terceros; sin imitar pantallas, iconos, colores, ejemplos ni lecciones de otros productos; sin ingeniería inversa de productos cerrados ni formatos privados; sin ROM, bootloader ni firmware de terceros sin licencia que lo permita.

### 1.1.0 — simulación en el tiempo (ADR 0010)

Sin dependencias nuevas (runtime ni dev). `npm run licenses`, `check:compliance` y `check:brand` en verde sin cambios en los scripts.

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Análisis nodal modificado (MNA) con fuentes en forma de Norton | Algoritmo | Implementación propia (`src/circuits/sim/analog.ts`), extensión del solver DC de la 1.0 | Método de libro de texto, de dominio público | Ho, Ruehli, Brennan, «The modified nodal approach to network analysis», IEEE TCAS 22(6), 1975 |
| Integración BDF2 (Gear de orden 2) y Euler implícito; modelos compañeros de C y L | Algoritmo | Propia | Método numérico publicado | C. W. Gear, *Numerical Initial Value Problems in ODEs*, 1971 |
| Factorización LU con pivoteo parcial | Algoritmo | Propia | Método estándar | Golub & Van Loan, *Matrix Computations* |
| Newton–Raphson con limitación de tensión de unión (`pnjlim`) | Algoritmo | Propia, escrita a partir de la descripción publicada (no se copió código de SPICE) | Método publicado | L. W. Nagel, tesis UCB/ERL M520, 1975 |
| Transistor bipolar: modelo de transporte de Ebers–Moll | Modelo eléctrico | Ecuaciones de libro; parámetros genéricos propios (Is = 1e-14 A, βR = 1, β editable) | Ecuaciones publicadas | Ebers & Moll, Proc. IRE 42, 1954; Sedra & Smith |
| MOSFET canal N: ley cuadrática con modulación de canal | Modelo eléctrico | Ecuaciones de libro; parámetros genéricos (Vth 2 V, k 0,5 A/V², λ 0,01 V⁻¹) | Ecuaciones publicadas | Shichman & Hodges, IEEE JSSC 3, 1968 |
| Forma de onda seno / cuadrada / triangular | Algoritmo | Propia | Matemática elemental | — |
| Escala 1-2-5 y disparo por flanco del osciloscopio | Algoritmo / diseño de interfaz | Propios; pantalla, retícula y lecturas de diseño propio, colores de tokens del tema | Propio (Apache-2.0) | — |
| Dibujos 2D (capacitor cerámico y electrolítico, bobina, TO-92, TO-220, generador, osciloscopio) | Gráficos | SVG propio, a mano, en `src/circuits/ui/draw.ts` | Propio (Apache-2.0) | — |
| Modelos 3D de las piezas nuevas | Gráficos 3D | Procedurales con three.js (`src/circuit3d/models/analog.ts`), medidas genéricas de encapsulados comunes (TO-92, TO-220, radial 6,3 mm) | Propio (Apache-2.0) | — |
| Variantes de piezas: potencias nominales y tamaños de resistencias, tamaños de lata de electrolíticos según C·V, límites de corriente y potencia por encapsulado TO-92 / TO-220, órdenes de patas EBC/CBE/BCE y GDS/SGD | Datos | Valores típicos genéricos redondeados por el proyecto (`src/circuits/variants.ts`); no se copió ninguna tabla de un fabricante. TO-92 y TO-220 son nombres de encapsulado estándar (JEDEC), no marcas | Datos técnicos de uso común | — |
| Cuatro ejemplos (carga RC, transistor como interruptor, filtro RC, RLC) y sus sketches | Contenido | Escritos para el proyecto | Propio (Apache-2.0) | — |
| Textos de interfaz ES/EN de las piezas nuevas | Texto | Propios | Propio (Apache-2.0) | — |
| Nombres genéricos de piezas (NPN, PNP, MOSFET canal N, generador de señales, osciloscopio) | Nombres | Términos técnicos genéricos, sin referencias comerciales | — | — |

Revisión de la fase 1.1.0: sin hallazgos. No se usaron hojas de datos de un fabricante concreto.

### 1.2.0 — esquema y circuitos integrados (ADR 0011)

Sin dependencias nuevas (runtime ni dev). `npm run licenses`, `check:compliance` y `check:brand` en verde sin cambios en los scripts.

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Dispositivos de señal mixta evaluados entre soluciones con pasos de asentamiento de 1 ns | Algoritmo | Propio (`src/circuits/sim/devices.ts`, `transient.ts`) | Propio (Apache-2.0) | ADR 0011 |
| Funciones lógicas AND, OR, NAND, NOR, XOR, NOT; umbral a media alimentación | Modelo | Álgebra de Boole; parámetros genéricos propios (50 Ω de salida) | Conocimiento general | — |
| Temporizador 555: divisor interno, comparadores a CTRL y CTRL/2, biestable, descarga, salida | Modelo eléctrico | Escrito a partir del diagrama de bloques publicado del 555 (función, no texto ni figuras); fórmula astable 1,44/((R1 + 2R2)C) de libro | Conocimiento técnico publicado | Sedra & Smith, *Microelectronic Circuits* |
| Registro de desplazamiento tipo 595: desplazamiento en flanco de SRCLK, copia en flanco de RCLK, SRCLR, OE, QH' | Modelo | Comportamiento lógico de la familia estándar 74HC595, reescrito con código propio | Conocimiento técnico publicado | — |
| Amplificador operacional: transferencia tanh con saturación 0,1 V dentro de las alimentaciones, salida Norton | Modelo eléctrico | Ecuaciones propias; parámetros genéricos (ganancia 10⁵, 75 Ω) | Propio (Apache-2.0) | — |
| Relé: bobina R + L, enganche al 75 % y suelta al 25 % de la corriente nominal; bobinas genéricas 5 V / 70 Ω / 0,1 H y 12 V / 400 Ω / 0,6 H | Modelo / datos | Valores típicos redondeados por el proyecto, no copiados de una hoja de datos | Datos técnicos de uso común | — |
| Patillajes DIP (puertas ×4 y ×6, 555, operacional simple, 595), display de 7 segmentos de 10 patas | Datos | Asignación de patas estándar de la industria (dato funcional), escrita a mano en `src/circuits/catalog.ts` | Dato técnico no protegible | — |
| `shiftOut` / `shiftIn` en el intérprete | Algoritmo | Implementación propia del comportamiento documentado de la API de la placa (bit a bit, reloj alto–bajo) | Propio (Apache-2.0) | — |
| Vista de esquema: símbolos de resistencia, capacitor, bobina, diodo, LED, fuentes, interruptores, transistores, amplificador operacional, masa y alimentación; cajas con nombres de patas; enrutado por árbol de expansión mínima con distancia Manhattan | Gráficos / algoritmo | Símbolos dibujados a mano siguiendo las convenciones generales de los esquemas (formas genéricas, no copiadas de una biblioteca); algoritmo de Prim | Propio (Apache-2.0) | R. C. Prim, Bell Syst. Tech. J. 36, 1957 |
| Dibujos 2D (chip DIP, display de 7 segmentos, relé) y modelos 3D (DIP-8/14/16 a 2,54 mm y 7,62 mm entre filas, display, relé sellado) | Gráficos | Propios, a partir de medidas genéricas de encapsulados estándar | Propio (Apache-2.0) | — |
| Seis ejemplos (555, operacional, 595, 7 segmentos, relé, tabla de verdad) y sus sketches | Contenido | Escritos para el proyecto | Propio (Apache-2.0) | — |
| Textos de interfaz ES/EN | Texto | Propios | Propio (Apache-2.0) | — |
| Nombres: «Puertas AND ×4 (DIP-14)», «Temporizador 555», «Registro de desplazamiento 595»; referencias 74HC08 … 74HC595 solo en el inspector | Nombres | Nombres genéricos; los números de familia son referencias estándar de la industria, no marcas de un fabricante | — | — |

Revisión de la fase 1.2.0: sin hallazgos. No se usó ninguna biblioteca de símbolos, huellas ni modelos 3D de terceros.

### 1.3.0 — LCD, sensor ultrasónico, varias placas, trazador serie y tutoriales (ADR 0012, ADR 0013)

Sin dependencias nuevas (runtime ni dev). `npm run licenses`, `check:compliance` y `check:brand` en verde sin cambios en los scripts. La prueba de evaluación del ATtiny85 usa el ensamblador de pruebas que trae `avr8js` (MIT, ya presente) solo en las pruebas unitarias.

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Capa de periféricos alimentada por flancos de pata; planificador de varias placas con reloj propio y enlaces serie TX → RX | Algoritmo | Propio (`src/circuits/sim/peripherals.ts`, `engine.ts`) | Propio (Apache-2.0) | ADR 0012 |
| Controlador de LCD de caracteres tipo HD44780: DDRAM, CGRAM, contador de direcciones, modo de entrada, desplazamiento, bus de 4 y 8 bits | Modelo | Escrito con código propio a partir del comportamiento funcional del juego de instrucciones estándar (función, no texto, tablas ni figuras de una hoja de datos) | Conocimiento técnico publicado | — |
| Fuente de matriz 5×7 (ASCII imprimible y signo de grado) | Datos / gráficos | Dibujada para el proyecto carácter a carácter (`src/circuits/sim/hd44780.ts`); no es la ROM de caracteres de ningún fabricante | Propio (Apache-2.0) | — |
| Tiempos de `LiquidCrystal` (50 ms, 4,5 ms, 150 µs, 2 ms) y secuencia de inicialización a 4/8 bits | Datos / algoritmo | Comportamiento documentado de la API de la placa reimplementado con código propio; valores de tiempo de uso común | Propio (Apache-2.0) | — |
| Velocidad del sonido c = 331,3 + 0,606·T m/s; eco = 2·d/c; disparo ≥ 10 µs, rango 2–400 cm, tiempo de espera 38 ms | Modelo / datos | Fórmula de física de libro; valores típicos genéricos de los módulos ultrasónicos, redondeados por el proyecto | Conocimiento general | — |
| Trazador serie: análisis de líneas con valores simples o `etiqueta:valor`, 300 puntos, escala automática | Algoritmo | Propio (`src/circuits/ui/plotter.ts`) | Propio (Apache-2.0) | — |
| Mapa de registros del ATtiny85 en la prueba de evaluación (PORTB, Timer0, vectores) | Datos | Direcciones de registro (dato funcional) escritas a mano; programas de prueba en ensamblador propios | Dato técnico no protegible | ADR 0013 |
| Dibujos 2D (LCD con rejilla de puntos, sensor con dos transductores) y modelos 3D (módulo LCD 16×2 / 20×4, sensor ultrasónico) | Gráficos | Propios, a partir de medidas genéricas de módulos comunes; sin logotipos ni marcas | Propio (Apache-2.0) | — |
| Cuatro ejemplos (LCD, ultrasónico, dos placas, trazador) y sus sketches | Contenido | Escritos para el proyecto | Propio (Apache-2.0) | — |
| Cinco tutoriales de iniciación (circuitos, pasos y objetivos ES/EN) | Contenido | Escritos para el proyecto | Propio (Apache-2.0) | — |
| Textos de interfaz ES/EN | Texto | Propios | Propio (Apache-2.0) | — |
| Nombres: «Pantalla LCD de caracteres», «Sensor ultrasónico de distancia»; referencia HD44780 solo en el inspector | Nombres | Nombres genéricos; HD44780 es la referencia estándar de la industria para este tipo de controlador | — | — |

Revisión de la fase 1.3.0: sin hallazgos. No se usaron fuentes, ROM de caracteres, bibliotecas ni modelos 3D de terceros; no se incluyó firmware ni cargador de arranque de terceros.

### 1.4.0 — formas 3D de vuelta en el catálogo y ejemplos 3D (ADR 0014)

Sin dependencias nuevas (runtime ni dev). `npm run licenses`, `check:compliance` y `check:brand` en verde sin cambios en los scripts.

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Las 16 formas del catálogo (geometría existente desde 1.0) | Gráficos / algoritmo | Propias del proyecto (`src/core/geometry.ts`); solo cambia la lista del catálogo | Propio (Apache-2.0) | ADR 0014 |
| Cinco ejemplos 3D (casa, cohete, llavero, par de engranajes, muñeco de nieve) | Contenido | Escenas compuestas para el proyecto con las formas propias; medidas elegidas por el proyecto | Propio (Apache-2.0) | — |
| Textos de interfaz ES/EN («Ejemplos 3D», nombres de los ejemplos) | Texto | Propios | Propio (Apache-2.0) | — |

Revisión de la fase 1.4.0: sin hallazgos. Los ejemplos no reproducen modelos, personajes ni productos de terceros; el catálogo no copia el aspecto, los iconos ni los textos del editor de referencia.

### 1.5.0 — editor de PCB básico y exportación Gerber/Excellon (ADR 0015)

Dependencia nueva **solo de desarrollo**: `@tracespace/parser` 5.0.0-next.0 (MIT), con `moo` (BSD-3-Clause) y los tipos `@types/moo`, `@types/unist` (MIT). Lee los archivos exportados en las pruebas unitarias y e2e; no entra en el paquete de la aplicación. Sin dependencias nuevas de ejecución. `npm run licenses`, `check:compliance` y `check:brand` en verde sin cambios en los scripts.

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Huellas de inserción (axiales, radiales, LED, TO-92, TO-220, DIP con filas a 7,62 mm, pulsador 6 × 6 mm, display de 7 segmentos, relé, tiras de pines, borneras de 5,08 mm) | Gráficos / datos | Generadas por código propio a partir de la rejilla de 2,54 mm de cada pieza y de medidas genéricas de encapsulados comunes; diámetros de taladro y pads elegidos por el proyecto; no se copió ninguna biblioteca de huellas | Propio (Apache-2.0) | ADR 0015 |
| Escritor Gerber RS-274X (formato 4.6 mm, aperturas C/R/O, atributos de archivo) y Excellon (métrico, decimal) | Algoritmo | Código propio a partir de la descripción pública de los formatos (estructura y comandos, no texto ni figuras) | Propio (Apache-2.0) | ADR 0015 |
| ZIP sin compresión y CRC-32 | Algoritmo | Código propio a partir de la estructura pública del formato ZIP y del polinomio estándar de CRC-32 | Propio (Apache-2.0) | — |
| Conectividad, líneas de conexión pendientes (árbol mínimo por red) y DRC | Algoritmo | Propios (`src/circuits/pcb/board.ts`) | Propio (Apache-2.0) | — |
| Reglas por defecto (separación 0,25 mm, ancho mínimo 0,25 mm, borde 0,5 mm, máscara +0,1 mm) | Datos | Valores genéricos redondeados por el proyecto, no tomados de un fabricante concreto | Conocimiento general | — |
| Ejemplo «PCB: LED con pila» y colores de la vista PCB | Contenido / gráficos | Propios | Propio (Apache-2.0) | — |
| Textos de interfaz ES/EN | Texto | Propios | Propio (Apache-2.0) | — |
| `@tracespace/parser` (lector Gerber/Excellon, solo pruebas) | Dependencia de desarrollo | npm | MIT (+ `moo` BSD-3-Clause) | — |

Revisión de la fase 1.5.0: sin hallazgos. No se usó código de editores de PCB, bibliotecas de huellas ni modelos 3D de terceros; la interfaz no imita a ningún editor de PCB existente. La exportación no está verificada por un fabricante y así se dice en la interfaz, en los archivos y en la documentación.


### 1.6.0 — componentes que faltaban: sensores, controles, semiconductores, lógica 74HC, LED direccionables y energía (ADR 0016)

Sin dependencias nuevas (runtime ni dev): `npm run licenses`: sin dependencias de ejecución nuevas. `check:compliance` y `check:brand` en verde sin cambios en los scripts.

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Leyes de los sensores (fotodiodo, luz ambiente, flexión, fuerza, humedad de suelo, gas, inclinación, PIR) | Modelo eléctrico | Aproximaciones propias de comportamiento típico a partir de ecuaciones publicadas y valores genéricos redondeados por el proyecto; no se copió ninguna curva ni tabla de un fabricante | Propio (Apache-2.0) | ADR 0016 |
| Zener, Darlington (dos transistores con resistencias internas), MOSFET canal P (ley cuadrática con signos invertidos), optoacoplador (fuente de corriente CTR · I(LED) / β) | Modelo eléctrico | Ecuaciones de libro sobre el solver de la 1.1.0; parámetros genéricos propios (CTR 100 %); sin archivos SPICE de fabricantes | Ecuaciones publicadas | Ebers & Moll, 1954; Shichman & Hodges, 1968 |
| Comparador de colector abierto, puente H (caídas 1,2 V arriba y 0,4 V abajo), reguladores (fuente serie ideal con caída fija y corriente de reposo) | Modelo eléctrico | Propios (`src/circuits/sim/devices.ts`) a partir del comportamiento funcional publicado de cada familia | Propio (Apache-2.0) | ADR 0016 |
| Lógica Schmitt, biestables D y JK, cerrojo octal, contadores binario y Johnson, sumador de 4 bits, decodificador BCD a 7 segmentos | Modelo | Tablas de verdad y de estados de las familias estándar reescritas con código propio sobre el modelo de dispositivos de la 1.2.0 (umbral a media alimentación, histéresis 40 % / 60 %) | Conocimiento técnico publicado | ADR 0011 |
| Fuente de laboratorio (fuente de corriente con límite y pinza de tensión), celda y panel solar (fotocorriente más unión), pila de fruta (fuente con resistencia serie por celda) | Modelo eléctrico | Propios; valores genéricos (limón 0,95 V y 800 Ω, patata 0,85 V y 2 kΩ por celda) redondeados por el proyecto | Propio (Apache-2.0) | — |
| Motores, bombilla y display de cuatro dígitos multiplexado | Modelo | Cargas resistivas propias; promedio temporal por dígito | Propio (Apache-2.0) | — |
| Clase `LedStrip` del intérprete (`#include <LedStrip.h>`) | Algoritmo / API | API propia; no se carga ni se imita por nombre ninguna biblioteca de terceros para tiras de LED | Propio (Apache-2.0) | ADR 0016 |
| Decodificación de los tiempos de bit de LED RGB direccionables tipo WS2812 desde los flancos del pin (alto ≥ 0,6 µs = 1, bajo ≥ 50 µs sujeta, encadenado DOUT → DIN) | Algoritmo | Propio, a partir de los tiempos de uso común del protocolo (dato funcional) | Propio (Apache-2.0) | ADR 0016 |
| Trama NEC del mando infrarrojo (9 ms, 4,5 ms, 32 bits LSB primero con marcas de 562,5 µs y espacios de 562,5 / 1687,5 µs, marca final); códigos de tecla propios 0x00–0x10, dirección 0x00 | Algoritmo / datos | Propios, a partir de la descripción pública de la temporización del protocolo; sin repetición | Dato técnico no protegible | ADR 0016 |
| Patillajes (DIP de 4 a 20 patas, TO-92 y TO-220, módulos de tres y cuatro pines, display de 12 patas, teclado 4 × 4) y huellas de inserción | Datos / gráficos | Asignaciones estándar de la industria (dato funcional) escritas a mano; huellas dibujadas a partir de medidas genéricas de encapsulados comunes, sin bibliotecas de huellas; la fuente de laboratorio no tiene huella | Dato técnico no protegible / propio (Apache-2.0) | ADR 0015 |
| Variantes: tensiones zener, reguladores 5 V / 3,3 V, tamaños de interruptor DIP y de tira de pines, tiras de 1 / 8 / 12 / 16 LED, bombillas 6 V / 12 V, relaciones 48 y 120, tamaños de LED de 3, 5 y 10 mm, tipo de capacitor | Datos | Valores típicos genéricos redondeados por el proyecto (`src/circuits/variants.ts`); no se copió ninguna tabla de un fabricante | Datos técnicos de uso común | — |
| Dibujos 2D, símbolos de esquema (cajas con nombres de patas donde no hay símbolo estándar) y modelos 3D procedurales de las 37 piezas nuevas | Gráficos | Propios (`src/circuits/ui/`, `src/circuit3d/models/parts16.ts`); sin logotipos ni marcas | Propio (Apache-2.0) | — |
| Ocho ejemplos (alarma de movimiento, cerradura con teclado, 7805 desde una pila de 9 V, reloj 555 y contador 4017, BCD a 7 segmentos, anillo de LED, decodificador del mando IR, contador de cuatro dígitos) y sus sketches | Contenido | Escritos para el proyecto | Propio (Apache-2.0) | — |
| Textos de interfaz ES/EN | Texto | Propios | Propio (Apache-2.0) | — |
| Nombres: «Sensor de movimiento PIR», «Regulador de tensión», «Sumador de 4 bits (DIP-16)», «LED RGB direccionables»…; números de familia (555/556, 7805, 1117, 74HC74, 74HC107, 74HC573, 74HC393, CD4017, 74HC283, tipo 4511, tipo LM393, tipo PC817, tipo L293D, tipo TIP120) solo como referencia en el inspector | Nombres | Nombres genéricos; los números de familia son referencias estándar de la industria, no marcas de un fabricante | — | — |

Revisión de la fase 1.6.0: sin hallazgos. No se usaron archivos SPICE ni hojas de datos copiadas de un fabricante, bibliotecas de huellas, símbolos o modelos 3D de terceros, ni bibliotecas de tiras de LED. El módulo de motor con encoder, el expansor de puertos I2C y la LCD I2C pasan a la 1.7.0 (P-407) y los encapsulados TO-126, DIP-600 y SMD a la 1.10.0 (P-410).


### 1.7.0 — depuración e instrumentos: interrupciones, I2C, SPI, depurador, instrumentos digitales y piezas con bus (ADR 0017)

Sin dependencias nuevas (runtime ni dev): 60 dependencias de ejecución + 3 componentes vendorizados + 98 paquetes de desarrollo; `npm run licenses`: todas las licencias permitidas. `check:compliance` y `check:brand` en verde sin cambios en los scripts.

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Interrupciones del intérprete (`attachInterrupt`, `detachInterrupt`, `interrupts`, `noInterrupts`, `volatile`, INT0 e INT1 en D2 y D3, modos LOW / CHANGE / RISING / FALLING) | Algoritmo | Código propio (`src/circuits/mcu/interp.ts`) a partir del comportamiento documentado de la API de la placa; evaluadas en los límites de instrucción y dentro de `delay` | Propio (Apache-2.0) | ADR 0017 |
| Depurador del intérprete (puntos de ruptura por línea, condiciones en C compiladas en el ámbito de la línea, paso a paso, pausa, tabla de variables) | Algoritmo | Código propio; no se usa ningún depurador, protocolo GDB ni biblioteca de terceros | Propio (Apache-2.0) | ADR 0017 |
| `Wire`, `SPI` (`SPISettings`, `beginTransaction`, `transfer`…) y `LiquidCrystal_I2C` | API / algoritmo | Los nombres de funciones son la API común de los sketches; implementada desde cero con código propio, sin copiar código de ninguna biblioteca de terceros | Propio (Apache-2.0) | ADR 0017 |
| Bus I2C a nivel de transacción (tiempo de bus ((1 + n) × 9 + 3) / 100 kHz, forma de onda sintetizada para las sondas, dispositivos por las redes de SDA = A4 y SCL = A5) y SPI por pines D13 / D11 / D12 | Modelo / algoritmo | Propios, a partir de la descripción pública de los protocolos (estructura de las tramas y tiempos de uso común) | Propio (Apache-2.0) | ADR 0017 |
| Periférico TWI de avr8js (`AVRTWI`) para registrar las transacciones de un `.hex` | Dependencia existente | Forma parte de `avr8js` (MIT), ya registrada en §2; no se añade ningún paquete | MIT | ADR 0005, ADR 0017 |
| Expansor de puertos I2C de 8 bits (tipos 8574 y 8574A; pines cuasibidireccionales; INT de drenador abierto) y mochila de la LCD I2C (mapa P0 = RS … P7 = D7) | Modelo | Código propio a partir del comportamiento funcional publicado; PCF8574 y HD44780 solo como referencias genéricas; el controlador reutiliza el modelo propio de la 1.3.0 | Propio (Apache-2.0) | ADR 0011, ADR 0012 |
| Registro de desplazamiento de los ejemplos (tipo 74HC595) | Referencia | Nombre genérico de familia estándar, solo como referencia en el inspector | — | ADR 0011 |
| Motor con encoder (6 V, ≈ 8000 rpm en el motor, devanado de 30 Ω, reductoras 1:20 / 1:30 / 1:48 / 1:100, 7 / 11 / 20 pulsos por vuelta, A y B en cuadratura con resistencias de 10 kΩ) | Modelo / datos | Propio; valores genéricos redondeados por el proyecto, sin tablas ni modelos de fabricantes | Propio (Apache-2.0) | ADR 0017 |
| Instrumentos: analizador lógico, generador de patrones, frecuencímetro, analizador I2C, analizador SPI, voltímetro (10 MΩ) y amperímetro (0,05 Ω) | Modelo / algoritmo | Propios (`src/circuits/sim/instruments.ts`); valores genéricos (umbral de 2 V, entradas de 1 MΩ, salidas de 50 Ω) elegidos por el proyecto | Propio (Apache-2.0) | ADR 0017 |
| Dibujos 2D, símbolos de esquema, modelos 3D procedurales y huellas de las 10 piezas nuevas (expansor: tira de 1 × 13 de módulo DIP-16; LCD I2C: tira de 1 × 4; motor con encoder: tira de 1 × 6; los instrumentos de banco no tienen huella) | Gráficos / datos | Propios, dibujados a partir de medidas publicadas de formatos comunes (`src/circuits/ui/`, `src/circuit3d/models/parts17.ts`, `src/circuits/pcb/footprints.ts`); sin logotipos, sin firmware, sin modelos de fabricantes ni bibliotecas de huellas | Propio (Apache-2.0) | ADR 0015 |
| Seis ejemplos («Interrupción: contador con pulsador», «Motor con encoder: rpm por interrupción», «LCD I2C: hola y segundos», «Expansor I2C: LED y pulsador», «SPI: registro de desplazamiento», «Analizador lógico y generador de patrones») y sus sketches | Contenido | Escritos para el proyecto | Propio (Apache-2.0) | — |
| Textos de interfaz ES/EN (depurador, instrumentos, errores) | Texto | Propios | Propio (Apache-2.0) | — |
| Nombres: «Expansor I2C de 8 bits», «LCD de caracteres I2C», «Motor con encoder», «Analizador lógico», «Generador de patrones», «Frecuencímetro», «Analizador I2C», «Analizador SPI», «Voltímetro», «Amperímetro»; 8574 / 8574A, 74HC595 y HD44780 solo como referencia | Nombres | Nombres genéricos; los números de familia son referencias estándar de la industria, no marcas de un fabricante | — | — |

Revisión de la fase 1.7.0: sin hallazgos. No se usó código de bibliotecas de terceros para `Wire`, `SPI` ni `LiquidCrystal_I2C`, ni firmware, logotipos, modelos de fabricantes, archivos SPICE o bibliotecas de huellas, símbolos o modelos 3D de terceros. El SPI por hardware de un `.hex`, la forma de onda I2C de un `.hex`, los puntos de vigilancia y el depurador de `.hex` no están modelados y así se dice en la documentación.


### 1.8.0 — análisis, netlist SPICE, subcircuitos y lista de componentes (ADR 0018)

Sin dependencias nuevas (runtime ni dev): 60 dependencias de ejecución + 3 componentes vendorizados + 98 paquetes de desarrollo; `npm run licenses`: todas las licencias permitidas. `check:compliance` y `check:brand` en verde sin cambios en los scripts.

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Análisis: barrido DC, respuesta en frecuencia (Bode) y barrido de parámetro (`src/circuits/sim/analysis.ts`) | Algoritmo | Código propio sobre el solucionador nodal propio (ADR 0010); las ecuaciones son de libro de texto: linealización de pequeña señal en el punto de operación (conductancias del compañero de Newton), jωC y 1/(jωL), sistema complejo resuelto como un sistema real de tamaño doble; teoría de circuitos RC y RLC como referencia de las pruebas | Propio (Apache-2.0) | ADR 0018 |
| Gráficas SVG de los análisis, CSV y SVG descargables | Gráficos / código | Propios; colores solo desde `src/theme/` | Propio (Apache-2.0) | ADR 0018 |
| Exportación e importación de netlists SPICE (`src/circuits/spice.ts`) | Formato / algoritmo | Escritas desde el propio formato de netlist (tarjetas R, C, L, V, D, Q, M, X, `.model`, `.subckt`, `.end`); no se usó código, motor ni biblioteca SPICE de terceros | Propio (Apache-2.0) | ADR 0018 |
| Líneas `.model` genéricas (diodo, LED por color, zener, NPN, PNP, MOSFET) y el subcircuito `EV_OPAMP` | Modelo / datos | Hechas a partir de los parámetros del propio simulador (valores genéricos elegidos por el proyecto); no se usó ningún archivo de modelos SPICE ni hoja de datos de un fabricante, y la importación solo lee las claves que el simulador conoce (`BV`, `BF`, color en el nombre del modelo) | Propio (Apache-2.0) | ADR 0018 |
| Subcircuitos y hojas jerárquicas (`src/circuits/subckt.ts`, piezas `port` y `subckt`, aplanado, historial de hoja, migas de pan) | Algoritmo / código | Propios | Propio (Apache-2.0) | ADR 0018 |
| Biblioteca de bloques (`elecvocad:subckt-library`) y opciones de la lista de componentes (`elecvocad:bom`) | Datos del usuario | Se guardan en `localStorage` del navegador; no se envía nada a ningún sitio | — | ADR 0018 |
| Lista de componentes configurable (`src/circuits/bom.ts`: designadores por prefijo de huella, valor, encapsulado, agrupación, columnas, CSV) | Algoritmo | Propio; los prefijos de designador son convenciones habituales de rotulado | Propio (Apache-2.0) | ADR 0018 |
| Dibujos 2D, símbolos de esquema y modelos 3D procedurales de `port` y `subckt` | Gráficos | Propios (`src/circuits/ui/`, `src/circuit3d/models/`); sin activos de terceros | Propio (Apache-2.0) | ADR 0015 |
| Tres ejemplos («Bode: filtro RC paso bajo», «Barrido DC: curva del LED», «Subcircuitos: dos etapas RC») | Contenido | Escritos para el proyecto | Propio (Apache-2.0) | — |
| Textos de interfaz ES/EN (análisis, SPICE, hojas, biblioteca, lista de componentes, errores) | Texto | Propios | Propio (Apache-2.0) | — |
| Nombres: «Análisis», «Puerto», «Subcircuito», «Lista de componentes»; SPICE solo como nombre del formato de intercambio | Nombres | Nombres genéricos; SPICE se nombra como formato, sin logotipos ni marcas de un fabricante | — | — |

Revisión de la fase 1.8.0: sin hallazgos. No se usaron archivos SPICE ni hojas de datos de fabricantes, bibliotecas de un motor SPICE, activos de terceros, bibliotecas de huellas, símbolos o modelos 3D de terceros. Las bibliotecas y las opciones de la lista de componentes se quedan en el navegador. El análisis de ruido, la distorsión (THD), la importación de definiciones `.subckt`, de MOSFET de canal P, de fuentes controladas y de inductancias acopladas, y la colocación de un bloque entero como una sola huella en la PCB no se hicieron y así se dice en la documentación.


### 1.9.0 — herramientas del editor 3D (ADR 0019)

Sin dependencias nuevas (runtime ni dev): 60 dependencias de ejecución + 3 componentes vendorizados + 98 paquetes de desarrollo. Blockly (Apache-2.0) ya estaba como dependencia de circuitos y se reutiliza, cargado bajo demanda. `npm run licenses`, `check:compliance`, `check:brand` y `check:theme` en verde sin cambios en los scripts.

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Dibujo a mano alzada, líneas y curva suave; primitiva `sketch` (extruir y revolucionar) (`src/core/sketch.ts`) | Algoritmo | Código propio; simplificación de Ramer–Douglas–Peucker y curva de Catmull–Rom son algoritmos publicados de dominio público, escritos desde cero | Propio (Apache-2.0) | ADR 0019 |
| Formas nuevas: cápsula, tuerca hexagonal, flecha y cruz (`src/core/geometry.ts`) | Geometría | Propias, generadas por código; sin modelos ni mallas de terceros | Propio (Apache-2.0) | ADR 0014, ADR 0019 |
| Poner sobre una cara, medir y edición rápida de grupos (`src/core/tools3d.ts`, `src/ui/tools19.ts`) | Algoritmo | Propios | Propio (Apache-2.0) | ADR 0019 |
| Historial local de versiones (`src/core/versions.ts`, base IndexedDB `elecvocad-versions`) | Datos del usuario | Se guardan solo en el navegador; no se envía nada a ningún sitio | Propio (Apache-2.0) | ADR 0019 |
| SVG para corte láser (`src/core/laser.ts`); corte a una altura con la operación `slice` de manifold-3d | Algoritmo | Propio; usa el motor CSG ya vendorizado (Apache-2.0) sin modificarlo | Propio (Apache-2.0) | ADR 0019 |
| Vistas de bloques y de ladrillos (`src/core/voxel.ts`) | Diseño / algoritmo | Diseño propio, sin tetones; no copia el aspecto, los colores ni las formas de ninguna marca de juguetes o de juegos de construcción | Propio (Apache-2.0) | ADR 0019 |
| Escritor ZIP propio (almacenado, CRC-32, fechas fijas) (`src/core/zip.ts`) | Formato / algoritmo | Escrito desde la descripción pública del formato ZIP y del CRC-32; sin biblioteca de terceros | Propio (Apache-2.0) | ADR 0019 |
| Exportación 3MF (`src/core/threemf.ts`) | Formato / algoritmo | XML del modelo escrito desde la especificación pública del núcleo de 3MF (3MF Consortium); sin código ni biblioteca de terceros | Propio (Apache-2.0) | ADR 0019 |
| Bloques 3D: bloques propios «añadir forma» y «nota», intérprete del JSON del espacio de trabajo (`src/core/blocks3d.ts`, `src/ui/blocks3d-editor.ts`) | Código | Propios sobre Blockly 13 (Apache-2.0, ya incluido); el JSON se interpreta directamente, no se genera ni se evalúa código | Propio (Apache-2.0) + Blockly | ADR 0019 |
| Ejemplo 3D «Mesa de taller» / Workbench | Contenido | Escrito para el proyecto con las formas propias y un jarrón dibujado y revolucionado | Propio (Apache-2.0) | — |
| Colores `LASER_COLORS`, `BLOCK3D_COLORS` y de las formas nuevas (`src/theme/`) | Diseño | Propios, solo en `src/theme/` (`npm run check:theme`) | Propio (Apache-2.0) | docs/THEMING.md |
| Textos de interfaz ES/EN (`src/ui/i18n19.ts`) | Texto | Propios | Propio (Apache-2.0) | — |

Revisión de la fase 1.9.0: sin hallazgos. No se usaron modelos 3D, mallas, ejemplos ni activos de terceros, ni bibliotecas de ZIP o 3MF, ni código copiado de otros editores. Del formato 3MF solo se usan los nombres de elementos y atributos de la especificación publicada. No se copió código, texto ni diseño del editor de referencia. Los datos del usuario (proyectos, versiones, programas de bloques) se quedan en el navegador. La exportación STEP, la compensación del ancho de corte, la capa de grabado y el anidado del SVG láser, la compresión, las texturas y los ajustes de impresión de 3MF, los bloques «si» y lógicos y las vistas de bloques y ladrillos como exportación no se hicieron y así se dice en la documentación.

### 1.10.0 — PCB avanzada (ADR 0020)

Sin dependencias nuevas (runtime ni dev): 60 dependencias de ejecución + 3 componentes vendorizados + 98 paquetes de desarrollo. La caja usa el motor CSG ya vendorizado (manifold-3d, Apache-2.0) sin modificarlo y la vista 3D usa Three.js (MIT), ya incluido. `npm run licenses`, `check:compliance`, `check:brand` y `check:theme` en verde sin cambios en los scripts.

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Vías, planos de cobre (recorte Sutherland–Hodgman, recortes por separación, conectividad por rejilla con etiquetado de componentes conexas), zonas prohibidas, gotas y agujeros de montaje (`src/circuits/pcb/doc.ts`, `board.ts`) | Algoritmo | Código propio; los algoritmos usados son publicados y se escribieron desde cero | Propio (Apache-2.0) | ADR 0020 |
| Autorruteo de rejilla A* (`src/circuits/pcb/autoroute.ts`) | Algoritmo | Propio, escrito desde cero (A* es un algoritmo publicado); no se usó FreeRouting (GPL-3.0, Java) ni código de ningún otro ruteador o editor | Propio (Apache-2.0) | ADR 0020 |
| Huellas SMD (0805, 1206, SOD-123, SOIC-8, SOT-23), TO-126 y DIP-600 (`src/circuits/pcb/footprints.ts`) | Geometría | Dibujadas con medidas nominales genéricas (paso, tamaño de pad, separación entre filas); no se copió ninguna biblioteca de huellas ni archivo de fabricante | Propio (Apache-2.0) | ADR 0015, ADR 0020 |
| Encapsulados TO-126 y SOT-23 con límites genéricos; propiedad «Montaje en la PCB» (`src/circuits/variants.ts`) | Datos | Valores típicos genéricos, sin hojas de datos de un fabricante concreto ni números de pieza | Propio (Apache-2.0) | ADR 0016, ADR 0020 |
| Gerber con regiones y polaridad, capas de pasta y serigrafía inferior, taladro NPTH (`src/circuits/pcb/gerber.ts`) | Formato | Escrito desde la especificación pública del formato Gerber (RS-274X) y de Excellon | Propio (Apache-2.0) | ADR 0015, ADR 0020 |
| Posiciones para montaje (CSV) e IPC-D-356 (`src/circuits/pcb/fab.ts`) | Formato | Escritos desde la descripción pública de los registros de IPC-D-356 y un CSV con columnas propias; sin código ni biblioteca de terceros. Sin lector independiente: verificado solo con pruebas propias | Propio (Apache-2.0) | ADR 0020 |
| Placa 3D y cuerpos genéricos (`src/circuits/pcb/board3d.ts`, `view3d.ts`) | Geometría / diseño | Cuerpos propios (caja, cilindro, axial, cúpula) medidos desde la huella; no son modelos de fabricante ni de bibliotecas 3D | Propio (Apache-2.0) + Three.js (MIT) | ADR 0020 |
| Caja desde el contorno (`src/circuits/pcb/enclosure.ts`) | Geometría | Propia, con el CSG ya vendorizado sin modificar | Propio (Apache-2.0) + manifold-3d (Apache-2.0) | ADR 0020 |
| Ejemplo «PCB avanzada: 555 en SMD» (`src/circuits/pcb/example110.ts`) | Contenido | Escrito para el proyecto | Propio (Apache-2.0) | — |
| Colores `PCB3D_COLORS` (`src/theme/tokens.ts`) | Diseño | Propios, solo en `src/theme/` (`npm run check:theme`) | Propio (Apache-2.0) | docs/THEMING.md |
| Textos de interfaz ES/EN (`src/circuits/i18n.ts`) | Texto | Propios | Propio (Apache-2.0) | — |
| Exportación STEP | Evaluación | **No se entrega.** OpenCascade.js, el único núcleo STEP para el navegador encontrado, es LGPL-2.1 y la política de licencias no lo permite; un escritor AP214 propio no podría comprobarse con un lector independiente de licencia permitida | — | ADR 0020, ROADMAP P-307 |

Revisión de la fase 1.10.0: sin hallazgos. No se usaron bibliotecas de huellas, modelos 3D de fabricante, archivos SPICE de fabricante, logotipos ni código de otros editores o ruteadores. Las huellas salen de medidas nominales genéricas y los nombres de encapsulado son genéricos (0805, SOIC-8, SOT-23, TO-126). En la interfaz la placa sigue siendo EV-1. Los datos del usuario (placa, planos, zonas) se guardan con el proyecto en el navegador. La exportación STEP, el ruteo con deshacer y reintentar, los alivios térmicos, la eliminación de islas, los planos y zonas poligonales, el contorno libre, los cuerpos SMD en la vista 3D del circuito y un lector independiente de IPC-D-356 no se hicieron y así se dice en la documentación (ROADMAP P-307 y P-308).

### 1.11.0 — Laboratorio de física y evaluación de placas (ADR 0021, ADR 0022)

Una dependencia de ejecución nueva: `@dimforge/rapier3d-compat` 0.21.0 (Apache-2.0, sin dependencias propias, publicada por Dimforge; WebAssembly compilado desde el código Rust abierto del mismo proyecto, también Apache-2.0). Total: 61 dependencias de ejecución + 3 componentes vendorizados + 98 paquetes de desarrollo. `npm run licenses`, `check:compliance`, `check:brand` y `check:theme` en verde sin cambios en los scripts. La CSP de producción no cambia (`'wasm-unsafe-eval'` ya estaba permitido por el motor CSG).

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Motor de física Rapier (`@dimforge/rapier3d-compat`) | Dependencia | npm, sin modificar, cargado bajo demanda | Apache-2.0 | ADR 0021 |
| Modelo del laboratorio: cuerpos, articulaciones, validación, grabación, CSV (`src/core/physics.ts`, `physics-sim.ts`) | Código | Propio, escrito desde cero sobre la API pública de Rapier | Propio (Apache-2.0) | ADR 0021 |
| Materiales genéricos (madera, plástico, metal, goma, hielo) | Datos | Valores típicos genéricos de densidad, fricción y restitución; sin tablas de un proveedor | Propio (Apache-2.0) | ADR 0021 |
| Panel del laboratorio (`src/ui/physics-lab.ts`), textos ES/EN (`src/ui/i18n111.ts`) | Código / texto | Propios | Propio (Apache-2.0) | — |
| Ejemplo «Laboratorio de física» (`src/core/physics-example.ts`) | Contenido | Escrito para el proyecto | Propio (Apache-2.0) | — |
| Iconos Pause y Atom | Icono | Lucide, ya incluido | ISC | — |
| Colores `PHYS_COLORS` (`src/theme/tokens.ts`) | Diseño | Propios, solo en `src/theme/` | Propio (Apache-2.0) | docs/THEMING.md |
| Placa tipo micro:bit | Evaluación | **No se entrega.** QEMU (único emulador de nRF51/nRF52 encontrado) es GPL-2.0; el simulador MakeCode (MIT) ejecuta programas MakeCode, no firmware, y trae la marca y el arte de ese producto. `rp2040js` (MIT) emula otro chip y queda como posible vía | — | ADR 0022, ROADMAP P-309 |
| Placa con Wi-Fi (ESP32 / ESP8266) | Evaluación | **No se entrega.** El fork de QEMU de Espressif es GPL-2.0; `esp32-emu` se declara MIT pero incluye la ROM de arranque propietaria de Espressif (firmware de terceros), requiere aislamiento de origen cruzado y un puente WebSocket a una pasarela (servidor) | — | ADR 0022, ROADMAP P-310 |

Revisión de la fase 1.11.0: sin hallazgos. No se usó código, modelos, texturas ni textos de otros laboratorios o simuladores de física, ni firmware de terceros. No se añadió servidor ni conexión de red: el motor viaja dentro del propio sitio. La física se guarda con el proyecto en el navegador. Las placas tipo micro:bit y con Wi-Fi no se añadieron por falta de un emulador con licencia permitida y sin firmware de terceros (ROADMAP P-309 y P-310).

### 1.11.1 — Rutado del esquema, capturas del README y detalle de las piezas

Sin dependencias nuevas (61 de ejecución + 3 vendorizadas + 98 de desarrollo). `npm run licenses`, `check:compliance`, `check:brand` y `check:theme` en verde sin cambios en los scripts.

| Elemento | Tipo | Origen | Licencia / base | Referencia |
|---|---|---|---|---|
| Rutado del esquema (`src/circuits/ui/schematic.ts`) | Código | Propio: búsqueda A* en rejilla escrita desde cero | Propio (Apache-2.0) | specs/005 |
| Dibujos 2D de piezas con volumen y detalle (`src/circuits/ui/draw.ts`, `shade.ts`) | Diseño / código | Propios, dibujados a partir del aspecto de componentes reales genéricos (lata electrolítica, disco cerámico con código EIA, resistencia de película de carbono, LED de 5 mm, encapsulados TO-92, TO-220 y DIP). Otros simuladores se miraron solo como referencia del nivel de realismo; no se copió arte, iconos, colores ni código | Propio (Apache-2.0) | — |
| Tokens `shine` y `shade` (`src/theme/`) | Diseño | Propios, solo en `src/theme/` | Propio (Apache-2.0) | docs/THEMING.md |
| Modelos 3D de condensadores (`src/circuit3d/models/analog.ts`) | Código | Propios, procedurales con three.js | Propio (Apache-2.0) | — |
| Código EIA de condensadores (`capCode`) | Datos | Convención pública de marcado (dos cifras y potencia de diez en pF) | — | — |
| Capturas del README (`docs/img/readme/{en,es}/*.webp`) | Imagen | Capturas de la propia app generadas por `scripts/capture-readme.mjs` | Propio (Apache-2.0) | — |

Revisión de la fase 1.11.1: sin hallazgos. Sin servidor ni red nuevos; la placa sigue apareciendo como EV-1.
