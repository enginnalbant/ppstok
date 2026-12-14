-- ============================================================================
-- AISRP (Aurolis Intelligent Scan & Recognition Platform) PostgreSQL Schema
-- Migration: 20261214_001_aisrp_schema.sql
-- Purpose  : Multi-layer product identification, knowledge graph, immutable
--            scan session audit log, feedback learning, model registry, and
--            transactional outbox referencing existing products/inventory
--            records without duplicating stock balances.
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Product Identifier Registry (EAN, UPC, GTIN, SKU, MPN, QR, Internal, etc.)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_identifiers (
    id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    tenant_id           TEXT NOT NULL,
    product_id          TEXT NOT NULL,
    scheme              TEXT NOT NULL CHECK (scheme IN (
                            'EAN', 'UPC', 'GTIN', 'SKU', 'MPN',
                            'QR', 'INTERNAL', 'ALIAS', 'HISTORICAL', 'PACKAGING'
                        )),
    raw_value           TEXT NOT NULL,
    canonical_value     TEXT NOT NULL,
    source              TEXT NOT NULL DEFAULT 'manual',
    verification_status TEXT NOT NULL DEFAULT 'pending'
                        CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    is_primary          BOOLEAN NOT NULL DEFAULT FALSE,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_product_identifier
    ON product_identifiers (tenant_id, scheme, canonical_value)
    WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_product_identifiers_lookup
    ON product_identifiers (tenant_id, canonical_value)
    WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_product_identifiers_product
    ON product_identifiers (tenant_id, product_id);

-- ----------------------------------------------------------------------------
-- 2. Product Aliases & Historical / Vernacular Names (Trigram + Full-Text GIN)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_aliases (
    id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    tenant_id           TEXT NOT NULL,
    product_id          TEXT NOT NULL,
    alias_text          TEXT NOT NULL,
    normalized_alias    TEXT NOT NULL,
    language_code       TEXT NOT NULL DEFAULT 'tr',
    source              TEXT NOT NULL DEFAULT 'manual',
    verification_status TEXT NOT NULL DEFAULT 'pending'
                        CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    usage_count         INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, product_id, normalized_alias)
);

CREATE INDEX IF NOT EXISTS idx_product_aliases_trgm
    ON product_aliases USING GIN (normalized_alias gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_product_aliases_fts
    ON product_aliases USING GIN (to_tsvector('simple', normalized_alias));

CREATE INDEX IF NOT EXISTS idx_product_aliases_tenant_product
    ON product_aliases (tenant_id, product_id);

-- ----------------------------------------------------------------------------
-- 3. Structured Technical Product Attributes (Dimensions, Material, Rating...)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_attributes (
    id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    tenant_id           TEXT NOT NULL,
    product_id          TEXT NOT NULL,
    attr_key            TEXT NOT NULL,
    attr_value          TEXT NOT NULL,
    normalized_value    TEXT NOT NULL,
    unit                TEXT,
    confidence          DOUBLE PRECISION NOT NULL DEFAULT 1.0
                        CHECK (confidence >= 0.0 AND confidence <= 1.0),
    source              TEXT NOT NULL DEFAULT 'catalog',
    verification_status TEXT NOT NULL DEFAULT 'verified'
                        CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, product_id, attr_key, normalized_value)
);

CREATE INDEX IF NOT EXISTS idx_product_attributes_kv
    ON product_attributes (tenant_id, attr_key, normalized_value);

-- ----------------------------------------------------------------------------
-- 4. Semantic Vector Embeddings (pgvector HNSW Cosine Index)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_embeddings (
    id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    tenant_id           TEXT NOT NULL,
    product_id          TEXT NOT NULL,
    model_version       TEXT NOT NULL,
    source_text_hash    TEXT NOT NULL,
    normalized_name     TEXT NOT NULL,
    embedding           vector(384) NOT NULL,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, product_id, model_version)
);

CREATE INDEX IF NOT EXISTS idx_product_embeddings_hnsw
    ON product_embeddings USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

CREATE INDEX IF NOT EXISTS idx_product_embeddings_name_trgm
    ON product_embeddings USING GIN (normalized_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_product_embeddings_name_fts
    ON product_embeddings USING GIN (to_tsvector('simple', normalized_name));

-- Conditionally attach trigram + full-text GIN indexes to existing products table
-- if present in the host ERP schema, without duplicating product columns.
DO $$
BEGIN
    IF to_regclass('public.products') IS NOT NULL
       AND EXISTS (
           SELECT 1
           FROM information_schema.columns
           WHERE table_schema = 'public'
             AND table_name = 'products'
             AND column_name = 'normalized_name'
       ) THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_products_normalized_name_trgm
                 ON public.products USING GIN (normalized_name gin_trgm_ops)';
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_products_normalized_name_fts
                 ON public.products USING GIN (to_tsvector(''simple'', normalized_name))';
    END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 5. Knowledge Graph Nodes (Product, Identifier, Brand, Category, Attribute...)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS knowledge_nodes (
    id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    tenant_id           TEXT NOT NULL,
    node_type           TEXT NOT NULL CHECK (node_type IN (
                            'Product', 'Identifier', 'Brand', 'Category',
                            'Attribute', 'Label', 'Warehouse', 'Location',
                            'Batch', 'Serial'
                        )),
    entity_id           TEXT NOT NULL,
    label               TEXT NOT NULL,
    normalized_label    TEXT NOT NULL,
    properties          JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, node_type, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_nodes_label_trgm
    ON knowledge_nodes USING GIN (normalized_label gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_knowledge_nodes_label_fts
    ON knowledge_nodes USING GIN (to_tsvector('simple', normalized_label));

-- ----------------------------------------------------------------------------
-- 6. Knowledge Graph Edges + Outgoing/Incoming Indexes + Recursive CTE Helpers
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS knowledge_edges (
    id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    tenant_id           TEXT NOT NULL,
    from_node_id        TEXT NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
    relation_type       TEXT NOT NULL CHECK (relation_type IN (
                            'HAS_IDENTIFIER', 'HAS_ATTRIBUTE', 'BELONGS_TO_CATEGORY',
                            'HAS_BRAND', 'SAME_PRODUCT_FAMILY_AS', 'SIMILAR_TO',
                            'SUBSTITUTE_FOR', 'PACKAGED_AS', 'STORED_AT',
                            'ASSOCIATED_WITH_BATCH', 'OBSERVED_ON_LABEL'
                        )),
    to_node_id          TEXT NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
    source              TEXT NOT NULL,
    confidence          DOUBLE PRECISION NOT NULL
                        CHECK (confidence >= 0.0 AND confidence <= 1.0),
    verification_status TEXT NOT NULL DEFAULT 'pending'
                        CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    metadata            JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        relation_type <> 'SUBSTITUTE_FOR'
        OR (verification_status = 'verified' AND source NOT LIKE 'ai_auto%')
    )
);

CREATE INDEX IF NOT EXISTS idx_graph_outgoing
    ON knowledge_edges (tenant_id, from_node_id, relation_type);

CREATE INDEX IF NOT EXISTS idx_graph_incoming
    ON knowledge_edges (tenant_id, to_node_id, relation_type);

CREATE OR REPLACE FUNCTION aisrp_traverse_graph(
    p_tenant_id     TEXT,
    p_start_node_id TEXT,
    p_max_depth     INTEGER DEFAULT 3,
    p_verified_only BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
    node_id        TEXT,
    node_type      TEXT,
    entity_id      TEXT,
    label          TEXT,
    relation_type  TEXT,
    depth          INTEGER,
    path_node_ids  TEXT[],
    confidence     DOUBLE PRECISION
)
LANGUAGE SQL
STABLE
AS $$
    WITH RECURSIVE graph_walk AS (
        SELECT
            n.id AS node_id,
            n.node_type,
            n.entity_id,
            n.label,
            'ROOT'::TEXT AS relation_type,
            0 AS depth,
            ARRAY[n.id] AS path_node_ids,
            1.0::DOUBLE PRECISION AS confidence
        FROM knowledge_nodes n
        WHERE n.tenant_id = p_tenant_id
          AND n.id = p_start_node_id

        UNION ALL

        SELECT
            target.id AS node_id,
            target.node_type,
            target.entity_id,
            target.label,
            e.relation_type,
            gw.depth + 1 AS depth,
            gw.path_node_ids || target.id,
            LEAST(gw.confidence, e.confidence) AS confidence
        FROM graph_walk gw
        JOIN knowledge_edges e
          ON e.tenant_id = p_tenant_id
         AND e.from_node_id = gw.node_id
        JOIN knowledge_nodes target
          ON target.tenant_id = p_tenant_id
         AND target.id = e.to_node_id
        WHERE gw.depth < GREATEST(p_max_depth, 0)
          AND NOT (target.id = ANY(gw.path_node_ids))
          AND (NOT p_verified_only OR e.verification_status = 'verified')
    )
    SELECT node_id, node_type, entity_id, label, relation_type, depth, path_node_ids, confidence
    FROM graph_walk;
$$;

CREATE OR REPLACE VIEW v_aisrp_verified_graph_paths AS
WITH RECURSIVE verified_paths AS (
    SELECT
        e.tenant_id,
        e.from_node_id AS root_node_id,
        e.to_node_id AS reached_node_id,
        e.relation_type,
        1 AS depth,
        ARRAY[e.from_node_id, e.to_node_id] AS path_ids
    FROM knowledge_edges e
    WHERE e.verification_status = 'verified'

    UNION ALL

    SELECT
        vp.tenant_id,
        vp.root_node_id,
        e.to_node_id AS reached_node_id,
        e.relation_type,
        vp.depth + 1 AS depth,
        vp.path_ids || e.to_node_id
    FROM verified_paths vp
    JOIN knowledge_edges e
      ON e.tenant_id = vp.tenant_id
     AND e.from_node_id = vp.reached_node_id
     AND e.verification_status = 'verified'
    WHERE vp.depth < 3
      AND NOT (e.to_node_id = ANY(vp.path_ids))
)
SELECT tenant_id, root_node_id, reached_node_id, relation_type, depth, path_ids
FROM verified_paths;

-- ----------------------------------------------------------------------------
-- 7. Unified Scan Sessions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scan_sessions (
    id                   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    tenant_id            TEXT NOT NULL,
    mode                 TEXT NOT NULL CHECK (mode IN ('single', 'sequential')),
    state                TEXT NOT NULL CHECK (state IN (
                             'IDLE', 'INITIALIZING', 'ACTIVE', 'PAUSED',
                             'RECOGNIZING', 'RESOLVING', 'MATCHED', 'UNRESOLVED',
                             'REVIEW', 'READY_FOR_OPERATION', 'COMPLETED'
                         )),
    duplicate_policy     TEXT NOT NULL DEFAULT 'quantity_accumulation'
                         CHECK (duplicate_policy IN (
                             'quantity_accumulation', 'unique_product', 'serialized_item'
                         )),
    last_sequence        BIGINT NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
    draft_operation_type TEXT CHECK (draft_operation_type IN ('RECEIVE', 'ISSUE', 'ADJUST', 'TRANSFER')),
    created_by           TEXT,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_scan_sessions_tenant_state
    ON scan_sessions (tenant_id, state, updated_at DESC);

-- ----------------------------------------------------------------------------
-- 8. Immutable Scan Events (Event-ID Idempotency + Monotonic Session Sequence)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scan_events (
    event_id          TEXT PRIMARY KEY,
    session_id        TEXT NOT NULL REFERENCES scan_sessions(id) ON DELETE RESTRICT,
    tenant_id         TEXT NOT NULL,
    sequence          BIGINT NOT NULL CHECK (sequence > 0),
    source            TEXT NOT NULL,
    raw_value         TEXT NOT NULL,
    normalized_value  TEXT,
    symbology         TEXT,
    confidence        DOUBLE PRECISION,
    gs1_payload       JSONB,
    resolution_status TEXT,
    matched_product_id TEXT,
    occurred_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (session_id, sequence)
);

CREATE INDEX IF NOT EXISTS idx_scan_events_tenant_session
    ON scan_events (tenant_id, session_id, sequence);

CREATE OR REPLACE FUNCTION aisrp_prevent_scan_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'scan_events is immutable and cannot be modified or deleted';
END;
$$;

DROP TRIGGER IF EXISTS trg_scan_events_immutable ON scan_events;
CREATE TRIGGER trg_scan_events_immutable
    BEFORE UPDATE OR DELETE ON scan_events
    FOR EACH ROW
    EXECUTE FUNCTION aisrp_prevent_scan_event_mutation();

-- ----------------------------------------------------------------------------
-- 9. Scan Session Line Items (Staged Quantities Before Stock Movement Commit)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scan_session_items (
    id                TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    session_id        TEXT NOT NULL REFERENCES scan_sessions(id) ON DELETE CASCADE,
    tenant_id         TEXT NOT NULL,
    product_id        TEXT,
    product_code      TEXT NOT NULL,
    product_name      TEXT NOT NULL,
    quantity          NUMERIC(18, 4) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit              TEXT NOT NULL DEFAULT 'ADET',
    serial_numbers    JSONB NOT NULL DEFAULT '[]'::JSONB,
    batch_number      TEXT,
    expiration_date   DATE,
    resolution_status TEXT NOT NULL,
    confidence        DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    last_event_id     TEXT NOT NULL REFERENCES scan_events(event_id),
    match_explanation TEXT NOT NULL DEFAULT '',
    scanned_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scan_session_items_session
    ON scan_session_items (tenant_id, session_id);

-- ----------------------------------------------------------------------------
-- 10. Scan Feedback & Continuous Learning Audit Log
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scan_feedback (
    id                    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    tenant_id             TEXT NOT NULL,
    event_id              TEXT,
    original_input        TEXT NOT NULL,
    recognition_output    TEXT NOT NULL,
    candidate_product_ids JSONB NOT NULL DEFAULT '[]'::JSONB,
    selected_product_id   TEXT,
    corrected_attributes  JSONB NOT NULL DEFAULT '{}'::JSONB,
    added_alias           TEXT,
    verification_status   TEXT NOT NULL DEFAULT 'pending'
                          CHECK (verification_status IN ('pending', 'verified', 'rejected')),
    model_version         TEXT NOT NULL,
    reason                TEXT NOT NULL DEFAULT '',
    dedup_hash            TEXT NOT NULL,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, dedup_hash)
);

CREATE INDEX IF NOT EXISTS idx_scan_feedback_status
    ON scan_feedback (tenant_id, verification_status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 11. Industrial Label Templates
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS label_templates (
    id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    tenant_id        TEXT NOT NULL,
    template_name    TEXT NOT NULL,
    vendor_name      TEXT,
    symbology_hint   TEXT,
    field_patterns   JSONB NOT NULL DEFAULT '{}'::JSONB,
    sample_signature TEXT,
    is_active        BOOLEAN NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, template_name)
);

-- ----------------------------------------------------------------------------
-- 12. AI Model Registry (Versioned Edge & Central Models + Rollback Target)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_model_registry (
    id                TEXT PRIMARY KEY,
    model_name        TEXT NOT NULL,
    version           TEXT NOT NULL,
    runtime           TEXT NOT NULL CHECK (runtime IN (
                          'native_api', 'zxing_browser', 'onnx_wasm',
                          'onnx_webgpu', 'rust_native', 'paddle_ocr'
                      )),
    task              TEXT NOT NULL CHECK (task IN (
                          'barcode', 'qr_gs1', 'ocr_label', 'embedding', 'reranker'
                      )),
    status            TEXT NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active', 'shadow', 'rolled_back', 'disabled')),
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    rollback_version  TEXT,
    artifact_checksum TEXT,
    config            JSONB NOT NULL DEFAULT '{}'::JSONB,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (model_name, version)
);

-- ----------------------------------------------------------------------------
-- 13. AI Evaluation Runs (Offline / Shadow Benchmark Gates)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_evaluation_runs (
    id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    tenant_id           TEXT NOT NULL,
    model_id            TEXT NOT NULL REFERENCES ai_model_registry(id) ON DELETE RESTRICT,
    dataset_version     TEXT NOT NULL,
    exact_precision     DOUBLE PRECISION NOT NULL CHECK (exact_precision >= 0.0 AND exact_precision <= 1.0),
    top1_recall         DOUBLE PRECISION NOT NULL CHECK (top1_recall >= 0.0 AND top1_recall <= 1.0),
    mrr                 DOUBLE PRECISION NOT NULL CHECK (mrr >= 0.0 AND mrr <= 1.0),
    p95_latency_ms      DOUBLE PRECISION NOT NULL CHECK (p95_latency_ms >= 0.0),
    false_positive_rate DOUBLE PRECISION NOT NULL CHECK (false_positive_rate >= 0.0 AND false_positive_rate <= 1.0),
    passed_gate         BOOLEAN NOT NULL DEFAULT FALSE,
    metrics             JSONB NOT NULL DEFAULT '{}'::JSONB,
    executed_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_evaluation_runs_model
    ON ai_evaluation_runs (model_id, executed_at DESC);

-- ----------------------------------------------------------------------------
-- 14. Transactional Sync Outbox (Delta Index & Graph Propagation)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sync_outbox (
    id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    tenant_id       TEXT NOT NULL,
    aggregate_type  TEXT NOT NULL,
    aggregate_id    TEXT NOT NULL,
    event_type      TEXT NOT NULL,
    payload         JSONB NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'dead_letter')),
    retry_count     INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_error      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at    TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sync_outbox_pending
    ON sync_outbox (status, next_attempt_at)
    WHERE status IN ('pending', 'failed');

COMMIT;
