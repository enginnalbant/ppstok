# Architectural Decisions (ADR Log)

## ADR-001: Hybrid Rust Core (WASM + Axum API) with Parity Browser Runtime
- **Decision**: Implement all core intelligence logic in pure Rust (`product-intelligence-core`), bind it to `siparis-wasm` for browser execution and `product-intelligence-api` (Axum + Tokio) for self-hosted HTTP deployment, and maintain a strict parity TypeScript runtime adapter (`src/app/core/product-intelligence/`) for immediate browser execution when WASM or Axum is offline.
- **Rationale**: Delivers zero-latency browser intelligence inside Aurolis while honoring the self-hosted Rust + Axum backend requirement without duplicating business logic across divergent services.

## ADR-002: Isolated AI PostgreSQL + pgvector Schema
- **Decision**: Store all analytical records, embeddings, learning memory, graph edges, proposals, snapshots, and immutable audit logs in `database/ai/002_product_intelligence_schema.sql` using logical `source_product_id` references.
- **Rationale**: Preserves Core ERP DB as the sole Source of Truth, prevents AI experimentation from corrupting operational stock cards, and ensures ERP availability during AI outages.

## ADR-003: PostgreSQL-Backed Knowledge Graph First
- **Decision**: Model the 12 Knowledge Graph relationship types in PostgreSQL (`pi_semantic_relationships`) instead of adding Neo4j.
- **Rationale**: Avoids redundant database infrastructure until real traversal workloads justify a dedicated graph database.

## ADR-004: Tiered 6-Stage Inference with Local Ollama + Deterministic Offline Fallback
- **Decision**: Resolve clear technical products deterministically in Tiers 1–4 and reserve local Ollama/`llama.cpp` (Tier 5) strictly for ambiguous or conflicting products, falling back safely to deterministic review routing when offline.
- **Rationale**: Cuts latency and compute cost while guaranteeing deterministic governance and zero unvalidated LLM mutations.

## ADR-005: Shared Platform Capability (Decoupled from Inventory)
- **Decision**: Place Angular models in `src/app/models/`, core engine/services in `src/app/core/product-intelligence/`, and the 11-section management workspace in `src/app/features/product-intelligence/`.
- **Rationale**: Complies with Aurolis layer boundaries and ensures Purchasing, Inventory, and Bulk Stock Wizard consume a reusable intelligence platform rather than embedding ad-hoc categorization logic.
