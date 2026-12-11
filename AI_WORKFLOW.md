# AI_WORKFLOW.md — Universal Index-First Development Workflow

This document defines the mandatory workflow for **all** AI-assisted development tasks regardless of model, IDE, or agent platform.

## 1. Mandatory 10-Step Index-First Sequence
Before editing any source file:
1. Read `AGENTS.md`.
2. Read this `AI_WORKFLOW.md` (and `AI_CHANGE_PROTOCOL.md` for structural/cross-module changes).
3. Classify the task (`UI/UX`, `Frontend`, `Database`, `Business Logic`, `Rust Engine`, `API`, `Infrastructure`, `Refactoring`, `Testing`, `Documentation`, `Cross-module`).
4. Query the File Index (`npm run index:query -- file <term>` or `search <term>`).
5. Query the Symbol Index (`npm run index:query -- symbol <name>`).
6. Inspect relevant architecture docs in `docs/codebase/` (e.g., `ARCHITECTURE.md`, `MODULE_CATALOG.md`, `DATABASE_CATALOG.md`).
7. Run impact analysis (`npm run index:query -- impact <file-or-module>`).
8. Inspect the relevant Mermaid graph in `docs/codebase/graphs/`.
9. Locate associated tests (`npm run index:query -- tests <module>`).
10. Verify exact line numbers directly in the target source files before editing (never blindly trust stale line numbers; if the index is stale, run `npm run index:build` first).

## 2. Scope Discipline
- Consult the index automatically without waiting for the user to ask.
- Keep edits strictly scoped to the user's request:
  - Do not turn a small bug fix into an unrelated refactoring.
  - Do not modify source code during a documentation-only or analysis-only task.
  - Before creating a new utility, service, or component, search the index for an existing reusable implementation.

## 3. Post-Task Synchronization & Validation
After implementing changes:
1. Run relevant validation (`npm run check:all` and/or `npm run build`).
2. Synchronize the Codebase Intelligence System (`npm run index:build`).
3. Validate freshness (`npm run index:check`).

## 4. Universal Task Completion Report Format
Every completed development task must report actual, verified results using these sections:
- **Implementation Summary** (what changed, key architectural decisions)
- **Modified Files** (new, modified, deleted, renamed)
- **Architecture Impact** (affected modules, engines, dependencies, API/DB impact)
- **Validation** (commands executed, tests passed/failed, build status)
- **Codebase Index Updates** (status of each index & graph; mark unaffected ones as unchanged)
- **Remaining Work** (unresolved issues, technical debt, follow-ups)
