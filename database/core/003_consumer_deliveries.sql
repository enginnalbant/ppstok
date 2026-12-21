-- =============================================================================
-- Migration 003: Per-Consumer Outbox Delivery State & Lease Tracking (Wave 3)
-- Separates immutable event envelopes (`integration_outbox`) from per-consumer
-- delivery lifecycles (`consumer_deliveries`) so Graph, AI Audit, Search, and
-- Analytics consumers succeed, retry, or dead-letter independently.
-- =============================================================================

CREATE TABLE IF NOT EXISTS consumer_deliveries (
    consumer_name     VARCHAR(80)  NOT NULL,
    event_id          VARCHAR(128) NOT NULL,
    idempotency_key   VARCHAR(160) NOT NULL,
    status            VARCHAR(24)  NOT NULL DEFAULT 'PENDING'
                      CHECK (status IN ('PENDING', 'PROCESSING', 'DELIVERED', 'FAILED', 'DEAD_LETTER')),
    attempt_count     INTEGER      NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    next_attempt_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    lease_owner       VARCHAR(128) NULL,
    lease_expires_at  TIMESTAMPTZ  NULL,
    delivered_at      TIMESTAMPTZ  NULL,
    last_error        TEXT         NULL,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    PRIMARY KEY (consumer_name, event_id),
    UNIQUE (consumer_name, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_consumer_deliveries_due
    ON consumer_deliveries (consumer_name, status, next_attempt_at)
    WHERE status IN ('PENDING', 'FAILED');

CREATE INDEX IF NOT EXISTS idx_consumer_deliveries_lease
    ON consumer_deliveries (lease_expires_at)
    WHERE status = 'PROCESSING';

CREATE TABLE IF NOT EXISTS schema_migrations (
    version           VARCHAR(64)  PRIMARY KEY,
    checksum_sha256   VARCHAR(64)  NOT NULL,
    applied_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
