# Module Graph: `features/islerim`

- **Services (3):** `planning-workspace.service.ts`, `shipments.service.ts`, `templates.service.ts`
- **Logic / Utils (2):** `planning-records.utils.ts`, `shipment-import.utils.ts`
- **UI Components & Modals (19):** 19 TypeScript components

```mermaid
flowchart LR
  subgraph features_islerim["features/islerim"]
    planning_workspace_service_ts["planning-workspace.service.ts"]
    shipments_service_ts["shipments.service.ts"]
    templates_service_ts["templates.service.ts"]
    planning_records_utils_ts["planning-records.utils.ts"]
    shipment_import_utils_ts["shipment-import.utils.ts"]
  end
  features_islerim -->|7| models["models"]
  features_islerim -->|7| core_state["core/state"]
  features_islerim -->|2| core_import_export["core/import-export"]
  features_islerim -->|1| core_database["core/database"]
  features_islerim -->|1| core_domain["core/domain"]
  features_planning["features/planning"] -->|5| features_islerim
  features_shell["features/shell"] -->|5| features_islerim
  features_dashboard["features/dashboard"] -->|2| features_islerim
  app_root["app-root"] -->|1| features_islerim
```
