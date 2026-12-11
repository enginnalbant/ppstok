# Module Graph: `features/dashboard`

- **Services (1):** `dashboard.service.ts`
- **Logic / Utils (4):** `dashboard-analytics-view.utils.ts`, `dashboard-metrics.utils.ts`, `dashboard-shortcut-catalog.ts`, `dashboard-view.utils.ts`
- **UI Components & Modals (8):** 8 TypeScript components

```mermaid
flowchart LR
  subgraph features_dashboard["features/dashboard"]
    dashboard_service_ts["dashboard.service.ts"]
    dashboard_analytics_view_utils_ts["dashboard-analytics-view.utils.ts"]
    dashboard_metrics_utils_ts["dashboard-metrics.utils.ts"]
    dashboard_shortcut_catalog_ts["dashboard-shortcut-catalog.ts"]
    dashboard_view_utils_ts["dashboard-view.utils.ts"]
  end
  features_dashboard -->|11| core_state["core/state"]
  features_dashboard -->|5| core_domain["core/domain"]
  features_dashboard -->|3| core_charts["core/charts"]
  features_dashboard -->|3| features_inventory["features/inventory"]
  features_dashboard -->|3| features_purchasing["features/purchasing"]
  features_dashboard -->|2| features_fason["features/fason"]
  features_dashboard -->|2| features_islerim["features/islerim"]
  features_dashboard -->|2| models["models"]
  features_dashboard -->|2| features_cari["features/cari"]
  features_dashboard -->|1| features_local_db["features/local-db"]
  features_dashboard -->|1| features_orders["features/orders"]
  app_root["app-root"] -->|1| features_dashboard
```
