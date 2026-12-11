# Universal AI Bootstrap Prompt

Use this prompt in environments that do not automatically load repository instruction files (e.g., ChatGPT, JetBrains AI, standalone web sessions):

```text
Before making any changes in this repository, read AGENTS.md, AI_WORKFLOW.md, and AI_CHANGE_PROTOCOL.md.
Follow the mandatory Index-First workflow:
1. Query the Codebase Intelligence Index (`docs/codebase/indexes/` via `npm run index:query -- search|symbol|impact|db|tests <term>`).
2. Inspect the relevant Mermaid graph in `docs/codebase/graphs/`.
3. Verify exact line numbers in source files before editing.
4. Follow all layer boundaries and file-size limits enforced by `npm run check:arch`.
5. After editing, run `npm run check:all && npm run index:build && npm run index:check` and report results using the format in AI_WORKFLOW.md.
```
