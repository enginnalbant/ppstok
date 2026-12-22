# Module Graph: `features/shell`

- **Services (0):** none
- **Logic / Utils (5):** `shell-catalog.utils.ts`, `shell-governance-guard.utils.ts`, `shell-migration-registry.utils.ts`, `shell-nav.utils.ts`, `shell-reference-routing.utils.ts`
- **UI Components & Modals (12):** 12 TypeScript components

```mermaid
flowchart LR
  subgraph features_shell["features/shell"]
    shell_catalog_utils_ts["shell-catalog.utils.ts"]
    shell_governance_guard_utils_ts["shell-governance-guard.utils.ts"]
    shell_migration_registry_utils_ts["shell-migration-registry.utils.ts"]
    shell_nav_utils_ts["shell-nav.utils.ts"]
    shell_reference_routing_utils_ts["shell-reference-routing.utils.ts"]
  end
  features_shell -->|19| core_state["core/state"]
  features_shell -->|5| features_inventory["features/inventory"]
  features_shell -->|5| features_islerim["features/islerim"]
  features_shell -->|3| features_tools["features/tools"]
  features_shell -->|2| core_database["core/database"]
  features_shell -->|2| features_cari["features/cari"]
  features_shell -->|2| features_local_db["features/local-db"]
  features_shell -->|2| features_orders["features/orders"]
  features_shell -->|2| models["models"]
  features_shell -->|1| features_fason["features/fason"]
  features_shell -->|1| features_purchasing["features/purchasing"]
  app_root["app-root"] -->|1| features_shell
```
