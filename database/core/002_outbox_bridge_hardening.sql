-- =============================================================================
-- WAVE D / PAKET D1 — FIRESTORE -> POSTGRESQL OUTBOX BRIDGE & WORKER HARDENING
-- Adds:
--   1. Versioned event envelope (`event_version`) & exponential backoff column
--      (`next_attempt_at`) on `integration_outbox`.
--   2. Consumer idempotency receipts (`outbox_consumer_receipts`).
--   3. Monotonic stock projection read-model (`stock_projection_state`).
--   4. Structured Dead-Letter Queue (`integration_outbox_dlq`) preserving full
--      event history without deletion.
-- =============================================================================

ALTER TABLE integration_outbox
    ADD COLUMN IF NOT EXISTS event_version INTEGER NOT NULL DEFAULT 1 CHECK (event_version >= 1);

ALTER TABLE integration_outbox
    ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_outbox_retry_due
    ON integration_outbox (processing_status, next_attempt_at ASC, occurred_at ASC)
    WHERE processing_status IN ('PENDING', 'FAILED');

CREATE TABLE IF NOT EXISTS outbox_consumer_receipts (
    consumer_name     VARCHAR(80) NOT NULL,
    event_id          VARCHAR(128) NOT NULL,
    idempotency_key   VARCHAR(160) NOT NULL,
    event_version     INTEGER NOT NULL DEFAULT 1 CHECK (event_version >= 1),
    event_type        VARCHAR(64) NOT NULL,
    aggregate_type    VARCHAR(64) NOT NULL,
    aggregate_id      VARCHAR(128) NOT NULL,
    source_version    INTEGER NOT NULL CHECK (source_version >= 1),
    outcome           VARCHAR(32) NOT NULL CHECK (outcome IN ('APPLIED', 'STALE_VERSION_SKIPPED')),
    processed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (consumer_name, event_id),
    UNIQUE (consumer_name, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_consumer_receipts_agg
    ON outbox_consumer_receipts (consumer_name, aggregate_type, aggregate_id, source_version DESC);

CREATE TABLE IF NOT EXISTS stock_projection_state (
    inventory_scope_id  VARCHAR(128) NOT NULL,
    part_id             VARCHAR(128) NOT NULL,
    product_code        VARCHAR(128) NOT NULL,
    last_source_version INTEGER NOT NULL CHECK (last_source_version >= 1),
    last_event_id       VARCHAR(128) NOT NULL,
    projected_qty       NUMERIC(18,4) NOT NULL DEFAULT 0,
    reserved_qty        NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
    last_warehouse_id   VARCHAR(128),
    last_location_id    VARCHAR(128),
    last_movement_type  VARCHAR(64) NOT NULL,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (inventory_scope_id, part_id)
);

CREATE TABLE IF NOT EXISTS integration_outbox_dlq (
    event_id          VARCHAR(128) PRIMARY KEY,
    event_version     INTEGER NOT NULL DEFAULT 1 CHECK (event_version >= 1),
    event_type        VARCHAR(64) NOT NULL,
    aggregate_type    VARCHAR(64) NOT NULL,
    aggregate_id      VARCHAR(128) NOT NULL,
    source_version    INTEGER NOT NULL DEFAULT 1 CHECK (source_version >= 1),
    idempotency_key   VARCHAR(160) NOT NULL,
    correlation_id    VARCHAR(128) NOT NULL,
    actor             VARCHAR(120) NOT NULL,
    payload           JSONB NOT NULL,
    attempt_count     INTEGER NOT NULL CHECK (attempt_count >= 1),
    failure_category  VARCHAR(40) NOT NULL CHECK (failure_category IN ('PERMANENT_VALIDATION', 'RETRY_EXHAUSTED')),
    last_error        VARCHAR(500) NOT NULL,
    failed_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    replayed_at       TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_outbox_dlq_category_time
    ON integration_outbox_dlq (failure_category, failed_at DESC);
