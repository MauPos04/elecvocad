# Criterios de aceptación de la fase 1: estado

Fuente: especificación de producto de la fase 1, basada en documentación pública de productos de referencia.
Leyenda de evidencia: **U** = prueba unitaria (Vitest, `tests/unit/<archivo>.test.ts`), **E** = prueba e2e (Playwright/Chromium, `e2e/editor.spec.ts`, título entre comillas), **M** = verificación manual / inspección del código.
Estados: **cumple**, **parcial**, **no**. Entorno de prueba: Chromium (SwiftShader) en Linux; Firefox y WebKit sin probar.

**Resumen: 196 criterios — cumple 173, parcial 18, no 5.** (Revisado para la 1.0: F1-US-18.2 pasa a cumple con el cubo de vistas. 1.4.0: las 16 formas vuelven al catálogo (ADR 0014) y se añaden F1-US-29.1 a 29.3, ejemplos 3D: `specs/007-3d-shapes/spec.md`. 1.9.0: herramientas del editor 3D, F1-US-50.1 a 58.2 (18 criterios nuevos, todos cumplen; pruebas en `tests/unit/editor19.test.ts` = **U-e19** y `e2e/editor19.spec.ts` = **E-e19**): `specs/012-3d-editor-tools/spec.md`. 1.11.0: laboratorio de física, F1-US-59.1 a 65.1 (23 criterios nuevos, todos cumplen; pruebas en `tests/unit/physics111.test.ts` = **U-f11** y `e2e/physics111.spec.ts` = **E-f11**): `specs/014-physics-lab/spec.md`.)

Decisiones de producto aplicadas (D-propia de la spec): los objetos ocultos no se exportan; idioma español por defecto con inglés opcional; modo táctil en v1.1; volver al plano base solo con botón explícito.

| Criterio | Estado | Evidencia / nota |
|---|---|---|
| F1-US-01.1 | cumple | U ops "F1-US-01.1 new box…"; E "F1-US-01.1 drag a box…" |
| F1-US-01.2 | cumple | E "F1-US-01.2 click a shape, then click the plane…" |
| F1-US-01.3 | cumple | E "F1-US-01.3/.5 all 16 shapes…", "every shape can be placed…"; U geometry "closed primitives…", font "every supported glyph…", io "19.2 exported primitives are closed meshes…" |
| F1-US-01.4 | parcial | Se coloca en la intersección del rayo con el plano de trabajo (infinito); si no hay intersección (cielo) no se crea nada. No se limita al borde del plano visible. |
| F1-US-01.5 | cumple | E "F1-US-01.3/.5 …" (búsqueda "cil" y "Sin resultados") |
| F1-US-02.1 | cumple | U geometry "F1-US-02.1 cylinder with 6 sides…" |
| F1-US-02.2 | cumple | M: el inspector rechaza lados fuera de 3–64, restaura el valor y muestra aviso (`src/ui/app.ts`). Sin e2e propio. |
| F1-US-02.3 | cumple | U geometry "a 3 mm bevel rounds edges…" |
| F1-US-02.4 | cumple | U geometry "an oversized bevel is clamped…" |
| F1-US-03.1 | cumple | E "selection: … box select…" |
| F1-US-03.2 | cumple | E "selection: click, shift+click…" |
| F1-US-03.3 | cumple | E "selection…" (Esc); M: Ctrl+A excluye ocultas y bloqueadas |
| F1-US-03.4 | cumple | E (clic en vacío deselecciona); M: Shift + recuadro vacío conserva la selección |
| F1-US-04.1 | cumple | E "move with the gizmo snaps to the grid…"; E "dragging a shape body moves it on the plane with snap…" (arrastre del cuerpo con ajuste a la rejilla; la selección múltiple se mueve junta; un deshacer por arrastre) |
| F1-US-04.2 | cumple | E (flechas, Shift+flechas, Ctrl+↑); U ops "F1-US-04.2…" |
| F1-US-04.3 | cumple | M: el paso de las flechas es el de la rejilla (0,1 mm con rejilla 0,1) |
| F1-US-04.4 | cumple | M: rejilla "libre" desactiva el ajuste del gizmo |
| F1-US-04.5 | cumple | M: Ctrl+↓ permite Z<0; D deja la base en el plano (U ops "F1-US-07.1…") |
| F1-US-04.6 | cumple | E "duplicate-and-repeat, …, lock" (aviso "La forma está bloqueada") |
| F1-US-05.1 | parcial | Escalado con manijas por eje del gizmo (y uniforme desde el centro); no hay manija de esquina con la semántica ancho+fondo / Shift proporcional. |
| F1-US-05.2 | no | Alt durante el arrastre se usa para "copiar al arrastrar" (F1-US-13.4); el escalado con manijas ya es simétrico respecto al centro, pero no hay modo Alt específico. |
| F1-US-05.3 | cumple | U ops "F1-US-05.3…"; E (campos numéricos) |
| F1-US-05.4 | cumple | U ops "F1-US-05.4 invalid dimensions are ignored"; M: aviso en el inspector y Esc restaura el valor |
| F1-US-05.5 | cumple | M: mínimo 0,01 mm en el inspector y en el arrastre (sin inversión, `clampScale` en `viewport.ts`) |
| F1-US-05.6 | cumple | M: más de 1000 mm se rechaza con aviso |
| F1-US-05.7 | cumple | M: en pulgadas el inspector multiplica por 25,4 (`unitFactor`) |
| F1-US-06.1 | parcial | Shift ajusta a 45°; el ángulo se ve en el inspector, no superpuesto en el visor durante el arrastre. |
| F1-US-06.2 | cumple | M: 15° con rejilla activa; libre con rejilla "libre" |
| F1-US-06.3 | cumple | U ops "F1-US-06.3…" |
| F1-US-06.4 | parcial | Transformaciones como matrices (sin acumulación de error en el modelo); sin prueba automatizada de 360° ni de hueco hijo rotado. |
| F1-US-06.5 | cumple | M: el gizmo de escala trabaja en ejes locales; la escala se guarda por eje local (sin cizalla) |
| F1-US-07.1 | cumple | U ops "F1-US-07.1…" |
| F1-US-07.2 | cumple | M: `dropToPlane` mueve cada forma por separado |
| F1-US-07.3 | parcial | D baja al plano de trabajo activo si es horizontal; con un plano lateral/inclinado baja a la altura del plano, no a lo largo de su normal. |
| F1-US-08.1 | cumple | E "… hole/solid shortcuts …", "F1-US-16.1 hole + group…" (hueco translúcido con borde discontinuo; inspector "Hueco") |
| F1-US-08.2 | cumple | U ops "F1-US-16.1…"; U csg; E "F1-US-16.1…" |
| F1-US-08.3 | cumple | U ops "F1-US-08.3…" |
| F1-US-08.4 | cumple | U io "08.4 exporting only holes yields no geometry"; M: mensaje "No hay formas sólidas para exportar" |
| F1-US-08.5 | cumple | U ops "F1-US-08.5…" |
| F1-US-09.1 | cumple | M: selector de color + campo hex; se guarda en el proyecto (U io round-trip) |
| F1-US-09.2 | cumple | U ops "F1-US-09.2…"; M: aviso en el inspector |
| F1-US-09.3 | cumple | M: T alterna transparencia (opacidad 0,4); no afecta a la geometría exportada |
| F1-US-09.4 | cumple | M: selección con colores distintos muestra "mixto"; aplicar color unifica |
| F1-US-10.1 | cumple | E "F1-US-10 workplane on the top face…" |
| F1-US-10.2 | cumple | M: el plano se orienta a la normal de la cara clicada; las formas nuevas se apoyan en él |
| F1-US-10.3 | cumple | M: Shift al colocar invierte el plano |
| F1-US-10.4 | parcial | Shift+W fija el plano en la forma seleccionada; "E muestra el plano de esa forma" no está implementado. |
| F1-US-10.5 | cumple | E "F1-US-10 … base plane button restores" |
| F1-US-10.6 | cumple | M: se usa la normal interpolada de la cara en el punto del clic |
| F1-US-10.7 | no | Pegar mantiene la posición en coordenadas del mundo, no relativa al plano activo. |
| F1-US-11.1 | cumple | E "F1-US-11 ruler shows editable offsets…" |
| F1-US-11.2 | cumple | E/M: las medidas son editables en el inspector junto a la regla |
| F1-US-11.3 | cumple | E "F1-US-11 …" (editar desfase mueve sin cambiar tamaño) |
| F1-US-11.4 | cumple | E "F1-US-11 … R removes it" (la regla no se guarda en el proyecto) |
| F1-US-11.5 | cumple | M/E: casilla "simétrico" mantiene el centro |
| F1-US-12.1 | cumple | M: libre, 0,1, 0,25, 0,5, 1, 2, 5 (y 10) mm; 1 mm por defecto |
| F1-US-12.2 | cumple | M: en pulgadas el inspector convierte; el modelo sigue en mm |
| F1-US-12.3 | cumple | M: cambiar el plano reconstruye la rejilla sin mover formas |
| F1-US-12.4 | cumple | U ops "F1-US-12.4…"; M: aviso |
| F1-US-12.5 | cumple | E "language switch, shortcuts dialog and settings persist" |
| F1-US-13.1 | cumple | U ops "F1-US-13.1…" |
| F1-US-13.2 | cumple | U ops "F1-US-13.2…"; E "duplicate-and-repeat…" |
| F1-US-13.3 | cumple | U ops "F1-US-13.3…" |
| F1-US-13.4 | cumple | E "F1-US-13.4 Alt+drag on the move handle copies; a later plain drag does not"; también Alt+arrastrar el cuerpo (E "dragging a shape body…") |
| F1-US-13.5 | cumple | M: Ctrl+C/V pega en la misma posición; Ctrl+X corta |
| F1-US-13.6 | parcial | Repetir es un paso de deshacer por copia; sin medición de fps con 200 formas. |
| F1-US-13.7 | cumple | M: duplicar copia el árbol completo con ids nuevos (se puede desagrupar) |
| F1-US-14.1 | cumple | U ops "F1-US-14.1…" |
| F1-US-14.2 | cumple | U ops "F1-US-14.2…" |
| F1-US-14.3 | parcial | U ops "F1-US-14.3…"; E "F1-US-14.3 align with a reference (pin)…". La forma de referencia se elige en el selector "Referencia" del menú Alinear, no haciendo clic sobre ella en el visor. |
| F1-US-14.4 | cumple | U ops "F1-US-14 align needs at least 2 shapes"; M: menú deshabilitado con explicación |
| F1-US-14.5 | cumple | M: usa la caja envolvente global; no cambia tamaño ni rotación |
| F1-US-14.6 | cumple | No se implementa distribuir (por diseño) |
| F1-US-15.1 | cumple | U ops "F1-US-15.1/15.2…" |
| F1-US-15.2 | cumple | U ops "F1-US-15.1/15.2…" (volumen con signo positivo) |
| F1-US-15.3 | cumple | M/E: con varias formas se usa el centro de la selección completa |
| F1-US-15.4 | cumple | U ops "F1-US-15.4…" |
| F1-US-16.1 | cumple | U ops "F1-US-16.1…"; E "F1-US-16.1…" |
| F1-US-16.2 | cumple | U ops "F1-US-16.2…" |
| F1-US-16.3 | cumple | U ops "F1-US-16.3…" |
| F1-US-16.4 | cumple | U ops "F1-US-16.4…"; E "F1-US-16.4 changing a group to Intersection warns when the result is empty"; aviso también al agrupar |
| F1-US-16.5 | cumple | U ops "F1-US-16.5…" |
| F1-US-16.6 | cumple | M: agrupar deshabilitado con 1 forma; manifold-3d produce malla cerrada sin caras internas para sólidos coplanares |
| F1-US-16.7 | cumple | M: aviso "El grupo quedó vacío (puedes deshacer)" |
| F1-US-16.8 | cumple | U ops "F1-US-16.8…" |
| F1-US-16.9 | parcial | Caché de geometría (mover no recalcula CSG); manifold-3d es rápido, pero el CSG corre en el hilo principal y no hay medición p95. |
| F1-US-16.10 | no | El grupo resultante tiene un solo color; no se conservan colores por cara. |
| F1-US-17.1 | cumple | U ops "F1-US-17.1…"; E "… lock" |
| F1-US-17.2 | cumple | U ops "F1-US-17.2…" (ocultos no se exportan) |
| F1-US-17.3 | cumple | U ops "notes … .3 max 140 characters or 5 lines…"; E "F1-US-17.3–17.5 notes…" (N + clic en la superficie o el plano; 6.ª línea rechazada con aviso) |
| F1-US-17.4 | cumple | E "F1-US-17.3–17.5 notes…" (solo una abierta; botón de vista para ocultar/mostrar todas) |
| F1-US-17.5 | cumple | U ops "notes … .5 not exported and do not follow shapes…"; E (la geometría exportada no cambia) |
| F1-US-17.6 | cumple | M: bloqueado/oculto se guardan en el proyecto (U io round-trip) |
| F1-US-18.1 | cumple | M: botón derecho orbita, central desplaza, Shift+derecho desplaza, rueda y +/− zoom |
| F1-US-18.2 | cumple | Cubo de vistas navegable (caras, aristas y esquinas orientan la cámara; arrastrar orbita; teclado) además de los botones de vista. U viewcube; E v2 "v2 P1 view cube…" (`e2e/v2.spec.ts`). |
| F1-US-18.3 | cumple | M: F encuadra la selección o todo |
| F1-US-18.4 | parcial | Interruptor perspectiva/ortográfica sin mover el modelo; el error ≤1 % en pantalla no está medido. |
| F1-US-18.5 | parcial | Zoom limitado por distancia (5–6000 mm) y en ortográfica; F recupera el modelo. Los límites no son exactamente los de la spec. |
| F1-US-18.6 | parcial | Pinza = zoom y dos dedos = desplazar (OrbitControls); Alt+arrastre se usa para copiar, no para orbitar. Modo táctil diferido a v1.1. |
| F1-US-19.1 | cumple | U io "19.1…"; E "F1-US-19 export STL…" |
| F1-US-19.2 | cumple | U io "19.2…"; U geometry "half-sphere and paraboloid exported alone have 0 zero-area triangles"; E (métrica `closed`) |
| F1-US-19.3 | cumple | U io "19.3 … Euler characteristic 0" |
| F1-US-19.4 | cumple | M: opción "Solo selección" en el menú, deshabilitada sin selección |
| F1-US-19.5 | cumple | U geometry "export geometry skips holes"; U csg (unión) |
| F1-US-19.6 | cumple | U io "19.6…"; E (re-importar) |
| F1-US-19.7 | cumple | M: diseño vacío o solo ocultos → mensaje y no se descarga |
| F1-US-19.8 | parcial | Sin medición con 100 formas. |
| F1-US-19.9 | cumple | M: `sanitizeFileName` (usa "diseno" si queda vacío) |
| F1-US-19.10 | cumple | M/E: STL binario por defecto; STL ASCII en el menú |
| F1-US-20.1 | cumple | U io "20.1…"; E (exportar OBJ) |
| F1-US-20.2 | cumple | E "F1-US-21/22 … glTF/SVG export" (archivo .glb válido, cabecera glTF); no probado en un visor externo |
| F1-US-20.3 | cumple | U io "SVG export (F1-US-20.3)" (cuadrado 20×20 mm, tubo con 2 contornos) |
| F1-US-20.4 | cumple | M: diseño vacío bloquea la exportación con mensaje |
| F1-US-21.1 | cumple | U io "21.1…"; E "F1-US-19 … re-import" |
| F1-US-21.2 | cumple | E "F1-US-21/22 import in inches…" (508 mm); U io "21.2…" |
| F1-US-21.3 | cumple | M: lo importado es una forma más (mover, escalar, hueco, agrupar) |
| F1-US-21.4 | cumple | U io "merges several OBJ objects…"; E (OBJ con 2 objetos → 1 forma) |
| F1-US-21.5 | cumple | U io "21.5…"; E (archivo vacío, extensión errónea); M: >25 MB rechazado antes de leer |
| F1-US-21.6 | cumple | M: aviso "La malla no es cerrada…"; U csg "falls back gracefully…" |
| F1-US-21.7 | cumple | U io "21.7…"; E (archivo .STL en mayúsculas) |
| F1-US-21.8 | parcial | El parseo binario va por trozos, con indicador de progreso, y cede el hilo para no congelar la UI. El objetivo de ≤10 s con 500 000 triángulos queda para v1.1 (el cuello no es solo el parseo: topología, persistencia). |
| F1-US-21.9 | cumple | M: importar es un solo paso de deshacer |
| F1-US-22.1 | cumple | E "F1-US-21/22 …" (20×20 mm, alto 10 mm) |
| F1-US-22.2 | cumple | E "F1-US-21/22 … SVG (with hole)" |
| F1-US-22.3 | cumple | E (SVG con `<script>` rechazado); M: `on*`, referencias externas, `<image>`, `<use>`, `<foreignObject>`; "No se encontraron contornos" |
| F1-US-22.4 | cumple | M: `svgUnitScale` (96 px = 1 in; mm, cm, in, pt, pc) |
| F1-US-23.1 | cumple | U history ".1 …"; E "F1-US-23 undo/redo…" |
| F1-US-23.2 | cumple | M/E: un arrastre del gizmo o del cuerpo = 1 paso; cada Enter = 1 paso |
| F1-US-23.3 | cumple | U history ".3 keeps at least 100 steps" (límite 200) |
| F1-US-23.4 | cumple | U history ".4…" |
| F1-US-23.5 | cumple | M: todas las acciones pasan por `store.run` (un paso de historial) |
| F1-US-23.6 | cumple | E "F1-US-23 … buttons disabled when history is empty" |
| F1-US-24.1 | cumple | E "F1-US-24 autosave survives reload…" (indicador "Guardado"; autosave en localStorage + IndexedDB en 400 ms) |
| F1-US-24.2 | cumple | E "F1-US-24 autosave survives reload…"; U io ".2/.4 round-trips…" |
| F1-US-24.3 | cumple | E "F1-US-24.3 project list…"; U library |
| F1-US-24.4 | cumple | U io ".4 rejects invalid JSON…"; E (guardar y reabrir archivo) |
| F1-US-24.5 | parcial | Se muestra "No se pudo guardar…" y se indica usar Guardar; no se ofrece la descarga automáticamente. |
| F1-US-24.6 | cumple | M: aviso "El proyecto cambió en otra pestaña" (evento `storage`); gana el último en guardar |
| F1-US-24.7 | cumple | M: `beforeunload` pide confirmación si hay cambios sin guardar |
| F1-US-24.8 | cumple | M: la app no hace peticiones de red con datos del usuario (solo carga inicial y el WASM local) |
| F1-US-25.1 | parcial | Sin medición de fps en el equipo de referencia. |
| F1-US-25.2 | parcial | Sin medición con 500 formas. |
| F1-US-25.3 | no | El CSG corre en el hilo principal (Worker pendiente); la caché evita recalcular al mover. |
| F1-US-25.4 | cumple | M: "No se pudo combinar estas formas" y el proyecto queda intacto (se puede deshacer) |
| F1-US-26.1 | cumple | M: Ctrl o Cmd (`metaKey`) en todos los atajos |
| F1-US-26.2 | cumple | E "selection: … shortcuts ignored while typing" |
| F1-US-26.3 | parcial | Controles con etiqueta accesible y alcanzables con Tab; 1280×720 sin desplazamiento horizontal; contraste AA de los pares de texto principales comprobado en todos los temas (U theme "meets WCAG AA…"); sin auditoría formal completa. |
| F1-US-26.4 | cumple | E "language switch…" |
| F1-US-27.1 | cumple | U geometry "F1-US-27 .1 …" (malla cerrada, 12 dientes contados, espesor 5 mm, módulo 2); E "F1-US-27 gear generator…" |
| F1-US-27.2 | cumple | U geometry ".2 teeth outside 6–60 are clamped"; E (aviso "Dientes: 6–60" y valor limitado). Rosca y panal no implementados (solo engranaje). |
| F1-US-27.3 | cumple | U geometry ".3 changing parameters 20 times…" (caché por parámetros, sin geometría residual) |
| F1-US-28.1 | no | Cruise (Could) no implementado. |
| F1-US-29.1 | cumple | Cinco ejemplos 3D (casa, cohete, llavero, par de engranajes, muñeco de nieve) con nombres ES/EN; formas editables sobre Z = 0; entre todos usan las 16 formas; huecos agrupados con su sólido; aletas del cohete apoyadas en el cuerpo. U examples3d «five examples…», «together the examples use every catalogue shape», «holes are grouped…», «rocket fins…» |
| F1-US-29.2 | cumple | Insertar un ejemplo: a la derecha de lo existente sin solaparse, queda seleccionado, un deshacer lo quita, se guarda (recarga) y exporta STL cerrado. E shapes3d «1.4.0 3D examples…» |
| F1-US-29.3 | cumple | Con las formas de vuelta, la primera visita sigue abriendo en Circuito con Blink. E shapes3d «F1-US-01.3 (1.4.0)…», E refocus «first run…» |
| F1-US-50.1 | cumple | Un dibujo cerrado (cuadrado de 20 mm) se extruye a un sólido cerrado con el tamaño dibujado y la altura elegida (20 × 20 × 5, volumen 2000 mm³). Pruebas: U-e19 «F1-US-50.1 a drawn closed square extrudes…»; E-e19 «F1-US-50: freehand and straight-line drawings become solids…» (a mano alzada y líneas rectas con doble clic, claro y noche) |
| F1-US-50.2 | cumple | Una línea abierta recibe un grosor y se convierte en una tira cerrada; un punto o un ida y vuelta recto no tienen superficie y se rechazan. Pruebas: U-e19 «F1-US-50.2 an open line gets a width…» |
| F1-US-50.3 | cumple | Al revolucionar un rectángulo dibujado junto a su borde izquierdo sale un tubo; media vuelta da la mitad del volumen, cerrada con tapas. Pruebas: U-e19 «F1-US-50.3 revolving a rectangle…»; E-e19 «F1-US-50» (operación y ángulo en el inspector, un deshacer) |
| F1-US-50.4 | cumple | Las curvas pasan por los puntos dibujados; los trazos a mano alzada se simplifican (Ramer–Douglas–Peucker); «curva suave» se conserva como opción. Pruebas: U-e19 «F1-US-50.4 curves pass through the drawn points…» |
| F1-US-50.5 | cumple | Un dibujo en un plano de trabajo inclinado queda sobre ese plano, se guarda y se abre igual y los puntos malos se rechazan; un proyecto de la 1.8.0 se abre sin cambios y las formas nuevas sobreviven a guardar y abrir. Pruebas: U-e19 «F1-US-50.5 drawings on a tilted workplane…», «1.9.0 old projects…» |
| F1-US-51.1 | cumple | Cápsula, tuerca, flecha y cruz son sólidos cerrados que llenan su tamaño; la cápsula conserva los extremos redondos al estirarla; la tuerca tiene agujero pasante; el catálogo muestra las cuatro (20 formas básicas) y el ejemplo «Mesa de taller» las usa. Pruebas: U-e19 «F1-US-51.1 capsule, nut, arrow and cross…»; U catalog «1.4.0 … 1.9.0 adds capsule, nut, arrow and cross», U examples3d; E-e19 «F1-US-51/52…» |
| F1-US-52.1 | cumple | «Poner sobre una cara» (O): una forma puesta en la cara lateral de una caja queda apoyada en ella con el centro de su base en el punto elegido; con «Sobre caras» activada, una forma nueva se apoya en la cara bajo el cursor; la casilla se recuerda tras recargar y viene desactivada (ADR 0019). Pruebas: U-e19 «F1-US-52.1 a shape put on the side face…»; E-e19 «F1-US-51/52…» |
| F1-US-52.2 | cumple | Medir (K): dos clics dan la distancia en línea recta y la distancia por cada eje (40 mm, ΔX 40); Esc quita la etiqueta. Pruebas: U-e19 «F1-US-52.2 a measurement gives…»; E-e19 «F1-US-51/52…» |
| F1-US-53.1 | cumple | Abrir un grupo (doble clic, E o botón) libera sus piezas en su sitio con una barra «Editando el grupo · Terminar»; al terminar vuelven el nombre, el tipo y el color, con las formas añadidas dentro (la rotación propia del grupo se reparte entre sus piezas). Pruebas: U-e19 «F1-US-53.1 opening a group…»; E-e19 «F1-US-53: double-click a group…» |
| F1-US-54.1 | cumple | Las versiones se listan de la más nueva a la más antigua; el contenido idéntico no se guarda dos veces; las automáticas esperan 5 minutos; restaurar es un solo paso de deshacer y la lista sobrevive a recargar. Pruebas: U-e19 «F1-US-54.1 snapshots are listed newest first…»; E-e19 «F1-US-54: local version history…» |
| F1-US-54.2 | cumple | Como mucho 30 versiones por proyecto (las automáticas se descartan primero); los proyectos de más de 8 MB se rechazan. Pruebas: U-e19 «F1-US-54.2 at most 30 snapshots…» |
| F1-US-55.1 | cumple | SVG para corte láser: las piezas en fila con separación, trazo rojo fino de 0,01 mm sin relleno y en milímetros reales (o en su sitio); vista previa en el diálogo y descarga. Pruebas: U-e19 «F1-US-55.1 parts are laid out in a row…»; E-e19 «F1-US-55/57: laser SVG…» |
| F1-US-55.2 | cumple | El contorno es la proyección superior o un corte a una altura (un cono da un círculo menor más arriba); sin contornos se avisa. Pruebas: U-e19 «F1-US-55.2 the outline is the top projection or a slice…»; E-e19 «F1-US-55/57…» (6 trazados en silueta, 3 en el corte a 8 mm) |
| F1-US-56.1 | cumple | Vista de bloques: un cubo de 20 mm con bloques de 5 mm da 4 × 4 × 4 celdas llenas; una esfera llena cerca de π/6 de su caja; las formas siguen seleccionables y editables. Pruebas: U-e19 «F1-US-56.1 a 20 mm cube in 5 mm blocks…»; E-e19 «F1-US-56: block and brick views…» (claro y noche) |
| F1-US-56.2 | cumple | Vista de ladrillos: cubren cada bloque exactamente una vez, de a lo sumo tres celdas, cada capa girada 90° y con las juntas alternadas; sin tetones y de diseño propio. Pruebas: U-e19 «F1-US-56.2 bricks cover every block exactly once…»; E-e19 «F1-US-56» |
| F1-US-57.1 | cumple | Exportar 3MF: un zip válido (CRC-32 de referencia, fechas fijas, mismos bytes en dos exportaciones) con tipos de contenido, relación y un objeto de malla por pieza con su color, en milímetros. Pruebas: U-e19 «F1-US-57.1 a valid zip…»; E-e19 «F1-US-55/57…» |
| F1-US-58.1 | cumple | Bloques 3D: el programa de ejemplo añade una placa y cinco cilindros que crecen 5 mm cada uno. Pruebas: U-e19 «F1-US-58.1 the starter program…»; E-e19 «F1-US-58: 3D code blocks…» |
| F1-US-58.2 | cumple | Repetir, variables, aritmética, trigonometría y huecos funcionan; los límites de 500 formas y 200 000 pasos detienen el programa con un mensaje y los bloques desconocidos se informan; una segunda ejecución reemplaza el grupo «Bloques» (un paso de deshacer) y el programa se guarda en el proyecto. Pruebas: U-e19 «F1-US-58.2 repeat, variables…»; E-e19 «F1-US-58…» |
| F1-US-59.1 | cumple | Laboratorio de física: caída libre según ½ g t² (± 1,5 % a 0,3 s) y el cuerpo queda en reposo sobre el suelo. Pruebas: U-f11 «F1-US-59 … free fall…» |
| F1-US-59.2 | cumple | La gravedad es un ajuste (0–50 m/s²): 1,62 m/s² cae más despacio; con 0 no cae. U-f11 «F1-US-59 … gravity is a setting…» |
| F1-US-59.3 | cumple | Restitución: una bola de caucho rebota hasta e² de su caída (e = media de las dos superficies, ± 15 %) y una de metal mucho menos. U-f11 «F1-US-59 … restitution…» |
| F1-US-59.4 | cumple | Rozamiento: un bloque lanzado a 500 mm/s se desliza según v² / (2 μ g) en suelo de madera (15–40 mm) y de hielo (200–300 mm). U-f11 «F1-US-59 … friction…» |
| F1-US-59.5 | cumple | Cada forma tiene papel (se mueve, fija, sin física), material (madera, plástico, metal, caucho, hielo; valores genéricos), velocidad inicial y trayectoria; el panel muestra la masa (volumen × densidad: 9,9 g en plástico, 62,8 g en metal para un cubo de 20 mm). U-f11 «F1-US-59 … mass…»; E-f11 «F1-US-59/61/62…» |
| F1-US-60.1 | cumple | Choques con una forma fija exacta (triángulos): una bola rueda por una rampa inclinada sin atravesarla y sale por su extremo bajo. U-f11 «F1-US-60 … a ball rolls down…» |
| F1-US-60.2 | cumple | Choque frontal de dos cuerpos iguales: se conserva la cantidad de movimiento (± 3 %). U-f11 «F1-US-60 … head-on hit…» |
| F1-US-60.3 | cumple | Un grupo choca como sus piezas (una envolvente convexa por pieza sólida): una L de dos cajas se apoya en su pie sin hundirse. U-f11 «F1-US-60 … a group collides as its pieces…» |
| F1-US-60.4 | cumple | Los huecos, las formas ocultas y las marcadas «Sin física» no participan; las fijas chocan pero no se graban. U-f11 «F1-US-60 … holes, hidden shapes…» |
| F1-US-61.1 | cumple | Bisagra con el mundo: el péndulo de pequeña amplitud tiene el periodo 2π √((L² + 2r²/5) / (g L)) con ± 2 % y la bola no se sale de su círculo. U-f11 «F1-US-61 … hinge to the world…»; E-f11 «F1-US-59/61/63/65…» |
| F1-US-61.2 | cumple | Muelle: sin gravedad la masa oscila con T = 2π √(m / k) (± 3 %) entre el inicio y el punto simétrico respecto a la longitud en reposo. U-f11 «F1-US-61 … spring…» |
| F1-US-61.3 | cumple | Unión fija: dos formas conservan su posición relativa mientras caen y giran. U-f11 «F1-US-61 … fixed joint…» |
| F1-US-61.4 | cumple | Una unión cuya forma ya no tiene física se omite y se avisa. Las uniones se crean con la selección (una forma: con el mundo; dos: entre ellas), con punto, eje y parámetros editables, y se quitan. U-f11 «F1-US-61 … a joint whose shape has no physics…»; E-f11 «F1-US-59/61/62…» |
| F1-US-62.1 | cumple | Motor en una bisagra: un motor fuerte gira a su velocidad (60 rpm = π rad en 0,5 s); +rpm gira en sentido antihorario alrededor de +eje y −rpm en sentido horario. U-f11 «F1-US-62 … a strong motor…»; E-f11 «F1-US-59/61/62…» |
| F1-US-62.2 | cumple | Un motor débil está limitado por su par: α = τ / I (± 5 %) hasta alcanzar su velocidad. U-f11 «F1-US-62 … a weak motor…» |
| F1-US-63.1 | cumple | Línea de tiempo: 60 fotogramas por segundo más el inicio; el fotograma 0 es el diseño; reproducir llega al final; el deslizador mueve las formas en la vista sin tocar el documento; «Volver al diseño» las devuelve. U-f11 «F1-US-63 … 60 frames…»; E-f11 «F1-US-59/61/63/65…» |
| F1-US-63.2 | cumple | Trayectorias de los cuerpos marcados (hasta el instante mostrado) y uniones dibujadas siguiendo los cuerpos; «Aplicar este instante» mueve las formas como un solo paso de deshacer, con la escala exacta del diseño. U-f11 «F1-US-63 … the path follows the centre…»; E-f11 «F1-US-63: apply this moment…» |
| F1-US-63.3 | cumple | Datos CSV: cabecera en el idioma de la interfaz, una fila por fotograma y cuerpo (centro en mm, velocidad en mm/s, rapidez); nombres entre comillas si hace falta. U-f11 «F1-US-63 … CSV…»; E-f11 «F1-US-63…» |
| F1-US-63.4 | cumple | La misma escena da la misma grabación (determinista); una simulación demasiado larga se corta y lo dice. U-f11 «F1-US-63 … deterministic», «… time limit…» |
| F1-US-64.1 | cumple | La sección `physics` del proyecto se valida: versión, gravedad, duración, papeles, materiales, tipos de unión, uniones repetidas o consigo misma, motor fuera de rango y vectores mal formados se rechazan. U-f11 «F1-US-64 validates…» |
| F1-US-64.2 | cumple | Se guarda con el proyecto y sobrevive a una recarga; un proyecto sin física se abre con los valores por defecto. Una sección leída antes de que su espacio de trabajo se registre (el autoguardado al arrancar) ya no se pierde; esto también corrige la pérdida de `blocks3d` (1.9.0) al recargar. U-f11 «F1-US-64 round trip…», «… a section read before its workspace registers…»; E-f11 «F1-US-64…» |
| F1-US-64.3 | cumple | Límites: duración de 0,5 a 20 s, como mucho 80 cuerpos (se avisa). U-f11 «F1-US-64 limits…» |
| F1-US-65.1 | cumple | Ejemplo «Laboratorio de física» (botón «Cargar ejemplo», un paso de deshacer): 11 formas y 7 cuerpos; las tres bolas bajan la rampa y se detienen en el tope, el péndulo no se sale de su radio, el plato gira 30 rpm con motor y la pesa oscila en el muelle; ES/EN; el motor se carga bajo demanda y funciona en la compilación de producción con la CSP estricta (comprobación manual con `vite preview`). Medido en Node: 5 s simulados en 93 ms (209 ms la primera vez), 20 s en 173 ms. U-f11 «F1-US-65 …»; E-f11 «F1-US-59/61/63/65…», «F1-US-64…»; M |

## Principales huecos
- CSG en Web Worker (25.3) y mediciones de rendimiento (16.9, 19.8, 21.8 a v1.1, 25.1, 25.2).
- Elegir la referencia de alineación con clic en el visor (14.3), colores por cara en grupos (16.10), pegar relativo al plano (10.7).
- Manija de esquina y escalado con Alt (05.1, 05.2), cubo de vistas (18.2), generadores de rosca y panal (27, solo hay engranaje) y Cruise (28).
- Pruebas en Firefox y WebKit.
