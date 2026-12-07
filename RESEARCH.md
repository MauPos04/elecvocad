# Research: agent-continuable repositories and methodologies (2026)

A short note on current practices for making a repository usable by coding agents (Codex, Claude Code, Cursor, Copilot, Gemini CLI, and others) and by humans who pick up the work later. Written 2026-12-07. This is research, not a product spec.

## 1. Instruction files: one source, thin adapters

[AGENTS.md](https://agents.md/) is a plain Markdown file at the repository root. It is stewarded by the Agentic AI Foundation under the Linux Foundation. There is no required schema. Typical sections are project overview, exact build and test commands, layout, conventions, and boundaries ([Addy Osmani, lesson 15](https://addyosmani.com/agents/15-agents-md/); official site). Nested `AGENTS.md` files are for monorepos; the closest file to the work wins, and a user prompt overrides everything.

Tool-specific files still exist:

| Tool | Native file | How to avoid drift |
|---|---|---|
| OpenAI Codex | `AGENTS.md` | Native |
| GitHub Copilot | `.github/copilot-instructions.md` and `AGENTS.md` | Pointer file; optional path-scoped `.github/instructions/*.instructions.md` ([VS Code custom instructions reference](https://code.visualstudio.com/docs/agents/reference/custom-instructions-reference)) |
| Cursor | `.cursor/rules/*.mdc` and `AGENTS.md` | Thin always-on rule that points at `AGENTS.md` |
| Claude Code | `CLAUDE.md` (falls back to `AGENTS.md` only if `CLAUDE.md` is absent) | `CLAUDE.md` should import `@AGENTS.md` rather than copy the rules ([AgentAtlas guide](https://agentatlas.dev/guides/rules-instruction-files-ai-coding-agents/), [Agents Playbook](https://playbook.agentskit.io/docs/pillars/ai-collaboration/agent-compatibility-pattern)) |
| Gemini CLI | `GEMINI.md` | Import `@AGENTS.md` and/or set `context.fileName` in `.gemini/settings.json` ([agents.md FAQ](https://agents.md/)) |

**Practice:** keep standing rules in one `AGENTS.md`. Other files are pointers. Duplicated copies drift ([example discussion](https://github.com/Vedoma/sdd-starter/pull/31)). Keep `AGENTS.md` specific and reasonably short; treat it as living documentation and do not let agents weaken its rules to make work easier ([The New Stack on instruction-file edits, Dec 2026](https://thenewstack.io/agents-md-instruction-files/)).

## 2. Spec-driven development

Birgitta Böckeler distinguishes three levels ([Martin Fowler / Thoughtworks, 2025](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)):

1. **Spec-first** — write a spec, then implement with an agent.
2. **Spec-anchored** — keep and update the spec after the work ships.
3. **Spec-as-source** — humans edit only the spec; code is generated.

Elecvocad already has handwritten TypeScript and detailed acceptance tables. Spec-as-source is not a fit. Spec-anchored is.

### GitHub Spec Kit

Official docs: [Spec Kit](https://github.github.io/spec-kit/), [cheat sheet](https://github.github.io/spec-kit/cheat-sheet.html), [quickstart](https://github.github.io/spec-kit/quickstart.html). Layout after a feature exists:

- `.specify/memory/constitution.md` — standing principles.
- `.specify/feature.json` — which feature is active (changing a Git branch does not change it).
- `specs/<feature>/spec.md` — what and why, not the stack.
- `specs/<feature>/plan.md` — technical design.
- `specs/<feature>/tasks.md` — ordered work and progress.
- Optional `checklists/`, `research.md`, `data-model.md`, `contracts/`.

The agent skills run Specify → Plan → Tasks → Implement → Converge. Converge appends missing tasks until the code matches the spec. The toolkit does not force one maintenance strategy after delivery; silent divergence is the main risk.

### Kiro specs

[Feature specs](https://kiro.dev/docs/specs/feature-specs/) use three files: `requirements.md` (often in [EARS](https://en.wikipedia.org/wiki/Easy_Approach_to_Requirements_Syntax) form: WHEN / THE SYSTEM SHALL), `design.md`, and `tasks.md`. Requirements-first or design-first variants exist. The pattern is the same three artifacts under different names. Kiro is a product; the file pattern is reusable without it.

### OpenSpec and Tessl (other strong options)

[OpenSpec](https://www.specsgraph.io/blog/spec-driven-development-tools) is aimed at existing codebases: in-flight work lives in change folders, and archiving a change merges it into a standing spec so the spec stays current. [Tessl](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) can treat the spec as the source, with tests linked from requirements. A November 2026 field map is at [Interlusion](https://interlusion.dev/en/blog/spec-driven-development-a-map-of-the-field/).

## 3. BMAD Method

[BMad Method v7](https://docs.bmad-method.org/) ([GitHub](https://github.com/bmad-code-org/BMAD-METHOD/)) is an agile, skill-based system for AI-driven development. A coordinator agent routes work. Small changes go straight to a build skill. Larger work is written down as initiatives, architecture, UX, and tickets (epics and stories as Markdown). Specialist personas cover analysis, product, UX, architecture, and development. It installs into the project (`npx bmad-method`), uses the open Agent Skills format, and is MIT licensed. v7.2 (2026-12-03) emphasizes EARS-style technical specs and traceability.

It is powerful, and also heavy: an installer, a `_bmad/` tree, named specialist agents, and a ticket store. It is a good fit for a greenfield program or a team that wants that orchestration. It is more ceremony than this repository needs as its default loop.

## 4. ADRs, status, handoff, and llms.txt

- **ADRs.** [Markdown Architectural Decision Records (MADR)](https://adr.github.io/madr/) in `docs/decisions/NNNN-title.md`. Record context, options, outcome, and consequences. A reversal gets a new ADR that supersedes the old one; history is not erased.
- **Current truth vs history.** Rewrite a short `STATUS.md` (or `docs/HANDOFF.md`) so it always describes the repo as it is. Append `docs/decisions/` and keep stable IDs in `ROADMAP.md`. This split is described in templates such as [the-manifold](https://github.com/aedmark/the-manifold) and [agent-repo-template](https://github.com/Bogdan-67/agent-repo-template).
- **llms.txt.** [llmstxt.org](https://llmstxt.org/) (v2.1) is a small Markdown index: an H1, a blockquote summary, then H2 sections with links to other Markdown files. Useful at the repo root and later on a docs site (for example GitHub Pages).

## 5. Methodology comparison

| Approach | What it optimizes for | Cost in this repo | Fit |
|---|---|---|---|
| Plain `AGENTS.md` + ADRs | Standing rules and why decisions were made | Low | Necessary, not sufficient: 152 + 104 acceptance criteria and a 1.1 backlog would not live comfortably in one instruction file |
| GitHub Spec Kit (full CLI and skills) | Rigorous specify → plan → tasks → implement → converge | Medium-high: extra Markdown, a CLI, risk of duplicating existing `docs/ACCEPTANCE*.md` | Strong *layout*; a full re-run of the pipeline on an already-built product is more noise than help |
| Kiro-style `requirements` / `design` / `tasks` | Three artifacts and EARS wording | Low if used as a pattern only | Same three artifacts as Spec Kit under different names; do not depend on the Kiro product |
| BMAD Method v7 | Facilitated thinking, scaled ceremony, tickets and specialist skills | High: installer and ongoing module surface | Useful ideas (scale ceremony; a person confirms release); not the default toolchain |
| OpenSpec | Living specs via change deltas on brownfield code | Medium: a second layout (`openspec/`) | Excellent maintenance idea; rejected as the primary layout because this repo standardizes on Spec Kit's `specs/` folders |
| Tessl spec-as-source | Spec is the only human-edited artifact | High process change | Rejected: the codebase is already handwritten and will stay that way |

## 6. Recommendation for Elecvocad

Adopt a **spec-anchored hybrid**, documented in `docs/METHODOLOGY.md`:

1. **`AGENTS.md` is the only standing instruction file**, with thin pointers for other tools.
2. **Use the Spec Kit folder layout** (`specs/<nnn>-<name>/{spec,plan,tasks}.md` plus `.specify/memory/constitution.md`) and keep those specs **living**. Do not require the `specify` CLI for daily work. It remains optional later.
3. **Write ADRs** in `docs/decisions/` for consequential choices. Do not silently reverse them.
4. **Rewrite `STATUS.md`** when the current state changes. **Append `ROADMAP.md`** with stable IDs.
5. **Scale the ceremony** (from BMAD): a typo or a failing test goes straight to a fix; a new capability gets or updates a spec; a product or architecture change gets an ADR.
6. **Write new acceptance lines in a testable WHEN / SHALL style** (from Kiro / EARS). Existing F1/F2 IDs stay as they are.
7. After a change ships, **update the standing spec and task checkboxes** (the OpenSpec idea, without OpenSpec's folders).

Why this mix: the project is a mid-flight, browser-only TypeScript app with existing acceptance maps. Agents and humans need a portable context pack that will still work if a session ends early, including an early public push. A full BMAD or Spec Kit install would add overlapping documents and tool lock-in without making the next merge or the 1.1 backlog clearer.
