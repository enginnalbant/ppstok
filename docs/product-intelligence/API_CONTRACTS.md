# Product Intelligence Engine — Versioned API Contracts

Base Path: `/api/v1/intelligence` (served by `rust/crates/product-intelligence-api`, default bind `0.0.0.0:8088`).

## Endpoints
| Method | Endpoint | Purpose | Governance / Idempotency |
| --- | --- | --- | --- |
| `POST` | `/api/v1/intelligence/analyze-product` | Runs Stages 1–5 (normalization, expressions, attributes, identity, conflict check) | Stateless + analytical cache |
| `POST` | `/api/v1/intelligence/classify-product` | Runs Stages 1–9 and returns structured `ClassificationResult` | Never mutates Core DB directly |
| `POST` | `/api/v1/intelligence/classify-batch` | Batch classification with `idempotency_key` | Returns existing job on duplicate key |
| `GET` | `/api/v1/intelligence/products/{id}/analysis` | Retrieves stored `ProductAnalysis` | Read-only |
| `GET` | `/api/v1/intelligence/products/{id}/recommendations` | Retrieves ranked `ClassificationResult` | Read-only |
| `GET` | `/api/v1/intelligence/categories/candidates` | Lists categories + duplicate similarity alerts | Read-only |
| `POST` | `/api/v1/intelligence/categories/proposals` | Submits a `PROPOSED` category mutation | Audited; never immediately active |
| `POST` | `/api/v1/intelligence/categories/{id}/approve-change` | Approves & versions category change | Requires `ADMIN` or `TAXONOMY_GOVERNOR` role |
| `POST` | `/api/v1/intelligence/categories/{id}/rollback` | Restores a prior `CategoryVersionSnapshot` | Requires `ADMIN` or `TAXONOMY_GOVERNOR` role |
| `POST` | `/api/v1/intelligence/feedback` | Records `APPROVED` / `CORRECTED` / `REJECTED` feedback | Updates Layer 1–3 verified memory |
| `GET` | `/api/v1/intelligence/learning/status` | Returns verified example counts & Ollama status | Read-only |
| `GET` | `/api/v1/intelligence/evaluation/metrics` | Returns latest `EvaluationReport` | Read-only |
| `POST` | `/api/v1/intelligence/evaluation/run` | Executes live Scenarios A–G benchmark | Audited evaluation run |

## Security Invariants
- All LLM outputs are treated as untrusted input and validated against strict Rust structs.
- No LLM-generated SQL is ever executed.
- Chain-of-thought is never exposed; responses include concise, structured `evidence` items instead.
