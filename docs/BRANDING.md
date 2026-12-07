# Marca de Elecvocad

Toda la identidad visual (logo y favicon) está en **un solo sitio**:
`public/brand/`. La interfaz y `index.html` leen esas rutas a través de
`src/brand.ts`. No hay un logo dibujado en el código.

El juego actual es la variante B «Muesca» (decisión del responsable del
proyecto, 2026-12-07). Para cambiar de identidad basta con sustituir los
archivos.

## Cómo cambiar el logo (sin tocar código)

Copia los archivos nuevos encima de estos nombres, con el mismo formato:

| Archivo | Qué es | Uso |
|---|---|---|
| `public/brand/logo.svg` | Wordmark horizontal (fondo transparente) | Cabecera sobre chrome claro, README, documentos |
| `public/brand/logo-dark.svg` | El mismo wordmark, tinta para fondos oscuros | Cabecera cuando el esquema es oscuro |
| `public/brand/icon.svg` | Icono (64 px o más) | Avatar, tarjetas, atajos |
| `public/brand/favicon.svg` | Icono simplificado (16–32 px) | Favicon SVG |
| `public/brand/favicon-32.png` | PNG 32×32 | Respaldo del favicon |
| `public/brand/favicon.ico` | ICO con 16, 32 y 48 px | Navegadores antiguos |
| `public/brand/apple-touch-icon.png` | PNG 180×180, a sangre (iOS redondea las esquinas) | Pantalla de inicio de iOS |

No renombres los archivos, no cambies las rutas en `src/brand.ts` ni en
`index.html`, y no dejes copias sueltas en `public/`. Si el logo tiene
versión clara y oscura distintas, respeta esa pareja; si es monocromo, puedes
poner el mismo arte en `logo.svg` y `logo-dark.svg` con la tinta que corresponda.

Recomendaciones:

- SVG sin scripts, sin fuentes incrustadas que disparen peticiones de red, y
  sin imágenes o `href` externos. El chequeo `npm run check:theme` exige que
  los colores de estos SVG existan en `src/theme/`.
- Wordmark: deja un espacio de respeto y un ancho mínimo cómodo en cabecera
  (~120 px). El CSS de `.brand-logo` ya fija la altura a 32 px y
  `min-width: 120px`.
- Favicon: prueba a 16 y 32 px. El icono a sangre para Apple no lleva esquinas
  redondeadas en el PNG.

Después de copiar, un recargado de la app basta. No hace falta un commit de
código ni regenerar tokens.

## Logo actual: variante B «Muesca» (2026-12-07)

El responsable del proyecto eligió la variante B «Muesca»: un cubo de cobre con una
muesca en la esquina (resta booleana) de la que sale una pista con quiebre a
45° hasta un pad cuadrado con corchetes azul tinta de selección. El kit completo
está en `public/brand/` con los nombres de la tabla de arriba:

- `logo.svg` y `logo-dark.svg` (348×92): wordmark «Elecvocad» en trazos junto al
  icono; `logo-dark.svg` lleva la tinta clara para el esquema noche.
- `icon.svg` (64), `favicon.svg` (32), `favicon-32.png`, `favicon.ico`
  (16/32/48) y `apple-touch-icon.png` (180×180).

Auditoría al integrarlo: sin `<script>`, sin `<image>`, sin `<text>` (texto en
trazos), sin manejadores `on*`, sin `href`/`url()` ni referencias externas (el
único `http://` es el `xmlns` del SVG) y todos los colores están en `src/theme/`
(`npm run check:theme`). `index.html` enlaza `favicon.ico`, `favicon.svg`,
`favicon-32.png` y `apple-touch-icon.png`; la cabecera elige `logo.svg` o
`logo-dark.svg` según el esquema.

Se hizo un chequeo visual contra otras marcas (no es una búsqueda de marca
registrada). Si se quisiera registrar el nombre o el logo, falta la búsqueda en
SIC/USPTO/WIPO.
