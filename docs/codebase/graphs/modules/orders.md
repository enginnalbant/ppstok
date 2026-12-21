# Module Graph: `features/orders`

- **Services (4):** `order-delivery.service.ts`, `order-form.service.ts`, `order-wizard.service.ts`, `orders.service.ts`
- **Logic / Utils (4):** `order-delivery.utils.ts`, `order-filter.utils.ts`, `order-form.utils.ts`, `order-stats.utils.ts`
- **UI Components & Modals (16):** 16 TypeScript components

```mermaid
flowchart LR
  subgraph features_orders["features/orders"]
    order_delivery_service_ts["order-delivery.service.ts"]
    order_form_service_ts["order-form.service.ts"]
    order_wizard_service_ts["order-wizard.service.ts"]
    orders_service_ts["orders.service.ts"]
    order_delivery_utils_ts["order-delivery.utils.ts"]
    order_filter_utils_ts["order-filter.utils.ts"]
    order_form_utils_ts["order-form.utils.ts"]
    order_stats_utils_ts["order-stats.utils.ts"]
  end
  features_orders -->|20| core_domain["core/domain"]
  features_orders -->|13| core_state["core/state"]
  features_orders -->|11| models["models"]
  features_orders -->|1| core_database["core/database"]
  features_orders -->|1| core_pdf["core/pdf"]
  features_shell["features/shell"] -->|2| features_orders
  app_root["app-root"] -->|1| features_orders
  features_dashboard["features/dashboard"] -->|1| features_orders
```
