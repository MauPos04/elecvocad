# Contribuir a Elecvocad

Gracias por ayudar. Reglas breves:

1. **Antes de abrir un cambio** ejecuta `npm run check` (tipos, pruebas unitarias, licencias, cumplimiento, marca y colores de tema) y, si tocas la interfaz, `npm run test:e2e`.
2. **Pruebas:** cada función nueva lleva pruebas unitarias (`tests/unit/`) y, si es interactiva, un caso e2e (`e2e/`). Si cubre un criterio de `docs/ACCEPTANCE.md`, cita su id (`F1-US-xx.y`) en el nombre de la prueba y actualiza la tabla.
3. **Dependencias:** solo licencias permisivas (MIT, ISC, BSD, Apache-2.0) en runtime. Nada GPL, AGPL, LGPL ni sin licencia. `npm run licenses` regenera `THIRD_PARTY_LICENSES` y falla si algo no está permitido.
4. **Código ajeno:** solo si su licencia es MIT/BSD/ISC/Apache-2.0, con atribución en `NOTICE`/`THIRD_PARTY_LICENSES`. Proyectos GPL/AGPL sirven solo como referencia de ideas.
5. **Marcas:** no uses nombres, recursos, iconos, fuentes, colores distintivos ni textos de otros productos. Ver `docs/COMPLIANCE.md`.
6. **Sin secretos ni datos personales** en el código o en los commits.
7. **Commits** pequeños y descriptivos (`feat: …`, `fix: …`, `docs: …`).
8. **Textos de la interfaz** en `src/ui/i18n.ts`, en español y en inglés.

Al contribuir aceptas que tu aporte se publique bajo la licencia Apache-2.0 del proyecto.
