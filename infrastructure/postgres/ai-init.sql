-- Isolated AI Database Bootstrap (runs once on empty volume)
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

DO $$
BEGIN
    EXECUTE format(
        'COMMENT ON DATABASE %I IS %L',
        current_database(),
        'Isolated AI Business Intelligence Database (Memory, pgvector RAG, Learning, Evaluation, Audit). Never holds authoritative Core tables.'
    );
END
$$;
