-- =============================================================================
-- WAVE D / PAKET D2 — PERSISTENT ACTION GATEWAY & RAG AUTHZ / FRESHNESS SCHEMA
-- Isolated AI DB additive migration (zero foreign keys to Core DB).
-- =============================================================================

CREATE TABLE IF NOT EXISTS ai_gateway_approvals (
    id                 VARCHAR(64) PRIMARY KEY,
    scope_id           VARCHAR(128) NOT NULL DEFAULT 'default',
    tool_name          VARCHAR(120) NOT NULL,
    requested_by       VARCHAR(120) NOT NULL,
    requested_role     VARCHAR(40) NOT NULL,
    parameters_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
    status             VARCHAR(32) NOT NULL DEFAULT 'PENDING_APPROVAL'
                       CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'EXPIRED')),
    correlation_id     VARCHAR(128) NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    decided_at         TIMESTAMPTZ,
    decided_by         VARCHAR(120),
    decision_note      TEXT
);

CREATE INDEX IF NOT EXISTS idx_ai_gateway_approvals_scope_status
    ON ai_gateway_approvals (scope_id, status, created_at DESC);

ALTER TABLE ai_documents
    ADD COLUMN IF NOT EXISTS scope_id VARCHAR(128) NOT NULL DEFAULT 'default';

ALTER TABLE ai_documents
    ADD COLUMN IF NOT EXISTS allowed_roles TEXT[] NOT NULL
    DEFAULT ARRAY['viewer', 'operator', 'procurement_manager', 'finance_manager', 'admin'];

ALTER TABLE ai_documents
    ADD COLUMN IF NOT EXISTS source_version INTEGER NOT NULL DEFAULT 1 CHECK (source_version >= 1);

ALTER TABLE ai_documents
    ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

ALTER TABLE ai_documents
    ADD COLUMN IF NOT EXISTS is_superseded BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_ai_documents_scope_freshness
    ON ai_documents (scope_id, parse_status, is_superseded, created_at DESC);
