# Module Ownership Catalogue & Technical Debt Simplification Register

> Covers Guide 01 (Architecture), Guide 05 (Simplification), and Guide 08 (Documentation).

## 1. Bounded Context Ownership

| Subsystem | Path | Authoritative Data | Status |
|---|---|---|---|
| Core ERP Domain | `src/app/core/domain/` | Pure commands (`receive`, `lifecycle`, `reverse`, `reconciliation`) | VERIFIED |
| Core Firestore Adapters | `src/app/core/database/` | `stoklar`, `stockItems`, `inventoryLedger`, `stockReceipts`, `inventoryCounters` | VERIFIED |
| Outbox Producer | `src/app/core/outbox/` | `integrationOutbox` (Firestore Phase A SoT) | VERIFIED |
| Rust/WASM Engine | `rust/` | Pure deterministic math, reconciliation & architecture CLI | VERIFIED |
| Event Worker & Relay | `services/event-worker/` | `integration_outbox`, `consumer_deliveries`, `integration_outbox_dlq`, `stock_projection_state` | VERIFIED |
| AI & Canonical RAG API | `services/ai-service/` | `ai_audit_logs`, `ai_action_approvals`, `rag_documents`, `rag_chunks`, learning/eval | VERIFIED |
| Knowledge Graph API | `services/graph-service/` | Rebuildable graph projection (`ladybug` or `property_graph_fallback`) | VERIFIED |

## 2. Simplification Decision Table (Simplification Guide §14.7)

| Candidate | Purpose | Runtime Caller | Data Owner | Duplicate? | Removal Risk | Decision |
|---|---|---|---|---|---|---|
| `AiGatewayRagService` `localStorage` | Offline demo cache & UI preview | `ai-assistant` feature | Non-authoritative browser cache | Yes (`RagDocumentStore` in Python) | Low (offline demo) | **Keep as explicit non-authoritative cache (`LOCAL_OFFLINE_CACHE`), purge on sign-out** |
| `AiGraphOutboxService` browser push | Local dev graph sync | `ai-assistant` UI | None (read-only by default) | Yes (`event-worker`) | None when gated | **Gated behind `browserDeliveryEnabled=false`; server `event-worker` is sole prod owner** |
| Legacy `stokHareketleri` writes | Pre-ledger movement history | `stock-movements.service.ts` | Legacy collection | Yes (`inventoryLedger`) | Medium until migration verified | **Defer removal; keep read-only after migration & reconciliation evidence** |
| `backend/db/*` & `backend/lib/*` & `drizzle/` | Future Phase B Core PG schema & admin helper | Isolated outside Angular `src/` | Not bundled in Angular browser runtime | No (Phase B prep) | Low | **Moved out of `src/` into `backend/`; activate only via Phase B Cutover ADR** |
