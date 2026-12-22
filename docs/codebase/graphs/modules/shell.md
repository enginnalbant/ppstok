# Module Graph: `features/shell`

- **Services (1):** `workspace-platform.service.ts`
- **Logic / Utils (25):** `design-tokens.utils.ts`, `liquid-lens-adapter.utils.ts`, `typography-icons.utils.ts`, `appearance-studio.utils.ts`, `command-registry.utils.ts`, `routing-overlay-focus.utils.ts`, `shell-catalog.utils.ts`, `shell-governance-guard.utils.ts`, `shell-migration-registry.utils.ts`, `shell-nav.utils.ts`, `shell-reference-routing.utils.ts`, `workspace-app-catalog.types.ts`, `workspace-app-catalog.utils.ts`, `workspace-context-menu.utils.ts`, `workspace-experience.utils.ts`, `workspace-geometry.utils.ts`, `workspace-interaction.types.ts`, `workspace-layout.utils.ts`, `workspace-persistence.utils.ts`, `workspace-state-machine.utils.ts`, `z-layer-composition.utils.ts`, `z0-wallpaper-engine.utils.ts`, `ai-suggestion.utils.ts`, `operational-data-grid.utils.ts`, `wizard-feedback.utils.ts`
- **UI Components & Modals (17):** 17 TypeScript components

```mermaid
flowchart LR
  subgraph features_shell["features/shell"]
    workspace_platform_service_ts["workspace-platform.service.ts"]
    design_tokens_utils_ts["design-tokens.utils.ts"]
    liquid_lens_adapter_utils_ts["liquid-lens-adapter.utils.ts"]
    typography_icons_utils_ts["typography-icons.utils.ts"]
    appearance_studio_utils_ts["appearance-studio.utils.ts"]
    command_registry_utils_ts["command-registry.utils.ts"]
    routing_overlay_focus_utils_ts["routing-overlay-focus.utils.ts"]
    shell_catalog_utils_ts["shell-catalog.utils.ts"]
    shell_governance_guard_utils_ts["shell-governance-guard.utils.ts"]
    shell_migration_registry_utils_ts["shell-migration-registry.utils.ts"]
    shell_nav_utils_ts["shell-nav.utils.ts"]
    shell_reference_routing_utils_ts["shell-reference-routing.utils.ts"]
    workspace_app_catalog_types_ts["workspace-app-catalog.types.ts"]
    workspace_app_catalog_utils_ts["workspace-app-catalog.utils.ts"]
    workspace_context_menu_utils_ts["workspace-context-menu.utils.ts"]
    workspace_experience_utils_ts["workspace-experience.utils.ts"]
    workspace_geometry_utils_ts["workspace-geometry.utils.ts"]
    workspace_interaction_types_ts["workspace-interaction.types.ts"]
    workspace_layout_utils_ts["workspace-layout.utils.ts"]
    workspace_persistence_utils_ts["workspace-persistence.utils.ts"]
    workspace_state_machine_utils_ts["workspace-state-machine.utils.ts"]
    z_layer_composition_utils_ts["z-layer-composition.utils.ts"]
    z0_wallpaper_engine_utils_ts["z0-wallpaper-engine.utils.ts"]
    ai_suggestion_utils_ts["ai-suggestion.utils.ts"]
    operational_data_grid_utils_ts["operational-data-grid.utils.ts"]
    wizard_feedback_utils_ts["wizard-feedback.utils.ts"]
  end
  features_shell -->|22| core_state["core/state"]
  features_shell -->|5| features_inventory["features/inventory"]
  features_shell -->|5| features_islerim["features/islerim"]
  features_shell -->|5| core_domain["core/domain"]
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
