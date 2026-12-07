# Elecvocad working loop

This repository follows a **spec-anchored hybrid**. The comparison and sources are in [RESEARCH.md](../RESEARCH.md). Standing rules are in [AGENTS.md](../AGENTS.md). Project principles are in [.specify/memory/constitution.md](../.specify/memory/constitution.md).

The method is the files and this loop, not a required CLI. The GitHub Spec Kit `specify` command and its agent skills are optional later; they are not needed to continue the work.

## What lives where

| Artifact | Role | How it is updated |
|---|---|---|
| `AGENTS.md` | Standing rules for every agent and human | Edit when a durable workflow rule changes. Never weaken a hard rule to make a task easier. |
| Thin tool files (`CLAUDE.md`, `GEMINI.md`, `.cursor/rules/`, `.github/copilot-instructions.md`) | Pointers only | Almost never; they must not restate rules. |
| `.specify/memory/constitution.md` | Non-negotiable principles | Edit rarely, in a dedicated change, with an ADR if a principle is relaxed. |
| `specs/<feature>/spec.md` | What the feature is and why (living) | Update when scope or acceptance changes. |
| `specs/<feature>/plan.md` | How it is built | Update when the design changes. |
| `specs/<feature>/tasks.md` | Ordered work and progress | Check boxes when work is done in the committed tree. Add tasks when converge-style review finds gaps. |
| `docs/ACCEPTANCE.md` and `docs/ACCEPTANCE-PHASE2.md` | Detailed criterion-by-criterion evidence | Update the row when a criterion's status or test changes. The specs summarize; these tables are the evidence. |
| `docs/decisions/` | Why a consequential choice was made (MADR) | Append a new ADR. A reversal supersedes; it does not erase. |
| `STATUS.md` | Current truth: what works, what does not | Rewrite the current-state sections. Do not append stale narrative. |
| `ROADMAP.md` | Planned work with stable IDs | Change status or add IDs; do not renumber IDs that other docs already cite. |
| `llms.txt` | Index of Markdown for agents | Update when a major doc is added or renamed. |

## Session loop

1. **Orient.** Read `AGENTS.md`, `STATUS.md`, and `ROADMAP.md`. If the work touches a decided area, read the relevant ADR in `docs/decisions/`. Open the matching `specs/*/tasks.md`.
2. **Pick one task.** Take the first unchecked, unblocked item in priority order from `ROADMAP.md` (see the "Next" section) and the feature `tasks.md`. Do not start a parallel feature unless the task list marks it `[P]` (parallel-safe) and it does not share hot files with in-flight work.
3. **Decide the ceremony.**
   - Small fix, typo, test repair, or docs typo: implement directly, then update `STATUS.md` only if user-visible state changed.
   - Work already specified: implement the task, run the checks in `AGENTS.md`, mark the checkbox, update acceptance rows if the evidence changed.
   - New capability or a scope change: update or add `spec.md` / `plan.md` / `tasks.md` first, then implement.
   - Consequential product, architecture, license, or brand choice: write an ADR *before* (or in the same change as) the implementation. Do not silently reverse an accepted ADR.
4. **Implement** only what the task asks. Stay inside the constitution. Do not add a paid service, a backend, a GPL runtime dependency, or third-party brand marks in the UI.
5. **Verify.** Run the commands in `AGENTS.md` that cover the change (`npm test` at minimum; `npm run check` before calling a feature or a release done; `npm run test:e2e` for UI flows). Fix failures before finishing.
6. **Record.** Mark tasks done only against the committed (or about-to-be-committed) tree, not against an unclean worktree. Rewrite the current-state parts of `STATUS.md`. Add or supersede ADRs if a decision was made. If you learned a durable rule, add it to `AGENTS.md` or the constitution — do not bury it in chat.
7. **Stop or continue.** If checks fail or a hard rule is in the way, stop and write the blocker in `STATUS.md`. Do not edit `AGENTS.md` or the constitution to loosen the rule.

## How a new feature is specified

When a 1.1 (or later) capability is started:

1. Create `specs/00N-short-name/` with `spec.md`, `plan.md`, and `tasks.md` (copy the shape of an existing feature folder).
2. Put user-facing behavior and testable criteria in `spec.md` (what and why). Prefer WHEN / THE SYSTEM SHALL for new lines. Keep existing F1/F2 IDs when extending those features.
3. Put stack and module design in `plan.md`. Every important technical choice should point back to a requirement or an ADR.
4. Put dependency-ordered, checkable tasks in `tasks.md`. Mark independent tasks with `[P]`.
5. Set `.specify/feature.json` to that folder while it is the active feature.
6. After implementation, leave the folder in place and keep it accurate (spec-anchored). Do not delete it after merge.

## Done means

A task is done when the code implements it, the relevant tests pass, and the checkbox and acceptance row (if any) are updated in the same change. A release is not "done" only because an agent says so: `STATUS.md` must describe the committed tree, and `npm run check` plus the relevant e2e suite must be green on that tree.
