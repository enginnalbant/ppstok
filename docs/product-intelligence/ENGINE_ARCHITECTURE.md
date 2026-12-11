# Product Intelligence Engine — System Architecture

## Hybrid Rust Core Strategy
A single pure-Rust core crate (`rust/crates/product-intelligence-core`) powers two deployment targets:
1. **Browser WASM Target (`siparis-wasm`)**: Exposes JSON C-ABI entrypoints (`wasm_pi_analyze_product`, `wasm_pi_classify_product`, `wasm_pi_run_evaluation`) for low-latency in-browser analysis, paired with a parity TypeScript runtime engine when native WASM rebuilds are not present.
2. **Self-Hosted HTTP Service (`product-intelligence-api`)**: Modular Tokio + Axum REST service exposing versioned `/api/v1/intelligence/*` endpoints backed by isolated PostgreSQL 16 + `pgvector` tables (`database/ai/002_product_intelligence_schema.sql`).

## 9 Logical Engine Modules
- **A. Product Understanding Engine**: Normalization, TR/EN language detection, compound expression & DIN/ISO/metric attribute extraction, canonical identity resolution, context conflict detection.
- **B. Semantic Intelligence Engine**: Deterministic cosine vector embeddings + lexical Jaccard hybrid retrieval.
- **C. Classification Engine**: Candidate ranking, hierarchy compatibility checks, confidence calibration, conflict-blocked auto-approval.
- **D. Product Family Discovery Engine**: Incremental family clustering, coherence scoring, outlier handling.
- **E. Category Intelligence Engine**: Lifecycle state machine, duplicate category detection, version snapshots, rollback.
- **F. Continuous Learning Engine**: 5-layer memory separating `VERIFIED` human decisions from `UNVERIFIED_AI`, `REJECTED`, and `EXPERIMENTAL` discoveries.
- **G. Knowledge Graph Engine**: 12 entity types and 12 typed provenance-tracked edges.
- **H. Governance Engine**: RBAC role checks, policy thresholds, preview-before-mutation, append-only audit log.
- **I. Evaluation Engine**: Human-verified benchmark dataset and Mandatory Scenarios A–G runner.

## Tiered 6-Stage Inference Strategy
1. Deterministic normalization & regex/unit extraction
2. Multilingual TR/EN terminology dictionary lookup
3. Hybrid lexical + vector semantic retrieval
4. Lightweight structural compatibility scoring
5. Local Ollama / `llama.cpp` reasoning for ambiguous/conflicting items (with deterministic offline fallback)
6. Human review queue for unresolved or conflict-blocked items
