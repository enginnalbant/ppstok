# Core Domain Specifications (`01`–`11`) — Compliance Matrix

| Spec | Domain | Owning Implementation | Status / Verification |
|---|---|---|---|
| `01` | Inventory Domain & Consistency | `inventory-reconciliation.utils.ts`, `inventory-reconciliation-extended.utils.ts`, `scripts/audit-stock-writers.mjs` | **VERIFIED** — extended read-only checks (`cross_scope_reference`, `duplicate_idempotency_key`, `receipt_line_missing_ledger_ref`, `ledger_missing_source_ref`, `ledger_quantity_precision_violation`, `unsupported_unit_code`) |
| `02` | Warehouse, Location & Stock Dimensions | `location-governance.utils.ts` | **VERIFIED** — duplicate code per scope, tree cycle detection, missing parent check, non-zero stock/reservation deactivation guard |
| `03` | Product Master, Taxonomy & Identity | `core-domain-policies.utils.ts` (`normalizeTurkishProductText`), `core/domain/product-intelligence/` | **VERIFIED** — Turkish `I/İ/ı/i` casing + dimension preservation (`15 mm` → `15mm`) |
| `04` | Stock Receipts, Movements & Immutable Ledger | `receive-stock.command.ts`, `stock-lifecycle.command.ts`, `reverse-stock-receipt.command.ts` | **VERIFIED** — atomic commands, append-only ledger, idempotency, single reversal |
| `05` | Purchasing & Supplier Lifecycle | `features/purchasing/`, `core/domain/order-summary.utils.ts` | **VERIFIED** — requisition/RFQ/PO separation; receiving delegates to stock command layer |
| `06` | Order Management & Fulfilment | `features/orders/`, `core/domain/order-math.utils.ts` | **VERIFIED** — shared order calculation engine & delivery movement guards |
| `07` | Cari, Finance & Payment Ledger | `features/cari/`, `core/domain/order-math.utils.ts` | **VERIFIED** — immutable finalized payable & locked FX snapshot parity |
| `08` | Subcontracting (Fason) Workflow | `core-domain-policies.utils.ts` (`evaluateFasonVariance`), `features/fason/` | **VERIFIED** — out-of-tolerance unexplained loss blocks silent close |
| `09` | Planning, Replenishment & Automation | `core-domain-policies.utils.ts` (`isAutomationTierAllowed`), `features/purchasing/` | **VERIFIED** — Tier 3 autonomous execution forbidden for stock/money/approvals |
| `10` | Dashboard, Reporting & Business Metrics | `features/dashboard/`, `core/domain/vendor-kpi.utils.ts` | **VERIFIED** — empty-state honesty (`—`), currency/source separation |
| `11` | Operations Workspace & Productivity | `features/islerim/`, `features/shell/` | **VERIFIED** — keyboard-accessible modals, Escape/outside-click close, mobile `390px` header verified |
