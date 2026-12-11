-- =============================================================================
-- LOCAL AI BUSINESS INTELLIGENCE — CORE DATABASE SCHEMA (PHASE 2 / PHASE-B SQL)
-- Target Engine : PostgreSQL 16 (Dedicated core-postgres instance)
-- Purpose       : Authoritative relational model for Stock, Cari, Procurement,
--                 Subcontracting, Approvals, Reminders & Transactional Outbox.
-- Note          : Completely isolated from ai-postgres. AI services NEVER write
--                 to this database directly; all mutations flow through the
--                 Core Application / AI Action Gateway with RBAC + Audit.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. CATALOG & UNITS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_categories (
    id              VARCHAR(128) PRIMARY KEY,
    parent_id       VARCHAR(128) REFERENCES product_categories(id) ON DELETE SET NULL,
    name            VARCHAR(160) NOT NULL,
    path_string     VARCHAR(400) NOT NULL,
    description     VARCHAR(500),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS units (
    code            VARCHAR(32) PRIMARY KEY,
    name            VARCHAR(80) NOT NULL,
    precision_scale SMALLINT NOT NULL DEFAULT 2 CHECK (precision_scale >= 0 AND precision_scale <= 6)
);

-- -----------------------------------------------------------------------------
-- 2. BUSINESS PARTNERS & CURRENT ACCOUNTS (CARI SUBLEDGER)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS business_partners (
    id                VARCHAR(128) PRIMARY KEY,
    partner_type      VARCHAR(32) NOT NULL CHECK (partner_type IN ('SUPPLIER', 'CUSTOMER', 'SUBCONTRACTOR', 'BOTH')),
    name              VARCHAR(240) NOT NULL,
    tax_no            VARCHAR(64),
    phone             VARCHAR(64),
    address           VARCHAR(400),
    authorized_person VARCHAR(160),
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS suppliers (
    id                 VARCHAR(128) PRIMARY KEY REFERENCES business_partners(id) ON DELETE CASCADE,
    default_currency   VARCHAR(8) NOT NULL DEFAULT '₺' CHECK (default_currency IN ('₺', '$', '€')),
    default_lead_days  INTEGER NOT NULL DEFAULT 7 CHECK (default_lead_days >= 0),
    reliability_score  NUMERIC(5,2) NOT NULL DEFAULT 100.00 CHECK (reliability_score BETWEEN 0 AND 100),
    quality_score      NUMERIC(5,2) NOT NULL DEFAULT 100.00 CHECK (quality_score BETWEEN 0 AND 100)
);

CREATE TABLE IF NOT EXISTS customers (
    id                 VARCHAR(128) PRIMARY KEY REFERENCES business_partners(id) ON DELETE CASCADE,
    credit_limit       NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
    default_currency   VARCHAR(8) NOT NULL DEFAULT '₺' CHECK (default_currency IN ('₺', '$', '€'))
);

CREATE TABLE IF NOT EXISTS current_accounts (
    id                 VARCHAR(128) PRIMARY KEY,
    partner_id         VARCHAR(128) NOT NULL REFERENCES business_partners(id) ON DELETE RESTRICT,
    account_code       VARCHAR(64) NOT NULL UNIQUE,
    currency           VARCHAR(8) NOT NULL DEFAULT '₺' CHECK (currency IN ('₺', '$', '€')),
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS account_periods (
    id                 VARCHAR(128) PRIMARY KEY,
    partner_id         VARCHAR(128) NOT NULL REFERENCES business_partners(id) ON DELETE RESTRICT,
    period_label       VARCHAR(32) NOT NULL,
    our_balance        NUMERIC(18,2) NOT NULL DEFAULT 0,
    supplier_balance   NUMERIC(18,2) NOT NULL DEFAULT 0,
    reconciliation_status VARCHAR(32) NOT NULL CHECK (reconciliation_status IN ('MUTABIK', 'FARK VAR', 'BEKLEMEDE')),
    notes              TEXT,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS currency_rates (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    base_currency      VARCHAR(8) NOT NULL,
    quote_currency     VARCHAR(8) NOT NULL DEFAULT '₺',
    rate               NUMERIC(18,6) NOT NULL CHECK (rate > 0),
    effective_date     DATE NOT NULL,
    UNIQUE (base_currency, quote_currency, effective_date)
);

-- Financial records are append-only; corrections use reversed_transaction_id.
CREATE TABLE IF NOT EXISTS account_transactions (
    id                      VARCHAR(128) PRIMARY KEY,
    current_account_id      VARCHAR(128) NOT NULL REFERENCES current_accounts(id) ON DELETE RESTRICT,
    partner_id              VARCHAR(128) NOT NULL REFERENCES business_partners(id) ON DELETE RESTRICT,
    transaction_date        DATE NOT NULL,
    due_date                DATE,
    entry_type              VARCHAR(32) NOT NULL CHECK (entry_type IN ('INVOICE', 'PAYMENT', 'CREDIT_NOTE', 'DEBIT_NOTE', 'ADJUSTMENT', 'REVERSAL')),
    direction               CHAR(1) NOT NULL CHECK (direction IN ('A', 'B')),
    amount                  NUMERIC(18,2) NOT NULL CHECK (amount > 0),
    currency                VARCHAR(8) NOT NULL CHECK (currency IN ('₺', '$', '€')),
    document_no             VARCHAR(128),
    description             VARCHAR(500),
    reversed_transaction_id VARCHAR(128) REFERENCES account_transactions(id) ON DELETE RESTRICT,
    idempotency_key         VARCHAR(160) NOT NULL UNIQUE,
    created_by              VARCHAR(120) NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
    id                 VARCHAR(128) PRIMARY KEY,
    partner_id         VARCHAR(128) NOT NULL REFERENCES business_partners(id) ON DELETE RESTRICT,
    invoice_no         VARCHAR(128) NOT NULL UNIQUE,
    invoice_type       VARCHAR(32) NOT NULL CHECK (invoice_type IN ('PURCHASE', 'SALES', 'SUBCONTRACT')),
    issue_date         DATE NOT NULL,
    due_date           DATE,
    subtotal           NUMERIC(18,2) NOT NULL CHECK (subtotal >= 0),
    tax_amount         NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    total_amount       NUMERIC(18,2) NOT NULL CHECK (total_amount >= 0),
    currency           VARCHAR(8) NOT NULL CHECK (currency IN ('₺', '$', '€')),
    status             VARCHAR(32) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PARTIALLY_PAID', 'PAID', 'REVERSED')),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
    id                 VARCHAR(128) PRIMARY KEY,
    partner_id         VARCHAR(128) NOT NULL REFERENCES business_partners(id) ON DELETE RESTRICT,
    payment_date       DATE NOT NULL,
    amount             NUMERIC(18,2) NOT NULL CHECK (amount > 0),
    currency           VARCHAR(8) NOT NULL CHECK (currency IN ('₺', '$', '€')),
    payment_method     VARCHAR(40) NOT NULL,
    reference_no       VARCHAR(128),
    status             VARCHAR(32) NOT NULL DEFAULT 'POSTED' CHECK (status IN ('DRAFT', 'POSTED', 'REVERSED')),
    created_by         VARCHAR(120) NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_allocations (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id         VARCHAR(128) NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
    invoice_id         VARCHAR(128) NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
    allocated_amount   NUMERIC(18,2) NOT NULL CHECK (allocated_amount > 0),
    allocated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. PRODUCTS, WAREHOUSES & DETERMINISTIC STOCK LEDGER
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
    id                    VARCHAR(128) PRIMARY KEY,
    product_code          VARCHAR(128) NOT NULL UNIQUE,
    product_name          VARCHAR(240) NOT NULL,
    category_id           VARCHAR(128) REFERENCES product_categories(id) ON DELETE SET NULL,
    unit_code             VARCHAR(32) NOT NULL DEFAULT 'Adet' REFERENCES units(code),
    min_stock             NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
    max_stock             NUMERIC(18,4),
    reorder_point         NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (reorder_point >= 0),
    preferred_supplier_id VARCHAR(128) REFERENCES suppliers(id) ON DELETE SET NULL,
    barcode               VARCHAR(128),
    purchase_price        NUMERIC(18,4) DEFAULT 0,
    selling_price         NUMERIC(18,4) DEFAULT 0,
    is_active             BOOLEAN NOT NULL DEFAULT TRUE,
    notes                 TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS warehouses (
    id                 VARCHAR(128) PRIMARY KEY,
    code               VARCHAR(64) NOT NULL UNIQUE,
    name               VARCHAR(160) NOT NULL,
    address            VARCHAR(400),
    manager            VARCHAR(120),
    total_capacity     NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (total_capacity >= 0),
    is_active          BOOLEAN NOT NULL DEFAULT TRUE,
    notes              VARCHAR(500)
);

CREATE TABLE IF NOT EXISTS warehouse_locations (
    id                 VARCHAR(128) PRIMARY KEY,
    warehouse_id       VARCHAR(128) NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    parent_id          VARCHAR(128) REFERENCES warehouse_locations(id) ON DELETE SET NULL,
    code               VARCHAR(64) NOT NULL,
    name               VARCHAR(160) NOT NULL,
    path_string        VARCHAR(400) NOT NULL,
    location_type      VARCHAR(32) NOT NULL CHECK (location_type IN ('zone', 'aisle', 'rack', 'shelf', 'bin', 'staging')),
    capacity           NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (capacity >= 0),
    barcode            VARCHAR(128),
    structural         BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (warehouse_id, code)
);

CREATE TABLE IF NOT EXISTS stock_items (
    id                 VARCHAR(128) PRIMARY KEY,
    product_id         VARCHAR(128) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    warehouse_id       VARCHAR(128) NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    location_id        VARCHAR(128) NOT NULL REFERENCES warehouse_locations(id) ON DELETE RESTRICT,
    quantity           NUMERIC(18,4) NOT NULL DEFAULT 0,
    reserved_qty       NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
    in_transit_qty     NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (in_transit_qty >= 0),
    status             VARCHAR(32) NOT NULL DEFAULT 'OK' CHECK (status IN ('OK', 'ATTENTION', 'DAMAGED', 'QUARANTINED', 'RETURNED')),
    unit_cost          NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
    barcode            VARCHAR(128),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (product_id, location_id)
);

CREATE TABLE IF NOT EXISTS stock_movements (
    id                 VARCHAR(128) PRIMARY KEY,
    transaction_id     VARCHAR(128) NOT NULL,
    idempotency_key    VARCHAR(160) NOT NULL UNIQUE,
    product_id         VARCHAR(128) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    warehouse_id       VARCHAR(128) NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    location_id        VARCHAR(128) REFERENCES warehouse_locations(id) ON DELETE SET NULL,
    movement_type      VARCHAR(32) NOT NULL CHECK (movement_type IN ('RECEIVE', 'ISSUE', 'ADJUST', 'TRANSFER', 'RESERVE', 'RELEASE_RESERVE', 'RECONCILE')),
    quantity_delta     NUMERIC(18,4) NOT NULL,
    previous_qty       NUMERIC(18,4) NOT NULL,
    resulting_qty      NUMERIC(18,4) NOT NULL,
    unit_cost          NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
    source_document    VARCHAR(160),
    reason             VARCHAR(400),
    actor              VARCHAR(120) NOT NULL,
    occurred_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_reservations (
    id                 VARCHAR(128) PRIMARY KEY,
    stock_item_id      VARCHAR(128) NOT NULL REFERENCES stock_items(id) ON DELETE RESTRICT,
    product_id         VARCHAR(128) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    reference_type     VARCHAR(40) NOT NULL CHECK (reference_type IN ('PURCHASE_ORDER', 'SUBCONTRACT_ORDER', 'WORK_ORDER', 'MANUAL')),
    reference_id       VARCHAR(128) NOT NULL,
    reserved_qty       NUMERIC(18,4) NOT NULL CHECK (reserved_qty > 0),
    status             VARCHAR(32) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CONSUMED', 'RELEASED')),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    released_at        TIMESTAMPTZ
);

-- -----------------------------------------------------------------------------
-- 4. PROCUREMENT (REQUESTS, QUOTES, ORDERS, RECEIPTS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS purchase_requests (
    id                 VARCHAR(128) PRIMARY KEY,
    title              VARCHAR(240) NOT NULL,
    requestor          VARCHAR(120) NOT NULL,
    urgency            VARCHAR(32) NOT NULL DEFAULT 'Normal' CHECK (urgency IN ('Kritik', 'Yüksek', 'Normal', 'Düşük', 'Orta')),
    status             VARCHAR(40) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Beklemede', 'Onay Bekliyor', 'Onaylandı', 'Siparişe Dönüştürüldü', 'İptal')),
    needed_by_date     DATE,
    notes              TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_request_lines (
    id                 VARCHAR(128) PRIMARY KEY,
    request_id         VARCHAR(128) NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
    product_id         VARCHAR(128) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity           NUMERIC(18,4) NOT NULL CHECK (quantity > 0),
    target_price       NUMERIC(18,4),
    preferred_supplier_id VARCHAR(128) REFERENCES suppliers(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS supplier_quotes (
    id                 VARCHAR(128) PRIMARY KEY,
    request_id         VARCHAR(128) REFERENCES purchase_requests(id) ON DELETE SET NULL,
    supplier_id        VARCHAR(128) NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    currency           VARCHAR(8) NOT NULL DEFAULT '₺' CHECK (currency IN ('₺', '$', '€')),
    valid_until        DATE,
    payment_term_days  INTEGER NOT NULL DEFAULT 0 CHECK (payment_term_days >= 0),
    delivery_days      INTEGER NOT NULL DEFAULT 0 CHECK (delivery_days >= 0),
    shipping_cost      NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (shipping_cost >= 0),
    status             VARCHAR(32) NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('DRAFT', 'RECEIVED', 'SELECTED', 'EXPIRED', 'REJECTED')),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS supplier_quote_lines (
    id                 VARCHAR(128) PRIMARY KEY,
    quote_id           VARCHAR(128) NOT NULL REFERENCES supplier_quotes(id) ON DELETE CASCADE,
    product_id         VARCHAR(128) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity           NUMERIC(18,4) NOT NULL CHECK (quantity > 0),
    unit_price         NUMERIC(18,4) NOT NULL CHECK (unit_price >= 0),
    tax_rate           NUMERIC(5,2) NOT NULL DEFAULT 20.00 CHECK (tax_rate >= 0),
    quality_score      NUMERIC(5,2) NOT NULL DEFAULT 100.00 CHECK (quality_score BETWEEN 0 AND 100)
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id                 VARCHAR(128) PRIMARY KEY,
    order_no           VARCHAR(128) NOT NULL UNIQUE,
    supplier_id        VARCHAR(128) NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    supplier_order_no  VARCHAR(128),
    order_date         DATE NOT NULL,
    expected_date      DATE,
    vade_days          INTEGER NOT NULL DEFAULT 0 CHECK (vade_days >= 0),
    currency           VARCHAR(8) NOT NULL DEFAULT '₺' CHECK (currency IN ('₺', '$', '€')),
    status             VARCHAR(40) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'CANCELLED')),
    notes              TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_order_lines (
    id                 VARCHAR(128) PRIMARY KEY,
    purchase_order_id  VARCHAR(128) NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id         VARCHAR(128) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity           NUMERIC(18,4) NOT NULL CHECK (quantity > 0),
    delivered_qty      NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (delivered_qty >= 0),
    unit_price         NUMERIC(18,4) NOT NULL CHECK (unit_price >= 0),
    vat_rate           NUMERIC(5,2) NOT NULL DEFAULT 20.00,
    discount_rate      NUMERIC(5,2) NOT NULL DEFAULT 0.00
);

CREATE TABLE IF NOT EXISTS goods_receipts (
    id                 VARCHAR(128) PRIMARY KEY,
    purchase_order_id  VARCHAR(128) NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
    warehouse_id       VARCHAR(128) NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    receipt_date       DATE NOT NULL,
    received_by        VARCHAR(120) NOT NULL,
    notes              TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 5. SUBCONTRACTING (FASON OPERATIONS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subcontractors (
    id                 VARCHAR(128) PRIMARY KEY REFERENCES business_partners(id) ON DELETE CASCADE,
    operation_types    TEXT[] NOT NULL DEFAULT '{}',
    performance_score  NUMERIC(5,2) NOT NULL DEFAULT 100.00 CHECK (performance_score BETWEEN 0 AND 100)
);

CREATE TABLE IF NOT EXISTS subcontract_orders (
    id                 VARCHAR(128) PRIMARY KEY,
    fason_no           VARCHAR(128) NOT NULL UNIQUE,
    subcontractor_id   VARCHAR(128) NOT NULL REFERENCES subcontractors(id) ON DELETE RESTRICT,
    product_id         VARCHAR(128) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    planned_qty        NUMERIC(18,4) NOT NULL CHECK (planned_qty > 0),
    sent_qty           NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (sent_qty >= 0),
    returned_qty       NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (returned_qty >= 0),
    scrap_qty          NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (scrap_qty >= 0),
    unit_cost          NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
    currency           VARCHAR(8) NOT NULL DEFAULT '₺' CHECK (currency IN ('₺', '$', '€')),
    sent_date          DATE,
    planned_delivery   DATE,
    actual_delivery    DATE,
    status             VARCHAR(40) NOT NULL DEFAULT 'GÖNDERİLDİ' CHECK (status IN ('TASLAK', 'GÖNDERİLDİ', 'İŞLEMEDE', 'TESLİM ALINDI', 'İPTAL')),
    notes              TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subcontract_order_lines (
    id                    VARCHAR(128) PRIMARY KEY,
    subcontract_order_id  VARCHAR(128) NOT NULL REFERENCES subcontract_orders(id) ON DELETE CASCADE,
    product_id            VARCHAR(128) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    planned_qty           NUMERIC(18,4) NOT NULL CHECK (planned_qty > 0),
    unit_cost             NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0)
);

CREATE TABLE IF NOT EXISTS subcontract_materials (
    id                    VARCHAR(128) PRIMARY KEY,
    subcontract_order_id  VARCHAR(128) NOT NULL REFERENCES subcontract_orders(id) ON DELETE CASCADE,
    material_product_id   VARCHAR(128) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    dispatched_qty        NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (dispatched_qty >= 0),
    consumed_qty          NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (consumed_qty >= 0),
    returned_qty          NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (returned_qty >= 0),
    scrap_qty             NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (scrap_qty >= 0)
);

CREATE TABLE IF NOT EXISTS subcontract_shipments (
    id                    VARCHAR(128) PRIMARY KEY,
    subcontract_order_id  VARCHAR(128) NOT NULL REFERENCES subcontract_orders(id) ON DELETE RESTRICT,
    shipment_date         DATE NOT NULL,
    quantity              NUMERIC(18,4) NOT NULL CHECK (quantity > 0),
    waybill_no            VARCHAR(128),
    notes                 TEXT
);

CREATE TABLE IF NOT EXISTS subcontract_receipts (
    id                    VARCHAR(128) PRIMARY KEY,
    subcontract_order_id  VARCHAR(128) NOT NULL REFERENCES subcontract_orders(id) ON DELETE RESTRICT,
    receipt_date          DATE NOT NULL,
    received_qty          NUMERIC(18,4) NOT NULL CHECK (received_qty >= 0),
    scrap_qty             NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (scrap_qty >= 0),
    received_by           VARCHAR(120) NOT NULL
);

CREATE TABLE IF NOT EXISTS subcontract_operations (
    id                    VARCHAR(128) PRIMARY KEY,
    subcontract_order_id  VARCHAR(128) NOT NULL REFERENCES subcontract_orders(id) ON DELETE CASCADE,
    operation_name        VARCHAR(160) NOT NULL,
    status                VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED')),
    started_at            TIMESTAMPTZ,
    completed_at          TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS subcontract_quality_checks (
    id                    VARCHAR(128) PRIMARY KEY,
    subcontract_order_id  VARCHAR(128) NOT NULL REFERENCES subcontract_orders(id) ON DELETE RESTRICT,
    checked_by            VARCHAR(120) NOT NULL,
    passed_qty            NUMERIC(18,4) NOT NULL CHECK (passed_qty >= 0),
    rejected_qty          NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (rejected_qty >= 0),
    notes                 TEXT,
    checked_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subcontract_costs (
    id                    VARCHAR(128) PRIMARY KEY,
    subcontractor_id      VARCHAR(128) NOT NULL REFERENCES subcontractors(id) ON DELETE RESTRICT,
    product_id            VARCHAR(128) NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    unit_price            NUMERIC(18,4) NOT NULL CHECK (unit_price >= 0),
    currency              VARCHAR(8) NOT NULL DEFAULT '₺' CHECK (currency IN ('₺', '$', '€')),
    effective_from        DATE NOT NULL DEFAULT CURRENT_DATE
);

-- -----------------------------------------------------------------------------
-- 6. APPROVALS, REMINDERS, NOTIFICATIONS & TRANSACTIONAL OUTBOX
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workflow_approvals (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action_type        VARCHAR(80) NOT NULL,
    target_entity_type VARCHAR(64) NOT NULL,
    target_entity_id   VARCHAR(128) NOT NULL,
    requested_by       VARCHAR(120) NOT NULL,
    ai_session_id      VARCHAR(128),
    payload_json       JSONB NOT NULL,
    status             VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED')),
    decided_by         VARCHAR(120),
    decision_note      TEXT,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    decided_at         TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS reminders (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reminder_type      VARCHAR(64) NOT NULL,
    related_entity_type VARCHAR(64),
    related_entity_id  VARCHAR(128),
    title              VARCHAR(240) NOT NULL,
    due_at             TIMESTAMPTZ NOT NULL,
    assigned_to        VARCHAR(120) NOT NULL,
    status             VARCHAR(32) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'DONE', 'DISMISSED')),
    created_by         VARCHAR(120) NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_user_id  VARCHAR(120) NOT NULL,
    severity           VARCHAR(24) NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical', 'success')),
    title              VARCHAR(240) NOT NULL,
    body               TEXT NOT NULL,
    is_read            BOOLEAN NOT NULL DEFAULT FALSE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS integration_outbox (
    event_id           VARCHAR(128) PRIMARY KEY,
    event_type         VARCHAR(64) NOT NULL,
    aggregate_type     VARCHAR(64) NOT NULL,
    aggregate_id       VARCHAR(128) NOT NULL,
    source_system      VARCHAR(32) NOT NULL DEFAULT 'CORE_POSTGRES',
    source_version     INTEGER NOT NULL DEFAULT 1,
    idempotency_key    VARCHAR(160) NOT NULL UNIQUE,
    correlation_id     VARCHAR(128) NOT NULL,
    actor              VARCHAR(120) NOT NULL,
    payload            JSONB NOT NULL,
    occurred_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at       TIMESTAMPTZ,
    attempt_count      INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    processing_status  VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (processing_status IN ('PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED', 'DEAD_LETTER')),
    last_error         VARCHAR(500)
);

-- Performance & Worker Polling Indexes
CREATE INDEX IF NOT EXISTS idx_stock_movements_product_date ON stock_movements (product_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_account_tx_partner_date ON account_transactions (partner_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier_status ON purchase_orders (supplier_id, status);
CREATE INDEX IF NOT EXISTS idx_subcontract_orders_sub_status ON subcontract_orders (subcontractor_id, status);
CREATE INDEX IF NOT EXISTS idx_workflow_approvals_status ON workflow_approvals (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_outbox_pending ON integration_outbox (processing_status, occurred_at ASC)
    WHERE processing_status IN ('PENDING', 'FAILED');
