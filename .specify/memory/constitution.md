# Elecvocad constitution

Non-negotiable principles. Agents and humans check plans and changes against this file. Relaxing a principle requires an ADR and an explicit edit here.

## Product

- Elecvocad is a beginner-friendly 3D and electronics workspace that runs entirely in the browser.
- There is no account, no required server, and no paid dependency in the 1.0 product.
- One project file holds the 3D design and the circuit. The UI switches with a [3D | Circuit] control.
- The default UI language is Spanish, with English available. Ship both for user-visible strings.
- Hidden 3D objects and holes are not exported. Export of solids is a single watertight mesh.

## Quality

- Every change that can break behavior needs a test. Prefer a unit test; add or update Playwright coverage for user flows.
- A feature is not done until `npm run check` (and relevant e2e tests) pass on the tree being delivered.
- Criteria already numbered `F1-US-*` and `F2-US-*` keep those IDs in tests and acceptance tables.

## Compliance

- The license of this repository is Apache-2.0. The NOTICE copyright holder is "The Elecvocad Authors".
- Do not add GPL, AGPL, or LGPL code to this repository or to the production bundle.
- Do not include assets from the reference 3D editor that inspired the project. Name it (and its owner) only in the README non-affiliation notes.
- The simulated board is named EV-1 in the UI. "Arduino" appears in documentation only as "compatible with Arduino Uno" plus the non-affiliation note.
- No secrets, no personal data, and no non-generic author identity in git history.

## Process

- Specs in `specs/` stay living: update them when the product changes.
- Consequential decisions are ADRs. They are superseded, not silently rewritten.
- Do not weaken `AGENTS.md`, this constitution, or the compliance scripts to make a task easier.
