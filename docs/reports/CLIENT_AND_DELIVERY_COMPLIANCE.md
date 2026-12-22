# Client Platform (`03-client-platform/`) & Delivery Execution (`04-delivery-execution/`) — Compliance & Risk Ledger

> Completes mapping for all **50 documents** of the PPSTOK 10/10 Development Plan.

## 1. Document Mapping

| Batch Doc | Status | Implementation / Evidence |
|---|---|---|
| `03-client-platform/01-frontend-architecture-and-state-management.md` | **VERIFIED** | Layer boundaries enforced by `check:arch` (0 violations), `TransactionalWriteState` in `offline-command-policy.utils.ts` |
| `03-client-platform/02-design-system-accessibility-and-responsive-ux.md` | **VERIFIED** | Live desktop `1440×900` & mobile `390×844` audit completed, dialog `aria-modal`/`Escape`, opaque sidebar, compact `+ Yeni` mobile header |
| `03-client-platform/03-offline-pwa-sync-and-device-capabilities.md` | **VERIFIED** | `OFFLINE_CAPABILITY_MATRIX`, `validateQueueReplayAuthorization`, `aisrp-capture-safety.utils.ts` |
| `03-client-platform/04-import-export-pdf-and-data-integrity.md` | **VERIFIED** | `parseLocalizedNumberStrict` (TR/EN), `neutralizeSpreadsheetFormula`, shared `order-math.utils.ts` |
| `03-client-platform/05-search-navigation-and-command-workflows.md` | **VERIFIED** | `sortSearchResultsByPrecedence` (`EXACT_VERIFIED_ID` > `SEMANTIC_SUGGESTION`) |
| `04-delivery-execution/01-aisrp-pr1-safe-integration-playbook.md` | **BLOCKED (branch/PDF)** | Follow playbook on clean branch once official label PDF is supplied |
| `04-delivery-execution/02-wave-task-backlog-and-dependency-map.md` | **UPDATED** | Waves 0–3 local gates green; Wave 4 device lab & Wave 7 live staging soak pending external env |
| `04-delivery-execution/03-production-acceptance-and-release-checklist.md` | **IN PROGRESS** | All automated local P0 checks green; external items listed below |
| `04-delivery-execution/04-ai-agent-implementation-protocol.md` | **VERIFIED** | Governed by root `AGENTS.md`, `AI_WORKFLOW.md`, `AI_CHANGE_PROTOCOL.md`, `index:check` |
| `04-delivery-execution/05-risk-register-and-evidence-ledger.md` | **UPDATED** | See Risk Register table below |
| `04-delivery-execution/06-tenant-isolation-and-authorization-test-matrix.md` | **VERIFIED (E2/E3)** | `client-platform-and-tenant.spec.ts` + live 7/7 Firestore Emulator rules verification |

## 2. Updated Risk Register (`R-001` – `R-010`)

| ID | Risk | Status | Evidence Level | Closure / Remaining Action |
|---|---|---|---|---|
| `R-001` | RAG durability vs ADR-002 | **MITIGATED** | E2/E3 | `services/ai-service/rag/persistence.py` + restart test (`test_rag_persistence_and_embedding.py`) |
| `R-002` | Fake semantic embedding metadata | **CLOSED (local)** | E2 | Renamed honestly to `lexical-hash-v1` / `lexical-hash` across Python, TS, UI & tests |
| `R-003` | In-memory timestamp-only relay cursor | **MITIGATED** | E2 | `004_relay_checkpoints.sql` + compound `(occurred_at, event_id)` cursor + restart/tie tests |
| `R-004` | Unauthorized legacy stock writers | **MITIGATED** | E2 | `scripts/audit-stock-writers.mjs` (0 unapproved `stokHareketleri` write sites) |
| `R-005` | Silent SQLite fallback in production | **MITIGATED** | E2 | `validate_startup()` & factories fail closed when `app_env="production"` or `AI_ALLOW_SQLITE_FALLBACK=false` |
| `R-006` | AI auth runtime wiring | **MITIGATED** | E2 | Verified principal + granular RBAC + immutable approval hash binding (`approval_hash.py`) |
| `R-007` | Graph engine fallback parity | **MITIGATED** | E3 | Explicit `engineMode`/`engine_fallback_reason` + Docker 200-upsert/100-replay soak |
| `R-008` | AISRP PR #1 diverged branch | **BLOCKED** | E0 | External rebase + real label PDF required |
| `R-009` | GitHub Actions billing/runner lock | **BLOCKED** | E0 | External account billing action required |
| `R-010` | Live Firebase staging soak & DR drill | **PARTIAL** | E3 (local Docker) | Requires staging `FIREBASE_TOKEN` & quarterly restore drill timestamps |
