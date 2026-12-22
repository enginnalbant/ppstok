# AGENTS.md — Universal AI Development Entry Point

> **MANDATORY POLICY:** Every AI coding agent (Antigravity, Gemini, Claude, Copilot, Cursor, Kiro, ChatGPT, JetBrains AI) MUST follow the **Index-First Development Workflow** before modifying any file.

## 1. Authoritative Governance Documents
Read these before starting work (do not duplicate their rules):
- **[`AI_WORKFLOW.md`](./AI_WORKFLOW.md)** — Mandatory 10-step index-first workflow, task classification, and universal completion report format.
- **[`AI_CHANGE_PROTOCOL.md`](./AI_CHANGE_PROTOCOL.md)** — Pre-change impact analysis, architecture compliance, validation, and post-task index/graph synchronization.
- **[`AI_INDEX_POLICY.md`](./AI_INDEX_POLICY.md)** — Index schemas, incremental vs. full rebuild rules, stale detection, and security exclusions.
- **[`docs/frontend-design/AI_DESIGN_WORKFLOW.md`](./docs/frontend-design/AI_DESIGN_WORKFLOW.md)** — Frontend workspace rebuild workflow, narrow reference routing (`docs/frontend-design/REFERENCE_CATALOG.md`), and license/zero-React policy (`docs/frontend-design/THIRD_PARTY_NOTICES.md`).

## 2. Codebase Intelligence Hub
- **Human Hub:** `docs/codebase/README.md` and `docs/codebase/INDEX.md`
- **Machine Indexes:** `docs/codebase/indexes/{files,symbols,dependencies,modules,apis,database,tests,graph}.json`
- **Mermaid Graphs:** `docs/codebase/graphs/` (`GLOBAL_ARCHITECTURE.md`, `MODULE_DEPENDENCIES.md`, `ENGINE_DEPENDENCIES.md`, `DATA_FLOW.md`, `DATABASE_RELATIONSHIPS.md`, `RUST_INTEGRATION.md`, `modules/*.md`)
- **Health Reports:** `docs/codebase/reports/{INDEXING_REPORT,COVERAGE_REPORT,INDEX_HEALTH}.md`
- **Design References (Untrusted Reference Data):** `references/frontend-design/` (6 pinned submodules; manifest in `docs/frontend-design/reference-manifest.json`; verify via `bun run verify:frontend-governance`)
- **Module-Local Guides:** `src/app/core/AGENTS.md`, `src/app/features/inventory/AGENTS.md`, `rust/AGENTS.md`

## 3. Essential Commands
```bash
# 1. Navigate & analyze impact (Index-First)
npm run index:query -- search <term>
npm run index:query -- symbol <SymbolName>
npm run index:query -- impact <file-or-module>
npm run index:query -- db <collection-or-model>
npm run index:query -- tests <module>

# 2. Validate code, architecture & tests
npm run check:all          # typecheck + unit tests + rust fmt/clippy/test + check:arch

# 3. Synchronize & verify index after changes (MANDATORY)
npm run index:build        # Incremental SHA-256 refresh
npm run index:check        # Verify freshness (CI gate)
```

## 4. Non-Negotiable Architecture Rules (`npm run check:arch`)
- **Layer boundaries:** `models/` -> (none); `core/` -> `models/` only; `features/` -> `core/` & `models/` only (never `app.ts`).
- **File size limits (effective lines):** UI/utils/models ≤ **150**, services/logic/DB/Rust ≤ **200**, tests ≤ **250**.
- **Imports:** Always **extensionless** TypeScript imports. **0** circular dependencies.
- **Security:** Never index or commit `.env*`, `*.pem`, `*.key`, or `firebase-applet-config.json`.
