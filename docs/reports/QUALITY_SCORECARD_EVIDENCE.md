# PPSTOK Quality Scorecard & Implementation Evidence Report

> Generated in compliance with `Quality_Scorecard_and_Implementation_Tracking.md` (§18).
> Rule: Never mark untested runtime behavior as production-proven; distinguish verified automated gates from staging/runtime SLO drills.

## 1. Initial 12-Item Sprint Backlog Status (§18.3)

| # | Work Item | Priority | Status | Verification Evidence |
|---:|---|---|---|---|
| 1 | Approval error handling + unique IDs | P1 | **COMPLETED** | `gateway-rag-storage.utils.ts` (`crypto.randomUUID()` + `buildApprovalIdempotencyKey`), `ai-assistant.service.ts`, `ai-gateway-rag.service.ts` + `wave1-data-safety.spec.ts` |
| 2 | Graph delivery status fix | P1 | **COMPLETED** | `ai-graph-outbox.service.ts` (`remoteOk` failure propagation, `browserDeliveryEnabled=false` default) + `wave1-data-safety.spec.ts` |
| 3 | Action Gateway honest status | P1 | **COMPLETED** | `action_gateway.py` (`AUTHORIZED` vs `EXECUTED` via `executor_registry`) + `test_security_and_gateway_remediation.py` |
| 4 | Firestore relay ADR + runtime relay | P1 | **COMPLETED** | `ADR-001`, `firestore_relay.py`, `worker.py` (`--relay-firestore`) + `test_firestore_relay.py` |
| 5 | Auth dependency + server membership | P1 | **COMPLETED** | `ADR-004`, `api/auth.py` (`require_verified_principal`, 15-permission matrix), `api/main.py`, `auth.service.ts` deny-by-default + `firestore-rules-matrix.spec.ts` |
| 6 | Dockerfiles + image builds | P0 | **COMPLETED** | `services/{ai-service,graph-service,event-worker}/Dockerfile` + `.dockerignore` + pinned `requirements.txt` + `docker compose --profile ai config -q` |
| 7 | Python + Container tests in CI | P1 | **COMPLETED** | `.github/workflows/ci.yml` (`python-services` & `containers` jobs) + `package.json` (`test:python`, `verify:compose`, `verify:release`) |
| 8 | Canonical RAG API & cache boundary | P1 | **COMPLETED** | `ADR-002`, `ai-gateway-rag.service.ts` (`LOCAL_OFFLINE_CACHE` + `executedIdempotencyKeys`), `session-cleanup.utils.ts` (`siparis_ai_*` purge), 10-case `eval_harness.py` |
| 9 | Inventory reconciliation & domain authority | P1 | **COMPLETED** | `inventory-reconciliation.utils.ts` + `inventory-reconciliation.spec.ts` + `check:arch` (0 boundary/size violations) |
| 10 | Graph engine mode & observability | P2 | **COMPLETED** | `ADR-003`, `graph-service/api/main.py` (`engineMode: "ladybug" | "property_graph_fallback"`), `003_consumer_deliveries.sql` |
| 11 | Duplicate asset, backend tree & debt cleanup | P2 | **COMPLETED** | Removed 21 MB of unreferenced `public/assets/aistudio/` clutter, moved canonical CSV to `src/assets/catalog/Stok_Kategorili_Liste_f2843d45.csv` (verified HTTP 200), extracted `backend/{db,lib}` out of `src/`, split oversized Python modules, and consolidated deterministic backend services into 3 new Rust crates (`ADR-005`) |
| 12 | Staging SLOs, Emulator & E2E acceptance | P2 | **READY FOR STAGING** | Live browser audit completed on `dist/` (desktop 1440×900 & mobile 390×844) with P0/P1 UI/a11y fixes applied; staging soak, live Firebase Emulator, and container build drills remain for final production sign-off |

## 2. Automated Gate Summary

- **Architecture & Boundaries (`bun run check:arch`):** PASS — 0 modular violations, 0 boundary violations, 0 circular dependencies.
- **Python Services & Dockerfile Governance (`bun run check:python-arch`):** PASS — 53 Python files, 6 Dockerfiles (3 Python + 3 Rust), 0 size violations, 0 silent `except/pass` blocks.
- **Codebase Index (`bun run index:build && bun run index:check`):** PASS — synchronized and verified healthy.
- **TypeScript & WASM Test Suite (`bun run test:ci`):** PASS — **72/72 suites, 274/274 tests** (0 fail, 0 skipped), including `ai-backend-client.spec.ts`.
- **WASM Smoke & Benchmarks (`bun run verify:wasm`, `bun run bench:wasm`):** PASS — `siparis_engine.wasm` (284,009 bytes, `WASM_SMOKE_PASS`); measured baseline recorded in [`PERFORMANCE_BASELINE.md`](./PERFORMANCE_BASELINE.md).
- **Python Services (`bun run test:python`):** PASS — `compileall` + **17/17** tests (`ai-service` 9/9 incl. executor dispatch/rollback, `graph-service` 3/3 incl. error transparency & fallback reason, `event-worker` 5/5).
- **Rust Workspace (`cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace`):** PASS — 10 crates, 40/40 tests, 0 clippy warnings.
- **Angular Production Build (`bun run typecheck && bun run build`):** PASS — 0 TS errors, `dist/` includes `/assets/catalog/` and `/assets/wasm/siparis_engine.wasm`.
- **Docker Compose (`bun run verify:compose`):** PASS — clean config validation across `core` and `ai` profiles.

## 3. Live Runtime & Container Verification Completed
- **Live Firebase Firestore Emulator (`scripts/verify-firestore-emulator.mjs`, `firebase-tools@14.15.2` + OpenJDK 21):** **PASS (7/7)** — unauth read denied (403), membership self-escalation denied (403), cross-user write/read denied (403), own profile write/read allowed (200), unauth `integrationOutbox` write denied (403), anonymous token denied (403).
- **Live Rust Backend HTTP & Rebuild Drill:** **PASS** — `graph-service` (upsert, duplicate skip, stale `source_version` guard, deterministic rebuild fingerprint match), `event-worker` (relay `inserted:1/duplicates:1/dlq_routed:1` + DLQ inspection), `ai-platform-api` (fail-closed `401` without Bearer).
- **Live Python Docker Builds & Container Smoke:** **PASS** — caught and fixed P0 transitive dependency crash (`pydantic-ai-slim==0.1.9` + unpinned `opentelemetry-api 1.46.2` missing `_events`) by pinning `opentelemetry-api==1.31.1` in `services/ai-service/requirements.txt`.
- **1k / 10k / 50k Load Benchmark (`scripts/benchmark-load-p50-p95.mjs`):** **PASS** — 50k rows WASM p95 `< 0.5 ms`, TS reconciliation p95 `20.4 ms`, RSS `99.2 MB` ([`PERFORMANCE_BASELINE.md`](./PERFORMANCE_BASELINE.md)).
- **Mobile 390×844 Browser Re-verification:** **PASS** — compact `+ Yeni` button (`right: 368.5 <= 390`, zero clipping, zero console errors).

## 4. Remaining Production-Only Steps
1. Regenerate root `bun.lock` with Bun `1.4.5` when removing server-only Drizzle/PG/Firebase-Admin entries duplicated into isolated `backend/package.json` (kept aligned now so CI `--frozen-lockfile` stays green).
2. Run sustained multi-user staging soak with live PostgreSQL (`docker compose --profile ai up --build`) and production Firebase project credentials.
