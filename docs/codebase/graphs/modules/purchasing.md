# Module Graph: `features/purchasing`

- **Services (4):** `approval-wizard.service.ts`, `planned-orders.service.ts`, `quote-wizard.service.ts`, `requisitions.service.ts`
- **Logic / Utils (7):** `approval-helpers.utils.ts`, `auto-reorder.utils.ts`, `purchasing-builders.utils.ts`, `purchasing-export.utils.ts`, `requisition-selection.utils.ts`, `requisition-stats.utils.ts`, `stock-indicators.utils.ts`
- **UI Components & Modals (30):** 30 TypeScript components

```mermaid
flowchart LR
  subgraph features_purchasing["features/purchasing"]
    approval_wizard_service_ts["approval-wizard.service.ts"]
    planned_orders_service_ts["planned-orders.service.ts"]
    quote_wizard_service_ts["quote-wizard.service.ts"]
    requisitions_service_ts["requisitions.service.ts"]
    approval_helpers_utils_ts["approval-helpers.utils.ts"]
    auto_reorder_utils_ts["auto-reorder.utils.ts"]
    purchasing_builders_utils_ts["purchasing-builders.utils.ts"]
    purchasing_export_utils_ts["purchasing-export.utils.ts"]
    requisition_selection_utils_ts["requisition-selection.utils.ts"]
    requisition_stats_utils_ts["requisition-stats.utils.ts"]
    stock_indicators_utils_ts["stock-indicators.utils.ts"]
  end
  features_purchasing -->|13| core_state["core/state"]
  features_purchasing -->|11| models["models"]
  features_purchasing -->|4| core_domain["core/domain"]
  features_purchasing -->|3| core_pdf["core/pdf"]
  features_purchasing -->|1| core_wasm["core/wasm"]
  features_purchasing -->|1| core_aisrp["core/aisrp"]
  features_dashboard["features/dashboard"] -->|3| features_purchasing
  app_root["app-root"] -->|1| features_purchasing
  features_shell["features/shell"] -->|1| features_purchasing
  features_tools["features/tools"] -->|1| features_purchasing
```
