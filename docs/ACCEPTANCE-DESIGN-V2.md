# Aceptación del diseño v2 «Taller de cobre»

Mapa de los puntos P0 y P1 del documento de diseño v2 (fuera del repo;
resumen vivo en `specs/003-design-system/spec.md`) a su estado en la 1.0.
Estados: **Hecho** · **Solo tokens** (los colores ya están publicados y la
lógica es de otra fase) · **Fuera de alcance** (de este encargo).

Pruebas: `npm run check` (typecheck, 110 pruebas unitarias en 15 archivos,
licencias, cumplimiento y colores) y Playwright (29 e2e verdes, más 1 de
rendimiento que solo corre con `PERF=1`). Capturas reales en
`../screenshots-qa-v2/` (fuera del repo).

## Capa visual (tokens y CSS)

| Prio | Punto | Estado | Dónde / cómo se prueba |
|---|---|---|---|
| P0 | Elevación en 3 niveles (+ inset), más densa en noche | Hecho | `effects.shadowSm/Md/Lg/Inset` en `themes.ts` (LIGHT/DARK_EFFECTS) → `--shadow-*`; `src/styles/v2.css` |
| P0 | Escala de radios xs/sm/md/lg/pill | Hecho | `--radius-*` en `v2.css` |
| P0 | Textura de papel (0,10 claro / 0,05 noche, solo topbar y paneles) | Hecho | `--texture-ink`, `--texture-opacity`; `v2.css` §textura |
| P0 | Microinteracciones 120 ms, hover/pulsado de tarjetas, solo con `prefers-reduced-motion: no-preference` | Hecho | `v2.css` (todo el movimiento dentro de la media query) |
| P0 | Foco visible coherente (2 px `--focus`, 2 px de separación, también en el visor) | Hecho | `v2.css` §foco; AA del foco en `tests/unit/theme.test.ts` |
| P0 | Barra de estado rica (visual): chips mono, `--status-bg`, sin saltos de línea | Hecho | `v2.css` §estado |
| P0 | Overlays del visor con vidrio (blur 6 px, radio lg, sombra md) | Hecho | `v2.css` §overlays |
| P1 | Tema noche + tokens v2 por esquema (tooltip, kbd, tab, status, chip, thumb, hover, viewcube, pcb, silk, pin-pad, header, board-ink, board-muted, wire-halo) | Hecho | `ThemeUi`, `ThemeEffects` y campos nuevos de `ThemeCircuits` en `tokens.ts`; «cobre-noche» sustituye a la variante oscura de Taller de cobre; los otros temas los derivan con `finishPalette` |
| P1 | Corrección AA del tema oscuro: `boardEdge` `#8c7f70`, protoboard clara de noche (`#e4dccf`) | Hecho | `themes.ts`; pares AA ampliados en `theme.test.ts` (cobre y cobre-noche). También se corrigió `success` del tema Clásico claro, que no llegaba a AA |
| P1 | Estados de inspector (visual): etiqueta de eje coloreada, hover `--line-strong`, foco 2 px | Hecho | `v2.css` §inspector; e2e «inspector in sections» |
| P1 | Cables con doble borde | Hecho | Tokens `wireCasing` + `wireHalo`; el editor de circuitos dibuja ambos y lee los colores del tema (`src/circuits/colors.ts`) |

## Funcionalidad

| Prio | Punto | Estado | Dónde / cómo se prueba |
|---|---|---|---|
| P0 | Miniaturas 3D reales en el catálogo | Hecho (runtime + caché) | `src/ui/thumbs.ts`: un único renderer WebGL fuera de pantalla con la geometría de la app y la paleta del tema, en cola y cacheado por tema; si no hay WebGL, queda el icono de línea. e2e «catalogue thumbnails» |
| P0 | Tooltips con atajo (400 ms, foco de teclado, Esc, `aria-describedby`) | Hecho | `src/ui/tooltip.ts` (sustituye `title`); unit `tooltip.test.ts`; e2e «tooltips» |
| P0 | Sombras de contacto en el plano (0,20 claro / 0,45 noche; huecos y transparentes no proyectan) | Hecho, con umbral | `viewport.ts`; se desactivan solas por encima de **80** formas (`SHADOW_MAX_SHAPES`, `src/core/perf.ts`), con preferencia `auto/on/off`. Cifras en [PERFORMANCE.md](PERFORMANCE.md). Unit `perf.test.ts`; e2e «contact shadows» (200 formas → apagadas) |
| P0 | Barra de estado rica (datos): selección con medidas en la unidad activa, formas y triángulos, Claro · Noche · Sistema; selector de tema solo con `?dev=1` | Hecho | `app.ts`; e2e «rich status bar» |
| P1 | Inspector por secciones plegables (Objeto, Transformación, Parámetros, Alinear, Notas) con estado persistente; cabecera con miniatura, tipo, bloquear, ocultar y guardar como pieza; arrastre en la etiqueta del eje (3 px = 1 paso, ⇧ ×10) | Hecho | `app.ts` (`elecvocad:inspector-sections`); e2e «inspector in sections» |
| P1 | Más parámetros por forma (segmentos, bisel) | Fuera de alcance | No estaba en este encargo (afecta a geometría y CSG) |
| P1 | Pestañas de categoría: Básicas · Texto · Conectores · Circuitos · Mis piezas, con búsqueda dentro de la pestaña | Hecho (Conectores, pendiente de contenido) | `catalog.ts`, `catalog-state.ts`; Circuitos es un punto de entrada real: abre el modo Circuito (también con ejemplos «LED con pila», «Parpadeo» y «Semáforo»); Conectores sigue como aviso «próximamente». Unit `catalog.test.ts`; e2e «catalogue tabs» |
| P1 | Catálogo ampliado (cajón): 6 columnas, secciones, favoritas ★, «más usadas», pop-over con tamaño y pista ⇧+clic hueco; botón o `/`; Esc; foco atrapado | Hecho | `catalog.ts`; preferencias en `elecvocad:catalog`; e2e «catalogue drawer» |
| P1 | Mis piezas: guardar selección como pieza con miniatura, en IndexedDB, sin red; reinsertar, renombrar, borrar | Hecho | `src/core/pieces.ts` (`IdbPieceStore`, base `elecvocad-pieces`); unit `pieces.test.ts`; e2e «Mis piezas» (sobrevive a recargar) |
| P1 | Cubo de vista + brújula: clic en cara, arista o esquina; arrastrar orbita; anillo con N | Hecho | `src/ui/viewcube.ts` y `viewcube-math.ts` (26 regiones; teclado: flechas, Inicio, Intro). Complementa los botones de vista. Unit `viewcube.test.ts`; e2e «view cube» |
| P1 | Protoboard realista + placa EV-1 | Solo tokens | `pcb`, `silk`, `pinPad`, `header`, `boardInk`, `boardMuted` publicados; dibujo en F2 |
| P1 | Vista previa de cable | Fuera de alcance (F2) | — |
| P1 | Componentes con dibujo detallado | Fuera de alcance (F2) | — |
| P1 | Panel «Comprobación» de circuitos | Fuera de alcance (F2) | — |

## Notas de implementación

- Del parche de diseño solo se tomó `viewport.ts` (sombras) y los archivos
  nuevos. La luz principal se movió de (110, −140, 190) a (150, −50, 190),
  escalada al tamaño del plano, porque con la posición del parche la sombra
  quedaba oculta detrás de las formas en la vista inicial.
- Las capturas del documento de diseño eran maqueta: la lógica del cubo, las pestañas y el
  inspector es propia y está cubierta por pruebas.
- Logo: integrado el kit completo de la variante B «Muesca» en
  `public/brand/`, auditado (sin scripts ni referencias externas, texto en
  trazos, colores en `src/theme/`); ver [BRANDING.md](BRANDING.md).

## Integración con Circuitos (master)

- `src/circuits/colors.ts` ya no tiene colores propios: lee `ThemeCss`, `ThemeCircuits` y el grupo nuevo `ThemeParts` (piezas físicas, LED y bandas de resistencias, iguales en claro y noche). `C`, `WIRE_COLORS`, `LED_HEX` y `BAND_HEX` se refrescan al cambiar de tema o esquema. Prueba: `tests/unit/circuit-colors.test.ts` (AA de la protoboard en los 4 temas, claro y noche).
- La protoboard se queda clara de noche en todos los temas; `boardEdge` es `#8c7f70` en Taller de cobre.
- La capa v2 (elevación, radios, textura, foco, tooltips, vidrio, microinteracciones) se aplica también al espacio de trabajo de circuitos, con un control Claro · Noche · Sistema en su barra superior. La textura va en su propia capa compositora para no repintarse con cada tick del simulador.
- Capturas de aceptación: `screenshots-qa/` (1440×900).
