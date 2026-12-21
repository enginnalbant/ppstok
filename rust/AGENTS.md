# Rust Workspace Governance Guide (`rust/crates/`)

This workspace contains **10** modular Rust crates powering the ERP core, WASM engine, governance CLI, and native Axum backend services:
1. `rust/crates/siparis-domain` (`rlib`): Pure deterministic ERP domain logic (zero external deps, zero `unsafe`).
2. `rust/crates/siparis-wasm` (`cdylib` + `rlib` -> `src/assets/wasm/siparis_engine.wasm`): WebAssembly C-ABI FFI bridge.
3. `rust/crates/siparis-cli` (`bin` -> `target/release/siparis-cli`): Governance CLI (`arch-check`, `index-check`, `index-query`, `audit`).
4. `rust/crates/aisrp-core` & `rust/crates/aisrp-api`: AISRP recognition/GS1/identity/graph engine & Axum HTTP API.
5. `rust/crates/product-intelligence-core` & `rust/crates/product-intelligence-api`: Product taxonomy/classification engine & Axum HTTP API.
6. `rust/crates/graph-service`: Single-writer Rust Axum Knowledge Graph API (15 node labels, 15 rel types, monotonic `source_version`, atomic snapshots, SHA-256 topology fingerprint).
7. `rust/crates/event-worker`: Outbox envelope validator (21 event types), exponential backoff/DLQ policy, monotonic stock transition, graph projection router, crash-safe checkpointed relay & health API.
8. `rust/crates/ai-platform-api`: Rust Axum deterministic AI backend (HMAC-SHA256 Bearer auth, 15-permission RBAC matrix, 25-tool Action Gateway with durable JSONL approvals & append-only audit log, canonical RAG store, learning/QLoRA, KPI/report specs & 10-case golden evaluation harness).

## Rules
- Keep every `.rs` module `<= 200` effective lines (test files `<= 250`).
- Zero warnings under `cargo clippy --workspace --all-targets -- -D warnings`.
- Run `bun run check:rust && bun run check:arch && bun run index:build` after any Rust change.
