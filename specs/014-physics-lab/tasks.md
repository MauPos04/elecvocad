# Physics lab — tasks

Checkbox state is relative to `feature/v1.11.0-physics` (1.11.0, 2026-12-07).

- [x] Spec, plan, ADR 0021 (Rapier, Apache-2.0, loaded on demand; P-305 changed only for physics) and ADR 0022 (boards evaluated, none delivered)
- [x] Data model, validation and project section `physics`
- [x] Engine run: materials, convex hulls and exact fixed shapes, hinge with motor, fixed joint, spring, notes, time limit
- [x] Panel: settings, per-shape physics with mass, joints from the selection, run, play, scrub, paths, apply as one undo step, CSV
- [x] Example «Laboratorio de física»; `PHYS_COLORS`; ES/EN texts
- [x] Late registration of project sections (fixes `blocks3d` lost on reload)
- [x] Unit tests (`tests/unit/physics111.test.ts`) and e2e (`e2e/physics111.spec.ts`); production check with the strict CSP; measurements
- [x] Docs: acceptance rows F1-US-59 … F1-US-65, COMPLIANCE register, ARCHITECTURE, CHANGELOG, STATUS, ROADMAP (P-305, P-309, P-310, P-311), README (EN/ES), llms.txt, specs index
- [ ] Left out: micro:bit-type board (P-309), Wi-Fi board (P-310), soft bodies, rolling resistance, concave moving bodies, joint limits, slider joints, forces during the run, runs over 20 s, link to the circuit simulation (P-311)
