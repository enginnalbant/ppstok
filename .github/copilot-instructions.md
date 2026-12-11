# GitHub Copilot Instructions

Follow the centralized AI development governance in this repository:
- Primary entry point: `AGENTS.md`
- Mandatory index-first workflow: `AI_WORKFLOW.md`
- Change & synchronization protocol: `AI_CHANGE_PROTOCOL.md`
- Index policy: `AI_INDEX_POLICY.md`

Always consult `docs/codebase/indexes/` (`npm run index:query`) before editing, respect `npm run check:arch` layer/size limits (UI/utils ≤ 150L, services/logic/Rust ≤ 200L, tests ≤ 250L, extensionless TS imports, 0 cycles), and run `npm run check:all && npm run index:build && npm run index:check` after changes.
