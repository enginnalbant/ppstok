# Module Graph: `features/fason`

- **Services (2):** `fason-pricing.service.ts`, `fason.service.ts`
- **Logic / Utils (4):** `fason-actions.utils.ts`, `fason-forms.utils.ts`, `fason-operations.utils.ts`, `fason-submission.utils.ts`
- **UI Components & Modals (15):** 15 TypeScript components

```mermaid
flowchart LR
  subgraph features_fason["features/fason"]
    fason_pricing_service_ts["fason-pricing.service.ts"]
    fason_service_ts["fason.service.ts"]
    fason_actions_utils_ts["fason-actions.utils.ts"]
    fason_forms_utils_ts["fason-forms.utils.ts"]
    fason_operations_utils_ts["fason-operations.utils.ts"]
    fason_submission_utils_ts["fason-submission.utils.ts"]
  end
  features_fason -->|8| core_state["core/state"]
  features_fason -->|7| models["models"]
  features_fason -->|2| core_domain["core/domain"]
  features_fason -->|1| core_database["core/database"]
  features_fason -->|1| core_pdf["core/pdf"]
  features_dashboard["features/dashboard"] -->|2| features_fason
  app_root["app-root"] -->|1| features_fason
  features_shell["features/shell"] -->|1| features_fason
```
