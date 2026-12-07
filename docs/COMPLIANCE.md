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
- Autor y committer de todos los commits: `Factory Dev <dev@example.invalid>` (configurado en `.git/config` local del repo).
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
