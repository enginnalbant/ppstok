# InvenTree-Powered Inventory Architecture & Integration Matrix

## 1. Reference Analysis (Phase 1)
- **Official Repository**: `https://github.com/inventree/InvenTree`
- **Analyzed Stable Release**: `v1.7.5`
- **Exact Commit SHA**: `af1677776f54cf1dc60cf16d7d32951c1e26ecc2`
- **Source Scope Inspected**: `src/backend/InvenTree/{part,stock,company,order,build,plugin,report,common,users,pricing,audit,importer,data_exporter,InvenTree}`

### InvenTree v1.7.5 Feature Inventory
| Subsystem | InvenTree Source Modules | Key Models / Mechanics Discovered |
| --- | --- | --- |
| **Part Management** | `part/models.py`, `part/events.py` | `Part`, `PartCategory` (MPTT tree + `pathstring`), `PartParameter`/`PartCategoryParameterTemplate`, `PartRelated`, `PartStocktake`, `BomItem`, variants (`variant_of`), archiving (`active`), attachments (`InvenTreeAttachmentMixin`), tags. |
| **Stock Management** | `stock/models.py`, `stock/status_codes.py`, `stock/events.py` | `StockItem`, `StockLocation` (hierarchical tree), `StockStatus` (OK/ATTENTION/DAMAGED/DESTROYED/REJECTED/LOST/QUARANTINED/RETURNED), `StockHistoryCode`, transactional row-locked methods (`add_stock`, `take_stock`, `count_stock`, `move`) with atomic `add_tracking_entry`. |
| **Warehouse Hierarchy** | `stock/models.py` (`StockLocation`) | Hierarchical `InvenTreeTree` + `PathStringMixin`, structural/external locations, recursive `get_stock_items`, location-level counts, barcode assignment (`SL`). |
| **Stock Ledger & Audit** | `stock/models.py` (`StockItemTracking`), `audit/models.py` (`AuditLogEntry`) | Immutable delta tracking per stock mutation (`deltas`, `notes`, `user`, `entry_type`, model references) + global `AuditLogEntry`. |
| **Suppliers & Pricing** | `company/models.py`, `pricing/models.py` | `Company` (`is_supplier`, `is_manufacturer`), `Contact`, `Address`, `ManufacturerPart` (`MPN`), `SupplierPart` (`SKU`, `base_cost`, `pack_quantity`, `available`), `SupplierPriceBreak`, `PartPricing`. |
| **Purchasing & Orders** | `order/models.py`, `order/status_codes.py` | `PurchaseOrder`, `PurchaseOrderLineItem` (`quantity`, `received`, `purchase_price`, `destination`, `remaining()`), `SalesOrderAllocation`, `TransferOrder`, `PurchaseOrderStatus`. |
| **Barcodes & Scanning** | `plugin/builtin/barcodes/inventree_barcode.py`, `InvenTree/models.py` (`InvenTreeBarcodeMixin`) | Short-format internal barcodes (`INV-<MODEL_CODE><ID>`, e.g., `PA`, `SL`, `SI`, `SP`, `PO`) + JSON barcode payloads, pluggable scan resolution. |
| **Reporting & Export** | `report/models.py`, `data_exporter/mixins.py`, `importer/models.py` | `ReportTemplate`, `LabelTemplate`, `InvenTreeReportMixin`, structured CSV/XLSX/PDF export, staged `DataImportSession`. |
| **Permissions & RBAC** | `users/models.py`, `users/ruleset.py`, `users/permissions.py` | `RuleSet` role-based permissions (`part`, `stock`, `stock_location`, `purchase_order`), `Owner` group/user ownership checks. |
| **API & Events** | `InvenTree/api.py`, `InvenTree/mixins.py`, `common/models.py` | DRF ViewSets, unified `APISearchView`, `InvenTreeSetting`, `NotificationMessage`, `NewsFeedEntry`, domain events (`PartEvents`, `StockEvents`, `OrderEvents`). |
| **Plugin Architecture** | `plugin/models.py`, `plugin/registry.py`, `plugin/mixins/` | `PluginConfig`, `PluginSetting`, event/barcode/validation/notification/report mixins. |

---

## 2. Integration Architecture Evaluation (Phase 2)

| Option | Description | Complexity | Operational Risk | Single Source of Truth | Verdict |
| --- | --- | --- | --- | --- | --- |
| **Option 1: Native Integration** | Adapt InvenTree's proven domain models, transactional invariants, barcode encoding, ledger tracking, and modular engine boundaries natively into the existing Angular 21 + Cloud Firestore + selective Rust/WASM modular monolith. | Low–Medium | Low (zero extra runtime/server, works natively in AI Studio & Firebase) | Yes (Cloud Firestore `ai-studio-9ec3a4ff-0681-4afe-a18e-248f2bbdd464`) | **SELECTED** |
| **Option 2: Backend Integration** | Deploy and maintain a live Python/Django InvenTree backend + PostgreSQL alongside Angular/Firestore. | High | High (dual databases, sync conflicts, container RAM limit, auth duplication) | No (split Postgres + Firestore) | Rejected |
| **Option 3: Hybrid Integration** | Mirror selected InvenTree endpoints via a custom sync bridge while keeping Firestore primary. | High | High (eventual-consistency drift on stock balances and ledger) | No | Rejected |

### Selective Rust Evaluation
- Existing `rust/crates/siparis-domain` & `siparis-wasm` already handle deterministic financial/search/forecast math via `src/assets/wasm/siparis_engine.wasm`.
- New inventory engines are written as clean, pure, zero-side-effect TypeScript modules (`<= 150–200` lines each) with explicit interfaces so any hot-path analytics/forecast loop can optionally delegate to WASM without bloating build complexity or container RAM.

---

## 3. Firestore Data Model Mapping (Single Source of Truth)
- Existing `stoklar` (`StokKarti`) stays canonical for backward compatibility with `siparisler`, `mal_kabul`, `fason`, `stok_sihirbazi`, and `dashboard`. `StokKarti.initialQty` stays synchronized atomically with location-level `stockItems`.
- New collections added cleanly to Firestore (`firebase-blueprint.json` + `firestore.rules`):
  - `partCategories`: Hierarchical category tree (`PartCategory`)
  - `warehouses`: Physical warehouses with capacity & status (`Warehouse`)
  - `stockLocations`: Nested storage locations (`parentId`, `pathString`, `warehouseId`, `capacity`, `barcode`)
  - `stockItems`: Location-scoped stock balances (`partId`, `productCode`, `locationId`, `quantity`, `reservedQty`, `status`, dormant `batch?`/`serial?`/`expiryDate?` hooks)
  - `supplierParts`: Supplier-to-part mappings bridging existing `cariler` (`cariId`, `partId`, `supplierSku`, `manufacturer`, `mpn`, `unitPrice`, `leadTimeDays`, `priceHistory[]`)
  - `purchaseQuotations`: Item-level supplier quotation comparisons (**up to 3 quotes per item** + historical baseline)
  - `inventoryLedger`: Immutable append-only audit ledger (`InventoryLedgerEntry`) written atomically with every stock balance mutation
  - `inventoryEvents`: Typed reactive domain event stream (`InventoryDomainEvent`)
  - `inventorySettings`: Singleton workspace policy & dashboard widget configuration (`InventorySettings`)

---

## 4. InvenTree Integration Matrix (Mandatory Deliverables)

| Subsystem | Integration Approach | Target Module(s) | Status & Extension Points |
| --- | --- | --- | --- |
| **Product Management** | Native adaptation of `Part`, `PartCategory`, `PartRelated`, specs, attributes, archiving | `models/inventory*.ts`, `engines/product-engine.utils.ts`, `components/views/inv-products-view.*` | Implemented with referential integrity checks on delete & category tree. |
| **Stock Management** | Native adaptation of `StockItem` & atomic `add/take/count/move` transactions | `engines/stock-engine.utils.ts`, `services/inventory-engine.service.ts`, `core/database/inventory-tx.utils.ts` | Implemented with negative-stock guard, idempotency keys, reserved/available/incoming math. |
| **Warehouse Management** | Native adaptation of `StockLocation` MPTT hierarchy + warehouse capacity | `engines/warehouse-engine.utils.ts`, `components/views/inv-warehouses-view.*` | Implemented: multi-warehouse, nested locations, capacity utilization & transfers. |
| **Stock Ledger & Audit** | Native adaptation of `StockItemTracking` + `AuditLogEntry` | `engines/ledger-engine.utils.ts`, `inventoryLedger` collection, `components/views/inv-movements-view.*` | Implemented: immutable before/after deltas, document refs, reconciliation discrepancy detection. |
| **Suppliers** | Native adaptation of `Company` (`cariler`) + `SupplierPart` + `SupplierPriceBreak` history | `engines/supplier-engine.utils.ts`, `supplierParts` collection, `components/views/inv-suppliers-view.*` | Implemented: bridges existing `cariler` without duplicating supplier master data. |
| **Purchasing & Quotations** | Native adaptation of `PurchaseOrder` receiving + 3-supplier quotation matrix | `engines/purchasing-engine.utils.ts`, `purchaseQuotations` collection, `components/views/inv-purchasing-view.*`, `inv-quotations-view.*` | Implemented: auto-suggestions (actual+reserved+incoming vs min), partial receive, 3-quote comparison + historical price delta. |
| **Barcode & Identification** | Native adaptation of `InvenTreeBarcodePlugin` short (`INV-PA/SL/SI-...`) & JSON formats | `engines/barcode-engine.utils.ts`, SVG barcode renderer, scanner dispatch | Implemented: encode/decode + printable SVG barcode + fast receive/issue/transfer action dispatch. |
| **Reporting & Analytics** | Native adaptation of stocktake/valuation/movement/price/supplier reporting | `engines/analytics-engine.utils.ts`, `components/views/inv-reports-view.*` | Implemented: configurable date ranges, warehouse/category distribution, CSV export, PDF report integration. |
| **Permissions & Policy** | Adapted to existing Firestore security rules + policy guard layer (`InventorySettings`) | `firestore.rules`, `firebase-blueprint.json`, `inventorySettings` | Enforces schema validation, immutable ledger appends, negative-stock policy. |
| **API & Event Infrastructure** | Native Angular Signals + typed `InventoryEventBusService` + Firestore `onSnapshot` | `events/inventory-event-bus.service.ts`, `core/database/db.service.ts` | 12 typed domain events driving real-time Living Dashboard without polling or external brokers. |
| **Plugins & Future Extensions** | Lightweight typed extension interfaces (no dynamic code execution) | `engines/intelligence-engine.utils.ts`, `models/inventory-dashboard.models.ts` | Clean extension points documented for: (1) Lot/Batch, Serial, FIFO/FEFO (`StockItem.trackingExtension`), (2) External AI/RAG advisors (`InventoryIntelligenceProvider`), (3) Custom barcode parsers (`BarcodeParserHook`). |
