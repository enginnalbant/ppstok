# AI Assistant Repository Tree Index & Graph Guide

- `docs/codebase/indexes/tree-index.json` — Full nested directory & file tree (703 dirs, 4382 files, 592 docs).
- `docs/codebase/indexes/tree-graph.json` — Typed directed graph (5159 nodes, 11782 edges: `CONTAINS`, `BELONGS_TO`, `IMPORTS`, `DOCUMENTS`, `REFERENCES`, `TESTS`, `CONFIGURES`).
- `docs/codebase/indexes/ai-assistant-context.json` — Complete AI context pack; first-party subset synced to `src/assets/ai/repo-tree-index.json` for the built-in Angular AI Assistant.
- `docs/codebase/graphs/REPOSITORY_TREE_GRAPH.md` — Mermaid architecture & folder tree graph.

## CLI Navigation Commands
```bash
bun run index:query -- tree [prefix]
bun run index:query -- docs [term]
bun run index:query -- graph <term>
bun run index:query -- ai-context [term]
```
