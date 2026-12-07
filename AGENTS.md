# AGENTS.md

Instructions for coding agents and humans continuing Elecvocad. This is the single source of standing rules. Tool-specific files in this repository only point here.

## Spanish (short)

Elecvocad es un simulador de circuitos con placa EV-1 y vista 3D que corre por completo en el navegador (la app abre en Circuitos; el 3D está al servicio de los circuitos): sin cuenta, sin servidor y sin enviar datos a ningún sitio. La interfaz está en español por defecto, con inglés opcional. La placa del simulador se llama EV-1; en la interfaz no aparece la marca Arduino. En la documentación sí se puede decir que es compatible con Arduino Uno, siempre con la nota de no afiliación. Las reglas largas para agentes están en inglés en el resto de este archivo.

## Project

Elecvocad is an open-source, browser-only **circuit simulator with the EV-1 board and a 3D view**. The app opens in Circuit mode; 3D serves the circuits (enclosures from box, cylinder holes and text, exported as meshes for 3D printing; a 3D circuit view is planned, see ROADMAP P-111). In the same project file users wire a breadboard and an EV-1 board (ATmega328P, pin- and sketch-compatible with Arduino Uno). Nothing leaves the browser (IndexedDB / local files).

Public repository: `github.com/<owner>/elecvocad` (push only `master`, after the checks below are green; never `--all`). Demo: GitHub Pages via `.github/workflows/pages.yml`. License: Apache-2.0. Copyright holder in `NOTICE`: "The Elecvocad Authors".

Before changing behavior, read [STATUS.md](STATUS.md), [docs/METHODOLOGY.md](docs/METHODOLOGY.md), and the relevant `specs/*/tasks.md`.

## Stack

- TypeScript, Vite, Three.js, CSS (no React).
- CSG: vendored `manifold-3d` (Apache-2.0) with `three-bvh-csg` as fallback. See ADR 0003.
- Circuits: own DC solver (modified nodal analysis, not SPICE), own Arduino-subset interpreter, `avr8js` (MIT) for user-supplied `.hex`, CodeMirror 6 (MIT), Blockly 13 (Apache-2.0) loaded on demand.
- Tests: Vitest (unit) and Playwright (e2e, Chromium). Node.js 20+.

## Commands

Verified from `package.json`. After installing Node.js 20+ and Chromium for Playwright:

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # Vitest
npm run typecheck
npx playwright install chromium   # once per machine
npm run test:e2e     # Playwright
npm run build        # tsc --noEmit && vite build → dist/
npm run preview
npm run licenses
npm run check:compliance
npm run check:brand
npm run check:theme  # no colour literals outside src/theme/
npm run check        # typecheck + unit tests + licenses + compliance + brand + theme
npm run perf:csg     # quick CSG performance smoke (also run in CI)
```

CI (`.github/workflows/ci.yml`) runs `npm run check`, the CSG smoke, the build and the Playwright suite on every push to `master` and on pull requests. To test a production build under a sub-path: `BASE_PATH=/elecvocad/ npm run build && BASE_PATH=/elecvocad/ npx vite preview`, then `SMOKE_URL=http://localhost:4173/elecvocad/ node scripts/smoke-preview.mjs`. Production builds do not expose `window.__elecvocad` / `window.__elecvocadCircuits`; the dev server (used by e2e) and builds with `VITE_TEST_HOOKS=1` do.

Before calling a feature or a release done, run `npm run check` and the e2e suite that covers the change. An optional performance e2e may be gated on `PERF=1`; do not treat a skipped perf test as a failure.

## Layout

- `src/core/` — scene model, primitives, CSG, commands, history, import/export, local library.
- `src/ui/` — editor shell, viewport, gizmos, inspector, catalogue, i18n.
- `src/circuits/` — circuit document, netlist, solver, parts, MCU interpreter and `.hex` runner, SVG workspace, Blockly, examples.
- `src/theme/` — design tokens and palettes (Taller de cobre by default); every colour lives here (`npm run check:theme`). Global styles live in `src/styles/`.
- `src/config.ts` — `APP_NAME`, `APP_ID`, `APP_VERSION` in one place.
- `tests/unit/`, `e2e/`, `scripts/` (license, compliance, brand and theme checks, README captures, production smoke test).
- `vendor/manifold-3d/` — unmodified upstream CSG engine. Do not edit.
- `docs/` — architecture, acceptance tables, compliance, firmware compile decision, theming, branding.
- `specs/` — living feature specs (this context pack).
- `docs/decisions/` — ADRs.

## Conventions

- Default UI language is Spanish; English is complete for shipped strings. Keep both in sync (`src/ui/i18n.ts`, `src/circuits/i18n.ts`).
- Units are millimetres internally; Z is up; the default workplane is XY at Z = 0.
- Prefer small, explicit TypeScript modules. Do not introduce a frontend framework.
- Git: conventional prefixes already used in history (`feat:`, `fix:`, `docs:`, `chore:`, `ui:`, `test:`). Branch from `master`. Push only `master` to the public remote, never `--all` (other local branches may exist).
- Commits in this repository must keep the generic identity already used in history (`Factory Dev <dev@example.invalid>`). Do not commit with a personal name or email. `npm run check:compliance` fails otherwise.
- New tests go next to the existing Vitest or Playwright files and use the criterion id in the title when they cover one (`F1-US-…` or `F2-US-…`).

## Hard rules

1. **License.** Apache-2.0 for this repository. Runtime dependencies may only be MIT, MIT-0, ISC, BSD-2/3-Clause, Apache-2.0, 0BSD, or CC0 (see `docs/COMPLIANCE.md`). No GPL, AGPL, or LGPL in the main repo or the production bundle. Do not vendor GCC. A full C++ toolchain, if added later, must be an optional separate package (ADR 0005).
2. **No backend and no paid cloud.** The app is a static site. User projects stay in the browser. Do not send sketches, models, or personal data to a server.
3. **Trademarks.** Do not copy code, assets, icons, fonts, colors, or text from the reference 3D editor that inspired the project; its name and its owner's name appear only in the non-affiliation notes in `README.md`. In the UI the microcontroller board is **EV-1**, never "Arduino" or "Uno". Documentation may say the EV-1 is compatible with Arduino Uno, always with the Arduino SA non-affiliation note (ADR 0004). `npm run check:brand` and `npm run check:compliance` enforce this.
4. **Secrets and people.** No API keys, tokens, `.env` files, or personal data in the tree or in git history. Do not add the project owner's private details.
5. **Product decisions already taken** are in `docs/decisions/` and `STATUS.md`. Do not silently reverse them.
6. **Do not weaken this file**, the constitution, or compliance scripts to make a change easier.
7. **Do not modify** `vendor/` except to upgrade a vendored component with its license files intact and a documented reason.

## How to pick the next task

Follow [docs/METHODOLOGY.md](docs/METHODOLOGY.md). In short: read `STATUS.md` and `ROADMAP.md`, take the first unblocked task, run the checks, mark the task done, and rewrite the current-state sections of `STATUS.md`. Scale ceremony to the work: small fixes go straight to code; new capabilities update `specs/`; consequential choices get an ADR.

## Docs map

- [STATUS.md](STATUS.md) — what works now, known gaps.
- [ROADMAP.md](ROADMAP.md) — 1.0 remaining work, 1.1 and later.
- [specs/README.md](specs/README.md) — 3D editor, circuits, design system.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md), [docs/ACCEPTANCE-PHASE2.md](docs/ACCEPTANCE-PHASE2.md), [docs/COMPLIANCE.md](docs/COMPLIANCE.md), [docs/FIRMWARE-COMPILE.md](docs/FIRMWARE-COMPILE.md).
- [docs/PHASE2-CIRCUITS.md](docs/PHASE2-CIRCUITS.md) is a historical plan. Prefer the living circuits spec and `docs/PHASE2-MILESTONES.md`, and treat stale sentences in the historical plan as outdated (see `STATUS.md`).
