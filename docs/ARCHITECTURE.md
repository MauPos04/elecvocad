# Elecvocad — Arquitectura (fases 1 y 2)

> Estado: describe la arquitectura **implementada** en la 1.0: editor 3D (fase 1), circuitos (fase 2) y sistema de diseño «Taller de cobre» (`src/theme/`) en la misma app. No es una propuesta pendiente.
> Nombre del producto: **Elecvocad** (aprobado el 2026-12-07; constante única `APP_NAME` en `src/config.ts`). Licencia: Apache-2.0 (definitiva, con NOTICE).

## 1. Objetivo, restricciones y no-objetivos
- **Objetivo:** editor 3D para principiantes, 100 % en el navegador: formas básicas, rejilla con snap, manipuladores, sólido/hueco, agrupar con CSG, alinear, duplicar, deshacer/rehacer, guardar/abrir proyecto, importar STL y exportar STL/OBJ.
- **Restricciones:** sin backend ni servicios de pago; sitio estático; dependencias solo con licencias compatibles con MIT; implementación desde conocimiento general (sin código, assets, íconos, fuentes, paleta ni textos de terceros).
- **No-objetivos de la 1.0 en este árbol:** cuentas de usuario, colaboración en tiempo real, nube, bloques de código para formas 3D (fase 3), móvil táctil completo, tema visual «Taller de cobre» (se integra en otra rama). Los circuitos y los bloques de la placa EV-1 **sí** están implementados (fase 2).

## 2. Opciones evaluadas
| Opción | Descripción | Veredicto |
|---|---|---|
| A. Vite + TypeScript + Three.js, sin framework UI | DOM propio ligero + viewport WebGL | **Elegida**: mínimo de dependencias, build estático, rápido de construir |
| B. React + react-three-fiber | Ecosistema rico | Más dependencias y capas de reconciliación; no aporta para una UI pequeña |
| C. Babylon.js | Motor completo con gizmos | Más pesado; el ecosistema CSG/STL de Three es más maduro |

### CSG: three-bvh-csg vs manifold-3d
| Criterio | three-bvh-csg (MIT) | manifold-3d (Apache-2.0, WASM) |
|---|---|---|
| Integración con Three | Directa con `BufferGeometry` | Requiere convertir mallas a su formato |
| Entrada no manifold (STL importados) | Tolera mallas imperfectas | Exige mallas manifold, falla o repara |
| Robustez y garantía de salida manifold | Buena, sin garantía | Excelente, garantiza manifold |
| Carga y pruebas | JS puro: funciona igual en Vitest (Node) y en el navegador | WASM: carga asíncrona y configuración extra en Vite/Node |
| Peso | ~100 KB + three-mesh-bvh | ~1 MB de WASM |

**Elección (actualizada durante la implementación): manifold-3d como motor principal, three-bvh-csg como respaldo.** La primera versión usaba solo three-bvh-csg, pero su salida no era estanca (fallaba el criterio F1-US-19.3, característica de Euler). Se cambió a manifold-3d (Apache-2.0) porque garantiza mallas manifold y es rápido. El WASM se carga una vez al arrancar (`initCsg()`, asíncrono) y después las operaciones son síncronas. three-bvh-csg (MIT) se mantiene como respaldo para mallas importadas que no son manifold y para el breve intervalo previo a la carga del WASM. **Licencias:** el paquete npm `manifold-3d` arrastra `sharp` (binarios opcionales libvips LGPL), así que se *vendorizaron* sin modificar solo `manifold.js`, `manifold.wasm` y sus tipos en `vendor/manifold-3d/` (con su LICENSE), y se acredita en NOTICE. **Pendiente:** mover el CSG a un Web Worker (F1-US-25.3); hoy corre en el hilo principal, con caché de geometría para que mover/rotar nunca recalcule CSG.

## 3. Componentes
```mermaid
flowchart LR
  UI[UI DOM: barra, paleta, inspector, atajos] -->|acciones| Store
  Viewport[Viewport Three.js: cámara orbital, rejilla, gizmos, selección] -->|acciones| Store
  Store[EditorStore: documento + selección + historial] -->|suscripción| UI
  Store -->|suscripción| Viewport
  Store --> Ops[ops.ts: comandos puros doc→doc]
  Viewport --> Geo[geometry.ts: primitivas + grupos]
  Geo --> CSG[csg.ts: manifold-3d WASM, respaldo three-bvh-csg]
  Store --> Persist[persistence.ts + library.ts: autosave localStorage + biblioteca IndexedDB]
  UI --> IO[serialize.ts / stl.ts / obj export]
```

| Módulo | Área | Responsabilidad |
|---|---|---|
| `src/core/types.ts` | Núcleo | Modelo de datos de la escena |
| `src/core/ops.ts` | Núcleo | Comandos puros (añadir, transformar, agrupar, alinear, duplicar, eliminar, hueco, importar) |
| `src/core/history.ts`, `store.ts` | Núcleo | Historial undo/redo y estado del editor |
| `src/core/geometry.ts`, `csg.ts`, `font.ts` | Núcleo | Geometría de primitivas, texto con fuente propia de píxeles, CSG |
| `src/core/serialize.ts`, `stl.ts`, `persistence.ts` | Núcleo | Formato de proyecto JSON, STL/OBJ, autosave |
| `src/core/sketch.ts`, `tools3d.ts` | Núcleo (1.9.0) | Primitiva `sketch` (puntos del dibujo normalizados a una caja unidad, escala como tamaño; extruir y revolucionar de 10 a 360°; simplificación Ramer–Douglas–Peucker; curva Catmull–Rom), poner sobre una cara, medir y edición rápida de grupos. Ver ADR 0019 |
| `src/core/versions.ts` | Núcleo (1.9.0) | Historial local de versiones en IndexedDB (`elecvocad-versions`): automáticas cada 5 minutos como mucho, 30 por proyecto, límite de 8 MB |
| `src/core/laser.ts`, `zip.ts`, `threemf.ts` | Núcleo (1.9.0) | SVG para corte láser (silueta o corte con `slice` de manifold), escritor ZIP propio (almacenado, CRC-32, fechas fijas) y exportación 3MF desde la especificación publicada |
| `src/core/voxel.ts` | Núcleo (1.9.0) | Vóxeles (celda ≈ lado mayor / 24, hasta 96 celdas por eje) y ladrillos (tiras de hasta tres celdas, capas giradas 90°) para las vistas de bloques y ladrillos |
| `src/core/blocks3d.ts`, `src/ui/blocks3d-editor.ts` | Núcleo / Interfaz (1.9.0) | Bloques de código 3D: el JSON del espacio de trabajo de Blockly se interpreta directamente (sin generar ni evaluar código; 500 formas, 200 000 pasos) y se guarda en el proyecto bajo `blocks3d` |
| `src/ui/editor19.ts`, `tools19.ts`, `i18n19.ts` | Interfaz (1.9.0) | Menú Dibujar, herramientas de medir y poner sobre caras, barra de edición de grupo, diálogos de versiones y de láser, exportación 3MF, botones de vista de bloques y ladrillos, textos ES/EN |
| `src/core/physics.ts`, `physics-sim.ts`, `physics-example.ts`, `src/ui/physics-lab.ts`, `i18n111.ts` | Núcleo / Interfaz (1.11.0) | Laboratorio de física (ADR 0021): documento `physics` opcional (ajustes, cuerpos por id, articulaciones) validado al abrir; Rapier (Apache-2.0) cargado bajo demanda; cuerpos con orientación identidad y la geometría girada en sus colisionadores (envolventes convexas si se mueven, triángulos exactos si son fijos); grabación a 60 fps repetida en el viewport con `setPosePreview` sin tocar el documento; «Aplicar este instante» es un paso de deshacer; trayectorias y articulaciones en la capa superpuesta; CSV |
| `src/ui/*` | Interfaz | Viewport, gizmos, cubo de vistas, paneles, catálogo, atajos, íconos (lucide, ISC) |
| `src/theme/*` | Tema | Tokens de diseño y paletas (Taller de cobre por defecto, esquema noche); único sitio con colores |
| `scripts/*`, `playwright.config.ts`, `vite.config.ts`, `.github/workflows/*` | Tooling | Licencias, cumplimiento, marca, tema, CI y despliegue en Pages |

## 4. Modelo de datos (unidades: mm, eje Z hacia arriba, plano de trabajo = XY)
```ts
type Vec3 = [number, number, number];
interface Transform { position: Vec3; rotation: Vec3 /* grados, orden XYZ */; scale: Vec3 }
type PrimitiveType = 'box'|'cylinder'|'sphere'|'cone'|'torus'|'wedge'|'pyramid'|'tube'|'text';
interface BaseObject { id: string; name: string; color: string; hole: boolean; transform: Transform }
interface PrimitiveObject extends BaseObject { kind: 'primitive'; primitive: PrimitiveType; params: { segments?: number; text?: string; ratio?: number } }
interface GroupObject extends BaseObject { kind: 'group'; children: SceneObject[] /* transforms relativos al grupo */ }
interface MeshObject extends BaseObject { kind: 'mesh'; positions: string /* Float32 en base64, triángulos */ }
type SceneObject = PrimitiveObject | GroupObject | MeshObject;
interface DocumentState { objects: SceneObject[]; settings: { snap: number; rotationSnap: number } }
```
- Cada primitiva se genera en **tamaño unitario** (caja 1×1×1, base en z=0, centrada en XY). Sus **dimensiones** visibles son `bbox_local × scale`; editar ancho/fondo/alto cambia `scale`. Así primitivas, grupos y mallas importadas usan una sola regla.
- **Grupos:** al agrupar, los hijos pasan a coordenadas relativas al grupo (origen en el centro de la base del bounding box). La geometría del grupo = unión de hijos sólidos − unión de hijos hueco (CSG). Un grupo hecho solo de huecos sigue siendo hueco. El grupo hereda el color del primer sólido.
- **Huecos sueltos** (no agrupados) se muestran translúcidos y **no se exportan**: solo cortan al agruparse, que es el flujo esperado por el usuario.
- **Desagrupar** recompone las matrices mundo de los hijos (posible pérdida de cizalla si el grupo se escaló de forma no uniforme después de rotar hijos; ver problemas conocidos).
- **Objetos inmutables:** cada operación devuelve un documento nuevo y comparte los objetos no tocados (structural sharing). La geometría se cachea por referencia de objeto (`WeakMap`), así que solo se recalcula lo que cambió.

## 5. Sistema de comandos y undo/redo
- Cada acción es un **comando con nombre**: función pura `(doc, args) → doc` en `ops.ts`.
- `History` guarda pilas `past`/`future` de documentos (memento con structural sharing: barato en memoria). Límite 200 pasos. Ejecutar un comando nuevo vacía `future`.
- Las interacciones continuas (arrastrar un gizmo) se previsualizan directamente en Three y se **confirman como un solo comando al soltar**, para que un arrastre sea un solo paso de deshacer.
- La selección no forma parte del historial; tras deshacer/rehacer se filtran los ids que ya no existen.
- Ventaja frente a comandos con `undo()` manual: imposible desincronizar do/undo; todo comando es testeable como función pura.

## 6. Persistencia e intercambio
- **Autosave** con debounce (400 ms) en dos sitios: `localStorage` (clave `elecvocad:autosave`, restauración inmediata y síncrona al abrir) y la **biblioteca de proyectos en IndexedDB** (`elecvocad-projects`, `library.ts`), que permite crear, abrir, renombrar, duplicar y borrar proyectos; nombres vacíos o repetidos reciben sufijo "(2)". Errores de cuota se muestran sin romper la app.
- **Importar:** STL (binario/ASCII), OBJ (todos los objetos fundidos en una forma) y SVG (contornos extruidos 10 mm; se rechazan scripts, `on*`, referencias externas, `<image>`, `<use>`, `<foreignObject>`; 96 px = 1 in). STL/OBJ preguntan unidades (mm o pulgadas). Límite 25 MB.
- **Exportar:** STL binario/ASCII y OBJ (fusión manifold de sólidos visibles; huecos y ocultos excluidos), glTF binario (.glb, una malla por sólido con su color) y SVG de la vista superior (proyección manifold, mm, regla par-impar).
- **Archivo de proyecto** `.elecvocad.json`: `{ format: 'elecvocad-project', version: 1, settings, objects }`, validado al abrir (formato, versión, estructura), con mensaje de error claro.
- **1.9.0:** el archivo de proyecto puede llevar la clave opcional `blocks3d` (programa de bloques 3D); los proyectos sin ella se abren igual. Las versiones locales viven en otra base IndexedDB (`elecvocad-versions`), no en el archivo. Exportar suma SVG para corte láser y 3MF (ZIP propio con la especificación publicada de 3MF).
- **1.11.0:** clave opcional `physics` (laboratorio de física). Las secciones leídas antes de que su espacio de trabajo se registre (el autosave se restaura antes de construirlos) se entregan al registrarse.
- **STL**: exportación binaria (y ASCII disponible en código) de la unión de sólidos visibles en coordenadas mundo, Z arriba, mm. Importación STL binaria y ASCII (STLLoader de Three) → `MeshObject` centrado y apoyado en el plano.
- **OBJ**: exportación con OBJExporter de Three.

## 6b. Plano de trabajo, regla, i18n
- **Plano de trabajo:** una matriz en el documento de vista (no en el modelo). W + clic en una cara lo orienta a la normal del punto (Shift invierte); Shift+W lo pone sobre la forma seleccionada; el botón "Plano base" vuelve a Z=0. El picking corta el rayo con el plano activo y las formas nuevas y "Bajar al plano" usan ese plano.
- **Regla:** R + clic fija un origen; el inspector muestra desfases X/Y/Z editables respecto a ese origen y un modo simétrico (cambiar una medida mantiene el centro). No se guarda en el proyecto.
- **Notas:** `doc.notes` (id, posición, texto ≤140 caracteres / 5 líneas), con deshacer y guardadas en el proyecto; no se exportan ni siguen a las formas. Se dibujan como capa HTML reposicionada en cada frame (`onRender`).
- **i18n:** diccionarios ES (por defecto) y EN en `src/ui/i18n.ts`, selector en la cabecera, persistido en `localStorage`.

## 7. Interacción
- Cámara orbital (OrbitControls): arrastre izq. orbita, der. desplaza, rueda acerca; botones de vista inicio/superior/frontal y cubo de vistas.
- Selección por clic, Shift+clic para añadir/quitar, Ctrl+A todo, Esc limpia.
- Manipuladores (TransformControls) en modo mover/rotar/escalar (teclas W/E/R) sobre un pivote común: la transformación delta del pivote se aplica a toda la selección.
- Snap de rejilla configurable (apagado, 0.1, 0.5, 1, 2, 5, 10 mm) para mover y escalar; 15° para rotar.
- Arrastrar formas desde la paleta al plano las coloca en el punto apuntado (con snap); clic las agrega en el centro.
- Inspector: nombre, sólido/hueco, color, posición, rotación, dimensiones, parámetros (segmentos, texto).
- Paleta propia (grafito + verde menta + ámbar), íconos lucide (ISC).

## 8. Riesgos y mitigaciones
| Riesgo | Mitigación |
|---|---|
| CSG con mallas importadas no manifold produce artefactos | manifold-3d principal; respaldo automático a three-bvh-csg y aviso al importar mallas abiertas |
| WebGL en CI headless | Chromium con SwiftShader (`--use-angle=swiftshader`), ganchos de prueba `window.__elecvocad` |
| localStorage limitado (~5 MB) | Biblioteca en IndexedDB; aviso de error; guardar a archivo siempre disponible |
| Licencias de terceros | `npm run licenses` falla ante licencias no permitidas y regenera THIRD_PARTY_LICENSES |
| Confusión con marcas de terceros | Nombre propio, UI y textos originales, chequeo automático `npm run check:compliance` |

## 9. Plan por fases
1. **Fase 1 (este corte):** editor 3D descrito arriba + pruebas unitarias y e2e.
2. **Fase 2:** Circuitos (ver `docs/PHASE2-CIRCUITS.md`).
3. **Fase 3:** bloques de código que generan formas (Blockly, Apache-2.0) sobre `ops.ts`.


## 10. Fase 2: Circuitos (`src/circuits/`)
Módulo aislado; toca el resto de la app solo en tres puntos: `main.ts` (montaje antes de crear `App`), `core/serialize.ts` (registro de secciones de proyecto) y `ui/app.ts` (2 líneas: guardar cuando cambia una sección y vaciarlas en «Nuevo proyecto»).

| Capa | Archivos | Notas |
|---|---|---|
| Modelo | `model.ts`, `catalog.ts`, `store.ts` | Documento inmutable `{v, parts, wires}` en rejilla de 0,1 in; catálogo de pines; undo/redo de 200 pasos con fusión por etiqueta. |
| Red eléctrica | `sim/netlist.ts`, `sim/mna.ts`, `sim/circuit.ts` | Netlist por geometría (union-find de puntos): tiras de protoboard, cables, pulsador, interruptor, GND de la placa. MNA DC con fuentes Norton, GMIN y diodo por tramos iterado; avisos (corto, sin conectar, sobrecorriente, polaridad, pin, flotante). |
| Placa EV-1 | `mcu/lexer.ts`, `mcu/parser.ts`, `mcu/interp.ts`, `mcu/hex.ts`, `mcu/avr-board.ts` | Intérprete del subconjunto (AST → closures + generadores, tipos AVR, 1 µs por sentencia, `delay` cede) y vía `.hex` con avr8js (puertos, timers/PWM, ADC, USART). |
| Motor | `sim/engine.ts` | Avanza el tiempo simulado por fotograma (presupuesto 8 ms, hilo principal troceado), re-resuelve la red en cada cambio de pin y promedia PWM por tramos. |
| UI | `ui/workspace.ts`, `ui/draw.ts`, `ui/code-panel.ts`, `ui/blocks.ts`, `index.ts`, `circuits.css`, `colors.ts`, `i18n.ts`, `examples.ts` | Lienzo SVG propio, CodeMirror 6, Blockly (carga diferida), colores semánticos «Taller de cobre» en un único archivo expuestos como `--cx-*`. |
| Análisis e intercambio (1.8.0) | `sim/analysis.ts`, `ui/analysis-panel.ts`, `spice.ts`, `subckt.ts`, `bom.ts` | Barrido DC, respuesta en frecuencia de pequeña señal (Bode) y barrido de parámetro sobre el mismo solucionador nodal (no es SPICE); netlist SPICE de intercambio con modelos genéricos; subcircuitos y hojas jerárquicas con aplanado (`flattenDoc`) para simulación, análisis, SPICE, lista de componentes y PCB; lista de componentes configurable. Ver ADR 0018. |
| PCB avanzada (1.10.0) | `pcb/doc.ts`, `pcb/board.ts`, `pcb/autoroute.ts`, `pcb/gerber.ts`, `pcb/fab.ts`, `pcb/board3d.ts`, `pcb/view3d.ts`, `pcb/enclosure.ts`, `pcb/view.ts` | Campos opcionales del documento de placa (vías, planos, zonas prohibidas, gotas, agujeros de montaje, cara de cada huella); conectividad con vías y planos (rejilla de al menos 0,1 mm, islas); autorruteo A* propio en rejilla de 0,635 mm; Gerber con regiones y polaridad, pasta, serigrafía inferior y NPTH; posiciones para montaje e IPC-D-356; placa 3D con cuerpos genéricos cargada bajo demanda; caja STL desde el contorno con el CSG del editor (ADR 0020). |

Persistencia: el archivo de proyecto de F1 lleva una sección opcional `circuit` (validada con `validateCircuit`); sin ella se carga un circuito vacío. Teclado: en modo Circuito ninguna tecla llega al editor 3D.
