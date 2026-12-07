# Rendimiento: sombras de contacto (diseño v2, P0)

Las sombras de contacto (diseño v2, solo `viewport.ts`) usan:

- `shadowMap` PCF de 2048 px, una luz direccional;
- un plano receptor con `ShadowMaterial`: opacidad 0,20 en claro y 0,45 en noche, token `contactShadow`;
- los huecos y las formas transparentes no proyectan sombra.

Hay dos cambios de ingeniería respecto al parche:

1. **El mapa de sombras se recalcula solo cuando cambia la escena** (`shadowMap.autoUpdate = false`). Se actualiza en `sync`, al arrastrar con el gizmo y al cambiar de tema. Al orbitar la cámara se reutiliza, porque la luz no se mueve con la cámara.
2. **La luz principal está en (150, −50, 190)** en lugar de (110, −140, 190). Con la posición del parche, la sombra caía justo detrás de las formas vistas desde la vista inicial y no se veía. Ahora cae a la izquierda.

## Cómo se mide

`PERF=1 E2E_PORT=5189 npx playwright test perf`. Variables opcionales:

- `PERF_W` / `PERF_H` para el tamaño de ventana;
- `PERF_SIZES` para la lista de cantidades de formas.

Para cada cantidad N de formas (caja, cilindro, esfera, cono, toroide, pirámide, tubo y estrella de 12 mm, en una rejilla sobre un plano de 300 mm), `viewport.benchmark(60)` renderiza 60 fotogramas mientras gira la cámara. Cada fotograma se fuerza a terminar con una lectura de 1 px (`readPixels`), así que el tiempo incluye el trabajo de la GPU. Se descartan 3 fotogramas de calentamiento y se informa la **mediana**, que es robusta frente a la contención de CPU.

Se miden tres situaciones:

- **órbita**: sombras activas y mapa de sombras en caché (caso normal al mirar la escena);
- **edición**: sombras activas con el mapa recalculado en cada fotograma (caso de arrastrar una forma);
- **sin sombras**.

Los JSON completos están en `docs/perf/`.

## Entorno

- Chromium headless 159 con **SwiftShader**: renderizado WebGL por CPU (`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))`).
- Máquina compartida de 8 vCPU. Durante la medida la carga media era de 6 a 9, porque otros procesos estaban corriendo.
- Fecha: 2026-12-07, hacia las 03:35 (hora de Bogotá, UTC−5).

SwiftShader es un peor caso: no hay GPU. **No se ha medido en una GPU real**, ni dedicada ni integrada.

## Resultados (mediana, ms por fotograma)

### Lienzo de 960×600, dos pasadas

| Formas | Órbita con sombras | Edición con sombras | Sin sombras |
|---:|---:|---:|---:|
| 0 | 10,8 / 11,7 | 10,6 / 11,0 | 8,0 / 8,3 |
| 25 | 13,5 / 14,8 | 18,2 / 18,3 | 10,6 / 10,2 |
| 50 | 18,5 / 16,0 | 27,9 / 22,8 | 18,0 / 12,8 |
| 75 | **20,8 / 20,2** | 27,3 / 26,4 | 18,9 / 17,7 |
| 100 | **23,2 / 28,0** | 31,4 / 33,2 | 18,1 / 22,1 |
| 125 | 26,6 / 27,9 | 37,2 / 35,2 | 23,1 / 25,5 |
| 150 | 32,4 / 37,6 | 38,8 / 41,9 | 22,5 / 26,3 |
| 200 | 32,8 / 51,3 | 42,9 / 68,0 | 27,5 / 40,0 |

### Ventana de 1440×900 (la de las pruebas e2e), una pasada

| Formas | Órbita con sombras | Edición con sombras | Sin sombras |
|---:|---:|---:|---:|
| 0 | 33,9 | 35,2 | 23,6 |
| 25 | 48,7 | 52,9 | 28,7 |
| 50 | 54,0 | 60,0 | 38,2 |
| 75 | 54,5 | 71,0 | 28,5 |
| 100 | 42,5 | 53,7 | 32,9 |
| 150 | 51,4 | 61,0 | 38,2 |
| 200 | 55,0 | 71,0 | 47,3 |

## Decisión técnica: umbral N = 80

El criterio pedido es desactivar las sombras si el tiempo por fotograma supera 22 ms, es decir, si baja de unos 45 FPS.

- A **1440×900**, SwiftShader ya supera los 22 ms **sin formas y sin sombras** (23,6 ms). En ese tamaño el criterio absoluto no permite distinguir nada.
- Por eso el umbral se fija en el lienzo de **960×600**, donde la escena base sí cumple el presupuesto. Con sombras, la órbita se mantiene por debajo de 22 ms hasta **75 formas** (20,8 y 20,2 ms) y lo supera a partir de **100** (23,2 y 28,0 ms).
- **`SHADOW_MAX_SHAPES = 80`** (`src/core/perf.ts`). Por encima de 80 sólidos visibles que proyectan sombra, `shadowsAllowed()` devuelve `false` y el visor apaga el pase de sombras: `shadowMap`, `castShadow` de la luz y el plano receptor. La barra de estado muestra el chip «Sombras desactivadas», con su motivo en el tooltip.
- Al volver a 80 formas o menos, las sombras se reactivan solas.
- Hay prueba unitaria (`tests/unit/perf.test.ts`) y prueba e2e: con 200 formas las sombras quedan apagadas y el chip visible, y con 20 formas vuelven.
- Durante la edición, el recálculo del mapa ya cuesta más de 22 ms desde unas 50 formas. Se aceptó porque solo ocurre mientras se arrastra, pero hay que revisarlo cuando se mida en una GPU real.

## Pendiente

- Medir en GPU integrada y dedicada. El umbral de 80 viene de SwiftShader y probablemente es conservador.
- Opcional: un modo adaptativo que mida la duración real de los fotogramas y apague las sombras si se pasa del presupuesto. `ShadowPref` ya admite `'on'` y `'off'` forzados, pero todavía no hay interfaz para elegirlos.
