# GEMINI.md — Gemini CLI / Antigravity / Google AI Studio Adapter

This repository uses a centralized, model-agnostic AI development governance system.

Before modifying any file, read and follow:
1. [`AGENTS.md`](./AGENTS.md) — Entry point & architecture rules
2. [`AI_WORKFLOW.md`](./AI_WORKFLOW.md) — Mandatory 10-step index-first workflow
3. [`AI_CHANGE_PROTOCOL.md`](./AI_CHANGE_PROTOCOL.md) — Impact analysis & post-task index sync

**Required before editing:** Query `docs/codebase/indexes/` via `npm run index:query -- <search|symbol|impact|db|tests> <term>` and inspect `docs/codebase/graphs/`.
**Required after editing:** Run `npm run check:all && npm run index:build && npm run index:check`.
