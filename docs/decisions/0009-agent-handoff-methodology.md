---
status: accepted
date: 2026-12-07
---

# Use a spec-anchored hybrid for agent handoff


## Context and Problem Statement

The public repository must carry enough context for a coding agent or a human to continue, including the case where a preliminary push happens before every 1.0 item is finished. Several methodologies were considered (see [RESEARCH.md](../../RESEARCH.md)).

## Considered Options

* Plain `AGENTS.md` plus ADRs only
* A full GitHub Spec Kit CLI install and pipeline
* Kiro-style requirements / design / tasks as a product dependency
* BMAD Method v7 as the default toolchain
* OpenSpec or Tessl as the primary layout
* A hybrid: `AGENTS.md`, Spec Kit folders as living specs, MADR ADRs, `STATUS.md` / `ROADMAP.md`, and a written working loop

## Decision Outcome

Chosen option: "the hybrid." Daily work does not require the `specify` CLI or a BMAD install. Ceremony scales with the change. Specs stay living. The loop is defined in [docs/METHODOLOGY.md](../METHODOLOGY.md).

### Consequences

* Good, because the context pack is portable across Codex, Copilot, Cursor, Claude Code, and Gemini CLI.
* Good, because existing acceptance tables stay the evidence source instead of being regenerated.
* Neutral, because maintainers must actually update `STATUS.md` and task checkboxes, or the pack will drift — the same risk Spec Kit calls "silent divergence."

