# AI Assistant Repository Tree Index & Graph Guide

- `docs/codebase/indexes/tree-index.json` — Full nested directory & file tree (191 dirs, 1139 files, 55 docs).
- `docs/codebase/indexes/tree-graph.json` — Typed directed graph (1397 nodes, 4737 edges: `CONTAINS`, `BELONGS_TO`, `IMPORTS`, `DOCUMENTS`, `TESTS`, `CONFIGURES`).
- `docs/codebase/indexes/ai-assistant-context.json` — Compact AI-ready context pack (also synced to `src/assets/ai/repo-tree-index.json` for the built-in Angular AI Assistant).
- `docs/codebase/graphs/REPOSITORY_TREE_GRAPH.md` — Mermaid architecture & folder tree graph.

## CLI Navigation Commands
```bash
bun run index:query -- tree [prefix]
bun run index:query -- docs [term]
bun run index:query -- graph <term>
bun run index:query -- ai-context [term]
```
