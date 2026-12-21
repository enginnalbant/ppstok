# Runbook: Outbox Delivery, DLQ Replay & Disaster Recovery

> Covers Guide 03 (Data Integrity & Event Sync) and Guide 07 (Deployment & DevOps).

## 1. Delivery Ownership (ADR-001)
- **Core SoT:** Cloud Firestore (`integrationOutbox`).
- **Relay:** `services/event-worker/handlers/firestore_relay.py` (`FirestoreOutboxRelay`, enabled via `--relay-firestore` or `FIRESTORE_RELAY_ENABLED=true`).
- **Delivery Worker:** `services/event-worker/worker.py` polls PostgreSQL `integration_outbox` / `consumer_deliveries` with `FOR UPDATE SKIP LOCKED`, applies monotonic stock projections, dispatches Graph upserts, and logs immutable `ai_audit_logs`.
- **Browser UI (`AiGraphOutboxService`):** Read-only by default (`browserDeliveryEnabled = false`); never marks remote failures as `PUBLISHED`.

## 2. Inspecting & Replaying Dead-Letter Events (`integration_outbox_dlq`)
1. Inspect dead-lettered events in `core-postgres`:
   ```sql
   SELECT event_id, event_type, failure_category, attempt_count, last_error, failed_at
   FROM integration_outbox_dlq
   ORDER BY failed_at DESC LIMIT 50;
   ```
2. Verify root cause (e.g., transient Graph outage vs. malformed payload). Never delete DLQ history.
3. To replay a repaired transient failure, reset `processing_status = 'PENDING'` and `next_attempt_at = NOW()` with an operator audit note, then run `python worker.py --once`.

## 3. Graph Rebuild Procedure
- Graph projections are fully rebuildable from Core ERP records:
  - Check health and engine mode: `GET /api/health/graph` (verifies `engineMode: "ladybug" | "property_graph_fallback"`).
  - Trigger full rebuild: `POST /api/graph/rebuild` and verify integrity with `GET /api/graph/verify`.

## 4. Backup, Restore & RPO/RTO Targets
- **Core Firestore:** Scheduled automated exports to GCS; RPO ≤ 15 min, RTO ≤ 60 min.
- **Core/AI PostgreSQL:** `pg_dump --format=custom` per isolated database (`siparis_core`, `siparis_ai`); test restore into staging container before major migrations.
- **Core-Only Resilience:** If `ai-service`, `graph-service`, `event-worker`, or PostgreSQL fail, Core ERP Firestore workflows continue uninterrupted.
