-- =============================================================================
-- Migration 004: Durable Firestore -> PostgreSQL Relay Checkpoints (G-03)
-- Stores monotonic compound cursor (last_occurred_at, last_event_id) so worker
-- restarts and timestamp ties never skip or lose integration outbox events.
-- =============================================================================

CREATE TABLE IF NOT EXISTS relay_checkpoints (
    relay_name        VARCHAR(80)  PRIMARY KEY,
    last_occurred_at  TIMESTAMPTZ  NULL,
    last_event_id     VARCHAR(128) NULL,
    last_synced_at    TIMESTAMPTZ  NULL,
    total_inserted    BIGINT       NOT NULL DEFAULT 0 CHECK (total_inserted >= 0),
    total_duplicates  BIGINT       NOT NULL DEFAULT 0 CHECK (total_duplicates >= 0),
    total_dlq_routed  BIGINT       NOT NULL DEFAULT 0 CHECK (total_dlq_routed >= 0),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
