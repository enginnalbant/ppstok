-- Aurolis Product Intelligence Engine — Isolated AI Database Migration (PostgreSQL 16 + pgvector)
-- Strictly isolated from Core ERP DB (no cross-DB FKs; logical source_entity_id references only).

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Mirror / Analytical Product Records (original names preserved verbatim)
CREATE TABLE IF NOT EXISTS pi_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_system VARCHAR(32) NOT NULL DEFAULT 'aurolis-core',
    source_product_id VARCHAR(128) NOT NULL UNIQUE,
    original_name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    detected_language VARCHAR(24) NOT NULL DEFAULT 'tr',
    sku VARCHAR(128),
    barcode VARCHAR(128),
    brand VARCHAR(128),
    manufacturer VARCHAR(128),
    description TEXT,
    product_identity VARCHAR(128),
    product_family VARCHAR(128),
    product_subtype VARCHAR(128),
    embedding VECTOR(384),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pi_products_embedding_hnsw
    ON pi_products USING hnsw (embedding vector_cosine_ops);

-- 2. Structured Product Attributes (with provenance & confidence)
CREATE TABLE IF NOT EXISTS pi_product_attributes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES pi_products(id) ON DELETE CASCADE,
    attr_key VARCHAR(64) NOT NULL,
    attr_value TEXT NOT NULL,
    attr_unit VARCHAR(32),
    confidence NUMERIC(4,3) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
    provenance VARCHAR(128) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Discovered & Verified Product Families
CREATE TABLE IF NOT EXISTS pi_product_families (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    family_key VARCHAR(192) NOT NULL UNIQUE,
    family_name VARCHAR(128) NOT NULL,
    canonical_identity VARCHAR(128) NOT NULL,
    subtype VARCHAR(128),
    coherence_score NUMERIC(4,3) NOT NULL DEFAULT 0.0,
    member_count INTEGER NOT NULL DEFAULT 0,
    validation_status VARCHAR(32) NOT NULL DEFAULT 'EXPERIMENTAL',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Versioned Category Intelligence & Lifecycle
CREATE TABLE IF NOT EXISTS pi_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    external_category_id VARCHAR(128) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    parent_id UUID REFERENCES pi_categories(id),
    path_array TEXT[] NOT NULL DEFAULT '{}',
    description TEXT NOT NULL DEFAULT '',
    expected_family VARCHAR(128) NOT NULL,
    expected_identities TEXT[] NOT NULL DEFAULT '{}',
    lifecycle_state VARCHAR(32) NOT NULL CHECK (lifecycle_state IN (
        'DISCOVERED','PROPOSED','VALIDATING','APPROVED','ACTIVE',
        'MONITORED','REJECTED','MERGE_PENDING','SPLIT_PENDING','ARCHIVED','RESTORED'
    )),
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pi_category_relationships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_category_id UUID NOT NULL REFERENCES pi_categories(id) ON DELETE CASCADE,
    target_category_id UUID NOT NULL REFERENCES pi_categories(id) ON DELETE CASCADE,
    relation_type VARCHAR(32) NOT NULL,
    confidence NUMERIC(4,3) NOT NULL DEFAULT 1.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Product Classifications, Decisions & Evidence
CREATE TABLE IF NOT EXISTS pi_product_classifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES pi_products(id) ON DELETE CASCADE,
    category_id UUID REFERENCES pi_categories(id),
    classification_version INTEGER NOT NULL DEFAULT 1,
    approval_status VARCHAR(32) NOT NULL DEFAULT 'PENDING_REVIEW',
    approval_source VARCHAR(64) NOT NULL DEFAULT 'ENGINE',
    is_current BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pi_classification_decisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES pi_products(id) ON DELETE CASCADE,
    proposed_category_id UUID REFERENCES pi_categories(id),
    decision_action VARCHAR(32) NOT NULL,
    overall_confidence NUMERIC(4,3) NOT NULL,
    identity_confidence NUMERIC(4,3) NOT NULL,
    category_confidence NUMERIC(4,3) NOT NULL,
    attribute_confidence NUMERIC(4,3) NOT NULL,
    conflict_detected BOOLEAN NOT NULL DEFAULT FALSE,
    inference_tier VARCHAR(64) NOT NULL,
    model_version VARCHAR(64) NOT NULL,
    rule_version VARCHAR(64) NOT NULL,
    alternatives_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pi_classification_evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    decision_id UUID NOT NULL REFERENCES pi_classification_decisions(id) ON DELETE CASCADE,
    evidence_type VARCHAR(48) NOT NULL,
    summary TEXT NOT NULL,
    weight NUMERIC(4,3) NOT NULL DEFAULT 0.5
);

-- 6. Multilingual Terminology & Aliases (Layer 1 Learning Memory)
CREATE TABLE IF NOT EXISTS pi_terminology (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canonical_term VARCHAR(128) NOT NULL UNIQUE,
    semantic_type VARCHAR(48) NOT NULL,
    product_family VARCHAR(128) NOT NULL,
    validation_status VARCHAR(24) NOT NULL DEFAULT 'VERIFIED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pi_terminology_aliases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    terminology_id UUID NOT NULL REFERENCES pi_terminology(id) ON DELETE CASCADE,
    alias_text VARCHAR(160) NOT NULL,
    language_code VARCHAR(16) NOT NULL DEFAULT 'tr',
    UNIQUE (terminology_id, alias_text)
);

-- 7. Knowledge Graph Semantic Relationships (12 required edge types)
CREATE TABLE IF NOT EXISTS pi_semantic_relationships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_entity_id VARCHAR(128) NOT NULL,
    source_entity_type VARCHAR(48) NOT NULL,
    target_entity_id VARCHAR(128) NOT NULL,
    target_entity_type VARCHAR(48) NOT NULL,
    relationship_type VARCHAR(32) NOT NULL CHECK (relationship_type IN (
        'IS_A','BELONGS_TO','HAS_ATTRIBUTE','HAS_STANDARD','MADE_OF','HAS_VARIANT',
        'RELATED_TO','SYNONYM_OF','PARENT_OF','COMPATIBLE_WITH','REPLACES','DERIVED_FROM'
    )),
    confidence NUMERIC(4,3) NOT NULL,
    provenance VARCHAR(128) NOT NULL,
    validation_status VARCHAR(32) NOT NULL DEFAULT 'PENDING_VERIFICATION',
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Continuous Learning Feedback & Verified Examples (strictly separated from unverified AI)
CREATE TABLE IF NOT EXISTS pi_learning_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES pi_products(id) ON DELETE CASCADE,
    original_category_name VARCHAR(160),
    user_decision VARCHAR(24) NOT NULL CHECK (user_decision IN ('APPROVED','CORRECTED','REJECTED')),
    corrected_category_name VARCHAR(160),
    reason TEXT,
    actor_role VARCHAR(48) NOT NULL DEFAULT 'CATALOG_REVIEWER',
    model_version VARCHAR(64) NOT NULL,
    rule_version VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pi_verified_examples (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES pi_products(id) ON DELETE CASCADE,
    product_identity VARCHAR(128) NOT NULL,
    verified_category_id UUID REFERENCES pi_categories(id),
    knowledge_status VARCHAR(24) NOT NULL CHECK (knowledge_status IN ('VERIFIED','UNVERIFIED_AI','REJECTED','EXPERIMENTAL')),
    source_feedback_id UUID REFERENCES pi_learning_feedback(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Category Change Proposals, Version Snapshots & Rollback
CREATE TABLE IF NOT EXISTS pi_category_change_proposals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proposal_type VARCHAR(32) NOT NULL CHECK (proposal_type IN ('CREATE','MERGE','SPLIT','RENAME','REPARENT','ARCHIVE','RESTORE')),
    target_category_id UUID REFERENCES pi_categories(id),
    payload_json JSONB NOT NULL,
    affected_product_count INTEGER NOT NULL DEFAULT 0,
    conflicts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(24) NOT NULL DEFAULT 'PROPOSED',
    created_by VARCHAR(64) NOT NULL,
    approved_by VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pi_category_versions (
    version INTEGER PRIMARY KEY,
    reason TEXT NOT NULL,
    snapshot_json JSONB NOT NULL,
    created_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Model Registry, Rule Registry, Evaluation Runs & Immutable Audit Events
CREATE TABLE IF NOT EXISTS pi_model_registry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_name VARCHAR(128) NOT NULL,
    model_version VARCHAR(64) NOT NULL UNIQUE,
    tier VARCHAR(32) NOT NULL,
    provider VARCHAR(64) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pi_rule_registry (
    rule_version VARCHAR(64) PRIMARY KEY,
    policy_json JSONB NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    regression_passed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pi_evaluation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_version VARCHAR(64) NOT NULL,
    rule_version VARCHAR(64) NOT NULL,
    total_cases INTEGER NOT NULL,
    identity_accuracy NUMERIC(4,3) NOT NULL,
    category_precision NUMERIC(4,3) NOT NULL,
    false_category_rate NUMERIC(4,3) NOT NULL,
    conflict_detection_rate NUMERIC(4,3) NOT NULL,
    scenarios_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pi_audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action VARCHAR(64) NOT NULL,
    actor_role VARCHAR(48) NOT NULL,
    target_id VARCHAR(128) NOT NULL,
    model_version VARCHAR(64),
    rule_version VARCHAR(64),
    detail TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION pi_prevent_audit_mutation() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'pi_audit_events is append-only and immutable';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_pi_audit_immutable ON pi_audit_events;
CREATE TRIGGER trg_pi_audit_immutable
    BEFORE UPDATE OR DELETE ON pi_audit_events
    FOR EACH ROW EXECUTE FUNCTION pi_prevent_audit_mutation();
