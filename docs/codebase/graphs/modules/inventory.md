# Module Graph: `features/inventory`

- **Services (11):** `inventory-event-bus.service.ts`, `barcode-scanner.service.ts`, `bulk-count.service.ts`, `inventory-catalog.service.ts`, `inventory-dashboard.service.ts`, `inventory-engine.service.ts`, `inventory.service.ts`, `recognition-intelligence.service.ts`, `stock-movement-wizard.service.ts`, `stock-movements.service.ts`, `stock-wizard.service.ts`
- **Logic / Utils (37):** `analytics-engine.utils.ts`, `barcode-camera-helpers.utils.ts`, `barcode-engine.utils.ts`, `barcode-image-reader.utils.ts`, `barcode-image-sizing.utils.ts`, `barcode-label-ocr.utils.ts`, `barcode-normalize.utils.ts`, `duplicate-scan-guard.utils.ts`, `intelligence-engine.utils.ts`, `inventory-defaults.utils.ts`, `inventory-ledger-view.utils.ts`, `inventory-ops-view.utils.ts`, `inventory-view-helpers.utils.ts`, `ledger-engine.utils.ts`, `overview-metrics.utils.ts`, `product-engine.utils.ts`, `purchasing-engine.utils.ts`, `stock-analysis-view.utils.ts`, `stock-engine.utils.ts`, `stock-receipt-eval.utils.ts`, `stock-receipt-feed.utils.ts`, `stock-receipt-planner.utils.ts`, `stock-report-view.utils.ts`, `stock-tx-planner.utils.ts`, `stock-tx-records.utils.ts`, `stock-wizard-grouping.utils.ts`, `stock-wizard-view.utils.ts`, `supplier-engine.utils.ts`, `warehouse-engine.utils.ts`, `wizard-live-scan.utils.ts`, `wizard-markdown-parser.utils.ts`, `bulk-count-ops.utils.ts`, `inventory-form.utils.ts`, `stock-indicators.utils.ts`, `stock-movement-filter.utils.ts`, `stock-selection.utils.ts`, `stock-wizard-ops.utils.ts`
- **UI Components & Modals (67):** 67 TypeScript components

```mermaid
flowchart LR
  subgraph features_inventory["features/inventory"]
    inventory_event_bus_service_ts["inventory-event-bus.service.ts"]
    barcode_scanner_service_ts["barcode-scanner.service.ts"]
    bulk_count_service_ts["bulk-count.service.ts"]
    inventory_catalog_service_ts["inventory-catalog.service.ts"]
    inventory_dashboard_service_ts["inventory-dashboard.service.ts"]
    inventory_engine_service_ts["inventory-engine.service.ts"]
    inventory_service_ts["inventory.service.ts"]
    recognition_intelligence_service_ts["recognition-intelligence.service.ts"]
    stock_movement_wizard_service_ts["stock-movement-wizard.service.ts"]
    stock_movements_service_ts["stock-movements.service.ts"]
    stock_wizard_service_ts["stock-wizard.service.ts"]
    analytics_engine_utils_ts["analytics-engine.utils.ts"]
    barcode_camera_helpers_utils_ts["barcode-camera-helpers.utils.ts"]
    barcode_engine_utils_ts["barcode-engine.utils.ts"]
    barcode_image_reader_utils_ts["barcode-image-reader.utils.ts"]
    barcode_image_sizing_utils_ts["barcode-image-sizing.utils.ts"]
    barcode_label_ocr_utils_ts["barcode-label-ocr.utils.ts"]
    barcode_normalize_utils_ts["barcode-normalize.utils.ts"]
    duplicate_scan_guard_utils_ts["duplicate-scan-guard.utils.ts"]
    intelligence_engine_utils_ts["intelligence-engine.utils.ts"]
    inventory_defaults_utils_ts["inventory-defaults.utils.ts"]
    inventory_ledger_view_utils_ts["inventory-ledger-view.utils.ts"]
    inventory_ops_view_utils_ts["inventory-ops-view.utils.ts"]
    inventory_view_helpers_utils_ts["inventory-view-helpers.utils.ts"]
    ledger_engine_utils_ts["ledger-engine.utils.ts"]
    overview_metrics_utils_ts["overview-metrics.utils.ts"]
    product_engine_utils_ts["product-engine.utils.ts"]
    purchasing_engine_utils_ts["purchasing-engine.utils.ts"]
    stock_analysis_view_utils_ts["stock-analysis-view.utils.ts"]
    stock_engine_utils_ts["stock-engine.utils.ts"]
    stock_receipt_eval_utils_ts["stock-receipt-eval.utils.ts"]
    stock_receipt_feed_utils_ts["stock-receipt-feed.utils.ts"]
    stock_receipt_planner_utils_ts["stock-receipt-planner.utils.ts"]
    stock_report_view_utils_ts["stock-report-view.utils.ts"]
    stock_tx_planner_utils_ts["stock-tx-planner.utils.ts"]
    stock_tx_records_utils_ts["stock-tx-records.utils.ts"]
    stock_wizard_grouping_utils_ts["stock-wizard-grouping.utils.ts"]
    stock_wizard_view_utils_ts["stock-wizard-view.utils.ts"]
    supplier_engine_utils_ts["supplier-engine.utils.ts"]
    warehouse_engine_utils_ts["warehouse-engine.utils.ts"]
    wizard_live_scan_utils_ts["wizard-live-scan.utils.ts"]
    wizard_markdown_parser_utils_ts["wizard-markdown-parser.utils.ts"]
    bulk_count_ops_utils_ts["bulk-count-ops.utils.ts"]
    inventory_form_utils_ts["inventory-form.utils.ts"]
    stock_indicators_utils_ts["stock-indicators.utils.ts"]
    stock_movement_filter_utils_ts["stock-movement-filter.utils.ts"]
    stock_selection_utils_ts["stock-selection.utils.ts"]
    stock_wizard_ops_utils_ts["stock-wizard-ops.utils.ts"]
  end
  features_inventory -->|74| models["models"]
  features_inventory -->|34| core_state["core/state"]
  features_inventory -->|15| core_domain["core/domain"]
  features_inventory -->|10| core_import_export["core/import-export"]
  features_inventory -->|4| core_recognition["core/recognition"]
  features_inventory -->|3| core_pdf["core/pdf"]
  features_inventory -->|3| core_aisrp["core/aisrp"]
  features_inventory -->|2| core_database["core/database"]
  features_inventory -->|2| core_outbox["core/outbox"]
  features_inventory -->|2| core_wasm["core/wasm"]
  features_shell["features/shell"] -->|5| features_inventory
  features_dashboard["features/dashboard"] -->|3| features_inventory
  features_aisrp["features/aisrp"] -->|2| features_inventory
  app_root["app-root"] -->|1| features_inventory
  features_tools["features/tools"] -->|1| features_inventory
```
