# ADR-001: Phase A Core Source of Truth (Cloud Firestore) & Event Relay Role

- **Status:** Accepted
- **Date:** 2026-12-21
- **Scope:** Core ERP (`stoklar`, `stockItems`, `inventoryLedger`, `stockReceipts`, `inventoryCounters`, `integrationOutbox`) and Event Worker (`services/event-worker`).

## Context
PPSTOK has both Cloud Firestore (used by the Angular ERP client) and PostgreSQL (`core-postgres`, `ai-postgres`) in `docker-compose.yml`. Without an explicit authority boundary, services risk dual-writing or treating PostgreSQL as a competing source of truth.

## Decision
1. **Cloud Firestore remains the sole Phase A Core Source of Truth** for ERP business entities and inventory state.
2. **Core PostgreSQL (`core-postgres`) acts strictly as an Event Relay & Derived Projection Store** in Phase A (`integration_outbox`, `integration_outbox_dlq`, `outbox_consumer_receipts`, `stock_projection_state`).
3. **Firestore-to-PostgreSQL Relay (`FirestoreOutboxRelay`)** is the single authorized bridge that reads Firestore `integrationOutbox` documents via checkpoint/cursor, validates envelopes with `normalize_outbox_envelope()`, and inserts idempotently into PostgreSQL via `ingest_firestore_outbox_batch()`.
4. **Phase B Cutover Rule:** Promoting PostgreSQL to Core Source of Truth is forbidden without a dedicated Phase B Cutover ADR containing dual-read parity evidence, migration scripts, reconciliation checks, and a rollback plan.
5. **Core Resilience:** Core ERP workflows must continue functioning when `ai-service`, `graph-service`, `event-worker`, or PostgreSQL are offline.

## Consequences
- No browser-side worker may mark Firestore outbox events as `PUBLISHED` without remote acknowledgment; server-side `event-worker` owns production delivery receipts.
- Append-only collections (`inventoryLedger`, `integrationOutbox`, `ai_audit_logs`) are never mutated or deleted to fix errors; compensating entries are required.
