# AI Assistant Repository Tree Index & Graph Guide

- `docs/codebase/indexes/tree-index.json` — Full nested directory & file tree (192 dirs, 1150 files, 57 docs).
- `docs/codebase/indexes/tree-graph.json` — Typed directed graph (1409 nodes, 4768 edges: `CONTAINS`, `BELONGS_TO`, `IMPORTS`, `DOCUMENTS`, `TESTS`, `CONFIGURES`).
- `docs/codebase/indexes/ai-assistant-context.json` — Compact AI-ready context pack (also synced to `src/assets/ai/repo-tree-index.json` for the built-in Angular AI Assistant).
- `docs/codebase/graphs/REPOSITORY_TREE_GRAPH.md` — Mermaid architecture & folder tree graph.

## CLI Navigation Commands
```bash
bun run index:query -- tree [prefix]
bun run index:query -- docs [term]
bun run index:query -- graph <term>
bun run index:query -- ai-context [term]
```
