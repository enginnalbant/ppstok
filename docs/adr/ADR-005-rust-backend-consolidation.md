# ADR-005: Rust Backend Consolidation (`graph-service`, `event-worker`, `ai-platform-api`)

- **Status:** Accepted
- **Date:** 2026-12-21
- **Scope:** `rust/crates/{graph-service,event-worker,ai-platform-api}`, `services/`.

## Context
PPSTOK previously ran pure deterministic backend services (graph storage/query, outbox envelope validation/retry/routing/stock transition, HMAC/RBAC auth, Action Gateway policy/approvals/audit, RAG chunking/filtering/retrieval, 10-category evaluation harness, learning store, and report specs) in Python FastAPI/worker scripts. Python remains valuable ONLY for external ML/SDK integrations (`pydantic-ai` LLM streaming, `firebase-admin`, optional `docling` / `ladybug`).

## Decision
Port all deterministic backend services into idiomatic, strictly modular (`<= 200` effective lines/module), tested Rust crates inside the workspace:
1. **`rust/crates/graph-service`**: Full Axum HTTP replacement for `services/graph-service/` (15 node labels, 15 rel types, monotonic `source_version`, idempotent `event_id`/`idempotency_key`, atomic snapshot persistence, deterministic FIPS 180-4 SHA-256 topology fingerprint, rebuild & integrity verification).
2. **`rust/crates/event-worker`**: Full Rust outbox engine & HTTP health/metrics service (all 21 event types, 10 aggregates, exponential backoff + DLQ classification, multi-warehouse transfer graph projection, monotonic stock transition, crash-safe checkpointed relay).
3. **`rust/crates/ai-platform-api`**: Full Axum HTTP backend for deterministic AI platform services (RFC 2104 HMAC-SHA256 Bearer auth, unified 15-permission RBAC/ABAC matrix, 25-tool Action Gateway with durable file-backed approvals & append-only audit log, executor registry, honest `AUTHORIZED` vs `EXECUTED`, canonical RAG store with version superseding & scope/role/expiry filters, learning loop & QLoRA JSONL export, KPI/PDF/Excel report specs, 10-category golden evaluation harness).
4. **Thin Python adapters (`services/`)**: Retained solely for LLM provider SDK orchestration (`pydantic-ai`), Firebase Admin SDK token/Firestore client, and optional `docling` / `ladybug` bindings. All oversized Python files are decomposed into focused single-responsibility modules.

## Consequences
- Zero runtime Python GIL overhead and strong type safety across all Core backend paths.
- Every Rust crate builds in one workspace (`cargo test --workspace`) and exposes parity HTTP contracts with existing tests.
