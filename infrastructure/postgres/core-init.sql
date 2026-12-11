-- Core Database Bootstrap (runs once on empty volume)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
    EXECUTE format(
        'COMMENT ON DATABASE %I IS %L',
        current_database(),
        'Authoritative Core Business Database (Stock, Cari, Procurement, Subcontracting, Outbox). Isolated from AI DB.'
    );
END
$$;
