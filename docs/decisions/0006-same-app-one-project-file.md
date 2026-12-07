---
status: accepted
date: 2026-12-07
---

# Keep 3D and circuits in one app and one file


## Context and Problem Statement

Circuits could have been a separate route or a separate document type.

## Considered Options

* A separate path or mini-app for circuits
* The same app, with a [3D | Circuit] switch, and one project file

## Decision Outcome

Chosen option: "The same app and one project file." The top-level control switches modes. Autosave, the project library, and `.elecvocad.json` include both the 3D document and a `circuit` section.

### Consequences

* Good, because a case and its electronics travel together.
* Neutral, because the design-system work and the circuits work can land on separate branches but must integrate on `master` before release.

