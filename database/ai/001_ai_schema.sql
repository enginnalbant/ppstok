-- =============================================================================
-- LOCAL AI BUSINESS INTELLIGENCE — ISOLATED AI DATABASE SCHEMA (PHASE 3)
-- Engine        : PostgreSQL 16 + pgvector
-- Isolation     : Zero foreign keys or shared tables with Core DB.
--                 Cross-references use logical (source_system, source_entity_id).
-- Tables (21)   : Matches Guide §3.2 verbatim.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- -----------------------------------------------------------------------------
-- 1. CONVERSATIONS, MESSAGES, MEMORY & USER PREFERENCES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_conversations (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            VARCHAR(120) NOT NULL,
    title              VARCHAR(240) NOT NULL DEFAULT 'Yeni Sohbet',
    active_model_name  VARCHAR(120) NOT NULL DEFAULT 'qwen3.5:4b',
    status             VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    metadata_json      JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_messages (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id    UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
    role               VARCHAR(24) NOT NULL CHECK (role IN ('system', 'user', 'assistant', 'tool')),
    content            TEXT NOT NULL,
    step_trace_json    JSONB NOT NULL DEFAULT '[]'::jsonb,
    citations_json     JSONB NOT NULL DEFAULT '[]'::jsonb,
    token_count_in     INTEGER NOT NULL DEFAULT 0 CHECK (token_count_in >= 0),
    token_count_out    INTEGER NOT NULL DEFAULT 0 CHECK (token_count_out >= 0),
    latency_ms         INTEGER NOT NULL DEFAULT 0 CHECK (latency_ms >= 0),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_memory (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            VARCHAR(120) NOT NULL,
    memory_layer       VARCHAR(32) NOT NULL CHECK (memory_layer IN ('SHORT_TERM', 'LONG_TERM', 'BUSINESS', 'BEHAVIORAL')),
    category           VARCHAR(64) NOT NULL,
    summary            TEXT NOT NULL,
    content_json       JSONB NOT NULL DEFAULT '{}'::jsonb,
    source_system      VARCHAR(32) NOT NULL DEFAULT 'AI_CONVERSATION',
    source_entity_id   VARCHAR(128),
    confidence_score   NUMERIC(5,4) NOT NULL DEFAULT 0.7000 CHECK (confidence_score BETWEEN 0 AND 1),
    is_verified        BOOLEAN NOT NULL DEFAULT FALSE,
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at         TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ai_user_preferences (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            VARCHAR(120) NOT NULL,
    preference_key     VARCHAR(120) NOT NULL,
    preference_value   JSONB NOT NULL,
    source             VARCHAR(40) NOT NULL DEFAULT 'EXPLICIT' CHECK (source IN ('EXPLICIT', 'LEARNED_APPROVED')),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, preference_key)
);

-- -----------------------------------------------------------------------------
-- 2. RAG, DOCUMENTS & PGVECTOR EMBEDDINGS (384d: elastic/multilingual-e5-small)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_documents (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_name          VARCHAR(260) NOT NULL,
    mime_type          VARCHAR(120) NOT NULL,
    file_sha256        CHAR(64) NOT NULL UNIQUE,
    storage_uri        VARCHAR(500) NOT NULL,
    page_count         INTEGER NOT NULL DEFAULT 1 CHECK (page_count >= 0),
    related_entity_type VARCHAR(64),
    related_entity_id  VARCHAR(128),
    parse_status       VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (parse_status IN ('PENDING', 'PARSED', 'VERIFIED', 'FAILED')),
    extracted_meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    uploaded_by        VARCHAR(120) NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_document_chunks (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id        UUID NOT NULL REFERENCES ai_documents(id) ON DELETE CASCADE,
    chunk_index        INTEGER NOT NULL CHECK (chunk_index >= 0),
    page_number        INTEGER,
    section_heading    VARCHAR(240),
    chunk_text         TEXT NOT NULL,
    table_json         JSONB,
    embedding_model    VARCHAR(120) NOT NULL DEFAULT 'elastic/multilingual-e5-small',
    embedding          vector(384),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (document_id, chunk_index)
);

CREATE TABLE IF NOT EXISTS ai_embeddings (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    namespace          VARCHAR(64) NOT NULL CHECK (namespace IN ('MEMORY', 'PRODUCT', 'SUPPLIER', 'RULE', 'EVENT', 'DOCUMENT')),
    source_entity_type VARCHAR(64) NOT NULL,
    source_entity_id   VARCHAR(128) NOT NULL,
    content_text       TEXT NOT NULL,
    metadata_json      JSONB NOT NULL DEFAULT '{}'::jsonb,
    embedding_model    VARCHAR(120) NOT NULL DEFAULT 'elastic/multilingual-e5-small',
    embedding          vector(384) NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (namespace, source_entity_type, source_entity_id, embedding_model)
);

-- -----------------------------------------------------------------------------
-- 3. ACTIVITY EVENTS, FEEDBACK & CONTROLLED LEARNING RULES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_activity_events (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_event_id    VARCHAR(128) NOT NULL UNIQUE,
    idempotency_key    VARCHAR(160) NOT NULL UNIQUE,
    event_type         VARCHAR(64) NOT NULL,
    aggregate_type     VARCHAR(64) NOT NULL,
    aggregate_id       VARCHAR(128) NOT NULL,
    actor              VARCHAR(120) NOT NULL,
    payload_json       JSONB NOT NULL,
    occurred_at        TIMESTAMPTZ NOT NULL,
    ingested_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_suggestions (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id    UUID REFERENCES ai_conversations(id) ON DELETE SET NULL,
    user_id            VARCHAR(120) NOT NULL,
    suggestion_type    VARCHAR(64) NOT NULL,
    title              VARCHAR(240) NOT NULL,
    rationale          TEXT NOT NULL,
    payload_json       JSONB NOT NULL DEFAULT '{}'::jsonb,
    related_product_id VARCHAR(128),
    related_supplier_id VARCHAR(128),
    status             VARCHAR(24) NOT NULL DEFAULT 'PROPOSED' CHECK (status IN ('PROPOSED', 'ACCEPTED', 'REJECTED', 'MODIFIED', 'EXPIRED')),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at        TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ai_feedback (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    suggestion_id      UUID REFERENCES ai_suggestions(id) ON DELETE SET NULL,
    message_id         UUID REFERENCES ai_messages(id) ON DELETE SET NULL,
    user_id            VARCHAR(120) NOT NULL,
    decision           VARCHAR(24) NOT NULL CHECK (decision IN ('ACCEPTED', 'REJECTED', 'CORRECTED', 'THUMBS_UP', 'THUMBS_DOWN')),
    reason             TEXT,
    corrected_payload  JSONB,
    related_product_id VARCHAR(128),
    related_supplier_id VARCHAR(128),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_learned_rules (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_code          VARCHAR(80) NOT NULL UNIQUE,
    domain             VARCHAR(40) NOT NULL CHECK (domain IN ('STOCK', 'PROCUREMENT', 'CARI', 'FASON', 'REPORTING', 'GENERAL')),
    rule_text          TEXT NOT NULL,
    condition_json     JSONB NOT NULL DEFAULT '{}'::jsonb,
    source             VARCHAR(64) NOT NULL DEFAULT 'REPEATED_USER_DECISIONS',
    evidence_count     INTEGER NOT NULL DEFAULT 1 CHECK (evidence_count >= 1),
    confidence_score   NUMERIC(5,4) NOT NULL DEFAULT 0.5000 CHECK (confidence_score BETWEEN 0 AND 1),
    status             VARCHAR(24) NOT NULL DEFAULT 'CANDIDATE' CHECK (status IN ('CANDIDATE', 'APPROVED', 'REVOKED')),
    approved_by        VARCHAR(120),
    approved_at        TIMESTAMPTZ,
    revoked_by         VARCHAR(120),
    revoked_at         TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 4. TOOL CALLS, TOOL RESULTS & IMMUTABLE AUDIT LOGS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_tool_calls (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id    UUID REFERENCES ai_conversations(id) ON DELETE SET NULL,
    message_id         UUID REFERENCES ai_messages(id) ON DELETE SET NULL,
    correlation_id     VARCHAR(128) NOT NULL,
    user_id            VARCHAR(120) NOT NULL,
    tool_name          VARCHAR(120) NOT NULL,
    tool_category      VARCHAR(24) NOT NULL CHECK (tool_category IN ('READ', 'DRAFT', 'APPROVAL_REQUIRED')),
    arguments_json     JSONB NOT NULL DEFAULT '{}'::jsonb,
    approval_status    VARCHAR(24) NOT NULL DEFAULT 'NOT_REQUIRED' CHECK (approval_status IN ('NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED')),
    status             VARCHAR(24) NOT NULL DEFAULT 'STARTED' CHECK (status IN ('STARTED', 'SUCCEEDED', 'FAILED', 'DENIED')),
    duration_ms        INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_tool_results (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool_call_id       UUID NOT NULL REFERENCES ai_tool_calls(id) ON DELETE CASCADE,
    is_success         BOOLEAN NOT NULL,
    result_json        JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message      TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_audit_logs (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            VARCHAR(120) NOT NULL,
    ai_session_id      VARCHAR(128) NOT NULL,
    tool_name          VARCHAR(120) NOT NULL,
    action             VARCHAR(80) NOT NULL,
    parameters_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
    approval_status    VARCHAR(24) NOT NULL CHECK (approval_status IN ('NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED', 'DENIED')),
    result_summary     TEXT NOT NULL,
    related_entity_ids TEXT[] NOT NULL DEFAULT '{}',
    correlation_id     VARCHAR(128) NOT NULL,
    occurred_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce strict immutability on ai_audit_logs (no UPDATE or DELETE allowed)
CREATE OR REPLACE FUNCTION prevent_ai_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'ai_audit_logs is append-only and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ai_audit_immutable ON ai_audit_logs;
CREATE TRIGGER trg_ai_audit_immutable
    BEFORE UPDATE OR DELETE ON ai_audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_ai_audit_mutation();

-- -----------------------------------------------------------------------------
-- 5. MODEL VERSIONS, CONFIGS, PROMPTS, TRAINING & EVALUATION (PHASE 11-12)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_prompt_versions (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prompt_name        VARCHAR(120) NOT NULL,
    version            VARCHAR(32) NOT NULL,
    system_prompt      TEXT NOT NULL,
    is_active          BOOLEAN NOT NULL DEFAULT FALSE,
    created_by         VARCHAR(120) NOT NULL DEFAULT 'system',
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (prompt_name, version)
);

CREATE TABLE IF NOT EXISTS ai_model_versions (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_name         VARCHAR(120) NOT NULL,
    version_tag        VARCHAR(64) NOT NULL,
    provider           VARCHAR(40) NOT NULL DEFAULT 'ollama',
    quantization       VARCHAR(32) NOT NULL DEFAULT 'Q4_K_M',
    adapter_path       VARCHAR(400),
    status             VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('CANDIDATE', 'ACTIVE', 'ROLLED_BACK', 'ARCHIVED')),
    is_current         BOOLEAN NOT NULL DEFAULT FALSE,
    notes              TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (model_name, version_tag)
);

CREATE TABLE IF NOT EXISTS ai_model_configs (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_version_id   UUID NOT NULL REFERENCES ai_model_versions(id) ON DELETE CASCADE,
    num_ctx            INTEGER NOT NULL DEFAULT 8192 CHECK (num_ctx BETWEEN 2048 AND 32768),
    temperature        NUMERIC(3,2) NOT NULL DEFAULT 0.20 CHECK (temperature BETWEEN 0 AND 2),
    top_p              NUMERIC(3,2) NOT NULL DEFAULT 0.90 CHECK (top_p BETWEEN 0 AND 1),
    max_tokens         INTEGER NOT NULL DEFAULT 2048 CHECK (max_tokens > 0),
    extra_params_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (model_version_id)
);

CREATE TABLE IF NOT EXISTS ai_training_examples (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_version    VARCHAR(32) NOT NULL DEFAULT 'v1',
    domain             VARCHAR(40) NOT NULL,
    instruction_text   TEXT NOT NULL,
    input_context_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    expected_output    TEXT NOT NULL,
    source_feedback_id UUID REFERENCES ai_feedback(id) ON DELETE SET NULL,
    is_approved        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_evaluation_datasets (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_name       VARCHAR(120) NOT NULL,
    version            VARCHAR(32) NOT NULL,
    category           VARCHAR(64) NOT NULL,
    cases_json         JSONB NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (dataset_name, version)
);

CREATE TABLE IF NOT EXISTS ai_evaluation_runs (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_version_id   UUID NOT NULL REFERENCES ai_model_versions(id) ON DELETE RESTRICT,
    dataset_id         UUID NOT NULL REFERENCES ai_evaluation_datasets(id) ON DELETE RESTRICT,
    total_cases        INTEGER NOT NULL CHECK (total_cases >= 0),
    passed_cases       INTEGER NOT NULL CHECK (passed_cases >= 0),
    accuracy_score     NUMERIC(5,4) NOT NULL CHECK (accuracy_score BETWEEN 0 AND 1),
    tool_accuracy      NUMERIC(5,4) NOT NULL DEFAULT 0 CHECK (tool_accuracy BETWEEN 0 AND 1),
    turkish_quality    NUMERIC(5,4) NOT NULL DEFAULT 0 CHECK (turkish_quality BETWEEN 0 AND 1),
    avg_latency_ms     INTEGER NOT NULL DEFAULT 0 CHECK (avg_latency_ms >= 0),
    meets_gate         BOOLEAN NOT NULL DEFAULT FALSE,
    report_json        JSONB NOT NULL DEFAULT '{}'::jsonb,
    started_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at       TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ai_training_jobs (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    base_model_id      UUID NOT NULL REFERENCES ai_model_versions(id) ON DELETE RESTRICT,
    output_model_id    UUID REFERENCES ai_model_versions(id) ON DELETE SET NULL,
    dataset_version    VARCHAR(32) NOT NULL,
    method             VARCHAR(32) NOT NULL DEFAULT 'QLoRA_PEFT' CHECK (method IN ('QLoRA_PEFT', 'LORA_UNSLOTH_CORE')),
    status             VARCHAR(24) NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED')),
    hyperparams_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
    metrics_json       JSONB NOT NULL DEFAULT '{}'::jsonb,
    started_at         TIMESTAMPTZ,
    completed_at       TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 6. INDEXES (PGVECTOR HNSW + QUERY PERFORMANCE)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_ai_messages_conv_created ON ai_messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_ai_memory_user_active ON ai_memory (user_id, memory_layer) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_ai_activity_type_time ON ai_activity_events (event_type, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_learned_rules_status ON ai_learned_rules (status, domain);
CREATE INDEX IF NOT EXISTS idx_ai_audit_logs_corr ON ai_audit_logs (correlation_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_audit_logs_user_time ON ai_audit_logs (user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_embeddings_hnsw
    ON ai_embeddings USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_ai_document_chunks_hnsw
    ON ai_document_chunks USING hnsw (embedding vector_cosine_ops);
