# Codebase Intelligence & Navigation Hub

Generated at `2026-12-21T15:01:57.073Z` | Commit: `9b71e0c` | Schema: `v1.0.0`

## Quick Navigation
- [INDEX.md](./INDEX.md) — Master catalog of all generated indexes, docs, and graphs
- [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md) — Stack, scale, and language breakdown
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Layered architecture, boundaries, and runtime flow
- [MODULE_CATALOG.md](./MODULE_CATALOG.md) — Every feature and core module
- [ENGINE_CATALOG.md](./ENGINE_CATALOG.md) — Shared engines (domain, PDF, import/export, WASM)
- [API_CATALOG.md](./API_CATALOG.md) — Firestore streams, Rust WASM FFI exports, external APIs
- [DATABASE_CATALOG.md](./DATABASE_CATALOG.md) — Firestore collections, models, and consumers
- [DEPENDENCY_CATALOG.md](./DEPENDENCY_CATALOG.md) — Static/dynamic dependencies & health
- [TEST_CATALOG.md](./TEST_CATALOG.md) — Test suites, coverage mapping, and gaps
- [RUST_ARCHITECTURE.md](./RUST_ARCHITECTURE.md) — Rust crate and WebAssembly integration
- [THIRD_PARTY_INTEGRATIONS.md](./THIRD_PARTY_INTEGRATIONS.md) — External libraries & services

## CLI Search & Refresh
```bash
npm run index:build                    # Incremental index refresh
npm run index:full                     # Full deterministic rebuild
npm run index:check                    # Verify index freshness & health (CI gate)
npm run index:query -- search <term>   # Search files, symbols, modules
npm run index:query -- symbol <name>   # Exact symbol lookup with line numbers
npm run index:query -- impact <path>   # Reverse dependencies & affected tests
```
