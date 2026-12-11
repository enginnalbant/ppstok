# Master Codebase Index

## Machine-Readable Indexes (`docs/codebase/indexes/`)
- `files.json` — Complete file registry with hashes, lines, language, module, layer, symbols
- `symbols.json` — AST-extracted symbol registry with exact `start_line` / `end_line`
- `dependencies.json` — Confirmed static, runtime dynamic, and module-level dependency graph
- `modules.json` — Module boundaries, responsibilities, and file counts
- `apis.json` — Firestore data APIs, Rust WASM FFI exports, and external HTTP calls
- `database.json` — Firestore collections, TypeScript models, and read/write consumers
- `tests.json` — Unit test suites, cases, and source-to-test mapping
- `graph.json` — Programmatic nodes & edges graph

## Generated Graphs (`docs/codebase/graphs/`)
- [graphs/GLOBAL_ARCHITECTURE.md](./graphs/GLOBAL_ARCHITECTURE.md)
- [graphs/MODULE_DEPENDENCIES.md](./graphs/MODULE_DEPENDENCIES.md)
- [graphs/ENGINE_DEPENDENCIES.md](./graphs/ENGINE_DEPENDENCIES.md)
- [graphs/DATA_FLOW.md](./graphs/DATA_FLOW.md)
- [graphs/DATABASE_RELATIONSHIPS.md](./graphs/DATABASE_RELATIONSHIPS.md)
- [graphs/RUST_INTEGRATION.md](./graphs/RUST_INTEGRATION.md)
- [graphs/modules/inventory.md](./graphs/modules/inventory.md)
- [graphs/modules/orders.md](./graphs/modules/orders.md)
- [graphs/modules/purchasing.md](./graphs/modules/purchasing.md)
- [graphs/modules/cari.md](./graphs/modules/cari.md)
- [graphs/modules/fason.md](./graphs/modules/fason.md)
- [graphs/modules/islerim.md](./graphs/modules/islerim.md)
- [graphs/modules/dashboard.md](./graphs/modules/dashboard.md)
- [graphs/modules/shell.md](./graphs/modules/shell.md)

## Health & Audit Reports (`docs/codebase/reports/`)
- [INDEXING_REPORT.md](./reports/INDEXING_REPORT.md)
- [COVERAGE_REPORT.md](./reports/COVERAGE_REPORT.md)
- [INDEX_HEALTH.md](./reports/INDEX_HEALTH.md)
