# Temas de Elecvocad

Todos los colores de la interfaz, de la escena 3D y del editor de circuitos
viven en `src/theme/tokens.ts` (tipos y helpers) y `src/theme/themes.ts`
(paletas). Las hojas de estilo solo usan variables CSS (`var(--bg)`,
`var(--accent)`, `var(--circ-board)`, `var(--wire-1)`, …) que se generan al
aplicar un tema. El código de la escena lee `currentTheme().scene` y
`currentTheme().shapes`.

## Temas registrados

| Id | Nombre | Papel |
|---|---|---|
| `cobre` | Taller de cobre | **Tema por defecto** (decisión del responsable del proyecto, 2026-12-07). Papel cálido, cobre de acción, selección azul tinta. Su esquema oscuro es **«Taller de cobre — noche»** (`cobre-noche`, diseño v2), con la protoboard clara también de noche. |
| `clasico` | Clásico | La paleta anterior (grafito + teal). Opcional. |
| `plano` | Plano de ingeniería | Segunda dirección del diseño: blanco y cobalto, selección naranja. |
| `bloques` | Caja de bloques | Tercera dirección del diseño: crema, violeta de acción, coral. |

El logo y el favicon son la variante B «Muesca» (cubo de cobre con muesca y pista).
Viven en `public/brand/` y se referencian solo desde `src/brand.ts`.
Para sustituirlos, copia los archivos nuevos: ver [BRANDING.md](BRANDING.md).
La cabecera elige `logo.svg` o `logo-dark.svg` según el esquema. No se retintan
por tema más allá de esa pareja claro/oscuro.

Las fuentes de la interfaz son **Inter** (UI) e **IBM Plex Mono** (cotas,
monitor serie, campos numéricos), autoalojadas en `vendor/fonts/` bajo
OFL-1.1, sin CDN. Las direcciones de diseño que pedían otras familias
(Plex Sans, Nunito, JetBrains Mono) usan estas dos fuentes oficiales del
proyecto hasta que se decida autoalojar más.

## Cómo crear un tema

1. En `src/theme/themes.ts`, copia una definición existente (`cobreDef` es la
   referencia) y cambia **solo los valores** de `light` y `dark`. Conserva las
   mismas claves: `css`, `scene`, `shapes`, `circuits`, más `fonts` en la
   definición. No retintes el logo.
2. Dale un `id` estable (minúsculas, sin espacios) y un `name` para el selector.
3. Añádelo a `bundledThemes` (o llama a `registerTheme(def)` al arrancar).
4. Comprueba que no has dejado un color suelto: `npm run check:theme` (también
   se ejecuta dentro de `npm run check`). El script falla si aparece un
   `#rrggbb`, `rgb()`, `hsl()` o `0xRRGGBB` fuera de `src/theme/`.
5. Revisa el contraste (WCAG AA: texto ≥ 4,5:1, gráficos ≥ 3:1). Hay un
   comprobador en `tests/unit/theme.test.ts`.

## Cómo aplicarlo (sin tocar la lógica)

Cada tema tiene una variante **clara** y una **oscura**. El esquema por
defecto es `system`: sigue `prefers-color-scheme` del sistema (y cae a claro,
que es el de referencia, si no hay preferencia). El control segmentado
**Claro · Noche · Sistema** de la barra de estado fuerza el esquema y lo guarda
en `elecvocad:scheme`.

- **Query string:** `http://localhost:5173/?theme=clasico&scheme=dark` (un id
  o esquema desconocido cae a `cobre` / `system`).
- **Selector:** el esquema, en la barra de estado. El selector de **tema** solo
  aparece con `?dev=1` (diseño v2: Taller de cobre es el tema del producto). La
  elección se guarda en `localStorage` (`elecvocad:theme`, `elecvocad:scheme`).
- **API:** `setTheme('plano')`, `setScheme('dark')` o `registerTheme(def)`.

## Grupos de tokens

| Grupo | Qué colorea | Variables CSS |
|---|---|---|
| `css` | Chrome de la UI | `--bg`, `--panel` / `--surface`, `--panel-2`, `--line`, `--line-strong`, `--text`, `--muted`, `--accent` / `--primary`, `--primary-hover`, `--on-accent` / `--on-primary`, `--accent-2` / `--focus`, `--secondary`, `--deco`, `--success`, `--warning`, `--danger`, `--info`, `--overlay`, `--toast` / `--toast-text`, `--backdrop`, `--shadow`, `--select-fill`, `--note-ink`, `--radius` |
| `scene` | Fondo WebGL, plano, rejilla, selección, huecos, luces, ejes de las manijas (rojo/verde/azul, convención XYZ) | `--viewport-bg`, `--plane`, `--grid-minor`, `--grid-major`, `--select`, `--shape-hole` |
| `shapes` | Color por defecto de cada forma y de las mallas importadas. Las formas ya guardadas en un proyecto conservan el color que tenían. | `--shape-box`, `--shape-cylinder`, … `--shape-imported` |
| `circuits` | Editor de circuitos (fase 2). Publicados ahora para que ese editor los lea sin inventar colores. | ver tabla siguiente |
| `ui` (v2) | Tooltip, kbd, pestañas, barra de estado, chips, miniaturas, hover y cubo de vista | `--tooltip-bg` / `--tooltip-text`, `--kbd-bg` / `--kbd-text` / `--kbd-border`, `--tab-text` / `--tab-active-text` / `--tab-indicator`, `--status-bg`, `--chip-bg`, `--thumb-bg`, `--hover-bg`, `--viewcube-face` / `--viewcube-text` / `--viewcube-edge`, `--texture-ink` |
| `effects` (v2) | Elevación en 3 niveles y textura (las sombras llevan color, por eso viven en el tema) | `--shadow-sm`, `--shadow-md`, `--shadow-lg`, `--shadow-inset`, `--texture-opacity`, `--contact-shadow` (opacidad de la sombra de contacto en el plano 3D) |
| comunes (v2) | Sin color: en `src/styles/v2.css` | `--radius-xs` 4 · `--radius-sm` 6 · `--radius-md` 8 · `--radius-lg` 12 · `--radius-pill` 999, `--dur-fast` 120 ms, `--dur-med` 200 ms, `--ease-out`, `--resizer` |
| `fonts` | Familias autoalojadas y radio de los botones | `--font-ui`, `--font-mono`, `--radius` |
| marca | Favicon y logo en `public/brand/` (variante B «Muesca»; ver `docs/BRANDING.md`) | — |

### Tokens de circuitos (`theme.circuits`)

Pensados para protoboard, cables y simulación. Los cables (`wires` / `--wire-0`…`--wire-8`) son la paleta Okabe–Ito más la convención rojo/negro, **iguales en todos los temas**. Cada cable debe llevar además un borde de 1 px con `--circ-wire-casing` para que el amarillo y el blanco se vean sobre el papel.

| Token | CSS | Uso |
|---|---|---|
| `canvas` | `--circ-canvas` | Fondo del lienzo 2D |
| `board` | `--circ-board` | Cuerpo de la protoboard |
| `boardEdge` | `--circ-board-edge` | Canto de la protoboard |
| `hole` | `--circ-hole` | Orificios |
| `railPos` / `railNeg` | `--circ-rail-pos` / `--circ-rail-neg` | Rieles + (rojo) y − |
| `wireCasing` | `--circ-wire-casing` | Borde de cada cable |
| `select` | `--circ-select` | Selección de piezas/cables |
| `runBg` / `runText` | `--circ-run-bg` / `--circ-run-text` | Estado «simulación en marcha» |
| `stopBg` / `stopText` | `--circ-stop-bg` / `--circ-stop-text` | Estado detenido |
| `errBg` / `errText` | `--circ-err-bg` / `--circ-err-text` | Estado de error |
| `serialBg` / `serialText` / `serialMuted` | `--circ-serial-*` | Monitor serie |
| `serialHlBg` / `serialHlText` | `--circ-serial-hl-*` | Resaltado en el monitor |
| `wires[0..8]` | `--wire-0` … `--wire-8` | 0 GND negro, 1 5 V rojo, 2 naranja, 3 azul cielo, 4 verde azulado, 5 amarillo, 6 azul, 7 púrpura, 8 blanco |
| `pcb` / `silk` (v2) | `--pcb` / `--silk` | Placa propia **EV-1**: PCB y serigrafía |
| `pinPad` / `header` (v2) | `--pin-pad` / `--header` | Pads y cabezales de la placa EV-1 |
| `boardInk` / `boardMuted` (v2) | `--board-ink` / `--board-muted` | Etiquetas y numeración impresas en la protoboard |
| `wireHalo` (v2) | `--wire-halo` | Halo claro de 1 px por fuera del borde oscuro del cable (doble borde) |

En Taller de cobre, `boardEdge` es `#8c7f70` en claro y en noche (nota AA del diseño: el canto de la protoboard debe verse sobre el lienzo, ≥ 3:1). En los demás temas, los tokens v2 se derivan de los existentes (`finishPalette` en `themes.ts`), y `tests/unit/theme.test.ts` comprueba su contraste AA.

Un componente o un LED puede usar `--success` / `--danger` / `--warning` del grupo `css` para su estado encendido, y el color del cable de su red para el pin.

## Chequeo

`scripts/check-theme.mjs` recorre el árbol versionado y falla ante colores
literales fuera de `src/theme/`. Excepciones deliberadas:

- `tests/` y `e2e/`: colores que el *usuario* escribe en una prueba (por ejemplo un hex del inspector).
- `docs/` y Markdown: prosa.
- `public/brand/*.svg` (logo y favicon): deben usar únicamente colores presentes en `src/theme/`.
- `vendor/` y `public/vendor/` (medios de terceros servidos sin modificar, p. ej. los sprites de Blockly), avisos de terceros y este propio script.

Si necesitas un color nuevo, añádelo como token y úsalo por nombre o por variable CSS.
