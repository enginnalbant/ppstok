# PPSTOK 10/10 Development Plan — Gap Register & Closure Report

> Anchored to the 14 uploaded governance specifications (`MANIFEST.md`, `README.md`, `SOURCE_REFERENCES.md`, `BASELINE_EVIDENCE.md`, `01`–`10`).

## 1. Gap Status Matrix (`G-01` – `G-12`)

| ID | Priority | Specification Summary | Current Status | Evidence / Notes |
|---|---|---|---|---|
| **G-01** | P0 | Durable RAG document & chunk repository (ADR-002 alignment) | **FIXED (Verified locally)** | Added `services/ai-service/rag/persistence.py` (`SqliteRagRepository` & `PostgresRagRepository`, fail-closed when `AI_ALLOW_SQLITE_FALLBACK=false`), wired into `RagDocumentStore` in `document_engine.py`, reported as `ragPersistence` in `/api/health/ai`. Verified by `test_rag_persistence_and_embedding.py`. |
| **G-02** | P0 | Honest embedding model identity (stop claiming `elastic/multilingual-e5-small` for hash vectors) | **FIXED (Verified locally)** | Updated Python `rag/chunker.py`, TS `rag-document.engine.ts`, UI `ai-rag-panel.component.html`, `/api/health/ai`, and `phase8-9-gateway-rag.spec.ts` to report `lexical-hash-v1` / `lexical-hash` (384d). `DECLARED_SEMANTIC_MODEL` retained only as target reference. |
| **G-03** | P0/P1 | Durable Firestore relay checkpoint & compound `(occurred_at, event_id)` cursor | **FIXED (Verified locally)** | Added `database/core/004_relay_checkpoints.sql` (mounted in `docker-compose.yml`), `load_checkpoint_pg` / `save_checkpoint_pg` + strict compound cursor filtering in `services/event-worker/handlers/firestore_relay.py`, enabled `persist_checkpoint=True` in `worker.py`. Verified by `test_relay_checkpoint_persistence.py`. |
| **G-04** | P0 | Inventory legacy write-path inventory (`stokHareketleri`) | **AUDITED (Verified locally)** | Added `scripts/audit-stock-writers.mjs` enumerating every `stokHareketleri` write site across `src/app/` and failing on any unapproved writer outside the 8 allowlisted atomic/command services. |
| **G-05** | P1 | Gateway & RAG SQLite fallback must not mask failed production PostgreSQL | **MITIGATED (Verified locally)** | Both `create_gateway_repository()` and `create_rag_repository()` raise `RuntimeError` when `AI_ALLOW_SQLITE_FALLBACK=false` and PostgreSQL is unavailable; active backend is reported in `/api/health/ai`. |
| **G-06** | P1 | Graph engine fallback parity & health honesty | **MITIGATED (Verified locally)** | `graph-service` reports `engineMode`, `engine_mode`, and `engine_fallback_reason` explicitly; no silent `except/pass` (`check:python-arch`). Full 200-upsert + 100-replay idempotent soak test passed in Docker. |
| **G-07** | P1 | Draft AISRP PR #1 diverged from `main` | **BLOCKED (external branch/PDF)** | Requires manual rebase/review of PR #1 and actual label PDF coordinates. |
| **G-08** | P0 ops | GitHub Actions runner billing lock (`runner_id=0`) | **BLOCKED (external account)** | Account/billing resolution required outside repository code. |
| **G-09** | P1 | Local gates vs. live staging soak & restore drill | **PARTIAL** | Local Docker Compose AI stack soak test passed (`ai-service` 120/120, `graph-service` 160/160 + 200 upserts + 100 idempotent replays), Bun `1.4.5` lockfile regenerated cleanly; live Firebase staging soak remains blocked on staging credentials. |
| **G-10** | P1 | Cross-origin / auth / deployment contract between frontend & Python AI service | **MITIGATED (Verified locally)** | Backend enforces verified identity (`api/auth.py`) and granular RBAC (`routes_ops.py`); staging origin/TLS verification requires deployed target. |
| **G-11** | P1 | Clear mode labeling for local/demo browser persistence | **MITIGATED (Verified locally)** | Header & sidebar display `Yerel Demo Kullanıcı / Yerel Mod`. |
| **G-12** | P2 | Progressive TypeScript strictness tightening | **PLANNED (Wave 6)** | Tracked per bounded feature slice; current `typecheck` passes cleanly. |

## 2. Uploaded Specification Mapping (14 Documents)

| Uploaded Document | Area Covered | Repo Anchor / Evidence |
|---|---|---|
| `MANIFEST.md` / `README.md` | Package scope & 10/10 completion standard | This report & `docs/reports/QUALITY_SCORECARD_EVIDENCE.md` |
| `SOURCE_REFERENCES.md` / `BASELINE_EVIDENCE.md` | Commit `5dfe4ee` findings | Re-verified live against current HEAD (`G-01`..`G-04` closed locally) |
| `01-master-execution-roadmap.md` | Waves 0–7 & non-negotiable rules | Wave 0/1/2/3 P0 items applied locally |
| `02-baseline-and-gap-register.md` | `G-01`–`G-12` register | Section 1 above |
| `03-quality-bar-and-definition-of-done.md` | Evidence-backed completion | Verified via Python unittest, `audit-stock-writers.mjs`, `test:ci`, `check:arch`, `check:python-arch`, `index:check` |
| `04-target-architecture-and-runtime-topology.md` | Firestore Phase-A SoT + isolated Core/AI PG | Preserved in `docker-compose.yml` & `docs/architecture/PROJECT_STRUCTURE.md` |
| `05-domain-boundaries-and-module-ownership.md` | Layer boundaries & module limits | Enforced by `bun run check:arch` (Rust CLI) & `bun run check:python-arch` |
| `06-data-ownership-and-storage-contract.md` | Authoritative stores & non-authoritative projections | `docs/ai-bi/DATA_OWNERSHIP_MATRIX.md` & `scripts/audit-stock-writers.mjs` |
| `07-api-event-contracts-and-versioning.md` | Outbox envelopes & idempotent compound cursor | `database/core/004_relay_checkpoints.sql` & `handlers/firestore_relay.py` |
| `08-schema-migration-and-data-cutover.md` | Expand/migrate/contract | Additive SQL migrations (`004_relay_checkpoints.sql`, `rag_documents`/`rag_document_chunks`) |
| `09-security-threat-model.md` | Fail-closed auth, scope/role isolation, immutable audit | `rag/persistence.py`, `gateway/persistence.py`, `docs/security/SECURITY_SPEC.md` |
| `10-testing-validation-and-release-gates.md` | Unit/contract/governance gates | `test_rag_persistence_and_embedding.py`, `test_relay_checkpoint_persistence.py`, `bun run test:ci` |
