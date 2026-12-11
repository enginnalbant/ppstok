# Module Graph: `features/cari`

- **Services (3):** `cari-movements.service.ts`, `cari.service.ts`, `mutabakat.service.ts`
- **Logic / Utils (5):** `cari-activities.utils.ts`, `cari-activity-filter.utils.ts`, `cari-analytics.utils.ts`, `cari-statements.utils.ts`, `cari-view-helpers.utils.ts`
- **UI Components & Modals (20):** 20 TypeScript components

```mermaid
flowchart LR
  subgraph features_cari["features/cari"]
    cari_movements_service_ts["cari-movements.service.ts"]
    cari_service_ts["cari.service.ts"]
    mutabakat_service_ts["mutabakat.service.ts"]
    cari_activities_utils_ts["cari-activities.utils.ts"]
    cari_activity_filter_utils_ts["cari-activity-filter.utils.ts"]
    cari_analytics_utils_ts["cari-analytics.utils.ts"]
    cari_statements_utils_ts["cari-statements.utils.ts"]
    cari_view_helpers_utils_ts["cari-view-helpers.utils.ts"]
  end
  features_cari -->|13| core_state["core/state"]
  features_cari -->|9| models["models"]
  features_cari -->|9| core_domain["core/domain"]
  features_cari -->|3| core_wasm["core/wasm"]
  features_dashboard["features/dashboard"] -->|2| features_cari
  features_shell["features/shell"] -->|2| features_cari
  app_root["app-root"] -->|1| features_cari
  features_tools["features/tools"] -->|1| features_cari
```
