# Inventory Feature (`src/app/features/inventory/`)

Owns the redesigned InvenTree-powered Stock Ledger & Movements Workspace (`stoklar` with 7 unified sub-views: Overview with interactive Chart.js visuals, unified Products & Movements workspace, Movements & immutable Ledger, Stock Receipts (`receipts`), Stock operations, Warehouses, Settings — with Suppliers/Purchasing/Quotations removed from `stoklar` page navigation while preserved in top-level modules), while Sidebar keeps standalone Reports (`stok_raporlari`), Analytics (`stok_analiz`), 4-Step Bulk Stock Wizard (`stok_sihirbazi`), and all Stock modals including the 4-Step Stock Movement Wizard.

## Local Constraints
- Public exports live in `inventory.barrel.ts` (`INVENTORY_FEATURE_COMPONENTS` + services).
- Services: `InventoryService`, `InventoryEngineService`, `InventoryCatalogService`, `InventoryDashboardService`, `InventoryEventBusService`, `StockMovementsService`, `StockMovementWizardService`, `BarcodeScannerService`, `StockWizardService`, `BulkCountService`.
- Modular InvenTree-inspired pure engines live in `engines/` (Product, Stock, TxPlanner, StockReceiptEval, StockReceiptPlanner, StockReceiptFeed, WizardMarkdownParser, Warehouse, Supplier, Purchasing & 3-Quote, Ledger, Barcode, Analytics, Rule-Based Intelligence) and legacy helpers in `logic/`.
- Reactive domain events flow through `events/inventory-event-bus.service.ts` (12 typed events).
- `stk.initialQty` remains synchronized with atomic `stockItems`, `stockReceipts`, and immutable `inventoryLedger` commits.
- Architecture reference: `docs/architecture/INVENTREE_ARCHITECTURE.md` and `docs/codebase/graphs/modules/inventory.md`.
